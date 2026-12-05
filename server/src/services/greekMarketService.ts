import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import { roundCurrency } from '@roastline/shared';
import type {
  B2BCustomer,
  ComboRule,
  DeliveryChannelConfig,
  DeliveryPlatform,
  IntegrationMode,
  LoyaltyMember,
  Order,
  ShiftScheduleEntry,
  StaffRole,
  TipPoolDistribution,
} from '@roastline/shared';
import { createOrAppendOrder } from './orderService.js';
import { listMenuItems } from './menuService.js';
import { listIngredients } from './inventoryService.js';
import { listShifts } from './shiftService.js';

// =============================================================================
// 1. GREEK ΑΦΜ VALIDATOR (MOD-11) & B2B GSIS LOOKUP + DIRECTORY
// =============================================================================

export function validateGreekAfm(raw: string): boolean {
  const afm = raw.replace(/\D/g, '');
  if (!/^\d{9}$/.test(afm) || afm === '000000000') return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    sum += Number(afm[i]) * (1 << (8 - i));
  }
  const check = (sum % 11) % 10;
  return check === Number(afm[8]);
}

const DEMO_GSIS_REGISTRY: Record<
  string,
  { companyName: string; doy: string; address: string; professionKad: string; email: string }
> = {
  '094014201': {
    companyName: 'ΑΘΗΝΑΪΚΕΣ ΕΚΔΟΣΕΙΣ & ΤΕΧΝΟΛΟΓΙΑ Α.Ε.',
    doy: 'ΦΑΕ ΑΘΗΝΩΝ',
    address: 'Βασιλίσσης Σοφίας 48, 10676 Αθήνα',
    professionKad: '62010000 — Δραστηριότητες προγραμματισμού Η/Υ',
    email: 'accounting@athenstech.gr',
  },
  '094019245': {
    companyName: 'ΚΟΛΩΝΑΚΙ CONSULTING I.K.E.',
    doy: 'Δ.Ο.Υ. Δ΄ ΑΘΗΝΩΝ',
    address: 'Σκουφά 24, 10673 Κολωνάκι',
    professionKad: '70220000 — Δραστηριότητες παροχής επιχειρηματικών συμβουλών',
    email: 'invoices@kolonakiconsult.gr',
  },
  '800552110': {
    companyName: 'AEGEAN DIGITAL LABS E.E.',
    doy: 'Δ.Ο.Υ. ΨΥΧΙΚΟΥ',
    address: 'Κηφισίας 118, 11526 Αθήνα',
    professionKad: '73110000 — Διαφημιστικά γραφεία',
    email: 'finance@aegeandigital.gr',
  },
  '090000045': {
    companyName: 'ΕΛΛΗΝΙΚΟΣ ΟΜΙΛΟΣ ΑΡΧΙΤΕΚΤΟΝΙΚΗΣ Α.Ε.',
    doy: 'ΦΑΕ ΑΘΗΝΩΝ',
    address: 'Πανεπιστημίου 16, 10672 Αθήνα',
    professionKad: '71110000 — Δραστηριότητες αρχιτεκτόνων',
    email: 'billing@hellenicarch.gr',
  },
};

export function listB2BCustomers(): B2BCustomer[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM b2b_customers ORDER BY company_name ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    afm: String(r.afm),
    companyName: String(r.company_name),
    doy: String(r.doy ?? ''),
    address: String(r.address ?? ''),
    professionKad: String(r.profession_kad ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function saveB2BCustomer(input: Partial<B2BCustomer> & { afm: string; companyName: string }): B2BCustomer {
  const db = getDb();
  const afm = input.afm.replace(/\D/g, '');
  if (!/^\d{9}$/.test(afm)) {
    throw new Error('Το ΑΦΜ πρέπει να αποτελείται από 9 ψηφία (ΑΦΜ must be 9 digits)');
  }
  const existing = db.prepare('SELECT id FROM b2b_customers WHERE afm = ?').get(afm) as { id: string } | undefined;
  const now = new Date().toISOString();
  if (existing) {
    db.prepare(`
      UPDATE b2b_customers SET company_name = ?, doy = ?, address = ?, profession_kad = ?, email = ?, phone = ?
      WHERE id = ?
    `).run(
      input.companyName.trim(),
      (input.doy ?? '').trim(),
      (input.address ?? '').trim(),
      (input.professionKad ?? '').trim(),
      (input.email ?? '').trim(),
      (input.phone ?? '').trim(),
      existing.id
    );
    return listB2BCustomers().find((c) => c.id === existing.id)!;
  }
  const id = `b2b-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO b2b_customers (id, afm, company_name, doy, address, profession_kad, email, phone, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    afm,
    input.companyName.trim(),
    (input.doy ?? '').trim(),
    (input.address ?? '').trim(),
    (input.professionKad ?? '').trim(),
    (input.email ?? '').trim(),
    (input.phone ?? '').trim(),
    now
  );
  return listB2BCustomers().find((c) => c.id === id)!;
}

export function deleteB2BCustomer(id: string): void {
  getDb().prepare('DELETE FROM b2b_customers WHERE id = ?').run(id);
}

export function lookupGreekAfm(rawAfm: string): {
  afm: string;
  validChecksum: boolean;
  source: 'directory' | 'gsis_demo' | 'generated';
  companyName: string;
  doy: string;
  address: string;
  professionKad: string;
  email: string;
} {
  const afm = rawAfm.replace(/\D/g, '');
  if (!/^\d{9}$/.test(afm)) {
    throw new Error('Εισάγετε έγκυρο 9-ψήφιο ΑΦΜ');
  }
  const validChecksum = validateGreekAfm(afm);

  const saved = getDb().prepare('SELECT * FROM b2b_customers WHERE afm = ?').get(afm) as
    | Record<string, unknown>
    | undefined;
  if (saved) {
    return {
      afm,
      validChecksum,
      source: 'directory',
      companyName: String(saved.company_name),
      doy: String(saved.doy ?? ''),
      address: String(saved.address ?? ''),
      professionKad: String(saved.profession_kad ?? ''),
      email: String(saved.email ?? ''),
    };
  }

  const demo = DEMO_GSIS_REGISTRY[afm];
  if (demo) {
    return { afm, validChecksum, source: 'gsis_demo', ...demo };
  }

  return {
    afm,
    validChecksum,
    source: 'generated',
    companyName: validChecksum ? `ΕΠΙΧΕΙΡΗΣΗ ${afm.slice(-4)} Ι.Κ.Ε.` : '',
    doy: validChecksum ? 'Δ.Ο.Υ. Α΄ ΑΘΗΝΩΝ' : '',
    address: validChecksum ? 'Αθήνα, Αττική' : '',
    professionKad: validChecksum ? '70220000 — Υπηρεσίες Επιχειρήσεων' : '',
    email: '',
  };
}

// =============================================================================
// 2. DELIVERY AGGREGATOR HUB (efood, Wolt, Box, Direct Web)
// =============================================================================

function ensureDefaultDeliveryChannels(): void {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM delivery_channels').get() as { c: number }).c;
  if (count > 0) return;
  const now = new Date().toISOString();
  const defaults: [DeliveryPlatform, string, number, number][] = [
    ['efood', 'efood Greece', 1, 24],
    ['wolt', 'Wolt Greece', 1, 26],
    ['box', 'BOX (Cosmote)', 1, 18],
    ['direct_web', 'Direct Click & Collect (0% Comm.)', 1, 0],
  ];
  const ins = db.prepare(`
    INSERT OR IGNORE INTO delivery_channels
      (platform, name, enabled, mode, commission_pct, auto_accept, store_external_id, updated_at)
    VALUES (?, ?, ?, 'demo', ?, 1, ?, ?)
  `);
  for (const [platform, name, enabled, comm] of defaults) {
    ins.run(platform, name, enabled, comm, `ROASTLINE-${platform.toUpperCase()}`, now);
  }
}

export function listDeliveryChannels(): DeliveryChannelConfig[] {
  ensureDefaultDeliveryChannels();
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM delivery_channels ORDER BY commission_pct DESC').all()
  );

  const today = new Date().toISOString().slice(0, 10);
  const ordStats = toPlainArray<Record<string, unknown>>(
    db
      .prepare(
        `SELECT channel, COUNT(*) as cnt, SUM(grand_total) as gross, SUM(commission_amount) as comm
         FROM orders
         WHERE status != 'voided' AND created_at LIKE ?
         GROUP BY channel`
      )
      .all(`${today}%`)
  );
  const statsMap = new Map<string, { cnt: number; gross: number; comm: number }>();
  for (const s of ordStats) {
    statsMap.set(String(s.channel), {
      cnt: Number(s.cnt) || 0,
      gross: roundCurrency(Number(s.gross) || 0),
      comm: roundCurrency(Number(s.comm) || 0),
    });
  }

  return rows.map((r) => {
    const platform = String(r.platform) as DeliveryPlatform;
    const st = statsMap.get(platform) ?? { cnt: 0, gross: 0, comm: 0 };
    const commPct = Number(r.commission_pct) || 0;
    const commToday = st.comm > 0 ? st.comm : roundCurrency((st.gross * commPct) / 100);
    return {
      platform,
      name: String(r.name),
      enabled: Boolean(r.enabled),
      mode: (r.mode as IntegrationMode) ?? 'demo',
      commissionPct: commPct,
      autoAccept: Boolean(r.auto_accept),
      storeExternalId: String(r.store_external_id ?? ''),
      webhookUrl: `/api/webhooks/delivery/${platform}`,
      ordersToday: st.cnt,
      grossToday: st.gross,
      commissionToday: commToday,
      netToday: roundCurrency(Math.max(0, st.gross - commToday)),
    };
  });
}

export function updateDeliveryChannel(
  platform: DeliveryPlatform,
  patch: Partial<{ enabled: boolean; mode: IntegrationMode; commissionPct: number; autoAccept: boolean; storeExternalId: string }>
): DeliveryChannelConfig {
  ensureDefaultDeliveryChannels();
  const db = getDb();
  const current = listDeliveryChannels().find((c) => c.platform === platform);
  if (!current) throw new Error('Delivery platform not found');
  db.prepare(`
    UPDATE delivery_channels
    SET enabled = ?, mode = ?, commission_pct = ?, auto_accept = ?, store_external_id = ?, updated_at = ?
    WHERE platform = ?
  `).run(
    (patch.enabled ?? current.enabled) ? 1 : 0,
    patch.mode ?? current.mode,
    patch.commissionPct ?? current.commissionPct,
    (patch.autoAccept ?? current.autoAccept) ? 1 : 0,
    patch.storeExternalId ?? current.storeExternalId,
    new Date().toISOString(),
    platform
  );
  return listDeliveryChannels().find((c) => c.platform === platform)!;
}

export function ingestDeliveryOrder(input: {
  platform: DeliveryPlatform;
  customerName?: string;
  externalOrderCode?: string;
  notes?: string;
  items?: { menuItemId: string; quantity: number }[];
}): Order {
  ensureDefaultDeliveryChannels();
  const channel = listDeliveryChannels().find((c) => c.platform === input.platform);
  if (!channel || !channel.enabled) {
    throw new Error(`Το κανάλι ${input.platform} είναι απενεργοποιημένο`);
  }

  let selectedItems = input.items ?? [];
  if (selectedItems.length === 0) {
    // Pick 2 popular active menu items automatically for quick simulation
    const menu = listMenuItems().filter((m) => m.active);
    if (menu.length === 0) throw new Error('No active menu items available for delivery simulation');
    const coffee = menu.find((m) => m.departmentId === 'dept-barista') ?? menu[0];
    const food = menu.find((m) => m.departmentId !== 'dept-barista') ?? menu[Math.min(1, menu.length - 1)];
    selectedItems = [
      { menuItemId: coffee.id, quantity: 2 },
      ...(food && food.id !== coffee.id ? [{ menuItemId: food.id, quantity: 1 }] : []),
    ];
  }

  const labelPrefix =
    input.platform === 'efood'
      ? 'efood'
      : input.platform === 'wolt'
      ? 'Wolt'
      : input.platform === 'box'
      ? 'BOX'
      : 'Web';
  const extCode = input.externalOrderCode || `${labelPrefix.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const customer = input.customerName?.trim() || `${labelPrefix} #${extCode}`;

  const order = createOrAppendOrder({
    orderType: 'takeaway',
    tableId: null,
    serverId: null,
    serverName: `${channel.name}`,
    customerName: customer,
    notes: input.notes || `Delivery via ${channel.name} (${extCode}) — Auto-accepted`,
    channel: input.platform,
    commissionRate: channel.commissionPct,
    items: selectedItems.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity, selections: [] })),
  });

  // Update table_label to clearly show platform badge in KDS & Pickup board
  getDb()
    .prepare('UPDATE orders SET table_label = ? WHERE id = ?')
    .run(`${labelPrefix} • ${customer.replace(`${labelPrefix} `, '')}`, order.id);
  getDb()
    .prepare('UPDATE station_tickets SET table_label = ? WHERE order_id = ?')
    .run(`${labelPrefix} • ${customer.replace(`${labelPrefix} `, '')}`, order.id);

  return order;
}

export function getAuto86SyncStatus(): {
  outOfStockIngredients: { id: string; nameEl: string; nameEn: string }[];
  autoDisabledMenuItems: { id: string; nameEl: string; nameEn: string; missingEl: string[] }[];
} {
  const ings = listIngredients();
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const oosIngs = ings
    .filter((i) => i.currentStock <= 0.001)
    .map((i) => ({ id: i.id, nameEl: i.nameEl, nameEn: i.nameEn }));

  const menu = listMenuItems().filter((m) => m.active);
  const disabled: { id: string; nameEl: string; nameEn: string; missingEl: string[] }[] = [];
  for (const m of menu) {
    const missing = m.recipe
      .filter((r) => (ingMap.get(r.ingredientId)?.currentStock ?? 0) < r.quantity)
      .map((r) => ingMap.get(r.ingredientId)?.nameEl ?? r.ingredientId);
    if (missing.length > 0) {
      disabled.push({ id: m.id, nameEl: m.nameEl, nameEn: m.nameEn, missingEl: missing });
    }
  }
  return { outOfStockIngredients: oosIngs, autoDisabledMenuItems: disabled };
}

// =============================================================================
// 3. LOYALTY & STAMP CARD + TIME-BASED COMBOS / HAPPY HOUR
// =============================================================================

function ensureDefaultCombosAndLoyalty(): void {
  const db = getDb();
  const comboCnt = (db.prepare('SELECT COUNT(*) as c FROM combo_rules').get() as { c: number }).c;
  if (comboCnt === 0) {
    db.prepare(`
      INSERT INTO combo_rules (id, name_el, name_en, description_el, description_en, active, start_hour, end_hour, days_of_week_json, discount_type, discount_value, min_items, category_ids_json)
      VALUES
        ('combo-morning', 'Πρωινό Combo Καφές + Κρουασάν', 'Morning Coffee + Pastry Combo', 'Έκπτωση 1,00€ σε 2+ είδη από 07:00 έως 11:30', '€1.00 off on 2+ items from 07:00 to 11:30', 1, 7, 11, '[1,2,3,4,5]', 'fixed_eur', 1.0, 2, '[]'),
        ('combo-happy', 'Afternoon Happy Hour -15%', 'Afternoon Happy Hour -15%', '15% έκπτωση σε ροφήματα & brunch 16:00–19:00', '15% off drinks & brunch 16:00–19:00', 1, 16, 19, '[0,1,2,3,4,5,6]', 'percent', 15, 1, '[]')
    `).run();
  }
}

export function listLoyaltyMembers(query?: string): LoyaltyMember[] {
  const db = getDb();
  const rows = query?.trim()
    ? toPlainArray<Record<string, unknown>>(
        db
          .prepare('SELECT * FROM loyalty_members WHERE phone LIKE ? OR name LIKE ? ORDER BY total_spent DESC LIMIT 50')
          .all(`%${query.trim()}%`, `%${query.trim()}%`)
      )
    : toPlainArray<Record<string, unknown>>(
        db.prepare('SELECT * FROM loyalty_members ORDER BY total_spent DESC LIMIT 100').all()
      );
  return rows.map(mapLoyaltyRow);
}

function mapLoyaltyRow(r: Record<string, unknown>): LoyaltyMember {
  return {
    id: String(r.id),
    phone: String(r.phone),
    name: String(r.name),
    email: String(r.email ?? ''),
    stamps: Number(r.stamps) || 0,
    stampsPerReward: Number(r.stamps_per_reward) || 7,
    points: Number(r.points) || 0,
    freeCoffeesAvailable: Number(r.free_coffees_available) || 0,
    totalSpent: roundCurrency(Number(r.total_spent) || 0),
    visitsCount: Number(r.visits_count) || 0,
    tier: (r.tier as LoyaltyMember['tier']) ?? 'bronze',
    createdAt: String(r.created_at),
    lastVisitAt: r.last_visit_at ? String(r.last_visit_at) : null,
  };
}

export function upsertLoyaltyMember(input: { phone: string; name: string; email?: string }): LoyaltyMember {
  const db = getDb();
  const phone = input.phone.replace(/\s+/g, '').trim();
  if (!phone) throw new Error('Phone number is required');
  const existing = db.prepare('SELECT * FROM loyalty_members WHERE phone = ?').get(phone) as
    | Record<string, unknown>
    | undefined;
  if (existing) {
    db.prepare('UPDATE loyalty_members SET name = ?, email = ? WHERE id = ?').run(
      input.name.trim() || String(existing.name),
      (input.email ?? String(existing.email ?? '')).trim(),
      String(existing.id)
    );
    return mapLoyaltyRow(toPlain(db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(String(existing.id))));
  }
  const id = `loy-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO loyalty_members (id, phone, name, email, stamps, stamps_per_reward, points, free_coffees_available, total_spent, visits_count, tier, created_at, last_visit_at)
    VALUES (?, ?, ?, ?, 0, 7, 0, 0, 0, 0, 'bronze', ?, NULL)
  `).run(id, phone, input.name.trim() || 'Πελάτης Roastline', (input.email ?? '').trim(), now);
  return mapLoyaltyRow(toPlain(db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(id)));
}

export function awardLoyaltyForOrder(memberId: string, amountEur: number, stampsEarned = 1): LoyaltyMember {
  const db = getDb();
  const row = db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(memberId) as
    | Record<string, unknown>
    | undefined;
  if (!row) throw new Error('Loyalty member not found');
  const perReward = Number(row.stamps_per_reward) || 7;
  const totalStamps = (Number(row.stamps) || 0) + Math.max(1, stampsEarned);
  const newRewards = Math.floor(totalStamps / perReward);
  const nextStamps = totalStamps % perReward;
  const nextFree = (Number(row.free_coffees_available) || 0) + newRewards;
  const nextPoints = (Number(row.points) || 0) + Math.round(amountEur * 10);
  const nextSpent = roundCurrency((Number(row.total_spent) || 0) + amountEur);
  const nextVisits = (Number(row.visits_count) || 0) + 1;
  const tier: LoyaltyMember['tier'] =
    nextSpent >= 300 ? 'vip' : nextSpent >= 150 ? 'gold' : nextSpent >= 50 ? 'silver' : 'bronze';

  db.prepare(`
    UPDATE loyalty_members
    SET stamps = ?, free_coffees_available = ?, points = ?, total_spent = ?, visits_count = ?, tier = ?, last_visit_at = ?
    WHERE id = ?
  `).run(nextStamps, nextFree, nextPoints, nextSpent, nextVisits, tier, new Date().toISOString(), memberId);
  return mapLoyaltyRow(toPlain(db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(memberId)));
}

export function redeemLoyaltyFreeCoffee(memberId: string): LoyaltyMember {
  const db = getDb();
  const row = db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(memberId) as
    | Record<string, unknown>
    | undefined;
  if (!row) throw new Error('Loyalty member not found');
  const avail = Number(row.free_coffees_available) || 0;
  if (avail <= 0) throw new Error('Δεν υπάρχουν διαθέσιμοι δωρεάν καφέδες');
  db.prepare('UPDATE loyalty_members SET free_coffees_available = ?, last_visit_at = ? WHERE id = ?').run(
    avail - 1,
    new Date().toISOString(),
    memberId
  );
  return mapLoyaltyRow(toPlain(db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(memberId)));
}

export function listComboRules(): ComboRule[] {
  ensureDefaultCombosAndLoyalty();
  const rows = toPlainArray<Record<string, unknown>>(
    getDb().prepare('SELECT * FROM combo_rules ORDER BY start_hour ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    descriptionEl: String(r.description_el ?? ''),
    descriptionEn: String(r.description_en ?? ''),
    active: Boolean(r.active),
    startHour: Number(r.start_hour) || 0,
    endHour: Number(r.end_hour) || 23,
    daysOfWeek: JSON.parse(String(r.days_of_week_json || '[0,1,2,3,4,5,6]')) as number[],
    discountType: (r.discount_type as ComboRule['discountType']) ?? 'percent',
    discountValue: Number(r.discount_value) || 0,
    minItems: Number(r.min_items) || 1,
    categoryIds: JSON.parse(String(r.category_ids_json || '[]')) as string[],
  }));
}

export function saveComboRule(input: Partial<ComboRule>): ComboRule {
  ensureDefaultCombosAndLoyalty();
  const db = getDb();
  const id = input.id || `combo-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT OR REPLACE INTO combo_rules
      (id, name_el, name_en, description_el, description_en, active, start_hour, end_hour, days_of_week_json, discount_type, discount_value, min_items, category_ids_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.nameEl?.trim() || 'Νέα Προσφορά',
    input.nameEn?.trim() || input.nameEl?.trim() || 'New Promo',
    input.descriptionEl?.trim() || '',
    input.descriptionEn?.trim() || '',
    input.active === false ? 0 : 1,
    Number(input.startHour ?? 7),
    Number(input.endHour ?? 12),
    JSON.stringify(input.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]),
    input.discountType ?? 'percent',
    Number(input.discountValue ?? 10),
    Number(input.minItems ?? 1),
    JSON.stringify(input.categoryIds ?? [])
  );
  return listComboRules().find((c) => c.id === id)!;
}

export function deleteComboRule(id: string): void {
  getDb().prepare('DELETE FROM combo_rules WHERE id = ?').run(id);
}

// =============================================================================
// 4. ERGANI II WEEKLY ROTA & AUTOMATED TIP POOL ENGINE
// =============================================================================

export function listShiftSchedules(fromDate?: string): ShiftScheduleEntry[] {
  const db = getDb();
  const rows = fromDate
    ? toPlainArray<Record<string, unknown>>(
        db.prepare('SELECT * FROM shift_schedules WHERE work_date >= ? ORDER BY work_date ASC, start_time ASC').all(fromDate)
      )
    : toPlainArray<Record<string, unknown>>(
        db.prepare('SELECT * FROM shift_schedules ORDER BY work_date ASC, start_time ASC LIMIT 200').all()
      );
  return rows.map((r) => ({
    id: String(r.id),
    staffId: String(r.staff_id),
    staffName: String(r.staff_name),
    role: r.role as StaffRole,
    departmentId: r.department_id ? String(r.department_id) : null,
    workDate: String(r.work_date),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    plannedHours: Number(r.planned_hours) || 8,
    plannedCostEur: roundCurrency(Number(r.planned_cost_eur) || 0),
    erganiStatus: (r.ergani_status as ShiftScheduleEntry['erganiStatus']) ?? 'pending',
    erganiProtocol: r.ergani_protocol ? String(r.ergani_protocol) : null,
    notes: String(r.notes ?? ''),
  }));
}

function calcShiftHours(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 100) / 100;
}

export function createShiftSchedule(input: {
  staffId: string;
  workDate: string;
  startTime: string;
  endTime: string;
  notes?: string;
  declareErgani?: boolean;
}): ShiftScheduleEntry {
  const db = getDb();
  const staff = db.prepare('SELECT * FROM staff WHERE id = ?').get(input.staffId) as Record<string, unknown> | undefined;
  if (!staff) throw new Error('Staff member not found');
  const hours = calcShiftHours(input.startTime, input.endTime);
  const hourly = Number(staff.hourly_rate) || 7.5;
  const cost = roundCurrency(hours * hourly);
  const id = `rot-${crypto.randomUUID().slice(0, 8)}`;
  const erganiStatus = input.declareErgani ? 'declared' : 'pending';
  const protocol = input.declareErgani ? `ERG2-${Date.now().toString().slice(-8)}` : null;

  db.prepare(`
    INSERT INTO shift_schedules
      (id, staff_id, staff_name, role, department_id, work_date, start_time, end_time, planned_hours, planned_cost_eur, ergani_status, ergani_protocol, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(staff.id),
    String(staff.name),
    String(staff.role),
    staff.department_id ? String(staff.department_id) : null,
    input.workDate,
    input.startTime,
    input.endTime,
    hours,
    cost,
    erganiStatus,
    protocol,
    (input.notes ?? '').trim()
  );
  return listShiftSchedules().find((s) => s.id === id)!;
}

export function declareScheduleToErgani(id: string): ShiftScheduleEntry {
  const protocol = `ERG2-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(10000 + Math.random() * 89999)}`;
  getDb()
    .prepare("UPDATE shift_schedules SET ergani_status = 'declared', ergani_protocol = ? WHERE id = ?")
    .run(protocol, id);
  const found = listShiftSchedules().find((s) => s.id === id);
  if (!found) throw new Error('Schedule entry not found');
  return found;
}

export function deleteShiftSchedule(id: string): void {
  getDb().prepare('DELETE FROM shift_schedules WHERE id = ?').run(id);
}

export function previewTipPool(method: 'hours' | 'equal' | 'role_weighted', customTotalTips?: number): {
  totalTips: number;
  method: 'hours' | 'equal' | 'role_weighted';
  entries: TipPoolDistribution['entries'];
} {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const tipsRow = db
    .prepare("SELECT COALESCE(SUM(tip_amount), 0) as t FROM payments WHERE created_at LIKE ?")
    .get(`${today}%`) as { t: number };
  const totalTips = roundCurrency(customTotalTips !== undefined ? customTotalTips : Number(tipsRow?.t) || 0);

  const shifts = listShifts();
  const byStaff = new Map<string, { staffId: string; staffName: string; role: StaffRole; hours: number }>();
  for (const s of shifts) {
    if (s.role === 'manager') continue; // Managers excluded from tip pool by Greek hospitality standard
    const hours = Math.max(0.5, Math.round((s.workedMinutes / 60) * 100) / 100);
    const cur = byStaff.get(s.staffId);
    if (cur) {
      cur.hours = Math.round((cur.hours + hours) * 100) / 100;
    } else {
      byStaff.set(s.staffId, { staffId: s.staffId, staffName: s.staffName, role: s.role, hours });
    }
  }

  // If no shifts logged yet today, fall back to active non-manager staff so preview still works
  if (byStaff.size === 0) {
    const staffRows = toPlainArray<Record<string, unknown>>(
      db.prepare("SELECT * FROM staff WHERE active = 1 AND role != 'manager'").all()
    );
    for (const st of staffRows) {
      byStaff.set(String(st.id), {
        staffId: String(st.id),
        staffName: String(st.name),
        role: st.role as StaffRole,
        hours: 8,
      });
    }
  }

  const ROLE_WEIGHT: Record<StaffRole, number> = {
    server: 1.0,
    barista: 0.9,
    kitchen: 0.75,
    manager: 0,
  };

  const members = Array.from(byStaff.values());
  const rawWeights = members.map((m) => {
    const w =
      method === 'equal'
        ? 1
        : method === 'hours'
        ? m.hours
        : m.hours * (ROLE_WEIGHT[m.role] ?? 0.8);
    return { ...m, weight: Math.round(w * 100) / 100 };
  });
  const totalWeight = rawWeights.reduce((a, b) => a + b.weight, 0) || 1;

  const entries = rawWeights.map((m) => {
    const sharePct = Math.round((m.weight / totalWeight) * 1000) / 10;
    return {
      staffId: m.staffId,
      staffName: m.staffName,
      role: m.role,
      hoursWorked: m.hours,
      weight: m.weight,
      sharePct,
      amountEur: roundCurrency((totalTips * m.weight) / totalWeight),
    };
  });

  return { totalTips, method, entries };
}

export function listTipPoolDistributions(): TipPoolDistribution[] {
  const rows = toPlainArray<Record<string, unknown>>(
    getDb().prepare('SELECT * FROM tip_pool_distributions ORDER BY created_at DESC LIMIT 30').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    businessDate: String(r.business_date),
    totalTips: roundCurrency(Number(r.total_tips) || 0),
    method: r.method as TipPoolDistribution['method'],
    entries: JSON.parse(String(r.entries_json || '[]')) as TipPoolDistribution['entries'],
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));
}

export function saveTipPoolDistribution(input: {
  method: 'hours' | 'equal' | 'role_weighted';
  totalTips?: number;
  createdBy: string;
}): TipPoolDistribution {
  const preview = previewTipPool(input.method, input.totalTips);
  const id = `tip-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const businessDate = now.slice(0, 10);
  runInTransaction(() => {
    getDb()
      .prepare(`
        INSERT INTO tip_pool_distributions (id, business_date, total_tips, method, entries_json, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, businessDate, preview.totalTips, preview.method, JSON.stringify(preview.entries), input.createdBy, now);
  });
  return listTipPoolDistributions().find((t) => t.id === id)!;
}
