import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlainArray } from '../db/connection.js';
import { roundCurrency, roundQuantity } from '@roastline/shared';
import type {
  DemandForecastReport,
  IngredientUnit,
  LossPreventionAudit,
  LossPreventionFlag,
  MenuEngineeringItem,
  MenuEngineeringReport,
  PurchaseOrder,
  PurchaseOrderItem,
  StocktakeItem,
  StocktakeSession,
} from '@roastline/shared';
import { adjustIngredientStockInTx, listIngredients } from './inventoryService.js';
import { listCategories, listMenuItems } from './menuService.js';
import { listVendors } from './vendorService.js';
import { listDepartments } from './adminService.js';
import { getDailyAnalytics } from './analyticsService.js';
import { listShifts } from './shiftService.js';
import { getOrderById } from './orderService.js';

// =============================================================================
// 1. VENDOR PURCHASE ORDERS (PO) + GOODS-IN RECEIVING & INVOICE OCR PARSER
// =============================================================================

export function listPurchaseOrders(): PurchaseOrder[] {
  const db = getDb();
  const poRows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT 60').all()
  );
  if (poRows.length === 0) return [];
  const itemRows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM purchase_order_items').all()
  );
  const byPo = new Map<string, PurchaseOrderItem[]>();
  for (const r of itemRows) {
    const pid = String(r.po_id);
    const list = byPo.get(pid) ?? [];
    list.push({
      id: String(r.id),
      ingredientId: String(r.ingredient_id),
      ingredientNameEl: String(r.ingredient_name_el),
      ingredientNameEn: String(r.ingredient_name_en),
      unit: r.unit as IngredientUnit,
      orderedQty: Number(r.ordered_qty) || 0,
      receivedQty: Number(r.received_qty) || 0,
      unitCost: Number(r.unit_cost) || 0,
      lineTotal: roundCurrency(Number(r.line_total) || 0),
    });
    byPo.set(pid, list);
  }
  return poRows.map((p) => ({
    id: String(p.id),
    poNumber: String(p.po_number),
    vendorId: p.vendor_id ? String(p.vendor_id) : null,
    vendorName: String(p.vendor_name),
    status: p.status as PurchaseOrder['status'],
    expectedDate: p.expected_date ? String(p.expected_date) : null,
    invoiceNumber: String(p.invoice_number ?? ''),
    notes: String(p.notes ?? ''),
    totalEstimated: roundCurrency(Number(p.total_estimated) || 0),
    totalReceived: roundCurrency(Number(p.total_received) || 0),
    items: byPo.get(String(p.id)) ?? [],
    createdAt: String(p.created_at),
    sentAt: p.sent_at ? String(p.sent_at) : null,
    receivedAt: p.received_at ? String(p.received_at) : null,
  }));
}

export function autoDraftPurchaseOrdersFromLowStock(): PurchaseOrder[] {
  const ings = listIngredients().filter((i) => i.currentStock <= i.minThreshold * 1.25 || i.currentStock < i.parLevel * 0.6);
  if (ings.length === 0) return [];

  const vendors = listVendors();
  const vendorById = new Map(vendors.map((v) => [v.id, v]));
  const vendorByName = new Map(vendors.map((v) => [v.name.toLowerCase(), v]));

  const groups = new Map<string, { vendorId: string | null; vendorName: string; leadDays: number; ings: typeof ings }>();
  for (const ing of ings) {
    const v = (ing.vendorId && vendorById.get(ing.vendorId)) || vendorByName.get((ing.supplier || '').toLowerCase());
    const key = v ? v.id : (ing.supplier || 'Γενικός Προμηθευτής');
    const cur = groups.get(key) ?? {
      vendorId: v?.id ?? null,
      vendorName: v?.name ?? (ing.supplier || 'Γενικός Προμηθευτής'),
      leadDays: v?.leadTimeDays ?? 1,
      ings: [],
    };
    cur.ings.push(ing);
    groups.set(key, cur);
  }

  const createdIds: string[] = [];
  runInTransaction(() => {
    const db = getDb();
    const now = new Date();
    for (const grp of groups.values()) {
      const poId = `po-${crypto.randomUUID().slice(0, 8)}`;
      const poNum = `PO-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const expected = new Date(now.getTime() + grp.leadDays * 86400_000).toISOString().slice(0, 10);
      let totalEst = 0;

      const lines = grp.ings.map((ing) => {
        const fillQty = Math.max(1, roundQuantity(Math.max(ing.parLevel, ing.minThreshold * 2) - ing.currentStock));
        const lineTotal = roundCurrency(fillQty * ing.costPerUnit);
        totalEst = roundCurrency(totalEst + lineTotal);
        return { ing, fillQty, lineTotal };
      });

      db.prepare(`
        INSERT INTO purchase_orders (id, po_number, vendor_id, vendor_name, status, expected_date, notes, total_estimated, created_at)
        VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?)
      `).run(
        poId,
        poNum,
        grp.vendorId,
        grp.vendorName,
        expected,
        'Αυτόματη πρόταση παραγγελίας από ελλείψεις αποθήκης',
        totalEst,
        now.toISOString()
      );

      const insItem = db.prepare(`
        INSERT INTO purchase_order_items (id, po_id, ingredient_id, ingredient_name_el, ingredient_name_en, unit, ordered_qty, received_qty, unit_cost, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `);
      for (const l of lines) {
        insItem.run(
          `poi-${crypto.randomUUID().slice(0, 8)}`,
          poId,
          l.ing.id,
          l.ing.nameEl,
          l.ing.nameEn,
          l.ing.unit,
          l.fillQty,
          l.ing.costPerUnit,
          l.lineTotal
        );
      }
      createdIds.push(poId);
    }
  });

  return listPurchaseOrders().filter((p) => createdIds.includes(p.id));
}

export function markPurchaseOrderSent(poId: string): PurchaseOrder {
  const db = getDb();
  db.prepare("UPDATE purchase_orders SET status = 'sent', sent_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    poId
  );
  const po = listPurchaseOrders().find((p) => p.id === poId);
  if (!po) throw new Error('Purchase order not found');
  return po;
}

export function receivePurchaseOrder(input: {
  poId: string;
  invoiceNumber?: string;
  staffId?: string | null;
  staffName: string;
  lines?: { itemId: string; receivedQty: number; unitCost?: number }[];
}): PurchaseOrder {
  return runInTransaction(() => {
    const db = getDb();
    const po = listPurchaseOrders().find((p) => p.id === input.poId);
    if (!po) throw new Error('Purchase order not found');
    if (po.status === 'received') return po;

    const lineOverrides = new Map((input.lines ?? []).map((l) => [l.itemId, l]));
    const now = new Date().toISOString();
    let totalRec = 0;

    for (const item of po.items) {
      const ov = lineOverrides.get(item.id);
      const recQty = Math.max(0, roundQuantity(ov?.receivedQty ?? item.orderedQty));
      const newUnitCost = ov?.unitCost !== undefined && ov.unitCost >= 0 ? ov.unitCost : item.unitCost;
      const lineTotal = roundCurrency(recQty * newUnitCost);
      totalRec = roundCurrency(totalRec + lineTotal);

      db.prepare('UPDATE purchase_order_items SET received_qty = ?, unit_cost = ?, line_total = ? WHERE id = ?').run(
        recQty,
        newUnitCost,
        lineTotal,
        item.id
      );

      if (recQty > 0) {
        // Weighted average unit cost recalculation for live recipe food cost accuracy!
        const ingRow = db.prepare('SELECT current_stock, cost_per_unit FROM ingredients WHERE id = ?').get(
          item.ingredientId
        ) as { current_stock: number; cost_per_unit: number } | undefined;
        if (ingRow && newUnitCost > 0) {
          const prevStock = Math.max(0, Number(ingRow.current_stock) || 0);
          const prevCost = Number(ingRow.cost_per_unit) || 0;
          const weightedCost =
            prevStock + recQty > 0
              ? Math.round(((prevStock * prevCost + recQty * newUnitCost) / (prevStock + recQty)) * 100000) / 100000
              : newUnitCost;
          db.prepare('UPDATE ingredients SET cost_per_unit = ?, updated_at = ? WHERE id = ?').run(
            weightedCost,
            now,
            item.ingredientId
          );
        }

        adjustIngredientStockInTx({
          ingredientId: item.ingredientId,
          delta: recQty,
          reason: 'restock',
          referenceId: po.id,
          note: `Παραλαβή ${po.poNumber}${input.invoiceNumber ? ` (Τιμ. ${input.invoiceNumber})` : ''}`,
          staffId: input.staffId ?? null,
          staffName: input.staffName,
        });
      }
    }

    db.prepare(`
      UPDATE purchase_orders SET status = 'received', invoice_number = ?, total_received = ?, received_at = ? WHERE id = ?
    `).run(input.invoiceNumber?.trim() || po.invoiceNumber, totalRec, now, po.id);

    return listPurchaseOrders().find((p) => p.id === po.id)!;
  });
}

/**
 * Parses pasted/OCR'd Greek supplier invoice text into matched ingredient lines.
 */
export function parseSupplierInvoiceOcrText(rawText: string): {
  matchedLines: { ingredientId: string; nameEl: string; unit: IngredientUnit; qty: number; totalEur: number; unitCost: number }[];
  unmatchedLines: string[];
} {
  const ings = listIngredients();
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const matchedLines: {
    ingredientId: string;
    nameEl: string;
    unit: IngredientUnit;
    qty: number;
    totalEur: number;
    unitCost: number;
  }[] = [];
  const unmatchedLines: string[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    const ing = ings.find(
      (i) =>
        lower.includes(i.nameEl.toLowerCase()) ||
        lower.includes(i.nameEn.toLowerCase()) ||
        lower.includes(i.sku.toLowerCase())
    );
    const nums = line.match(/\d+(?:[.,]\d+)?/g)?.map((n) => Number(n.replace(',', '.'))) ?? [];
    if (ing && nums.length > 0) {
      const qty = nums[0];
      const totalEur = nums.length >= 2 ? nums[nums.length - 1] : roundCurrency(qty * ing.costPerUnit);
      const unitCost = qty > 0 ? Math.round((totalEur / qty) * 100000) / 100000 : ing.costPerUnit;
      matchedLines.push({ ingredientId: ing.id, nameEl: ing.nameEl, unit: ing.unit, qty, totalEur, unitCost });
    } else {
      unmatchedLines.push(line);
    }
  }
  return { matchedLines, unmatchedLines };
}

// =============================================================================
// 2. PHYSICAL STOCKTAKE & SHRINKAGE VARIANCE
// =============================================================================

export function listStocktakeSessions(): StocktakeSession[] {
  const rows = toPlainArray<Record<string, unknown>>(
    getDb().prepare('SELECT * FROM stocktake_sessions ORDER BY created_at DESC LIMIT 20').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    status: r.status as StocktakeSession['status'],
    staffName: String(r.staff_name),
    totalVarianceCost: roundCurrency(Number(r.total_variance_cost) || 0),
    items: JSON.parse(String(r.items_json || '[]')) as StocktakeItem[],
    createdAt: String(r.created_at),
    completedAt: r.completed_at ? String(r.completed_at) : null,
  }));
}

export function createStocktakeSession(input: {
  title?: string;
  staffId?: string | null;
  staffName: string;
  counts: { ingredientId: string; countedQty: number }[];
  applyAdjustments: boolean;
}): StocktakeSession {
  return runInTransaction(() => {
    const ings = listIngredients();
    const ingMap = new Map(ings.map((i) => [i.id, i]));
    const now = new Date().toISOString();
    const items: StocktakeItem[] = [];
    let totalVarianceCost = 0;

    for (const c of input.counts) {
      const ing = ingMap.get(c.ingredientId);
      if (!ing) continue;
      const counted = Math.max(0, roundQuantity(Number(c.countedQty) || 0));
      const varianceQty = roundQuantity(counted - ing.currentStock);
      const varianceCostEur = roundCurrency(varianceQty * ing.costPerUnit);
      totalVarianceCost = roundCurrency(totalVarianceCost + varianceCostEur);
      items.push({
        ingredientId: ing.id,
        nameEl: ing.nameEl,
        nameEn: ing.nameEn,
        unit: ing.unit,
        theoreticalQty: ing.currentStock,
        countedQty: counted,
        varianceQty,
        costPerUnit: ing.costPerUnit,
        varianceCostEur,
      });

      if (input.applyAdjustments && Math.abs(varianceQty) > 0.001) {
        adjustIngredientStockInTx({
          ingredientId: ing.id,
          delta: varianceQty,
          reason: 'adjustment',
          referenceId: null,
          note: `Φυσική Απογραφή: ${input.title || now.slice(0, 10)} (Απόκλιση ${varianceQty > 0 ? '+' : ''}${varianceQty}${ing.unit})`,
          staffId: input.staffId ?? null,
          staffName: input.staffName,
        });
      }
    }

    const id = `stk-${crypto.randomUUID().slice(0, 8)}`;
    getDb()
      .prepare(`
        INSERT INTO stocktake_sessions (id, title, status, staff_name, total_variance_cost, items_json, created_at, completed_at)
        VALUES (?, ?, 'completed', ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.title?.trim() || `Απογραφή ${now.slice(0, 10)}`,
        input.staffName,
        totalVarianceCost,
        JSON.stringify(items),
        now,
        now
      );

    return listStocktakeSessions().find((s) => s.id === id)!;
  });
}

// =============================================================================
// 3. MENU ENGINEERING BCG MATRIX (STARS / PLOWHORSES / PUZZLES / DOGS)
// =============================================================================

export function getMenuEngineeringReport(targetFoodCostPct = 28): MenuEngineeringReport {
  const db = getDb();
  const menu = listMenuItems().filter((m) => m.active);
  const cats = new Map(listCategories().map((c) => [c.id, c]));
  const depts = new Map(listDepartments().map((d) => [d.id, d]));
  const ings = new Map(listIngredients().map((i) => [i.id, i]));

  const salesRows = toPlainArray<Record<string, unknown>>(
    db
      .prepare(`
        SELECT oi.menu_item_id, SUM(oi.quantity) as qty, SUM(oi.total_price) as rev, SUM(oi.total_cost) as cost
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'voided'
        GROUP BY oi.menu_item_id
      `)
      .all()
  );
  const salesMap = new Map(
    salesRows.map((r) => [
      String(r.menu_item_id),
      { qty: Number(r.qty) || 0, rev: Number(r.rev) || 0, cost: Number(r.cost) || 0 },
    ])
  );

  const rawItems = menu.map((m) => {
    const recipeCost = m.recipe
      .filter((r) => !r.takeawayOnly)
      .reduce((acc, r) => acc + r.quantity * (ings.get(r.ingredientId)?.costPerUnit ?? 0), 0);
    const sales = salesMap.get(m.id) ?? { qty: 0, rev: 0, cost: 0 };
    const unitCost = roundCurrency(recipeCost);
    const unitPrice = roundCurrency(m.basePrice);
    const marginEur = roundCurrency(Math.max(0, unitPrice - unitCost));
    const foodCostPct = unitPrice > 0 ? Math.round((unitCost / unitPrice) * 1000) / 10 : 0;
    const cat = cats.get(m.categoryId);
    const dept = depts.get(m.departmentId);

    return {
      menuItemId: m.id,
      nameEl: m.nameEl,
      nameEn: m.nameEn,
      categoryNameEl: cat?.nameEl ?? '',
      categoryNameEn: cat?.nameEn ?? '',
      departmentColor: dept?.color ?? '#b45309',
      unitPrice,
      unitCost,
      foodCostPct,
      marginEur,
      quantitySold: sales.qty,
      totalRevenue: roundCurrency(sales.rev),
      totalProfit: roundCurrency(Math.max(0, sales.rev - sales.cost)),
    };
  });

  const avgMargin =
    rawItems.length > 0 ? roundCurrency(rawItems.reduce((a, b) => a + b.marginEur, 0) / rawItems.length) : 0;
  const avgPop =
    rawItems.length > 0 ? Math.round((rawItems.reduce((a, b) => a + b.quantitySold, 0) / rawItems.length) * 10) / 10 : 0;

  const items: MenuEngineeringItem[] = rawItems.map((it) => {
    const highProfit = it.marginEur >= avgMargin;
    const highPop = it.quantitySold >= Math.max(1, avgPop);
    const quadrant: MenuEngineeringItem['quadrant'] =
      highProfit && highPop
        ? 'star'
        : !highProfit && highPop
        ? 'plowhorse'
        : highProfit && !highPop
        ? 'puzzle'
        : 'dog';
    const foodCostAlert = it.foodCostPct > targetFoodCostPct;

    const suggestions: Record<MenuEngineeringItem['quadrant'], { el: string; en: string }> = {
      star: {
        el: 'Κορυφαίο προϊόν! Διατηρήστε σταθερή ποιότητα & προβάλετέ το στην κορυφή του QR μενού.',
        en: 'Flagship item! Maintain quality and spotlight at top of QR menu.',
      },
      plowhorse: {
        el: 'Πολύ δημοφιλές αλλά χαμηλότερο περιθώριο — προτείνετε upsell (Oat milk, extra shot) ή +0,20€.',
        en: 'High volume, tighter margin — pair with add-on upsells or slight price bump.',
      },
      puzzle: {
        el: 'Υψηλό κέρδος ανά πώληση αλλά χαμηλός όγκος — εντάξτε το σε πρωινό Combo ή προτάσεις σερβιτόρων.',
        en: 'High profit per unit but low volume — feature in combos or staff recommendations.',
      },
      dog: {
        el: 'Χαμηλή ζήτηση & περιθώριο — εξετάστε επανασχεδιασμό συνταγής ή αφαίρεση από τον κατάλογο.',
        en: 'Low volume & low margin — consider recipe rework or trimming from menu.',
      },
    };

    return {
      ...it,
      quadrant,
      foodCostAlert,
      suggestionEl: foodCostAlert
        ? `Προσοχή: Food Cost ${it.foodCostPct}% (> ${targetFoodCostPct}%). Ελέγξτε κόστος πρώτων υλών.`
        : suggestions[quadrant].el,
      suggestionEn: foodCostAlert
        ? `Alert: Food Cost ${it.foodCostPct}% (> ${targetFoodCostPct}%). Review supplier cost.`
        : suggestions[quadrant].en,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    avgMarginEur: avgMargin,
    avgPopularityQty: avgPop,
    targetFoodCostPct,
    highFoodCostAlertsCount: items.filter((i) => i.foodCostAlert).length,
    items: items.sort((a, b) => b.totalProfit - a.totalProfit),
  };
}

// =============================================================================
// 4. WEATHER & DAY-AWARE DEMAND FORECAST
// =============================================================================

export function getDemandForecast(weather: 'sunny_hot' | 'mild' | 'rainy_cold' = 'sunny_hot'): DemandForecastReport {
  const menu = listMenuItems().filter((m) => m.active);
  const ings = listIngredients();
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const analytics = getDailyAnalytics();

  const tempC = weather === 'sunny_hot' ? 33 : weather === 'mild' ? 22 : 12;
  const days = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
  const tomorrow = new Date(Date.now() + 86400_000);
  const isWeekend = tomorrow.getDay() === 0 || tomorrow.getDay() === 6;
  const weekendMult = isWeekend ? 1.28 : 1.0;

  const baseSalesByItem = new Map(analytics.topProducts.map((p) => [p.menuItemId, p.quantity]));
  const neededIngs = new Map<string, number>();

  const itemForecasts = menu.slice(0, 12).map((m) => {
    const baseQty = Math.max(6, (baseSalesByItem.get(m.id) ?? 4) * 3);
    const isCold =
      m.nameEn.toLowerCase().includes('freddo') ||
      m.nameEn.toLowerCase().includes('iced') ||
      m.nameEn.toLowerCase().includes('frappe') ||
      m.nameEn.toLowerCase().includes('juice') ||
      m.nameEn.toLowerCase().includes('lemonade');
    const isHot =
      m.nameEn.toLowerCase().includes('cappuccino') ||
      m.nameEn.toLowerCase().includes('flat white') ||
      m.nameEn.toLowerCase().includes('greek') ||
      m.nameEn.toLowerCase().includes('chocolate');

    let mult = weekendMult;
    let reasonEl = isWeekend ? 'Αυξημένη κίνηση Σαββατοκύριακου' : 'Κανονική ροή ημέρας';
    let reasonEn = isWeekend ? 'Weekend traffic surge' : 'Standard weekday velocity';

    if (weather === 'sunny_hot') {
      if (isCold) {
        mult *= 1.55;
        reasonEl = 'Υψηλή θερμοκρασία (33°C) → +55% ζήτηση σε κρύους καφέδες & πάγο';
        reasonEn = 'Hot weather (33°C) → +55% surge in iced coffee & cold drinks';
      } else if (isHot) {
        mult *= 0.72;
        reasonEl = 'Ζεστός καιρός → μειωμένη ζήτηση ζεστών ροφημάτων';
        reasonEn = 'Hot weather → lower hot beverage demand';
      }
    } else if (weather === 'rainy_cold') {
      if (isHot || m.departmentId === 'dept-kitchen') {
        mult *= 1.42;
        reasonEl = 'Βροχή/κρύο (12°C) → +42% σε ζεστά ροφήματα, brunch & delivery';
        reasonEn = 'Rainy/cold (12°C) → +42% hot drinks, comfort brunch & delivery';
      } else if (isCold) {
        mult *= 0.75;
        reasonEl = 'Κρύος καιρός → ελαφρώς χαμηλότερη κατανάλωση κρύων';
        reasonEn = 'Cold weather → softer iced drink demand';
      }
    }

    const predictedQty = Math.max(2, Math.round(baseQty * mult));
    const deltaPct = Math.round((mult - 1) * 100);

    for (const r of m.recipe) {
      neededIngs.set(r.ingredientId, roundQuantity((neededIngs.get(r.ingredientId) ?? 0) + r.quantity * predictedQty));
    }

    return {
      menuItemId: m.id,
      nameEl: m.nameEl,
      nameEn: m.nameEn,
      predictedQty,
      deltaPct,
      reasonEl,
      reasonEn,
    };
  });

  const ingredientForecasts = Array.from(neededIngs.entries())
    .map(([ingId, predictedNeed]) => {
      const ing = ingMap.get(ingId);
      if (!ing) return null;
      const shortfall = roundQuantity(Math.max(0, predictedNeed - ing.currentStock));
      const status: 'ok' | 'reorder_soon' | 'critical' =
        shortfall > 0 ? 'critical' : ing.currentStock < predictedNeed * 1.4 ? 'reorder_soon' : 'ok';
      return {
        ingredientId: ing.id,
        nameEl: ing.nameEl,
        nameEn: ing.nameEn,
        unit: ing.unit,
        currentStock: ing.currentStock,
        predictedNeed: roundQuantity(predictedNeed),
        shortfall,
        status,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.shortfall - a.shortfall)
    .slice(0, 12);

  const expectedRevenue = roundCurrency(
    itemForecasts.reduce((acc, it) => {
      const m = menu.find((x) => x.id === it.menuItemId);
      return acc + it.predictedQty * (m?.basePrice ?? 4);
    }, 0)
  );

  return {
    generatedAt: new Date().toISOString(),
    dayOfWeek: days[tomorrow.getDay()],
    weather,
    tempC,
    expectedOrders: Math.max(18, Math.round(itemForecasts.reduce((a, b) => a + b.predictedQty, 0) / 2.2)),
    expectedRevenue,
    itemForecasts: itemForecasts.sort((a, b) => b.predictedQty - a.predictedQty),
    ingredientForecasts,
  };
}

// =============================================================================
// 5. ANTI-THEFT / LOSS PREVENTION AUDIT & END-OF-NIGHT OWNER DIGEST
// =============================================================================

export function getLossPreventionAudit(): LossPreventionAudit {
  const db = getDb();
  const analytics = getDailyAnalytics();
  const shifts = listShifts();
  const stocktakes = listStocktakeSessions();
  const bcg = getMenuEngineeringReport();

  const voidRows = toPlainArray<Record<string, unknown>>(
    db
      .prepare(`
        SELECT server_name, COUNT(*) as cnt, SUM(grand_total) as total
        FROM orders WHERE status = 'voided'
        GROUP BY server_name
      `)
      .all()
  );
  const voidStatsByStaff = voidRows.map((r) => ({
    staffName: String(r.server_name || 'Unknown'),
    voidCount: Number(r.cnt) || 0,
    voidTotalEur: roundCurrency(Number(r.total) || 0),
  }));

  const shrinkageTotalEur = roundCurrency(
    stocktakes.reduce((acc, s) => acc + (s.totalVarianceCost < 0 ? Math.abs(s.totalVarianceCost) : 0), 0)
  );
  const wastageTotalEur = analytics.wastageCostToday;

  const flags: LossPreventionFlag[] = [];
  let riskScore = 8;

  for (const v of voidStatsByStaff) {
    if (v.voidCount >= 2 || v.voidTotalEur >= 20) {
      riskScore += 22;
      flags.push({
        id: `void-${v.staffName}`,
        severity: v.voidCount >= 4 ? 'high' : 'medium',
        category: 'voids',
        titleEl: `Αυξημένες ακυρώσεις: ${v.staffName}`,
        titleEn: `Elevated voids: ${v.staffName}`,
        detailEl: `${v.voidCount} ακυρωμένες παραγγελίες συνολικής αξίας ${v.voidTotalEur.toFixed(2)}€.`,
        detailEn: `${v.voidCount} voided orders totaling €${v.voidTotalEur.toFixed(2)}.`,
        staffName: v.staffName,
        amountEur: v.voidTotalEur,
      });
    }
  }

  if (shrinkageTotalEur > 10) {
    riskScore += 25;
    flags.push({
      id: 'shrinkage-alert',
      severity: shrinkageTotalEur > 40 ? 'high' : 'medium',
      category: 'shrinkage',
      titleEl: 'Απόκλιση φυσικής απογραφής (Shrinkage)',
      titleEn: 'Physical stocktake shrinkage variance',
      detailEl: `Εντοπίστηκε έλλειμμα αποθήκης αξίας ${shrinkageTotalEur.toFixed(2)}€ έναντι θεωρητικών συνταγών.`,
      detailEn: `Stock variance of €${shrinkageTotalEur.toFixed(2)} vs theoretical recipe deductions.`,
      amountEur: shrinkageTotalEur,
    });
  }

  if (wastageTotalEur > 12) {
    riskScore += 18;
    flags.push({
      id: 'wastage-alert',
      severity: 'medium',
      category: 'wastage',
      titleEl: 'Αυξημένη φύρα ημέρας',
      titleEn: 'Elevated daily wastage',
      detailEl: `Καταγεγραμμένη φύρα ${wastageTotalEur.toFixed(2)}€ σήμερα — ελέγξτε μεριδοποίηση.`,
      detailEn: `€${wastageTotalEur.toFixed(2)} wastage logged today — review prep portions.`,
      amountEur: wastageTotalEur,
    });
  }

  if (bcg.highFoodCostAlertsCount > 0) {
    riskScore += 12;
    flags.push({
      id: 'margin-leak',
      severity: 'medium',
      category: 'margin',
      titleEl: `${bcg.highFoodCostAlertsCount} προϊόντα πάνω από ${bcg.targetFoodCostPct}% Food Cost`,
      titleEn: `${bcg.highFoodCostAlertsCount} items above ${bcg.targetFoodCostPct}% Food Cost`,
      detailEl: 'Ελέγξτε την ενότητα Menu Engineering για προτεινόμενη αναπροσαρμογή τιμών.',
      detailEn: 'Review Menu Engineering matrix for suggested repricing.',
    });
  }

  for (const sh of shifts) {
    if (sh.workedMinutes > 480) {
      riskScore += 14;
      flags.push({
        id: `ot-${sh.id}`,
        severity: 'high',
        category: 'overtime',
        titleEl: `Υπερωρία ΕΡΓΑΝΗ ΙΙ: ${sh.staffName}`,
        titleEn: `ERGANI II Overtime Alert: ${sh.staffName}`,
        detailEl: `${Math.round((sh.workedMinutes / 60) * 10) / 10} ώρες εργασίας (υπέρβαση 8ώρου) — απαιτείται έγκριση/δήλωση.`,
        detailEn: `${Math.round((sh.workedMinutes / 60) * 10) / 10}h worked (exceeds 8h limit) — requires ERGANI declaration.`,
        staffName: sh.staffName,
      });
    }
  }

  if (flags.length === 0) {
    flags.push({
      id: 'all-clean',
      severity: 'info',
      category: 'margin',
      titleEl: 'Καθαρό προφίλ ελέγχου — καμία ύποπτη απόκλιση',
      titleEn: 'Clean audit profile — no anomalies detected',
      detailEl: 'Ακυρώσεις, φύρα, αποθέματα και ωράρια βρίσκονται εντός φυσιολογικών ορίων.',
      detailEn: 'Voids, wastage, inventory variance, and shift hours are within healthy bounds.',
    });
  }

  const laborCost = roundCurrency(shifts.reduce((a, s) => a + s.laborCost, 0));
  const deliveryRow = db
    .prepare("SELECT COALESCE(SUM(grand_total), 0) as d FROM orders WHERE status != 'voided' AND channel IN ('efood','wolt','box')")
    .get() as { d: number };
  const deliverySharePct =
    analytics.totalRevenue > 0 ? Math.round(((Number(deliveryRow?.d) || 0) / analytics.totalRevenue) * 1000) / 10 : 0;
  const top = analytics.topProducts[0];

  return {
    generatedAt: new Date().toISOString(),
    riskScore: Math.min(100, riskScore),
    flags,
    voidStatsByStaff,
    shrinkageTotalEur,
    wastageTotalEur,
    ownerDigest: {
      businessDate: analytics.date,
      revenue: analytics.totalRevenue,
      netProfitEstimate: roundCurrency(analytics.grossProfit - laborCost - wastageTotalEur),
      cogsPct: analytics.totalRevenue > 0 ? Math.round((analytics.totalCogs / analytics.totalRevenue) * 1000) / 10 : 0,
      laborPct: analytics.totalRevenue > 0 ? Math.round((laborCost / analytics.totalRevenue) * 1000) / 10 : 0,
      voidsCount: analytics.voidedOrders,
      wastageEur: wastageTotalEur,
      shrinkageEur: shrinkageTotalEur,
      avgTicket: analytics.averageTicketValue,
      deliverySharePct,
      topSellerEl: top?.nameEl ?? '—',
      topSellerEn: top?.nameEn ?? '—',
    },
  };
}

// =============================================================================
// 6. ESC/POS 80mm THERMAL RECEIPT & KITCHEN CHIT GENERATOR
// =============================================================================

export function generateEscPosReceiptPayload(orderId: string): {
  orderNumber: number;
  widthChars: number;
  escPosText: string;
  escPosBase64: string;
} {
  const order = getOrderById(orderId);
  if (!order) throw new Error('Order not found');
  const settings = getDb().prepare('SELECT * FROM store_settings WHERE id = 1').get() as Record<string, unknown>;
  const line = '-'.repeat(42);
  const pad = (l: string, r: string) => {
    const space = Math.max(1, 42 - l.length - r.length);
    return `${l}${' '.repeat(space)}${r}`;
  };

  const rows: string[] = [
    String(settings?.store_name ?? 'ROASTLINE OS').toUpperCase(),
    String(settings?.address ?? ''),
    `AFM: ${settings?.afm ?? ''} | DOY: ${settings?.doy ?? ''}`,
    `TEL: ${settings?.phone ?? ''}`,
    line,
    order.documentType === 'invoice' ? '*** TIMOLOGIO (B2B INVOICE 1.1) ***' : 'APODEIXI LIANIKIS (AADE 11.1)',
    ...(order.documentType === 'invoice' && order.customerVatNumber
      ? [`PELATIS: ${order.customerCompanyName || ''}`, `AFM PELATI: ${order.customerVatNumber}`]
      : []),
    pad(`ORDER #${order.orderNumber}`, order.tableLabel),
    pad(`STAFF: ${order.serverName}`, new Date(order.createdAt).toLocaleTimeString('el-GR')),
    line,
  ];

  for (const item of order.items) {
    rows.push(pad(`${item.quantity}x ${item.nameEl.slice(0, 26)}`, `${item.totalPrice.toFixed(2)} EUR`));
    if (item.selections.length > 0) {
      rows.push(`   ${item.selections.map((s) => s.optionNameEl).join(', ').slice(0, 38)}`);
    }
  }

  rows.push(line);
  if ((order.discountAmount ?? 0) > 0) {
    rows.push(pad('EKPTOSI / COMBO:', `-${order.discountAmount!.toFixed(2)} EUR`));
  }
  rows.push(pad('KATHARI AXIA (NET):', `${order.netTotal.toFixed(2)} EUR`));
  if (order.vat13Amount > 0) rows.push(pad('FPA 13%:', `${order.vat13Amount.toFixed(2)} EUR`));
  if (order.vat24Amount > 0) rows.push(pad('FPA 24%:', `${order.vat24Amount.toFixed(2)} EUR`));
  rows.push(pad('SYNOLO (TOTAL):', `${order.grandTotal.toFixed(2)} EUR`));
  if (order.tipTotal > 0) rows.push(pad('TIP:', `${order.tipTotal.toFixed(2)} EUR`));
  rows.push(line);
  if (order.mydataMark) rows.push(`myDATA MARK: ${order.mydataMark}`);
  rows.push('EYXARISTOUME GIA THN PROTIMHSH!');

  const escPosText = rows.join('\n');
  // Prepend ESC @ (init) + UTF8 payload + GS V 1 (partial cut) for real LAN/USB ESC/POS printers
  const rawBuf = Buffer.concat([
    Buffer.from([0x1b, 0x40]),
    Buffer.from(`${escPosText}\n\n\n\n`, 'utf8'),
    Buffer.from([0x1d, 0x56, 0x01]),
  ]);

  return {
    orderNumber: order.orderNumber,
    widthChars: 42,
    escPosText,
    escPosBase64: rawBuf.toString('base64'),
  };
}
