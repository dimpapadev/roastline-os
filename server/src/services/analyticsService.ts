import { getDb, toPlainArray } from '../db/connection.js';
import { roundCurrency } from '@roastline/shared';
import type { DailyAnalytics, PaymentMethod } from '@roastline/shared';
import { listIngredients } from './inventoryService.js';

export function getDailyAnalytics(): DailyAnalytics {
  const db = getDb();
  const todayStr = new Date().toISOString().slice(0, 10);

  const orders = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM orders ORDER BY created_at ASC').all()
  );
  const items = toPlainArray<Record<string, unknown>>(
    db
      .prepare(
        `SELECT oi.*, o.status as order_status FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'voided'`
      )
      .all()
  );
  const payments = toPlainArray<Record<string, unknown>>(
    db
      .prepare(
        `SELECT p.* FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.status != 'voided'`
      )
      .all()
  );
  const tickets = toPlainArray<Record<string, unknown>>(
    db.prepare("SELECT * FROM station_tickets WHERE status != 'voided'").all()
  );
  const departments = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM departments ORDER BY sort_order ASC').all()
  );

  let totalRevenue = 0;
  let netRevenue = 0;
  let vat13Total = 0;
  let vat24Total = 0;
  let totalVat = 0;
  let totalTips = 0;
  let totalCogs = 0;
  let totalOrders = 0;
  let paidOrders = 0;
  let openOrders = 0;
  let voidedOrders = 0;
  let dineInOrders = 0;
  let takeawayOrders = 0;

  const hourlyMap = new Map<string, { revenue: number; orders: number }>();
  const serverMap = new Map<string, { serverId: string; serverName: string; ordersCount: number; totalSales: number; totalTips: number }>();

  for (const o of orders) {
    const status = String(o.status);
    if (status === 'voided') {
      voidedOrders++;
      continue;
    }
    totalOrders++;
    if (String(o.payment_status) === 'paid') paidOrders++;
    else openOrders++;

    if (String(o.order_type) === 'dine_in') dineInOrders++;
    else takeawayOrders++;

    const grand = Number(o.grand_total) || 0;
    const tip = Number(o.tip_total) || 0;
    totalRevenue = roundCurrency(totalRevenue + grand);
    netRevenue = roundCurrency(netRevenue + (Number(o.net_total) || 0));
    vat13Total = roundCurrency(vat13Total + (Number(o.vat_13_amount) || 0));
    vat24Total = roundCurrency(vat24Total + (Number(o.vat_24_amount) || 0));
    totalVat = roundCurrency(totalVat + (Number(o.vat_total) || 0));
    totalTips = roundCurrency(totalTips + tip);
    totalCogs = roundCurrency(totalCogs + (Number(o.total_cost) || 0));

    const d = new Date(String(o.created_at));
    const hourKey = `${String(d.getHours()).padStart(2, '0')}:00`;
    const h = hourlyMap.get(hourKey) ?? { revenue: 0, orders: 0 };
    h.revenue = roundCurrency(h.revenue + grand);
    h.orders += 1;
    hourlyMap.set(hourKey, h);

    const sId = String(o.server_id || 'unassigned');
    const sName = String(o.server_name || '—');
    const s = serverMap.get(sId) ?? {
      serverId: sId,
      serverName: sName,
      ordersCount: 0,
      totalSales: 0,
      totalTips: 0,
    };
    s.ordersCount += 1;
    s.totalSales = roundCurrency(s.totalSales + grand);
    s.totalTips = roundCurrency(s.totalTips + tip);
    serverMap.set(sId, s);
  }

  const grossProfit = roundCurrency(netRevenue - totalCogs);
  const grossMarginPct = netRevenue > 0 ? roundCurrency((grossProfit / netRevenue) * 100) : 0;
  const averageTicketValue = totalOrders > 0 ? roundCurrency(totalRevenue / totalOrders) : 0;

  // Payment breakdown
  const payMap = new Map<PaymentMethod, { method: PaymentMethod; amount: number; count: number; tips: number }>();
  const allMethods: PaymentMethod[] = ['cash', 'eft_pos', 'iris', 'apple_google_pay'];
  for (const m of allMethods) {
    payMap.set(m, { method: m, amount: 0, count: 0, tips: 0 });
  }
  for (const p of payments) {
    const m = p.method as PaymentMethod;
    const entry = payMap.get(m) ?? { method: m, amount: 0, count: 0, tips: 0 };
    entry.amount = roundCurrency(entry.amount + (Number(p.amount) || 0));
    entry.tips = roundCurrency(entry.tips + (Number(p.tip_amount) || 0));
    entry.count += 1;
    payMap.set(m, entry);
  }

  // Top products
  const prodMap = new Map<string, { menuItemId: string; nameEl: string; nameEn: string; quantity: number; revenue: number; profit: number }>();
  for (const it of items) {
    const id = String(it.menu_item_id);
    const entry = prodMap.get(id) ?? {
      menuItemId: id,
      nameEl: String(it.name_el),
      nameEn: String(it.name_en),
      quantity: 0,
      revenue: 0,
      profit: 0,
    };
    entry.quantity += Number(it.quantity) || 0;
    entry.revenue = roundCurrency(entry.revenue + (Number(it.total_price) || 0));
    entry.profit = roundCurrency(entry.profit + ((Number(it.net_amount) || 0) - (Number(it.total_cost) || 0)));
    prodMap.set(id, entry);
  }

  // Department SLA stats
  const deptStats = departments.map((d) => {
    const did = String(d.id);
    const deptTickets = tickets.filter((t) => String(t.department_id) === did);
    const active = deptTickets.filter((t) => ['queued', 'preparing', 'ready'].includes(String(t.status))).length;
    const completed = deptTickets.filter((t) => t.ready_at != null);
    let avgSec = 0;
    if (completed.length > 0) {
      const totalSec = completed.reduce((acc, t) => {
        const start = new Date(String(t.created_at)).getTime();
        const end = new Date(String(t.ready_at)).getTime();
        return acc + Math.max(10, Math.round((end - start) / 1000));
      }, 0);
      avgSec = Math.round(totalSec / completed.length);
    }
    return {
      departmentId: did,
      nameEl: String(d.name_el),
      nameEn: String(d.name_en),
      color: String(d.color),
      activeTickets: active,
      completedTickets: completed.length,
      avgPrepSeconds: avgSec,
    };
  });

  // Wastage cost
  const wastageRows = toPlainArray<Record<string, unknown>>(
    db
      .prepare(
        `SELECT m.delta, i.cost_per_unit FROM inventory_movements m JOIN ingredients i ON i.id = m.ingredient_id WHERE m.reason = 'wastage'`
      )
      .all()
  );
  const wastageCostToday = roundCurrency(
    wastageRows.reduce((acc, r) => acc + Math.abs(Number(r.delta) || 0) * (Number(r.cost_per_unit) || 0), 0)
  );

  const ingredients = listIngredients();
  const outOfStockCount = ingredients.filter((i) => i.currentStock <= 0).length;
  const lowStockCount = ingredients.filter((i) => i.currentStock > 0 && i.currentStock <= i.minThreshold).length;

  const hourlySeries = [...hourlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([hour, data]) => ({ hour, revenue: data.revenue, orders: data.orders }));

  return {
    date: todayStr,
    totalRevenue,
    netRevenue,
    vat13Total,
    vat24Total,
    totalVat,
    totalTips,
    totalCogs,
    grossProfit,
    grossMarginPct,
    totalOrders,
    paidOrders,
    openOrders,
    voidedOrders,
    averageTicketValue,
    dineInOrders,
    takeawayOrders,
    paymentBreakdown: [...payMap.values()],
    hourlySeries,
    topProducts: [...prodMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    departmentStats: deptStats,
    serverStats: [...serverMap.values()].sort((a, b) => b.totalSales - a.totalSales),
    wastageCostToday,
    lowStockCount,
    outOfStockCount,
  };
}
