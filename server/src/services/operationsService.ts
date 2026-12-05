import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlainArray } from '../db/connection.js';
import { roundCurrency, roundQuantity } from '@roastline/shared';
import type {
  DailyClosingReport,
  HighMovingProductReport,
  InventoryIntelligenceReport,
  RestockRecommendation,
} from '@roastline/shared';
import { getDailyAnalytics } from './analyticsService.js';
import { listDepartments } from './adminService.js';
import { listIngredients } from './inventoryService.js';
import { listMenuItems } from './menuService.js';
import { clockOutAllActiveShifts, listShifts } from './shiftService.js';

export function getInventoryIntelligence(): InventoryIntelligenceReport {
  const db = getDb();
  const ingredients = listIngredients();
  const menuItems = listMenuItems();
  const departments = listDepartments();
  const deptMap = new Map(departments.map((d) => [d.id, d]));

  // Usage today per ingredient from inventory_movements
  const movementRows = toPlainArray<Record<string, unknown>>(
    db.prepare("SELECT ingredient_id, delta FROM inventory_movements WHERE reason IN ('order_deduction', 'wastage')").all()
  );
  const usedTodayMap = new Map<string, number>();
  for (const m of movementRows) {
    const id = String(m.ingredient_id);
    usedTodayMap.set(id, roundQuantity((usedTodayMap.get(id) ?? 0) + Math.abs(Number(m.delta) || 0)));
  }

  // Build Restock Recommendations ("What to fill")
  const restockList: RestockRecommendation[] = [];
  for (const ing of ingredients) {
    const usedToday = usedTodayMap.get(ing.id) ?? 0;
    const par = Math.max(ing.parLevel, ing.minThreshold * 2, 1);
    const percentOfPar = Math.round((ing.currentStock / par) * 100);
    const isCritical = ing.currentStock <= 0 || ing.currentStock <= ing.minThreshold * 0.6;
    const isLow = ing.currentStock <= ing.minThreshold;
    const isWatch = percentOfPar <= 55 || (usedToday > 0 && ing.currentStock < usedToday * 1.5);

    if (isCritical || isLow || isWatch) {
      const suggestedFillQty = Math.max(
        ing.unit === 'pcs' ? 1 : 50,
        Math.ceil(Math.max(par - ing.currentStock, ing.minThreshold))
      );
      restockList.push({
        ingredientId: ing.id,
        sku: ing.sku,
        nameEl: ing.nameEl,
        nameEn: ing.nameEn,
        category: ing.category,
        unit: ing.unit,
        supplier: ing.supplier || 'Γενικός Προμηθευτής',
        currentStock: ing.currentStock,
        minThreshold: ing.minThreshold,
        parLevel: ing.parLevel,
        usedToday,
        suggestedFillQty,
        estimatedCost: roundCurrency(suggestedFillQty * ing.costPerUnit),
        urgency: isCritical ? 'critical' : isLow ? 'low' : 'watch',
        percentOfPar,
      });
    }
  }

  const urgencyRank = { critical: 0, low: 1, watch: 2 };
  restockList.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    return a.percentOfPar - b.percentOfPar;
  });

  // Group restock items by supplier for instant Greek supplier ordering
  const supMap = new Map<string, RestockRecommendation[]>();
  for (const rec of restockList) {
    const list = supMap.get(rec.supplier) ?? [];
    list.push(rec);
    supMap.set(rec.supplier, list);
  }
  const supplierGroups = [...supMap.entries()]
    .map(([supplier, items]) => ({
      supplier,
      itemCount: items.length,
      estimatedCost: roundCurrency(items.reduce((s, i) => s + i.estimatedCost, 0)),
      items,
    }))
    .sort((a, b) => b.estimatedCost - a.estimatedCost);

  // High-Moving Products Analysis
  const itemRows = toPlainArray<Record<string, unknown>>(
    db
      .prepare(
        `SELECT oi.* FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'voided'`
      )
      .all()
  );

  const lowIngIds = new Set(ingredients.filter((i) => i.currentStock <= i.minThreshold).map((i) => i.id));
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  const salesByItem = new Map<
    string,
    { qty: number; revenue: number; netRevenue: number; cost: number; nameEl: string; nameEn: string; deptId: string }
  >();
  let grandRev = 0;

  for (const r of itemRows) {
    const id = String(r.menu_item_id);
    const rev = Number(r.total_price) || 0;
    grandRev += rev;
    const prev = salesByItem.get(id) ?? {
      qty: 0,
      revenue: 0,
      netRevenue: 0,
      cost: 0,
      nameEl: String(r.name_el),
      nameEn: String(r.name_en),
      deptId: String(r.department_id),
    };
    prev.qty += Number(r.quantity) || 0;
    prev.revenue = roundCurrency(prev.revenue + rev);
    prev.netRevenue = roundCurrency(prev.netRevenue + (Number(r.net_amount) || 0));
    prev.cost = roundCurrency(prev.cost + (Number(r.total_cost) || 0));
    salesByItem.set(id, prev);
  }

  const rawList = [...salesByItem.entries()].map(([id, data]) => {
    const menu = menuMap.get(id);
    const dept = deptMap.get(data.deptId);
    const netProfit = roundCurrency(data.netRevenue - data.cost);
    const marginPct = data.netRevenue > 0 ? roundCurrency((netProfit / data.netRevenue) * 100) : 0;
    const revenueSharePct = grandRev > 0 ? roundCurrency((data.revenue / grandRev) * 100) : 0;

    // Check if any base recipe ingredient of this fast mover is currently low/out
    const lowEl: string[] = [];
    const lowEn: string[] = [];
    if (menu) {
      for (const rec of menu.recipe) {
        if (lowIngIds.has(rec.ingredientId)) {
          const meta = ingMap.get(rec.ingredientId);
          if (meta) {
            lowEl.push(meta.nameEl);
            lowEn.push(meta.nameEn);
          }
        }
      }
    }

    return {
      menuItemId: id,
      nameEl: data.nameEl,
      nameEn: data.nameEn,
      departmentNameEl: dept?.nameEl ?? '',
      departmentNameEn: dept?.nameEn ?? '',
      departmentColor: dept?.color ?? '#d97706',
      quantitySold: data.qty,
      revenue: data.revenue,
      revenueSharePct,
      totalCost: data.cost,
      netProfit,
      marginPct,
      atStockRisk: lowEl.length > 0,
      lowIngredientNamesEl: lowEl,
      lowIngredientNamesEn: lowEn,
    };
  });

  const avgQty = rawList.length > 0 ? rawList.reduce((s, x) => s + x.quantitySold, 0) / rawList.length : 0;
  const avgMargin = rawList.length > 0 ? rawList.reduce((s, x) => s + x.marginPct, 0) / rawList.length : 0;

  const highMovers: HighMovingProductReport[] = rawList
    .map((p) => {
      let classification: HighMovingProductReport['classification'] = 'steady';
      if (p.quantitySold >= avgQty && p.marginPct >= avgMargin) classification = 'star';
      else if (p.quantitySold >= avgQty) classification = 'high_mover';
      else if (p.marginPct >= avgMargin + 5) classification = 'high_margin';
      return { ...p, classification };
    })
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue);

  return {
    generatedAt: new Date().toISOString(),
    totalRestockCost: roundCurrency(restockList.reduce((s, r) => s + r.estimatedCost, 0)),
    criticalCount: restockList.filter((r) => r.urgency === 'critical').length,
    lowCount: restockList.filter((r) => r.urgency === 'low').length,
    restockList,
    supplierGroups,
    highMovers,
  };
}

export function listDailyClosings(): DailyClosingReport[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM daily_closings ORDER BY closed_at DESC LIMIT 30').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    businessDate: String(r.business_date),
    closedByStaffId: r.closed_by_staff_id ? String(r.closed_by_staff_id) : null,
    closedByStaffName: String(r.closed_by_staff_name),
    closedAt: String(r.closed_at),
    totalRevenue: Number(r.total_revenue) || 0,
    netRevenue: Number(r.net_revenue) || 0,
    vat13Total: Number(r.vat_13_total) || 0,
    vat24Total: Number(r.vat_24_total) || 0,
    totalVat: Number(r.total_vat) || 0,
    totalCogs: Number(r.total_cogs) || 0,
    grossProfit: Number(r.gross_profit) || 0,
    grossMarginPct: Number(r.gross_margin_pct) || 0,
    laborCost: Number(r.labor_cost) || 0,
    laborPct: Number(r.labor_pct) || 0,
    wastageCost: Number(r.wastage_cost) || 0,
    netOperatingProfit: Number(r.net_operating_profit) || 0,
    totalOrders: Number(r.total_orders) || 0,
    paidOrders: Number(r.paid_orders) || 0,
    voidedOrders: Number(r.voided_orders) || 0,
    averageTicketValue: Number(r.average_ticket_value) || 0,
    tipsTotal: Number(r.tips_total) || 0,
    cashExpected: Number(r.cash_expected) || 0,
    cashCounted: Number(r.cash_counted) || 0,
    cashVariance: Number(r.cash_variance) || 0,
    eftPosTotal: Number(r.eft_pos_total) || 0,
    irisTotal: Number(r.iris_total) || 0,
    walletTotal: Number(r.wallet_total) || 0,
    totalStaffHours: Number(r.total_staff_hours) || 0,
    shiftsCount: Number(r.shifts_count) || 0,
    notes: String(r.notes ?? ''),
    topProducts: JSON.parse(String(r.top_products_json || '[]')) as HighMovingProductReport[],
    restockItems: JSON.parse(String(r.restock_items_json || '[]')) as RestockRecommendation[],
  }));
}

export function closeStoreForDay(input: {
  cashCounted: number;
  autoClockOutShifts?: boolean;
  notes?: string;
  staffId?: string | null;
  staffName: string;
}): DailyClosingReport {
  if (input.autoClockOutShifts) {
    clockOutAllActiveShifts();
  }

  const analytics = getDailyAnalytics();
  const intelligence = getInventoryIntelligence();
  const shifts = listShifts();

  const totalStaffMinutes = shifts.reduce((s, sh) => s + sh.workedMinutes, 0);
  const totalStaffHours = roundCurrency(totalStaffMinutes / 60);
  const laborCost = roundCurrency(shifts.reduce((s, sh) => s + sh.laborCost, 0));
  const laborPct = analytics.netRevenue > 0 ? roundCurrency((laborCost / analytics.netRevenue) * 100) : 0;
  const netOperatingProfit = roundCurrency(analytics.grossProfit - laborCost - analytics.wastageCostToday);

  const cashBucket = analytics.paymentBreakdown.find((p) => p.method === 'cash');
  const eftBucket = analytics.paymentBreakdown.find((p) => p.method === 'eft_pos');
  const irisBucket = analytics.paymentBreakdown.find((p) => p.method === 'iris');
  const walletBucket = analytics.paymentBreakdown.find((p) => p.method === 'apple_google_pay');

  const cashExpected = roundCurrency((cashBucket?.amount ?? 0) + (cashBucket?.tips ?? 0));
  const cashCounted = roundCurrency(Math.max(0, Number(input.cashCounted) || 0));
  const cashVariance = roundCurrency(cashCounted - cashExpected);

  const id = `close-${crypto.randomUUID().slice(0, 10)}`;
  const closedAt = new Date().toISOString();

  runInTransaction(() => {
    const db = getDb();
    db.prepare(`
      INSERT INTO daily_closings (
        id, business_date, closed_by_staff_id, closed_by_staff_name, closed_at,
        total_revenue, net_revenue, vat_13_total, vat_24_total, total_vat,
        total_cogs, gross_profit, gross_margin_pct, labor_cost, labor_pct, wastage_cost, net_operating_profit,
        total_orders, paid_orders, voided_orders, average_ticket_value, tips_total,
        cash_expected, cash_counted, cash_variance, eft_pos_total, iris_total, wallet_total,
        total_staff_hours, shifts_count, notes, top_products_json, restock_items_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      analytics.date,
      input.staffId ?? null,
      input.staffName,
      closedAt,
      analytics.totalRevenue,
      analytics.netRevenue,
      analytics.vat13Total,
      analytics.vat24Total,
      analytics.totalVat,
      analytics.totalCogs,
      analytics.grossProfit,
      analytics.grossMarginPct,
      laborCost,
      laborPct,
      analytics.wastageCostToday,
      netOperatingProfit,
      analytics.totalOrders,
      analytics.paidOrders,
      analytics.voidedOrders,
      analytics.averageTicketValue,
      analytics.totalTips,
      cashExpected,
      cashCounted,
      cashVariance,
      roundCurrency((eftBucket?.amount ?? 0) + (eftBucket?.tips ?? 0)),
      roundCurrency((irisBucket?.amount ?? 0) + (irisBucket?.tips ?? 0)),
      roundCurrency((walletBucket?.amount ?? 0) + (walletBucket?.tips ?? 0)),
      totalStaffHours,
      shifts.length,
      (input.notes ?? '').trim(),
      JSON.stringify(intelligence.highMovers.slice(0, 10)),
      JSON.stringify(intelligence.restockList)
    );
  });

  return listDailyClosings().find((c) => c.id === id)!;
}
