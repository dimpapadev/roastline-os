import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  buildStockMap,
  computeItemRequirements,
  generateEftPosAuthCode,
  generateIrisReference,
  generateMyDataMark,
  getGreekVatRate,
  roundCurrency,
  roundQuantity,
  splitGrossAmount,
} from '@roastline/shared';
import type {
  DocumentType,
  FloorTable,
  IngredientUsage,
  Order,
  OrderItem,
  OrderItemSelection,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PickupNotificationEvent,
  SelectedModifierInput,
  StationTicket,
  TicketStatus,
} from '@roastline/shared';
import { adjustIngredientStockInTx, listIngredients } from './inventoryService.js';
import { listMenuItems, listModifierGroups } from './menuService.js';

export class InsufficientStockError extends Error {
  details: {
    itemNameEl: string;
    itemNameEn: string;
    missing: { ingredientId: string; nameEl: string; nameEn: string; unit: string; required: number; available: number }[];
  }[];

  constructor(
    details: {
      itemNameEl: string;
      itemNameEn: string;
      missing: { ingredientId: string; nameEl: string; nameEn: string; unit: string; required: number; available: number }[];
    }[]
  ) {
    super('Insufficient inventory to fulfill order');
    this.name = 'InsufficientStockError';
    this.details = details;
  }
}

export function listTables(): FloorTable[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM floor_tables ORDER BY zone ASC, code ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    zone: r.zone as FloorTable['zone'],
    seats: Number(r.seats) || 2,
    posX: Number(r.pos_x) || 0,
    posY: Number(r.pos_y) || 0,
    width: Number(r.width) || 120,
    height: Number(r.height) || 90,
    shape: (r.shape as 'round' | 'rect') ?? 'rect',
    status: r.status as FloorTable['status'],
    activeOrderId: r.active_order_id ? String(r.active_order_id) : null,
    qrToken: r.qr_token ? String(r.qr_token) : `tbl-${String(r.code).toLowerCase()}`,
  }));
}

function hydrateOrders(orderRows: Record<string, unknown>[]): Order[] {
  if (orderRows.length === 0) return [];
  const db = getDb();
  const orderIds = orderRows.map((o) => String(o.id));
  const placeholders = orderIds.map(() => '?').join(',');

  const deptRows = toPlainArray<Record<string, unknown>>(db.prepare('SELECT * FROM departments').all());
  const deptMap = new Map<string, Record<string, unknown>>();
  for (const d of deptRows) deptMap.set(String(d.id), d);

  const itemRows = toPlainArray<Record<string, unknown>>(
    db.prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders})`).all(...orderIds)
  );
  const ticketRows = toPlainArray<Record<string, unknown>>(
    db.prepare(`SELECT * FROM station_tickets WHERE order_id IN (${placeholders}) ORDER BY created_at ASC`).all(...orderIds)
  );
  const paymentRows = toPlainArray<Record<string, unknown>>(
    db.prepare(`SELECT * FROM payments WHERE order_id IN (${placeholders}) ORDER BY created_at ASC`).all(...orderIds)
  );

  const itemsByOrder = new Map<string, OrderItem[]>();
  const itemsByTicket = new Map<string, OrderItem[]>();

  for (const r of itemRows) {
    const item: OrderItem = {
      id: String(r.id),
      orderId: String(r.order_id),
      ticketId: r.ticket_id ? String(r.ticket_id) : null,
      menuItemId: String(r.menu_item_id),
      departmentId: String(r.department_id),
      nameEl: String(r.name_el),
      nameEn: String(r.name_en),
      quantity: Number(r.quantity) || 1,
      unitPrice: Number(r.unit_price) || 0,
      unitCost: Number(r.unit_cost) || 0,
      totalPrice: Number(r.total_price) || 0,
      totalCost: Number(r.total_cost) || 0,
      vatRate: Number(r.vat_rate) || 0.13,
      netAmount: Number(r.net_amount) || 0,
      vatAmount: Number(r.vat_amount) || 0,
      selections: JSON.parse(String(r.selections_json || '[]')) as OrderItemSelection[],
      notes: String(r.notes ?? ''),
      checkedDone: Boolean(r.checked_done),
      ingredientDeductions: JSON.parse(String(r.ingredient_deductions_json || '[]')) as IngredientUsage[],
    };
    const oList = itemsByOrder.get(item.orderId) ?? [];
    oList.push(item);
    itemsByOrder.set(item.orderId, oList);

    if (item.ticketId) {
      const tList = itemsByTicket.get(item.ticketId) ?? [];
      tList.push(item);
      itemsByTicket.set(item.ticketId, tList);
    }
  }

  const ticketsByOrder = new Map<string, StationTicket[]>();
  for (const t of ticketRows) {
    const dept = deptMap.get(String(t.department_id));
    const ticket: StationTicket = {
      id: String(t.id),
      orderId: String(t.order_id),
      orderNumber: Number(t.order_number),
      departmentId: String(t.department_id),
      departmentCode: String(dept?.code ?? ''),
      departmentNameEl: String(dept?.name_el ?? ''),
      departmentNameEn: String(dept?.name_en ?? ''),
      departmentColor: String(dept?.color ?? '#d97706'),
      tableId: t.table_id ? String(t.table_id) : null,
      tableLabel: String(t.table_label),
      orderType: t.order_type as OrderType,
      serverId: t.server_id ? String(t.server_id) : null,
      serverName: String(t.server_name),
      status: t.status as TicketStatus,
      items: itemsByTicket.get(String(t.id)) ?? [],
      createdAt: String(t.created_at),
      startedAt: t.started_at ? String(t.started_at) : null,
      readyAt: t.ready_at ? String(t.ready_at) : null,
      pickedUpAt: t.picked_up_at ? String(t.picked_up_at) : null,
      courseHold: Boolean(t.course_hold),
      courseLabel: String(t.course_label ?? ''),
    };
    const list = ticketsByOrder.get(ticket.orderId) ?? [];
    list.push(ticket);
    ticketsByOrder.set(ticket.orderId, list);
  }

  const paymentsByOrder = new Map<string, PaymentRecord[]>();
  for (const p of paymentRows) {
    const rec: PaymentRecord = {
      id: String(p.id),
      orderId: String(p.order_id),
      method: p.method as PaymentMethod,
      amount: Number(p.amount) || 0,
      tipAmount: Number(p.tip_amount) || 0,
      tenderedAmount: p.tendered_amount != null ? Number(p.tendered_amount) : null,
      changeAmount: p.change_amount != null ? Number(p.change_amount) : null,
      providerName: p.provider_name ? String(p.provider_name) : null,
      terminalId: p.terminal_id ? String(p.terminal_id) : null,
      authCode: p.auth_code ? String(p.auth_code) : null,
      cardLast4: p.card_last4 ? String(p.card_last4) : null,
      irisReference: p.iris_reference ? String(p.iris_reference) : null,
      paidItemIds: JSON.parse(String(p.paid_item_ids_json || '[]')) as string[],
      splitLabel: p.split_label ? String(p.split_label) : null,
      staffId: p.staff_id ? String(p.staff_id) : null,
      staffName: String(p.staff_name ?? ''),
      createdAt: String(p.created_at),
    };
    const list = paymentsByOrder.get(rec.orderId) ?? [];
    list.push(rec);
    paymentsByOrder.set(rec.orderId, list);
  }

  return orderRows.map((o) => {
    const grandTotal = Number(o.grand_total) || 0;
    const paidAmount = Number(o.paid_amount) || 0;
    return {
      id: String(o.id),
      orderNumber: Number(o.order_number),
      orderType: o.order_type as OrderType,
      tableId: o.table_id ? String(o.table_id) : null,
      tableLabel: String(o.table_label),
      serverId: o.server_id ? String(o.server_id) : null,
      serverName: String(o.server_name),
      customerName: String(o.customer_name ?? ''),
      status: o.status as OrderStatus,
      paymentStatus: o.payment_status as PaymentStatus,
      documentType: (o.document_type as DocumentType) ?? 'receipt',
      customerVatNumber: o.customer_vat_number ? String(o.customer_vat_number) : null,
      customerCompanyName: o.customer_company_name ? String(o.customer_company_name) : null,
      mydataMark: o.mydata_mark ? String(o.mydata_mark) : null,
      mydataUid: o.mydata_uid ? String(o.mydata_uid) : null,
      mydataQrUrl: o.mydata_qr_url ? String(o.mydata_qr_url) : null,
      mydataQrDataUrl: null,
      mydataStatus: ((o.mydata_status as Order['mydataStatus']) || (o.mydata_mark ? 'demo' : 'none')),
      mydataError: o.mydata_error ? String(o.mydata_error) : null,
      subtotal: Number(o.subtotal) || 0,
      netTotal: Number(o.net_total) || 0,
      vat13Net: Number(o.vat_13_net) || 0,
      vat13Amount: Number(o.vat_13_amount) || 0,
      vat24Net: Number(o.vat_24_net) || 0,
      vat24Amount: Number(o.vat_24_amount) || 0,
      vatTotal: Number(o.vat_total) || 0,
      tipTotal: Number(o.tip_total) || 0,
      grandTotal,
      totalCost: Number(o.total_cost) || 0,
      paidAmount,
      remainingAmount: Math.max(0, roundCurrency(grandTotal - paidAmount)),
      notes: String(o.notes ?? ''),
      items: itemsByOrder.get(String(o.id)) ?? [],
      tickets: ticketsByOrder.get(String(o.id)) ?? [],
      payments: paymentsByOrder.get(String(o.id)) ?? [],
      createdAt: String(o.created_at),
      updatedAt: String(o.updated_at),
      paidAt: o.paid_at ? String(o.paid_at) : null,
      channel: (o.channel as Order['channel']) ?? (o.order_type === 'takeaway' ? 'takeaway' : 'dine_in'),
      commissionRate: Number(o.commission_rate) || 0,
      commissionAmount: Number(o.commission_amount) || 0,
      discountAmount: Number(o.discount_amount) || 0,
      comboApplied: o.combo_applied ? String(o.combo_applied) : null,
      loyaltyMemberId: o.loyalty_member_id ? String(o.loyalty_member_id) : null,
      customerDoy: o.customer_doy ? String(o.customer_doy) : null,
      customerAddress: o.customer_address ? String(o.customer_address) : null,
      customerKad: o.customer_kad ? String(o.customer_kad) : null,
    };
  });
}

export function listOrders(filter?: { activeOnly?: boolean; limit?: number }): Order[] {
  const db = getDb();
  const limit = filter?.limit ?? 100;
  const rows = filter?.activeOnly
    ? toPlainArray<Record<string, unknown>>(
        db
          .prepare(
            "SELECT * FROM orders WHERE status NOT IN ('paid', 'voided') OR payment_status != 'paid' ORDER BY created_at DESC LIMIT ?"
          )
          .all(limit)
      )
    : toPlainArray<Record<string, unknown>>(
        db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?').all(limit)
      );
  return hydrateOrders(rows);
}

export function getOrderById(id: string): Order | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  return hydrateOrders([toPlain<Record<string, unknown>>(row)])[0] ?? null;
}

export function listStationTickets(departmentId?: string, includePickedUp = false): StationTicket[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (departmentId && departmentId !== 'ALL') {
    clauses.push('department_id = ?');
    params.push(departmentId);
  }
  if (!includePickedUp) {
    clauses.push("status IN ('queued', 'preparing', 'ready')");
  } else {
    clauses.push("status != 'voided'");
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const ticketRows = toPlainArray<Record<string, unknown>>(
    db.prepare(`SELECT * FROM station_tickets ${where} ORDER BY created_at ASC LIMIT 120`).all(...params)
  );
  if (ticketRows.length === 0) return [];

  const deptRows = toPlainArray<Record<string, unknown>>(db.prepare('SELECT * FROM departments').all());
  const deptMap = new Map<string, Record<string, unknown>>();
  for (const d of deptRows) deptMap.set(String(d.id), d);

  const ticketIds = ticketRows.map((t) => String(t.id));
  const ph = ticketIds.map(() => '?').join(',');
  const itemRows = toPlainArray<Record<string, unknown>>(
    db.prepare(`SELECT * FROM order_items WHERE ticket_id IN (${ph})`).all(...ticketIds)
  );

  const itemsByTicket = new Map<string, OrderItem[]>();
  for (const r of itemRows) {
    const tid = String(r.ticket_id);
    const list = itemsByTicket.get(tid) ?? [];
    list.push({
      id: String(r.id),
      orderId: String(r.order_id),
      ticketId: tid,
      menuItemId: String(r.menu_item_id),
      departmentId: String(r.department_id),
      nameEl: String(r.name_el),
      nameEn: String(r.name_en),
      quantity: Number(r.quantity) || 1,
      unitPrice: Number(r.unit_price) || 0,
      unitCost: Number(r.unit_cost) || 0,
      totalPrice: Number(r.total_price) || 0,
      totalCost: Number(r.total_cost) || 0,
      vatRate: Number(r.vat_rate) || 0.13,
      netAmount: Number(r.net_amount) || 0,
      vatAmount: Number(r.vat_amount) || 0,
      selections: JSON.parse(String(r.selections_json || '[]')) as OrderItemSelection[],
      notes: String(r.notes ?? ''),
      checkedDone: Boolean(r.checked_done),
      ingredientDeductions: JSON.parse(String(r.ingredient_deductions_json || '[]')) as IngredientUsage[],
    });
    itemsByTicket.set(tid, list);
  }

  return ticketRows.map((t) => {
    const dept = deptMap.get(String(t.department_id));
    return {
      id: String(t.id),
      orderId: String(t.order_id),
      orderNumber: Number(t.order_number),
      departmentId: String(t.department_id),
      departmentCode: String(dept?.code ?? ''),
      departmentNameEl: String(dept?.name_el ?? ''),
      departmentNameEn: String(dept?.name_en ?? ''),
      departmentColor: String(dept?.color ?? '#d97706'),
      tableId: t.table_id ? String(t.table_id) : null,
      tableLabel: String(t.table_label),
      orderType: t.order_type as OrderType,
      serverId: t.server_id ? String(t.server_id) : null,
      serverName: String(t.server_name),
      status: t.status as TicketStatus,
      items: itemsByTicket.get(String(t.id)) ?? [],
      createdAt: String(t.created_at),
      startedAt: t.started_at ? String(t.started_at) : null,
      readyAt: t.ready_at ? String(t.ready_at) : null,
      pickedUpAt: t.picked_up_at ? String(t.picked_up_at) : null,
      courseHold: Boolean(t.course_hold),
      courseLabel: String(t.course_label ?? ''),
    };
  });
}

export interface CreateOrderItemInput {
  menuItemId: string;
  quantity: number;
  selections: SelectedModifierInput[];
  notes?: string;
}

export function createOrAppendOrder(input: {
  existingOrderId?: string | null;
  orderType: OrderType;
  tableId?: string | null;
  serverId?: string | null;
  serverName: string;
  customerName?: string;
  notes?: string;
  channel?: Order['channel'];
  commissionRate?: number;
  discountAmount?: number;
  comboApplied?: string | null;
  loyaltyMemberId?: string | null;
  holdKitchenCourse?: boolean;
  items: CreateOrderItemInput[];
}): Order {
  if (!input.items || input.items.length === 0) {
    throw new Error('Order must contain at least one item');
  }

  return runInTransaction(() => {
    const db = getDb();
    const ingredients = listIngredients();
    const ingLookup = buildIngredientLookup(ingredients);
    const workingStock = buildStockMap(ingredients);
    const groups = listModifierGroups();
    const grpLookup = buildModifierGroupLookup(groups);
    const menuItems = listMenuItems();
    const menuLookup = new Map(menuItems.map((m) => [m.id, m]));

    // Validate all items sequentially against working stock so combined totals cannot exceed stock
    const preparedItems: {
      menuItem: (typeof menuItems)[number];
      quantity: number;
      unitPrice: number;
      unitCost: number;
      totalPrice: number;
      totalCost: number;
      vatRate: number;
      netAmount: number;
      vatAmount: number;
      selections: OrderItemSelection[];
      notes: string;
      deductions: IngredientUsage[];
    }[] = [];

    const shortages: InsufficientStockError['details'] = [];

    for (const raw of input.items) {
      const menuItem = menuLookup.get(raw.menuItemId);
      if (!menuItem || !menuItem.active) {
        throw new Error(`Menu item ${raw.menuItemId} is unavailable`);
      }
      const qty = Math.max(1, Math.floor(raw.quantity || 1));
      const breakdown = computeItemRequirements(
        menuItem,
        raw.selections ?? [],
        qty,
        input.orderType,
        grpLookup,
        ingLookup,
        workingStock
      );

      if (!breakdown.canFulfill) {
        shortages.push({
          itemNameEl: menuItem.nameEl,
          itemNameEn: menuItem.nameEn,
          missing: breakdown.missingIngredients,
        });
        continue;
      }

      // Reserve in working stock for subsequent items in this same order
      for (const u of breakdown.totalIngredients) {
        workingStock[u.ingredientId] = Math.max(
          0,
          roundQuantity((workingStock[u.ingredientId] ?? 0) - u.quantity)
        );
      }

      // Hydrate selection labels
      const resolvedSelections: OrderItemSelection[] = [];
      for (const sel of raw.selections ?? []) {
        if (!sel.qty || sel.qty <= 0) continue;
        const g = grpLookup.get(sel.groupId);
        const o = g?.options.find((opt) => opt.id === sel.optionId);
        if (!g || !o) continue;
        resolvedSelections.push({
          groupId: g.id,
          groupNameEl: g.nameEl,
          groupNameEn: g.nameEn,
          optionId: o.id,
          optionNameEl: o.nameEl,
          optionNameEn: o.nameEn,
          qty: sel.qty,
          unitPriceDelta: o.priceDelta,
        });
      }

      const vatRate = getGreekVatRate(menuItem.vatCategory, input.orderType);
      const { netAmount, vatAmount } = splitGrossAmount(breakdown.totalPrice, vatRate);

      preparedItems.push({
        menuItem,
        quantity: qty,
        unitPrice: breakdown.unitPrice,
        unitCost: breakdown.unitCost,
        totalPrice: breakdown.totalPrice,
        totalCost: breakdown.totalCost,
        vatRate,
        netAmount,
        vatAmount,
        selections: resolvedSelections,
        notes: (raw.notes ?? '').trim(),
        deductions: breakdown.totalIngredients,
      });
    }

    if (shortages.length > 0) {
      throw new InsufficientStockError(shortages);
    }

    const now = new Date().toISOString();
    let orderId = input.existingOrderId ?? '';
    let orderNumber = 1001;
    let tableId = input.tableId ?? null;
    let tableLabel = '';

    // Check if appending to an existing open table order
    if (!orderId && tableId) {
      const tableRow = db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(tableId) as
        | Record<string, unknown>
        | undefined;
      if (tableRow?.active_order_id) {
        const activeOrd = db
          .prepare("SELECT id, order_number, table_label FROM orders WHERE id = ? AND status NOT IN ('paid', 'voided')")
          .get(String(tableRow.active_order_id)) as Record<string, unknown> | undefined;
        if (activeOrd) {
          orderId = String(activeOrd.id);
          orderNumber = Number(activeOrd.order_number);
          tableLabel = String(activeOrd.table_label);
        }
      }
    }

    if (orderId) {
      const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) throw new Error('Target order not found');
      orderNumber = Number(existing.order_number);
      tableId = existing.table_id ? String(existing.table_id) : null;
      tableLabel = String(existing.table_label);
    } else {
      orderId = `ord-${crypto.randomUUID().slice(0, 10)}`;
      const maxRow = db.prepare('SELECT MAX(order_number) as m FROM orders').get() as { m: number | null };
      orderNumber = (maxRow?.m ?? 1000) + 1;

      if (tableId) {
        const tbl = db.prepare('SELECT name_el FROM floor_tables WHERE id = ?').get(tableId) as
          | { name_el: string }
          | undefined;
        tableLabel = tbl?.name_el ?? `Τραπέζι`;
      } else {
        tableLabel = input.customerName?.trim()
          ? `Πακέτο • ${input.customerName.trim()}`
          : `Πακέτο #${orderNumber}`;
      }

      const channel = input.channel ?? (input.orderType === 'takeaway' ? 'takeaway' : 'dine_in');
      const commissionRate = Math.max(0, Number(input.commissionRate) || 0);
      const discountAmount = Math.max(0, roundCurrency(Number(input.discountAmount) || 0));

      db.prepare(`
        INSERT INTO orders (
          id, order_number, order_type, table_id, table_label, server_id, server_name, customer_name,
          status, payment_status, document_type, mydata_mark,
          subtotal, net_total, vat_13_net, vat_13_amount, vat_24_net, vat_24_amount, vat_total,
          tip_total, grand_total, total_cost, paid_amount, notes, created_at, updated_at, paid_at,
          channel, commission_rate, discount_amount, combo_applied, loyalty_member_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 'unpaid', 'receipt', NULL,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?, NULL,
          ?, ?, ?, ?, ?)
      `).run(
        orderId,
        orderNumber,
        input.orderType,
        tableId,
        tableLabel,
        input.serverId ?? null,
        input.serverName,
        input.customerName?.trim() ?? '',
        (input.notes ?? '').trim(),
        now,
        now,
        channel,
        commissionRate,
        discountAmount,
        input.comboApplied ?? null,
        input.loyaltyMemberId ?? null
      );
    }

    // Group new items by department to create synchronized station tickets
    const byDept = new Map<string, typeof preparedItems>();
    for (const p of preparedItems) {
      const list = byDept.get(p.menuItem.departmentId) ?? [];
      list.push(p);
      byDept.set(p.menuItem.departmentId, list);
    }

    for (const [deptId, deptItems] of byDept.entries()) {
      const ticketId = `tkt-${crypto.randomUUID().slice(0, 10)}`;
      const isKitchenHold = Boolean(input.holdKitchenCourse && deptId !== 'dept-barista');
      db.prepare(`
        INSERT INTO station_tickets (
          id, order_id, order_number, department_id, table_id, table_label, order_type,
          server_id, server_name, status, created_at, started_at, ready_at, picked_up_at, course_hold, course_label
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, NULL, NULL, NULL, ?, ?)
      `).run(
        ticketId,
        orderId,
        orderNumber,
        deptId,
        tableId,
        tableLabel,
        input.orderType,
        input.serverId ?? null,
        input.serverName,
        now,
        isKitchenHold ? 1 : 0,
        isKitchenHold ? 'Course 2 (Hold)' : ''
      );

      for (const it of deptItems) {
        db.prepare(`
          INSERT INTO order_items (
            id, order_id, ticket_id, menu_item_id, department_id, name_el, name_en,
            quantity, unit_price, unit_cost, total_price, total_cost, vat_rate, net_amount, vat_amount,
            selections_json, notes, checked_done, ingredient_deductions_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        `).run(
          crypto.randomUUID(),
          orderId,
          ticketId,
          it.menuItem.id,
          deptId,
          it.menuItem.nameEl,
          it.menuItem.nameEn,
          it.quantity,
          it.unitPrice,
          it.unitCost,
          it.totalPrice,
          it.totalCost,
          it.vatRate,
          it.netAmount,
          it.vatAmount,
          JSON.stringify(it.selections),
          it.notes,
          JSON.stringify(it.deductions)
        );
      }
    }

    // Deduct aggregate raw ingredients atomically & log in inventory_movements
    const totalDeductions = new Map<string, number>();
    for (const it of preparedItems) {
      for (const d of it.deductions) {
        totalDeductions.set(d.ingredientId, roundQuantity((totalDeductions.get(d.ingredientId) ?? 0) + d.quantity));
      }
    }
    for (const [ingredientId, qty] of totalDeductions.entries()) {
      if (qty <= 0) continue;
      adjustIngredientStockInTx({
        ingredientId,
        delta: -qty,
        reason: 'order_deduction',
        referenceId: orderId,
        note: `Παραγγελία #${orderNumber} (${tableLabel})`,
        staffId: input.serverId ?? null,
        staffName: input.serverName,
      });
    }

    recalculateOrderTotalsInTx(orderId);
    syncOrderAndTableStatusInTx(orderId);

    return getOrderById(orderId)!;
  });
}

export function recalculateOrderTotalsInTx(orderId: string): void {
  const db = getDb();
  const items = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)
  );
  const payments = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM payments WHERE order_id = ?').all(orderId)
  );

  let subtotal = 0;
  let netTotal = 0;
  let vat13Net = 0;
  let vat13Amount = 0;
  let vat24Net = 0;
  let vat24Amount = 0;
  let totalCost = 0;

  for (const it of items) {
    const gross = Number(it.total_price) || 0;
    const net = Number(it.net_amount) || 0;
    const vat = Number(it.vat_amount) || 0;
    const rate = Number(it.vat_rate) || 0.13;

    subtotal = roundCurrency(subtotal + gross);
    netTotal = roundCurrency(netTotal + net);
    totalCost = roundCurrency(totalCost + (Number(it.total_cost) || 0));

    if (Math.abs(rate - 0.24) < 0.01) {
      vat24Net = roundCurrency(vat24Net + net);
      vat24Amount = roundCurrency(vat24Amount + vat);
    } else {
      vat13Net = roundCurrency(vat13Net + net);
      vat13Amount = roundCurrency(vat13Amount + vat);
    }
  }

  let paidAmount = 0;
  let tipTotal = 0;
  for (const p of payments) {
    paidAmount = roundCurrency(paidAmount + (Number(p.amount) || 0));
    tipTotal = roundCurrency(tipTotal + (Number(p.tip_amount) || 0));
  }

  const ordMeta = db.prepare('SELECT discount_amount, commission_rate FROM orders WHERE id = ?').get(orderId) as
    | { discount_amount?: number; commission_rate?: number }
    | undefined;
  const discountAmount = Math.min(subtotal, Math.max(0, roundCurrency(Number(ordMeta?.discount_amount) || 0)));
  const commissionRate = Math.max(0, Number(ordMeta?.commission_rate) || 0);
  const vatTotal = roundCurrency(vat13Amount + vat24Amount);
  const grandTotal = roundCurrency(Math.max(0, subtotal - discountAmount));
  const commissionAmount = roundCurrency((grandTotal * commissionRate) / 100);
  const paymentStatus: PaymentStatus =
    paidAmount >= grandTotal - 0.009 && grandTotal > 0
      ? 'paid'
      : paidAmount > 0
      ? 'partial'
      : 'unpaid';

  db.prepare(`
    UPDATE orders SET
      subtotal = ?, net_total = ?, vat_13_net = ?, vat_13_amount = ?,
      vat_24_net = ?, vat_24_amount = ?, vat_total = ?, tip_total = ?,
      grand_total = ?, commission_amount = ?, total_cost = ?, paid_amount = ?, payment_status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    subtotal,
    netTotal,
    vat13Net,
    vat13Amount,
    vat24Net,
    vat24Amount,
    vatTotal,
    tipTotal,
    grandTotal,
    commissionAmount,
    totalCost,
    paidAmount,
    paymentStatus,
    new Date().toISOString(),
    orderId
  );
}

export function syncOrderAndTableStatusInTx(orderId: string): void {
  const db = getDb();
  const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
  if (!orderRow || orderRow.status === 'voided') return;

  const tickets = toPlainArray<Record<string, unknown>>(
    db.prepare("SELECT status FROM station_tickets WHERE order_id = ? AND status != 'voided'").all(orderId)
  );
  const statuses = tickets.map((t) => String(t.status));

  const isPaid = String(orderRow.payment_status) === 'paid';
  let nextStatus: OrderStatus = 'open';

  const anyReady = statuses.includes('ready');
  const anyPreparing = statuses.includes('preparing');
  const allPickedUp = statuses.length > 0 && statuses.every((s) => s === 'picked_up');

  if (isPaid && allPickedUp) {
    nextStatus = 'paid';
  } else if (anyReady) {
    nextStatus = 'ready';
  } else if (allPickedUp) {
    nextStatus = isPaid ? 'paid' : 'served';
  } else if (anyPreparing) {
    nextStatus = 'in_progress';
  } else {
    nextStatus = 'open';
  }

  db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    new Date().toISOString(),
    orderId
  );

  const tableId = orderRow.table_id ? String(orderRow.table_id) : null;
  if (tableId) {
    if (isPaid) {
      db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ?").run(tableId);
    } else if (anyReady) {
      db.prepare("UPDATE floor_tables SET status = 'ready_pickup', active_order_id = ? WHERE id = ?").run(
        orderId,
        tableId
      );
    } else {
      db.prepare("UPDATE floor_tables SET status = 'occupied', active_order_id = ? WHERE id = ?").run(
        orderId,
        tableId
      );
    }
  }
}

export function updateTicketStatus(
  ticketId: string,
  nextStatus: TicketStatus
): { ticket: StationTicket; order: Order; pickupNotification: PickupNotificationEvent | null } {
  return runInTransaction(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM station_tickets WHERE id = ?').get(ticketId) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw new Error('Ticket not found');

    const now = new Date().toISOString();
    const startedAt =
      nextStatus === 'preparing' && !row.started_at
        ? now
        : nextStatus === 'queued'
        ? null
        : row.started_at
        ? String(row.started_at)
        : now;
    const readyAt =
      nextStatus === 'ready'
        ? now
        : nextStatus === 'preparing' || nextStatus === 'queued'
        ? null
        : row.ready_at
        ? String(row.ready_at)
        : null;
    const pickedUpAt = nextStatus === 'picked_up' ? now : null;

    db.prepare(`
      UPDATE station_tickets SET status = ?, started_at = ?, ready_at = ?, picked_up_at = ? WHERE id = ?
    `).run(nextStatus, startedAt, readyAt, pickedUpAt, ticketId);

    if (nextStatus === 'ready' || nextStatus === 'picked_up') {
      db.prepare('UPDATE order_items SET checked_done = 1 WHERE ticket_id = ?').run(ticketId);
    } else if (nextStatus === 'queued') {
      db.prepare('UPDATE order_items SET checked_done = 0 WHERE ticket_id = ?').run(ticketId);
    }

    const orderId = String(row.order_id);
    syncOrderAndTableStatusInTx(orderId);

    const order = getOrderById(orderId)!;
    const ticket = order.tickets.find((t) => t.id === ticketId)!;

    let pickupNotification: PickupNotificationEvent | null = null;
    if (nextStatus === 'ready') {
      pickupNotification = {
        ticketId: ticket.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        departmentId: ticket.departmentId,
        departmentNameEl: ticket.departmentNameEl,
        departmentNameEn: ticket.departmentNameEn,
        departmentColor: ticket.departmentColor,
        tableId: ticket.tableId,
        tableLabel: ticket.tableLabel,
        serverId: ticket.serverId,
        serverName: ticket.serverName,
        itemCount: ticket.items.reduce((sum, i) => sum + i.quantity, 0),
        timestamp: now,
      };
    }

    return { ticket, order, pickupNotification };
  });
}

export function toggleOrderItemChecked(itemId: string): { ticket: StationTicket; order: Order } {
  return runInTransaction(() => {
    const db = getDb();
    const row = db.prepare('SELECT order_id, ticket_id, checked_done FROM order_items WHERE id = ?').get(itemId) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw new Error('Order item not found');
    const nextVal = row.checked_done ? 0 : 1;
    db.prepare('UPDATE order_items SET checked_done = ? WHERE id = ?').run(nextVal, itemId);

    const order = getOrderById(String(row.order_id))!;
    const ticket = order.tickets.find((t) => t.id === String(row.ticket_id))!;
    return { ticket, order };
  });
}

export function recordOrderPayment(input: {
  orderId: string;
  method: PaymentMethod;
  amount: number;
  tipAmount?: number;
  tenderedAmount?: number | null;
  documentType?: DocumentType;
  customerVatNumber?: string | null;
  customerCompanyName?: string | null;
  customerDoy?: string | null;
  customerAddress?: string | null;
  customerKad?: string | null;
  paidItemIds?: string[];
  splitLabel?: string | null;
  loyaltyMemberId?: string | null;
  providerName?: string | null;
  cardLast4?: string | null;
  irisReference?: string | null;
  staffId?: string | null;
  staffName: string;
}): Order {
  return runInTransaction(() => {
    const db = getDb();
    const order = getOrderById(input.orderId);
    if (!order) throw new Error('Order not found');
    if (order.status === 'voided') throw new Error('Cannot pay a voided order');

    const payAmount = roundCurrency(Math.min(order.remainingAmount, Math.max(0.01, Number(input.amount) || 0)));
    const tipAmount = roundCurrency(Math.max(0, Number(input.tipAmount) || 0));
    const totalCharge = roundCurrency(payAmount + tipAmount);

    let tendered: number | null = null;
    let change: number | null = null;
    if (input.method === 'cash') {
      tendered = input.tenderedAmount != null ? roundCurrency(input.tenderedAmount) : totalCharge;
      change = roundCurrency(Math.max(0, tendered - totalCharge));
    }

    const settings = db.prepare('SELECT eft_pos_provider FROM store_settings WHERE id = 1').get() as
      | { eft_pos_provider: string }
      | undefined;

    const providerName =
      input.providerName ||
      (input.method === 'eft_pos'
        ? settings?.eft_pos_provider ?? 'Viva.com EFT-POS'
        : input.method === 'iris'
        ? 'IRIS Payments GR'
        : input.method === 'apple_google_pay'
        ? 'Apple Pay / Google Pay'
        : null);

    const terminalId = input.method === 'eft_pos' ? 'VIVA-TID-4092' : null;
    const authCode =
      input.method === 'eft_pos' || input.method === 'apple_google_pay' ? generateEftPosAuthCode() : null;
    const cardLast4 = input.method === 'eft_pos' ? input.cardLast4 || String(Math.floor(1000 + Math.random() * 9000)) : null;
    const irisRef = input.method === 'iris' ? input.irisReference || generateIrisReference(order.orderNumber) : null;

    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO payments (
        id, order_id, method, amount, tip_amount, tendered_amount, change_amount,
        provider_name, terminal_id, auth_code, card_last4, iris_reference,
        paid_item_ids_json, split_label, staff_id, staff_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      order.id,
      input.method,
      payAmount,
      tipAmount,
      tendered,
      change,
      providerName,
      terminalId,
      authCode,
      cardLast4,
      irisRef,
      JSON.stringify(input.paidItemIds ?? []),
      input.splitLabel?.trim() || null,
      input.staffId ?? null,
      input.staffName,
      now
    );

    // Update document type (Απόδειξη Λιανικής vs Τιμολόγιο) & B2B fields
    if (input.documentType) {
      db.prepare(`
        UPDATE orders SET
          document_type = ?,
          customer_vat_number = ?,
          customer_company_name = ?,
          customer_doy = COALESCE(?, customer_doy),
          customer_address = COALESCE(?, customer_address),
          customer_kad = COALESCE(?, customer_kad)
        WHERE id = ?
      `).run(
        input.documentType,
        input.customerVatNumber?.trim() || null,
        input.customerCompanyName?.trim() || null,
        input.customerDoy?.trim() || null,
        input.customerAddress?.trim() || null,
        input.customerKad?.trim() || null,
        order.id
      );
    }

    if (input.loyaltyMemberId) {
      db.prepare('UPDATE orders SET loyalty_member_id = ? WHERE id = ?').run(input.loyaltyMemberId, order.id);
    }

    recalculateOrderTotalsInTx(order.id);

    const refreshed = getOrderById(order.id)!;
    if (refreshed.paymentStatus === 'paid' && !refreshed.mydataMark) {
      db.prepare('UPDATE orders SET mydata_mark = ?, paid_at = ? WHERE id = ?').run(
        generateMyDataMark(refreshed.orderNumber),
        now,
        order.id
      );
    }

    syncOrderAndTableStatusInTx(order.id);
    return getOrderById(order.id)!;
  });
}

export function voidOrder(input: {
  orderId: string;
  restoreInventory: boolean;
  reason?: string;
  staffId?: string | null;
  staffName: string;
}): Order {
  return runInTransaction(() => {
    const db = getDb();
    const order = getOrderById(input.orderId);
    if (!order) throw new Error('Order not found');
    if (order.status === 'voided') return order;

    const now = new Date().toISOString();
    db.prepare("UPDATE orders SET status = 'voided', updated_at = ? WHERE id = ?").run(now, order.id);
    db.prepare("UPDATE station_tickets SET status = 'voided' WHERE order_id = ?").run(order.id);

    if (order.tableId) {
      db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ? AND active_order_id = ?").run(
        order.tableId,
        order.id
      );
    }

    if (input.restoreInventory) {
      const restoreMap = new Map<string, number>();
      for (const item of order.items) {
        for (const d of item.ingredientDeductions) {
          restoreMap.set(d.ingredientId, roundQuantity((restoreMap.get(d.ingredientId) ?? 0) + d.quantity));
        }
      }
      for (const [ingredientId, qty] of restoreMap.entries()) {
        if (qty <= 0) continue;
        adjustIngredientStockInTx({
          ingredientId,
          delta: qty,
          reason: 'void_restore',
          referenceId: order.id,
          note: `Ακύρωση παραγγελίας #${order.orderNumber}${input.reason ? `: ${input.reason}` : ''}`,
          staffId: input.staffId ?? null,
          staffName: input.staffName,
        });
      }
    }

    return getOrderById(order.id)!;
  });
}

export function setTableCheckRequested(tableId: string): FloorTable[] {
  const db = getDb();
  db.prepare("UPDATE floor_tables SET status = 'check_requested' WHERE id = ? AND active_order_id IS NOT NULL").run(
    tableId
  );
  return listTables();
}

/**
 * Update quantity or notes of an item on an active sitting table order,
 * atomically adjusting inventory (deducting extra or restoring reduced stock).
 */
export function updateActiveOrderItem(input: {
  orderId: string;
  itemId: string;
  quantity?: number;
  notes?: string;
  staffId?: string | null;
  staffName: string;
}): Order {
  return runInTransaction(() => {
    const db = getDb();
    const order = getOrderById(input.orderId);
    if (!order) throw new Error('Order not found');
    if (order.status === 'voided' || order.paymentStatus === 'paid') {
      throw new Error('Cannot modify a paid or voided order');
    }

    const item = order.items.find((i) => i.id === input.itemId);
    if (!item) throw new Error('Order item not found');

    const prevQty = item.quantity;
    const nextQty = input.quantity !== undefined ? Math.max(0, Math.floor(input.quantity)) : prevQty;

    // Remove item completely if quantity becomes 0
    if (nextQty === 0) {
      return removeOrderItemInTx(order, item, input.staffId ?? null, input.staffName);
    }

    const qtyDelta = nextQty - prevQty;
    const nextDeductions: IngredientUsage[] = [];

    if (qtyDelta !== 0 && item.ingredientDeductions.length > 0) {
      const ingredients = listIngredients();
      const stockMap = buildStockMap(ingredients);

      // Compute per-unit deductions from stored total deductions
      for (const d of item.ingredientDeductions) {
        const perUnit = d.quantity / Math.max(1, prevQty);
        const deltaIng = roundQuantity(perUnit * qtyDelta);
        if (qtyDelta > 0 && (stockMap[d.ingredientId] ?? 0) + 1e-9 < deltaIng) {
          throw new Error('Insufficient inventory to increase item quantity');
        }
        nextDeductions.push({ ingredientId: d.ingredientId, quantity: roundQuantity(perUnit * nextQty) });
      }

      for (const d of item.ingredientDeductions) {
        const perUnit = d.quantity / Math.max(1, prevQty);
        const deltaIng = roundQuantity(perUnit * qtyDelta);
        if (deltaIng !== 0) {
          adjustIngredientStockInTx({
            ingredientId: d.ingredientId,
            delta: -deltaIng,
            reason: deltaIng > 0 ? 'order_deduction' : 'void_restore',
            referenceId: order.id,
            note: `Ενημέρωση #${order.orderNumber}: ${item.nameEl} (${prevQty}→${nextQty})`,
            staffId: input.staffId ?? null,
            staffName: input.staffName,
          });
        }
      }
    } else {
      nextDeductions.push(...item.ingredientDeductions);
    }

    const nextTotalPrice = roundCurrency(item.unitPrice * nextQty);
    const nextTotalCost = roundCurrency(item.unitCost * nextQty);
    const { netAmount, vatAmount } = splitGrossAmount(nextTotalPrice, item.vatRate);

    db.prepare(`
      UPDATE order_items SET
        quantity = ?, total_price = ?, total_cost = ?, net_amount = ?, vat_amount = ?,
        notes = ?, ingredient_deductions_json = ?
      WHERE id = ?
    `).run(
      nextQty,
      nextTotalPrice,
      nextTotalCost,
      netAmount,
      vatAmount,
      input.notes !== undefined ? input.notes.trim() : item.notes,
      JSON.stringify(nextDeductions),
      item.id
    );

    recalculateOrderTotalsInTx(order.id);
    syncOrderAndTableStatusInTx(order.id);
    return getOrderById(order.id)!;
  });
}

function removeOrderItemInTx(
  order: Order,
  item: OrderItem,
  staffId: string | null,
  staffName: string
): Order {
  const db = getDb();
  // Restore deducted ingredients for removed item
  for (const d of item.ingredientDeductions) {
    if (d.quantity > 0) {
      adjustIngredientStockInTx({
        ingredientId: d.ingredientId,
        delta: d.quantity,
        reason: 'void_restore',
        referenceId: order.id,
        note: `Αφαίρεση είδους από #${order.orderNumber}: ${item.nameEl}`,
        staffId,
        staffName,
      });
    }
  }

  db.prepare('DELETE FROM order_items WHERE id = ?').run(item.id);

  // If ticket now has 0 items, remove the empty ticket
  if (item.ticketId) {
    const remainingOnTicket = db
      .prepare('SELECT COUNT(*) as c FROM order_items WHERE ticket_id = ?')
      .get(item.ticketId) as { c: number };
    if (remainingOnTicket.c === 0) {
      db.prepare('DELETE FROM station_tickets WHERE id = ?').run(item.ticketId);
    }
  }

  // If entire order now has 0 items, void order and free table
  const remainingOnOrder = db
    .prepare('SELECT COUNT(*) as c FROM order_items WHERE order_id = ?')
    .get(order.id) as { c: number };
  if (remainingOnOrder.c === 0) {
    db.prepare("UPDATE orders SET status = 'voided', updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      order.id
    );
    if (order.tableId) {
      db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ?").run(
        order.tableId
      );
    }
  }

  recalculateOrderTotalsInTx(order.id);
  syncOrderAndTableStatusInTx(order.id);
  return getOrderById(order.id)!;
}

/**
 * Transfer a sitting table's active order to another available table.
 */
export function transferOrderTable(orderId: string, targetTableId: string): Order {
  return runInTransaction(() => {
    const db = getDb();
    const order = getOrderById(orderId);
    if (!order) throw new Error('Order not found');
    const target = db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(targetTableId) as
      | Record<string, unknown>
      | undefined;
    if (!target) throw new Error('Target table not found');
    if (target.active_order_id && String(target.active_order_id) !== orderId) {
      throw new Error('Target table is already occupied');
    }

    const oldTableId = order.tableId;
    const newLabel = String(target.name_el);

    if (oldTableId) {
      db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ?").run(oldTableId);
    }
    db.prepare('UPDATE orders SET table_id = ?, table_label = ?, updated_at = ? WHERE id = ?').run(
      targetTableId,
      newLabel,
      new Date().toISOString(),
      orderId
    );
    db.prepare('UPDATE station_tickets SET table_id = ?, table_label = ? WHERE order_id = ?').run(
      targetTableId,
      newLabel,
      orderId
    );

    syncOrderAndTableStatusInTx(orderId);
    return getOrderById(orderId)!;
  });
}

/**
 * Reassign a single active order (and its station tickets) to another server.
 */
export function reassignOrderServer(orderId: string, targetServerId: string): Order {
  return runInTransaction(() => {
    const db = getDb();
    const staffRow = db.prepare('SELECT id, name FROM staff WHERE id = ?').get(targetServerId) as
      | { id: string; name: string }
      | undefined;
    if (!staffRow) throw new Error('Target server not found');

    const order = getOrderById(orderId);
    if (!order) throw new Error('Order not found');

    const now = new Date().toISOString();
    db.prepare('UPDATE orders SET server_id = ?, server_name = ?, updated_at = ? WHERE id = ?').run(
      staffRow.id,
      staffRow.name,
      now,
      orderId
    );
    db.prepare('UPDATE station_tickets SET server_id = ?, server_name = ? WHERE order_id = ?').run(
      staffRow.id,
      staffRow.name,
      orderId
    );
    return getOrderById(orderId)!;
  });
}

/**
 * Bulk handover: move ALL open/unpaid orders from one server to another server before shift close.
 */
export function reassignAllServerOrders(fromServerId: string, toServerId: string): Order[] {
  return runInTransaction(() => {
    const db = getDb();
    if (fromServerId === toServerId) throw new Error('Select a different server for handover');
    const staffRow = db.prepare('SELECT id, name FROM staff WHERE id = ?').get(toServerId) as
      | { id: string; name: string }
      | undefined;
    if (!staffRow) throw new Error('Target server not found');

    const openOrders = toPlainArray<{ id: string }>(
      db
        .prepare(
          "SELECT id FROM orders WHERE server_id = ? AND status != 'voided' AND payment_status != 'paid'"
        )
        .all(fromServerId)
    );
    const now = new Date().toISOString();
    const updated: Order[] = [];
    for (const row of openOrders) {
      db.prepare('UPDATE orders SET server_id = ?, server_name = ?, updated_at = ? WHERE id = ?').run(
        staffRow.id,
        staffRow.name,
        now,
        row.id
      );
      db.prepare('UPDATE station_tickets SET server_id = ?, server_name = ? WHERE order_id = ?').run(
        staffRow.id,
        staffRow.name,
        row.id
      );
      const o = getOrderById(row.id);
      if (o) updated.push(o);
    }
    return updated;
  });
}
