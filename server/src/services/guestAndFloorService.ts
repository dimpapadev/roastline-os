import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  buildStockMap,
  computeItemRequirements,
  roundCurrency,
} from '@roastline/shared';
import type {
  FloorTable,
  GuestServiceRequest,
  Order,
  OrderChannel,
  PaymentMethod,
  PickupBoardState,
  SelectedModifierInput,
  StationTicket,
  TableReservation,
} from '@roastline/shared';
import {
  createOrAppendOrder,
  getOrderById,
  listTables,
  recalculateOrderTotalsInTx,
  recordOrderPayment,
  syncOrderAndTableStatusInTx,
} from './orderService.js';
import { getStoreSettings } from './adminService.js';
import { listCategories, listMenuItems, listModifierGroups } from './menuService.js';
import { listIngredients } from './inventoryService.js';
import { listComboRules } from './greekMarketService.js';

// =============================================================================
// 1. TABLE MERGE, MOVE ITEMS & COURSE HOLD/FIRE
// =============================================================================

export function mergeTableOrders(sourceTableId: string, targetTableId: string): {
  targetOrder: Order;
  tables: FloorTable[];
} {
  if (sourceTableId === targetTableId) throw new Error('Select two different tables to merge');
  return runInTransaction(() => {
    const db = getDb();
    const srcTbl = db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(sourceTableId) as
      | Record<string, unknown>
      | undefined;
    const dstTbl = db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(targetTableId) as
      | Record<string, unknown>
      | undefined;
    if (!srcTbl || !dstTbl) throw new Error('Table not found');
    if (!srcTbl.active_order_id) throw new Error('Source table has no active order');

    const srcOrderId = String(srcTbl.active_order_id);
    const dstOrderId = dstTbl.active_order_id ? String(dstTbl.active_order_id) : null;
    const now = new Date().toISOString();

    if (!dstOrderId) {
      // Target is empty: simply move order to target table
      db.prepare('UPDATE orders SET table_id = ?, table_label = ?, updated_at = ? WHERE id = ?').run(
        targetTableId,
        String(dstTbl.name_el),
        now,
        srcOrderId
      );
      db.prepare('UPDATE station_tickets SET table_id = ?, table_label = ? WHERE order_id = ?').run(
        targetTableId,
        String(dstTbl.name_el),
        srcOrderId
      );
      db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ?").run(sourceTableId);
      syncOrderAndTableStatusInTx(srcOrderId);
      return { targetOrder: getOrderById(srcOrderId)!, tables: listTables() };
    }

    // Both tables have active orders → merge items, tickets & payments into target order!
    db.prepare('UPDATE order_items SET order_id = ? WHERE order_id = ?').run(dstOrderId, srcOrderId);
    db.prepare('UPDATE station_tickets SET order_id = ?, table_id = ?, table_label = ? WHERE order_id = ?').run(
      dstOrderId,
      targetTableId,
      String(dstTbl.name_el),
      srcOrderId
    );
    db.prepare('UPDATE payments SET order_id = ? WHERE order_id = ?').run(dstOrderId, srcOrderId);
    db.prepare("UPDATE orders SET status = 'voided', notes = notes || ' [Merged]', updated_at = ? WHERE id = ?").run(
      now,
      srcOrderId
    );
    db.prepare("UPDATE floor_tables SET status = 'available', active_order_id = NULL WHERE id = ?").run(sourceTableId);

    recalculateOrderTotalsInTx(dstOrderId);
    syncOrderAndTableStatusInTx(dstOrderId);
    return { targetOrder: getOrderById(dstOrderId)!, tables: listTables() };
  });
}

export function setTicketCourseHold(ticketId: string, hold: boolean): StationTicket {
  const db = getDb();
  const row = db.prepare('SELECT * FROM station_tickets WHERE id = ?').get(ticketId) as
    | Record<string, unknown>
    | undefined;
  if (!row) throw new Error('Ticket not found');
  db.prepare('UPDATE station_tickets SET course_hold = ?, course_label = ? WHERE id = ?').run(
    hold ? 1 : 0,
    hold ? 'Hold (Course 2)' : 'Fired!',
    ticketId
  );
  const order = getOrderById(String(row.order_id))!;
  return order.tickets.find((t) => t.id === ticketId)!;
}

export function saveFloorLayoutBatch(
  updates: { id: string; posX: number; posY: number; width?: number; height?: number; shape?: 'round' | 'rect'; zone?: string }[]
): FloorTable[] {
  return runInTransaction(() => {
    const db = getDb();
    const stmt = db.prepare(`
      UPDATE floor_tables
      SET pos_x = ?, pos_y = ?, width = COALESCE(?, width), height = COALESCE(?, height),
          shape = COALESCE(?, shape), zone = COALESCE(?, zone)
      WHERE id = ?
    `);
    for (const u of updates) {
      stmt.run(
        Math.round(u.posX),
        Math.round(u.posY),
        u.width ?? null,
        u.height ?? null,
        u.shape ?? null,
        u.zone ?? null,
        u.id
      );
    }
    return listTables();
  });
}

// =============================================================================
// 2. TABLE RESERVATIONS & WALK-IN WAITLIST
// =============================================================================

export function listReservations(): TableReservation[] {
  const rows = toPlainArray<Record<string, unknown>>(
    getDb().prepare('SELECT * FROM reservations ORDER BY reserved_at ASC LIMIT 100').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    guestName: String(r.guest_name),
    guestPhone: String(r.guest_phone ?? ''),
    partySize: Number(r.party_size) || 2,
    tableId: r.table_id ? String(r.table_id) : null,
    tableLabel: String(r.table_label ?? ''),
    reservedAt: String(r.reserved_at),
    durationMinutes: Number(r.duration_minutes) || 90,
    status: r.status as TableReservation['status'],
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function createReservation(input: {
  guestName: string;
  guestPhone?: string;
  partySize: number;
  tableId?: string | null;
  reservedAt: string;
  durationMinutes?: number;
  status?: TableReservation['status'];
  notes?: string;
}): TableReservation {
  const db = getDb();
  let tableLabel = '';
  if (input.tableId) {
    const tbl = db.prepare('SELECT name_el FROM floor_tables WHERE id = ?').get(input.tableId) as
      | { name_el: string }
      | undefined;
    tableLabel = tbl?.name_el ?? '';
  }
  const id = `res-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO reservations (id, guest_name, guest_phone, party_size, table_id, table_label, reserved_at, duration_minutes, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.guestName.trim(),
    (input.guestPhone ?? '').trim(),
    Math.max(1, Number(input.partySize) || 2),
    input.tableId ?? null,
    tableLabel,
    input.reservedAt,
    Number(input.durationMinutes) || 90,
    input.status ?? 'confirmed',
    (input.notes ?? '').trim(),
    now
  );
  return listReservations().find((r) => r.id === id)!;
}

export function updateReservationStatus(id: string, status: TableReservation['status'], tableId?: string | null): TableReservation {
  const db = getDb();
  if (tableId !== undefined) {
    const tbl = tableId
      ? (db.prepare('SELECT name_el FROM floor_tables WHERE id = ?').get(tableId) as { name_el: string } | undefined)
      : undefined;
    db.prepare('UPDATE reservations SET status = ?, table_id = ?, table_label = ? WHERE id = ?').run(
      status,
      tableId,
      tbl?.name_el ?? '',
      id
    );
  } else {
    db.prepare('UPDATE reservations SET status = ? WHERE id = ?').run(status, id);
  }
  const found = listReservations().find((r) => r.id === id);
  if (!found) throw new Error('Reservation not found');
  return found;
}

export function deleteReservation(id: string): void {
  getDb().prepare('DELETE FROM reservations WHERE id = ?').run(id);
}

// =============================================================================
// 3. GUEST QR TABLE ORDERING, CALL WAITER & PAY-AT-TABLE
// =============================================================================

export function findTableByToken(token: string): FloorTable | null {
  const tables = listTables();
  return tables.find((t) => t.qrToken === token || t.id === token || t.code.toLowerCase() === token.toLowerCase()) ?? null;
}

export function getPublicTableExperience(token: string) {
  const table = findTableByToken(token);
  if (!table) throw new Error('Table QR not found');
  const settings = getStoreSettings();
  const categories = listCategories().filter((c) => c.active);
  const modifierGroups = listModifierGroups();
  const ingredients = listIngredients();
  const ingLookup = buildIngredientLookup(ingredients);
  const grpLookup = buildModifierGroupLookup(modifierGroups);
  const stockMap = buildStockMap(ingredients);

  const menuItems = listMenuItems()
    .filter((m) => m.active)
    .map((m) => {
      const check = computeItemRequirements(m, [], 1, 'dine_in', grpLookup, ingLookup, stockMap);
      return {
        ...m,
        inStock: check.canFulfill,
      };
    });

  const activeOrder = table.activeOrderId ? getOrderById(table.activeOrderId) : null;
  const activeCombos = listComboRules().filter((c) => c.active);

  return {
    store: {
      storeName: settings.storeName,
      storeSubtitle: settings.storeSubtitle,
      phone: settings.phone,
      irisMerchantId: settings.irisMerchantId,
    },
    table,
    categories,
    modifierGroups,
    menuItems,
    activeOrder,
    activeCombos,
  };
}

export function createGuestQrOrder(input: {
  token: string;
  guestName?: string;
  notes?: string;
  items: { menuItemId: string; quantity: number; selections: SelectedModifierInput[]; notes?: string }[];
}): Order {
  const table = findTableByToken(input.token);
  if (!table) throw new Error('Invalid table QR');
  return createOrAppendOrder({
    existingOrderId: table.activeOrderId,
    orderType: 'dine_in',
    tableId: table.id,
    serverId: null,
    serverName: 'QR Guest Order',
    customerName: input.guestName?.trim() || `Guest @ ${table.nameEl}`,
    notes: input.notes ? `[QR] ${input.notes}` : '[QR Self-Order]',
    channel: 'qr_table',
    items: input.items,
  });
}

export function createGuestServiceRequest(input: {
  token: string;
  type: GuestServiceRequest['type'];
  note?: string;
}): GuestServiceRequest {
  const table = findTableByToken(input.token);
  if (!table) throw new Error('Invalid table QR');
  const id = `gsr-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(`
      INSERT INTO guest_service_requests (id, table_id, table_label, type, note, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'open', ?)
    `)
    .run(id, table.id, table.nameEl, input.type, (input.note ?? '').trim(), now);
  if (input.type === 'bill' && table.activeOrderId) {
    getDb().prepare("UPDATE floor_tables SET status = 'check_requested' WHERE id = ?").run(table.id);
  }
  return listGuestServiceRequests(false).find((r) => r.id === id)!;
}

export function listGuestServiceRequests(includeAck = false): GuestServiceRequest[] {
  const rows = includeAck
    ? toPlainArray<Record<string, unknown>>(
        getDb().prepare('SELECT * FROM guest_service_requests ORDER BY created_at DESC LIMIT 50').all()
      )
    : toPlainArray<Record<string, unknown>>(
        getDb().prepare("SELECT * FROM guest_service_requests WHERE status = 'open' ORDER BY created_at DESC LIMIT 30").all()
      );
  return rows.map((r) => ({
    id: String(r.id),
    tableId: String(r.table_id),
    tableLabel: String(r.table_label),
    type: r.type as GuestServiceRequest['type'],
    note: String(r.note ?? ''),
    status: r.status as GuestServiceRequest['status'],
    createdAt: String(r.created_at),
  }));
}

export function acknowledgeGuestServiceRequest(id: string): GuestServiceRequest {
  getDb().prepare("UPDATE guest_service_requests SET status = 'acknowledged' WHERE id = ?").run(id);
  const row = getDb().prepare('SELECT * FROM guest_service_requests WHERE id = ?').get(id);
  if (!row) throw new Error('Request not found');
  const r = toPlain<Record<string, unknown>>(row);
  return {
    id: String(r.id),
    tableId: String(r.table_id),
    tableLabel: String(r.table_label),
    type: r.type as GuestServiceRequest['type'],
    note: String(r.note ?? ''),
    status: r.status as GuestServiceRequest['status'],
    createdAt: String(r.created_at),
  };
}

export function settleGuestQrPayment(input: {
  token: string;
  method: PaymentMethod;
  amount: number;
  tipAmount?: number;
  paidItemIds?: string[];
  splitLabel?: string;
}): Order {
  const table = findTableByToken(input.token);
  if (!table || !table.activeOrderId) throw new Error('No active order on this table');
  return recordOrderPayment({
    orderId: table.activeOrderId,
    method: input.method,
    amount: roundCurrency(input.amount),
    tipAmount: roundCurrency(input.tipAmount ?? 0),
    paidItemIds: input.paidItemIds ?? [],
    splitLabel: input.splitLabel ?? 'QR Pay-at-Table',
    staffName: 'Guest QR Pay',
  });
}

// =============================================================================
// 4. PUBLIC LIVE TAKEAWAY & DELIVERY PICKUP DISPLAY BOARD
// =============================================================================

export function getPickupBoardState(): PickupBoardState {
  const db = getDb();
  const settings = getStoreSettings();
  const now = Date.now();

  const ordRows = toPlainArray<Record<string, unknown>>(
    db
      .prepare(`
        SELECT o.id, o.order_number, o.table_label, o.channel, o.status, o.created_at, o.updated_at,
               (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as items_count
        FROM orders o
        WHERE o.order_type = 'takeaway'
          AND o.status IN ('open', 'in_progress', 'ready')
        ORDER BY o.created_at DESC
        LIMIT 30
      `)
      .all()
  );

  const preparing: PickupBoardState['preparing'] = [];
  const ready: PickupBoardState['ready'] = [];

  for (const r of ordRows) {
    const status = String(r.status);
    const createdMs = new Date(String(r.created_at)).getTime();
    const base = {
      orderId: String(r.id),
      orderNumber: Number(r.order_number),
      tableLabel: String(r.table_label),
      channel: (r.channel as OrderChannel) ?? 'takeaway',
      itemsCount: Number(r.items_count) || 1,
    };
    if (status === 'ready') {
      ready.push({ ...base, readyAt: String(r.updated_at) });
    } else {
      preparing.push({ ...base, elapsedMinutes: Math.max(0, Math.round((now - createdMs) / 60000)) });
    }
  }

  return {
    storeName: settings.storeName,
    storeSubtitle: settings.storeSubtitle,
    preparing,
    ready,
    updatedAt: new Date().toISOString(),
  };
}
