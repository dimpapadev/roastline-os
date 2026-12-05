import crypto from 'node:crypto';
import { getDb, runInTransaction } from './connection.js';
import { initSchema } from './schema.js';
import {
  generateEftPosAuthCode,
  generateIrisReference,
  generateMyDataMark,
  getGreekVatRate,
  roundCurrency,
  splitGrossAmount,
} from '@roastline/shared';

function isoHoursAgo(hours: number, minutesOffset = 0): string {
  const d = new Date(Date.now() - hours * 3600_000 - minutesOffset * 60_000);
  return d.toISOString();
}

export function seedIfEmpty(): boolean {
  initSchema();
  const db = getDb();
  const existing = db.prepare('SELECT COUNT(*) as c FROM staff').get() as { c: number };
  if (existing.c > 0) {
    seedVendorsIfEmpty();
    return false;
  }
  seedAll();
  return true;
}

/**
 * Initializes a clean production-ready store with zero demo orders, zero demo inventory,
 * and a single Manager account (PIN 9999) so the store can be configured from scratch in the UI.
 */
export function seedEmptyProductionStore(): void {
  initSchema();
  const db = getDb();
  runInTransaction(() => {
    db.prepare(`
      INSERT OR REPLACE INTO store_settings
        (id, store_name, store_subtitle, afm, doy, address, phone, eft_pos_provider, iris_merchant_id)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Το Κατάστημά Μας',
      'Coffee & Hospitality OS',
      '000000000',
      'Δ.Ο.Υ.',
      'Διεύθυνση Καταστήματος',
      '210 000 0000',
      'Viva.com EFT-POS',
      ''
    );

    db.prepare(
      'INSERT INTO departments (id, code, name_el, name_en, color, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    ).run('dept-barista', 'BARISTA', 'Μπαρ / Καφέ', 'Barista Bar', '#d97706', 'Coffee', 1);

    db.prepare(
      'INSERT INTO departments (id, code, name_el, name_en, color, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    ).run('dept-kitchen', 'KITCHEN', 'Κουζίνα', 'Kitchen', '#dc2626', 'Flame', 2);

    db.prepare(
      'INSERT INTO staff (id, name, role, department_id, pin, active, avatar_color, hourly_rate) VALUES (?, ?, ?, NULL, ?, 1, ?, ?)'
    ).run('staff-manager-1', 'Υπεύθυνος Καταστήματος', 'manager', '9999', '#0f766e', 10.0);
  });
}

export function seedVendorsIfEmpty(): void {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM vendors').get() as { c: number }).c;
  if (count > 0) return;

  const now = new Date().toISOString();
  const presets: Record<
    string,
    { contact: string; phone: string; email: string; afm: string; cat: string; lead: number; terms: string; minOrd: number; notes: string }
  > = {
    'Taf Coffee Roasters': { contact: 'Γιάννης Ταλούμης', phone: '210 621 8173', email: 'orders@cafetaf.gr', afm: '094123456', cat: 'coffee', lead: 1, terms: '30 ημέρες', minOrd: 120, notes: 'Παράδοση Δευτέρα-Πέμπτη πρωί' },
    'Όλυμπος': { contact: 'Μαρία Σαράντη', phone: '210 800 4100', email: 'b2b@olympos.gr', afm: '094223344', cat: 'dairy', lead: 1, terms: '15 ημέρες', minOrd: 80, notes: 'Καθημερινή παράδοση ψυγείου 06:30' },
    'Oatly Hellas': { contact: 'Αλέξης Μάρκου', phone: '210 994 2210', email: 'horeca@oatly.gr', afm: '800456123', cat: 'dairy', lead: 2, terms: '30 ημέρες', minOrd: 100, notes: 'Κιβώτια 6x1L Barista Edition' },
    'Alpro GR': { contact: 'Κατερίνα Βλάχου', phone: '210 612 9080', email: 'orders@alpro-gr.com', afm: '800789456', cat: 'dairy', lead: 2, terms: '30 ημέρες', minOrd: 90, notes: 'Ελάχιστη παραγγελία 2 κιβώτια' },
    'Monin GR': { contact: 'Πέτρος Καλογερόπουλος', phone: '210 345 6789', email: 'sales@monin-hellas.gr', afm: '099112233', cat: 'syrups', lead: 2, terms: '30 ημέρες', minOrd: 100, notes: 'Σιρόπια 700ml & αντλίες' },
    'Αρτοποιείο Κολωνακίου': { contact: 'Σπύρος Δαμιανός', phone: '210 362 1190', email: 'bakery@kolonakibake.gr', afm: '112233445', cat: 'bakery', lead: 1, terms: 'Εβδομαδιαία', minOrd: 40, notes: 'Φρέσκο ψήσιμο 06:00 καθημερινά' },
    'Οπωροπωλείο Κολωνακίου': { contact: 'Χρήστος Μάνος', phone: '210 361 9920', email: 'fresh@kolonakifruit.gr', afm: '123456789', cat: 'beverages', lead: 1, terms: 'Μετρητά / IRIS', minOrd: 30, notes: 'Πορτοκάλια Άργους & Αβοκάντο Χανίων' },
    'Sweet Atelier': { contact: 'Άννα Δεληγιάννη', phone: '210 723 4450', email: 'orders@sweetatelier.gr', afm: '801554433', cat: 'bakery', lead: 1, terms: '15 ημέρες', minOrd: 60, notes: 'Χειροποίητα γλυκά ημέρας' },
    'Φούρνος Τάκης': { contact: 'Τάκης Παπαδόπουλος', phone: '210 923 0052', email: 'wholesale@takisbakery.gr', afm: '099887711', cat: 'kitchen', lead: 1, terms: 'Εβδομαδιαία', minOrd: 35, notes: 'Προζυμένιο & Brioche φέτες' },
    'EcoPack Greece': { contact: 'Νίκος Σταυρίδης', phone: '210 554 3320', email: 'sales@ecopack.gr', afm: '800998877', cat: 'packaging', lead: 3, terms: '30 ημέρες', minOrd: 150, notes: 'Οικολογικά ποτήρια & τυπωμένες σακούλες' },
  };

  runInTransaction(() => {
    const ingSuppliers = db
      .prepare("SELECT DISTINCT supplier, category FROM ingredients WHERE supplier != ''")
      .all() as { supplier: string; category: string }[];

    const ins = db.prepare(`
      INSERT OR IGNORE INTO vendors
        (id, name, contact_name, phone, email, afm, category, lead_time_days, payment_terms, min_order_eur, notes, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const nameToId = new Map<string, string>();
    for (const row of ingSuppliers) {
      const supName = String(row.supplier).trim();
      if (!supName || nameToId.has(supName)) continue;
      const vid = `vnd-${crypto.randomUUID().slice(0, 8)}`;
      const p = presets[supName];
      ins.run(
        vid,
        supName,
        p?.contact ?? 'Τμήμα Παραγγελιών',
        p?.phone ?? '210 000 0000',
        p?.email ?? `orders@${supName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'vendor'}.gr`,
        p?.afm ?? '',
        p?.cat ?? row.category ?? 'general',
        p?.lead ?? 1,
        p?.terms ?? '30 ημέρες',
        p?.minOrd ?? 50,
        p?.notes ?? '',
        now
      );
      nameToId.set(supName, vid);
    }

    const link = db.prepare('UPDATE ingredients SET vendor_id = ? WHERE supplier = ? AND vendor_id IS NULL');
    for (const [name, vid] of nameToId.entries()) {
      link.run(vid, name);
    }
  });
}

export function seedAll(): void {
  initSchema();
  const db = getDb();
  const now = new Date().toISOString();

  runInTransaction(() => {
    // 1. Store Settings (Greek Fiscal Config)
    db.prepare(`
      INSERT OR REPLACE INTO store_settings
        (id, store_name, store_subtitle, afm, doy, address, phone, eft_pos_provider, iris_merchant_id)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Roastline Καφέ & Μπιστρό',
      'Specialty Coffee & All-Day Bistro',
      '801234567',
      "Δ' Αθηνών",
      'Σκουφά 42, Κολωνάκι, 10673 Αθήνα',
      '210 361 4820',
      'Viva.com EFT-POS',
      'GR-IRIS-801234567'
    );

    // 2. Departments / Stations
    const departments = [
      ['dept-barista', 'BARISTA', 'Μπαρ / Καφέ', 'Barista Bar', '#d97706', 'Coffee', 1],
      ['dept-kitchen', 'KITCHEN', 'Ζεστή Κουζίνα', 'Hot Kitchen', '#dc2626', 'Flame', 2],
      ['dept-bakery', 'BAKERY', 'Αρτοποιείο & Κρύα', 'Bakery & Cold Prep', '#059669', 'Croissant', 3],
    ];
    const insertDept = db.prepare(
      'INSERT INTO departments (id, code, name_el, name_en, color, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    );
    for (const d of departments) insertDept.run(...d);

    // 3. Staff (with hourly rates in EUR & dedicated department roles)
    const staff = [
      ['staff-server-1', 'Νίκος Παπαδόπουλος', 'server', null, '1111', '#2563eb', 7.2],
      ['staff-server-2', 'Ελένη Κωνσταντίνου', 'server', null, '1122', '#7c3aed', 7.2],
      ['staff-barista-1', 'Κώστας Γεωργίου', 'barista', 'dept-barista', '2222', '#d97706', 8.0],
      ['staff-kitchen-1', 'Δημήτρης Αλεξίου', 'kitchen', 'dept-kitchen', '3333', '#dc2626', 8.5],
      ['staff-bakery-1', 'Σοφία Μαρίνη', 'kitchen', 'dept-bakery', '4444', '#059669', 7.5],
      ['staff-manager-1', 'Μαρία Νικολάου', 'manager', null, '9999', '#0f766e', 11.5],
    ];
    const insertStaff = db.prepare(
      'INSERT INTO staff (id, name, role, department_id, pin, active, avatar_color, hourly_rate) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
    );
    for (const s of staff) insertStaff.run(...s);

    // Seed active & completed staff shifts for today so Shift Management is immediately realistic
    const insertShift = db.prepare(`
      INSERT INTO staff_shifts
        (id, staff_id, staff_name, role, department_id, hourly_rate, clock_in, clock_out, break_started_at, break_minutes, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `);
    insertShift.run('shift-seed-1', 'staff-barista-1', 'Κώστας Γεωργίου', 'barista', 'dept-barista', 8.0, isoHoursAgo(5.5), null, 15, 'active', 'Πρωινή βάρδια Μπαρ');
    insertShift.run('shift-seed-2', 'staff-server-1', 'Νίκος Παπαδόπουλος', 'server', null, 7.2, isoHoursAgo(5.0), null, 15, 'active', 'Πρωινή βάρδια Σάλα');
    insertShift.run('shift-seed-3', 'staff-kitchen-1', 'Δημήτρης Αλεξίου', 'kitchen', 'dept-kitchen', 8.5, isoHoursAgo(4.5), null, 0, 'active', 'Βάρδια Brunch & Κουζίνα');
    insertShift.run('shift-seed-4', 'staff-bakery-1', 'Σοφία Μαρίνη', 'kitchen', 'dept-bakery', 7.5, isoHoursAgo(6.0), isoHoursAgo(1.0), 15, 'completed', 'Πρωινό ψήσιμο & προετοιμασία');
    insertShift.run('shift-seed-5', 'staff-manager-1', 'Μαρία Νικολάου', 'manager', null, 11.5, isoHoursAgo(5.5), null, 0, 'active', 'Διεύθυνση καταστήματος');

    // 4. Floor Tables
    const tables = [
      ['tbl-t1', 'Τ1', 'Τραπέζι 1', 'Table 1', 'MAIN_HALL', 2, 40, 40, 110, 90, 'round'],
      ['tbl-t2', 'Τ2', 'Τραπέζι 2', 'Table 2', 'MAIN_HALL', 4, 190, 40, 140, 95, 'rect'],
      ['tbl-t3', 'Τ3', 'Τραπέζι 3', 'Table 3', 'MAIN_HALL', 4, 370, 40, 140, 95, 'rect'],
      ['tbl-t4', 'Τ4', 'Τραπέζι 4', 'Table 4', 'MAIN_HALL', 2, 40, 175, 110, 90, 'round'],
      ['tbl-t5', 'Τ5', 'Τραπέζι 5', 'Table 5', 'MAIN_HALL', 6, 190, 175, 170, 100, 'rect'],
      ['tbl-t6', 'Τ6', 'Τραπέζι 6', 'Table 6', 'MAIN_HALL', 4, 400, 175, 140, 95, 'rect'],
      ['tbl-p1', 'Π1', 'Πεζόδρομος 1', 'Patio 1', 'PATIO', 2, 40, 40, 110, 90, 'round'],
      ['tbl-p2', 'Π2', 'Πεζόδρομος 2', 'Patio 2', 'PATIO', 4, 190, 40, 140, 95, 'rect'],
      ['tbl-p3', 'Π3', 'Πεζόδρομος 3', 'Patio 3', 'PATIO', 4, 370, 40, 140, 95, 'rect'],
      ['tbl-p4', 'Π4', 'Πεζόδρομος 4', 'Patio 4', 'PATIO', 2, 190, 175, 110, 90, 'round'],
      ['tbl-b1', 'Μ1', 'Μπαρ 1', 'Bar 1', 'BAR', 2, 40, 40, 130, 80, 'rect'],
      ['tbl-b2', 'Μ2', 'Μπαρ 2', 'Bar 2', 'BAR', 2, 210, 40, 130, 80, 'rect'],
    ];
    const insertTable = db.prepare(`
      INSERT INTO floor_tables
        (id, code, name_el, name_en, zone, seats, pos_x, pos_y, width, height, shape, status, active_order_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', NULL)
    `);
    for (const t of tables) insertTable.run(...t);

    // 5. Raw Ingredients (38 items)
    // [id, sku, name_el, name_en, category, unit, stock, min, par, cost_per_unit, supplier]
    const ingredients: [string, string, string, string, string, string, number, number, number, number, string][] = [
      // Coffee
      ['ing-espresso-beans', 'COF-001', 'Κόκκοι Espresso Specialty', 'Specialty Espresso Beans', 'coffee', 'g', 2800, 500, 4000, 0.028, 'Taf Coffee Roasters'],
      ['ing-decaf-beans', 'COF-002', 'Κόκκοι Espresso Decaf', 'Decaf Espresso Beans', 'coffee', 'g', 650, 200, 1000, 0.032, 'Taf Coffee Roasters'],
      ['ing-greek-coffee', 'COF-003', 'Ελληνικός Καφές Παπαγάλος', 'Traditional Greek Coffee', 'coffee', 'g', 950, 200, 1500, 0.018, 'Λουμίδης Α.Ε.'],
      ['ing-instant-coffee', 'COF-004', 'Στιγμιαίος Καφές (Φραπέ)', 'Instant Coffee (Frappe)', 'coffee', 'g', 500, 120, 800, 0.025, 'Nestlé Hellas'],
      ['ing-matcha', 'COF-005', 'Σκόνη Matcha Ceremonial', 'Ceremonial Matcha Powder', 'coffee', 'g', 180, 50, 300, 0.14, 'Tea Route GR'],
      ['ing-cocoa-mix', 'COF-006', 'Ρόφημα Σοκολάτας Valrhona', 'Valrhona Hot Chocolate Mix', 'coffee', 'g', 950, 250, 1500, 0.022, 'Gourmet Hellas'],

      // Dairy & Alt-Milks
      ['ing-whole-milk', 'DRY-001', 'Πλήρες Φρέσκο Γάλα', 'Whole Fresh Milk', 'dairy', 'ml', 6500, 1500, 10000, 0.0017, 'Όλυμπος'],
      ['ing-skim-milk', 'DRY-002', 'Γάλα Άπαχο 0%', 'Skim Milk 0%', 'dairy', 'ml', 2400, 800, 4000, 0.0018, 'Όλυμπος'],
      ['ing-oat-milk', 'DRY-003', 'Γάλα Βρώμης Barista', 'Barista Oat Milk', 'dairy', 'ml', 1800, 600, 4000, 0.0032, 'Oatly Hellas'],
      ['ing-almond-milk', 'DRY-004', 'Γάλα Αμυγδάλου', 'Almond Milk', 'dairy', 'ml', 420, 500, 2500, 0.0034, 'Alpro GR'],
      ['ing-plant-cream', 'DRY-005', 'Φυτική Κρέμα Αφρόγαλα', 'Plant Barista Foam Cream', 'dairy', 'ml', 1400, 400, 2500, 0.0038, 'Barista Pro GR'],
      ['ing-whipped-cream', 'DRY-006', 'Σαντιγί Φρέσκια', 'Whipped Cream', 'dairy', 'g', 550, 150, 1000, 0.008, 'ΦΑΓΕ'],

      // Sweeteners
      ['ing-white-sugar', 'SWT-001', 'Λευκή Ζάχαρη', 'White Sugar', 'sweeteners', 'g', 2500, 500, 4000, 0.0015, 'Ελληνική Ζάχαρη'],
      ['ing-brown-sugar', 'SWT-002', 'Καστανή Ζάχαρη', 'Brown Cane Sugar', 'sweeteners', 'g', 1400, 300, 2500, 0.0028, 'Ελληνική Ζάχαρη'],
      ['ing-stevia', 'SWT-003', 'Στέβια Κρυσταλλική', 'Stevia Sweetener', 'sweeteners', 'g', 280, 80, 500, 0.02, 'Stevia Hellas'],
      ['ing-honey', 'SWT-004', 'Μέλι Θυμαρίσιο Κρήτης', 'Cretan Thyme Honey', 'sweeteners', 'g', 680, 200, 1200, 0.015, 'Αττική Μελισσοκομική'],

      // Syrups & Extras
      ['ing-syrup-vanilla', 'SYR-001', 'Σιρόπι Βανίλια Monin', 'Vanilla Syrup (Monin)', 'syrups', 'ml', 700, 200, 1400, 0.014, 'Monin GR'],
      ['ing-syrup-caramel', 'SYR-002', 'Σιρόπι Καραμέλα Monin', 'Caramel Syrup (Monin)', 'syrups', 'ml', 700, 200, 1400, 0.014, 'Monin GR'],
      ['ing-syrup-hazelnut', 'SYR-003', 'Σιρόπι Φουντούκι Monin', 'Hazelnut Syrup (Monin)', 'syrups', 'ml', 550, 200, 1400, 0.014, 'Monin GR'],
      ['ing-cinnamon', 'SYR-004', 'Κανέλα Κεϋλάνης', 'Ceylon Cinnamon', 'syrups', 'g', 180, 40, 300, 0.025, 'Μπαχαρικά Αθηνών'],
      ['ing-cocoa-dust', 'SYR-005', 'Σκόνη Κακάο Γαρνιτούρα', 'Cocoa Dusting Powder', 'syrups', 'g', 220, 50, 350, 0.018, 'Gourmet Hellas'],
      ['ing-ice', 'SYR-006', 'Πάγος Κρυστάλλινος', 'Crystal Ice Cubes', 'syrups', 'g', 9500, 2000, 15000, 0.0004, 'Ice Express'],

      // Fresh Juices & Beverages
      ['ing-oranges', 'BEV-001', 'Πορτοκάλια Άργους', 'Fresh Argos Oranges', 'beverages', 'pcs', 44, 15, 80, 0.22, 'Οπωροπωλείο Κολωνακίου'],
      ['ing-lemons', 'BEV-002', 'Λεμόνια Φρέσκα', 'Fresh Lemons', 'beverages', 'pcs', 28, 10, 50, 0.18, 'Οπωροπωλείο Κολωνακίου'],
      ['ing-sparkling-water', 'BEV-003', 'Ανθρακούχο Νερό Σουρωτή', 'Souroti Sparkling Water', 'beverages', 'pcs', 36, 12, 60, 0.45, 'Σουρωτή Α.Ε.'],

      // Bakery
      ['ing-croissant', 'BKR-001', 'Κρουασάν Βουτύρου', 'Butter Croissant', 'bakery', 'pcs', 16, 5, 24, 0.85, 'Αρτοποιείο Κολωνακίου'],
      ['ing-tyropita', 'BKR-002', 'Τυρόπιτα Χωριάτικη', 'Traditional Feta Pie', 'bakery', 'pcs', 11, 4, 18, 1.05, 'Αρτοποιείο Κολωνακίου'],
      ['ing-bougatsa', 'BKR-003', 'Μπουγάτσα Κρέμα Θεσσαλονίκης', 'Thessaloniki Cream Bougatsa', 'bakery', 'pcs', 9, 4, 16, 1.15, 'Αρτοποιείο Κολωνακίου'],
      ['ing-cookie', 'BKR-004', 'Soft Cookie Σοκολάτας', 'Chocolate Chunk Cookie', 'bakery', 'pcs', 14, 5, 24, 0.7, 'Sweet Atelier'],
      ['ing-cheesecake', 'BKR-005', 'Cheesecake Φράουλα', 'Strawberry Cheesecake Slice', 'bakery', 'pcs', 3, 4, 12, 1.65, 'Sweet Atelier'],

      // Kitchen
      ['ing-sourdough', 'KTC-001', 'Ψωμί Προζυμένιο (Φέτες)', 'Sourdough Bread Slices', 'kitchen', 'pcs', 28, 8, 40, 0.35, 'Φούρνος Τάκης'],
      ['ing-toast-bread', 'KTC-002', 'Ψωμί Τοστ Brioche (Φέτες)', 'Brioche Toast Slices', 'kitchen', 'pcs', 40, 12, 60, 0.22, 'Φούρνος Τάκης'],
      ['ing-turkey', 'KTC-003', 'Καπνιστή Γαλοπούλα', 'Smoked Turkey Breast', 'kitchen', 'g', 1300, 350, 2000, 0.014, 'Νίκας / Creta Farms'],
      ['ing-gouda', 'KTC-004', 'Τυρί Γκούντα Φέτες', 'Gouda Cheese', 'kitchen', 'g', 1200, 350, 2000, 0.011, 'Δωδώνη'],
      ['ing-avocado', 'KTC-005', 'Αβοκάντο Χανίων', 'Chania Hass Avocado', 'kitchen', 'pcs', 12, 4, 20, 1.1, 'Οπωροπωλείο Κολωνακίου'],
      ['ing-eggs', 'KTC-006', 'Αυγά Ελευθέρας Βοσκής', 'Free-Range Eggs', 'kitchen', 'pcs', 30, 10, 50, 0.32, 'Αυγά Βλαχάκη'],
      ['ing-chicken', 'KTC-007', 'Φιλέτο Κοτόπουλο Ψητό', 'Grilled Chicken Breast', 'kitchen', 'g', 1800, 500, 3000, 0.012, 'Πίνδος'],
      ['ing-bacon', 'KTC-008', 'Μπέικον Καπνιστό', 'Smoked Bacon', 'kitchen', 'g', 800, 250, 1500, 0.013, 'Creta Farms'],
      ['ing-pancake-mix', 'KTC-009', 'Μείγμα Pancakes', 'Buttermilk Pancake Batter', 'kitchen', 'g', 1600, 400, 2500, 0.005, 'Metro Cash & Carry'],
      ['ing-praline', 'KTC-010', 'Πραλίνα Φουντουκιού', 'Hazelnut Praline Spread', 'kitchen', 'g', 950, 250, 1500, 0.009, 'Merenda / ION'],
      ['ing-banana', 'KTC-011', 'Μπανάνα Φρέσκια', 'Fresh Banana', 'kitchen', 'pcs', 14, 5, 24, 0.25, 'Οπωροπωλείο Κολωνακίου'],

      // Takeaway Packaging
      ['ing-cold-cup', 'PKG-001', 'Ποτήρι Κρύο 12oz + Καπάκι', '12oz Cold Cup + Lid', 'packaging', 'pcs', 140, 30, 250, 0.11, 'EcoPack Greece'],
      ['ing-hot-cup', 'PKG-002', 'Ποτήρι Ζεστό 8oz + Καπάκι', '8oz Hot Cup + Lid', 'packaging', 'pcs', 120, 30, 250, 0.1, 'EcoPack Greece'],
      ['ing-straw', 'PKG-003', 'Καλαμάκι Χάρτινο', 'Paper Straw', 'packaging', 'pcs', 200, 50, 400, 0.02, 'EcoPack Greece'],
      ['ing-bag', 'PKG-004', 'Χάρτινη Σακούλα Kraft', 'Kraft Takeaway Bag', 'packaging', 'pcs', 110, 25, 200, 0.08, 'EcoPack Greece'],
    ];

    const insertIng = db.prepare(`
      INSERT INTO ingredients
        (id, sku, name_el, name_en, category, unit, current_stock, min_threshold, par_level, cost_per_unit, supplier, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ing of ingredients) {
      insertIng.run(...ing, now);
    }

    // 6. Menu Categories
    const categories = [
      ['cat-cold-coffee', 'Κρύοι Καφέδες', 'Iced Coffees', 'Snowflake', 1],
      ['cat-hot-coffee', 'Ζεστοί Καφέδες', 'Hot Coffees', 'Coffee', 2],
      ['cat-beverages', 'Ροφήματα & Χυμοί', 'Drinks & Juices', 'CupSoda', 3],
      ['cat-brunch', 'Brunch & Κουζίνα', 'Brunch & Kitchen', 'UtensilsCrossed', 4],
      ['cat-bakery', 'Αρτοποιείο & Γλυκά', 'Bakery & Sweets', 'Croissant', 5],
    ];
    const insertCat = db.prepare(
      'INSERT INTO menu_categories (id, name_el, name_en, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, 1)'
    );
    for (const c of categories) insertCat.run(...c);

    // 7. Modifier Groups & Options
    const insertGroup = db.prepare(`
      INSERT INTO modifier_groups
        (id, name_el, name_en, selection_type, role, required, min_select, max_select, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOpt = db.prepare(`
      INSERT INTO modifier_options
        (id, group_id, name_el, name_en, price_delta, size_multiplier, multiplier_value, is_default, max_qty, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOptIng = db.prepare(`
      INSERT INTO modifier_option_ingredients
        (option_id, ingredient_id, quantity, scales_with_size, replaces_ingredient_id)
      VALUES (?, ?, ?, ?, ?)
    `);

    // Group 1: Size
    insertGroup.run('mg-size', 'Μέγεθος / Δόση', 'Size / Portion', 'single', 'size', 1, 1, 1, 1);
    insertOpt.run('opt-sz-reg', 'mg-size', 'Κανονικός (Διπλός)', 'Regular (Double)', 0, 1.0, null, 1, 1, 1);
    insertOpt.run('opt-sz-lrg', 'mg-size', 'Μεγάλος (Τριπλός)', 'Large (Triple)', 0.6, 1.4, null, 0, 1, 2);
    insertOpt.run('opt-sz-xl', 'mg-size', 'XL (Τετραπλός)', 'XL (Quad)', 1.2, 1.8, null, 0, 1, 3);

    // Group 2: Bean choice (with Decaf replacement!)
    insertGroup.run('mg-bean', 'Χαρμάνι Καφέ', 'Coffee Bean', 'single', 'bean', 1, 1, 1, 2);
    insertOpt.run('opt-bean-house', 'mg-bean', 'Specialty House Blend', 'Specialty House Blend', 0, null, null, 1, 1, 1);
    insertOpt.run('opt-bean-decaf', 'mg-bean', 'Decaf', 'Decaf', 0.2, null, null, 0, 1, 2);
    insertOptIng.run('opt-bean-decaf', 'ing-decaf-beans', 0, 1, 'ing-espresso-beans');

    // Group 3: Greek Sweetness Level
    insertGroup.run('mg-sweetness', 'Γλυκύτητα', 'Sweetness', 'single', 'sweetness_level', 1, 1, 1, 3);
    insertOpt.run('opt-sw-0', 'mg-sweetness', 'Σκέτος', 'No Sugar (Sketos)', 0, null, 0, 1, 1, 1);
    insertOpt.run('opt-sw-1', 'mg-sweetness', 'Ολίγης', 'Slightly Sweet', 0, null, 1, 0, 1, 2);
    insertOpt.run('opt-sw-2', 'mg-sweetness', 'Μέτριος', 'Medium (Metrios)', 0, null, 2, 0, 1, 3);
    insertOpt.run('opt-sw-3', 'mg-sweetness', 'Μέτριος προς Γλυκός', 'Med-Sweet', 0, null, 3, 0, 1, 4);
    insertOpt.run('opt-sw-4', 'mg-sweetness', 'Γλυκός', 'Sweet (Glykos)', 0, null, 4, 0, 1, 5);

    // Group 4: Sugar Type (multiplied by Sweetness!)
    insertGroup.run('mg-sugar-type', 'Είδος Ζάχαρης', 'Sugar Type', 'single', 'sugar_type', 1, 1, 1, 4);
    insertOpt.run('opt-sg-white', 'mg-sugar-type', 'Λευκή Ζάχαρη', 'White Sugar', 0, null, null, 1, 1, 1);
    insertOptIng.run('opt-sg-white', 'ing-white-sugar', 5, 0, null);
    insertOpt.run('opt-sg-brown', 'mg-sugar-type', 'Καστανή Ζάχαρη', 'Brown Sugar', 0, null, null, 0, 1, 2);
    insertOptIng.run('opt-sg-brown', 'ing-brown-sugar', 5, 0, null);
    insertOpt.run('opt-sg-stevia', 'mg-sugar-type', 'Στέβια', 'Stevia', 0.1, null, null, 0, 1, 3);
    insertOptIng.run('opt-sg-stevia', 'ing-stevia', 2, 0, null);
    insertOpt.run('opt-sg-honey', 'mg-sugar-type', 'Μέλι Θυμαρίσιο', 'Thyme Honey', 0.4, null, null, 0, 1, 4);
    insertOptIng.run('opt-sg-honey', 'ing-honey', 10, 0, null);

    // Group 5: Milk (for Latte / Cappuccino / Flat White / Matcha / Chocolate)
    insertGroup.run('mg-milk', 'Επιλογή Γάλακτος', 'Milk Choice', 'single', 'milk', 1, 1, 1, 5);
    insertOpt.run('opt-mlk-whole', 'mg-milk', 'Πλήρες Γάλα', 'Whole Milk', 0, null, null, 1, 1, 1);
    insertOptIng.run('opt-mlk-whole', 'ing-whole-milk', 180, 1, null);
    insertOpt.run('opt-mlk-skim', 'mg-milk', 'Άπαχο Γάλα 0%', 'Skim Milk 0%', 0, null, null, 0, 1, 2);
    insertOptIng.run('opt-mlk-skim', 'ing-skim-milk', 180, 1, null);
    insertOpt.run('opt-mlk-oat', 'mg-milk', 'Γάλα Βρώμης (Oat)', 'Oat Milk', 0.6, null, null, 0, 1, 3);
    insertOptIng.run('opt-mlk-oat', 'ing-oat-milk', 180, 1, null);
    insertOpt.run('opt-mlk-almond', 'mg-milk', 'Γάλα Αμυγδάλου', 'Almond Milk', 0.6, null, null, 0, 1, 4);
    insertOptIng.run('opt-mlk-almond', 'ing-almond-milk', 180, 1, null);

    // Group 6: Freddo Cold Foam
    insertGroup.run('mg-cold-foam', 'Αφρόγαλα Freddo', 'Freddo Cold Foam', 'single', 'milk', 1, 1, 1, 5);
    insertOpt.run('opt-cf-whole', 'mg-cold-foam', 'Κλασικό (Πλήρες)', 'Classic Whole', 0, null, null, 1, 1, 1);
    insertOptIng.run('opt-cf-whole', 'ing-whole-milk', 90, 1, null);
    insertOpt.run('opt-cf-skim', 'mg-cold-foam', 'Άπαχο 0%', 'Skim 0%', 0, null, null, 0, 1, 2);
    insertOptIng.run('opt-cf-skim', 'ing-skim-milk', 90, 1, null);
    insertOpt.run('opt-cf-oat', 'mg-cold-foam', 'Βρώμης (Oat)', 'Oat Foam', 0.6, null, null, 0, 1, 3);
    insertOptIng.run('opt-cf-oat', 'ing-oat-milk', 90, 1, null);
    insertOpt.run('opt-cf-plant', 'mg-cold-foam', 'Φυτική Κρέμα', 'Plant Barista Cream', 0.3, null, null, 0, 1, 4);
    insertOptIng.run('opt-cf-plant', 'ing-plant-cream', 80, 1, null);

    // Group 7: Extra Shots (Stepper)
    insertGroup.run('mg-extra-shots', 'Extra Δόσεις Espresso', 'Extra Espresso Shots', 'stepper', 'standard', 0, 0, 4, 6);
    insertOpt.run('opt-shot-reg', 'mg-extra-shots', 'Extra Δόση Espresso', 'Extra Espresso Shot', 0.7, null, null, 0, 4, 1);
    insertOptIng.run('opt-shot-reg', 'ing-espresso-beans', 9, 0, null);
    insertOpt.run('opt-shot-decaf', 'mg-extra-shots', 'Extra Δόση Decaf', 'Extra Decaf Shot', 0.8, null, null, 0, 4, 2);
    insertOptIng.run('opt-shot-decaf', 'ing-decaf-beans', 9, 0, null);

    // Group 8: Syrups (Stepper)
    insertGroup.run('mg-syrups', 'Σιρόπια (Δόσεις)', 'Syrup Pumps', 'stepper', 'standard', 0, 0, 6, 7);
    insertOpt.run('opt-syr-van', 'mg-syrups', 'Σιρόπι Βανίλια', 'Vanilla Syrup', 0.5, null, null, 0, 4, 1);
    insertOptIng.run('opt-syr-van', 'ing-syrup-vanilla', 15, 0, null);
    insertOpt.run('opt-syr-car', 'mg-syrups', 'Σιρόπι Καραμέλα', 'Caramel Syrup', 0.5, null, null, 0, 4, 2);
    insertOptIng.run('opt-syr-car', 'ing-syrup-caramel', 15, 0, null);
    insertOpt.run('opt-syr-haz', 'mg-syrups', 'Σιρόπι Φουντούκι', 'Hazelnut Syrup', 0.5, null, null, 0, 4, 3);
    insertOptIng.run('opt-syr-haz', 'ing-syrup-hazelnut', 15, 0, null);

    // Group 9: Coffee Toppings (Multi)
    insertGroup.run('mg-toppings', 'Γαρνιτούρες', 'Toppings', 'multiple', 'standard', 0, 0, 3, 8);
    insertOpt.run('opt-top-cin', 'mg-toppings', 'Κανέλα', 'Cinnamon', 0, null, null, 0, 1, 1);
    insertOptIng.run('opt-top-cin', 'ing-cinnamon', 2, 0, null);
    insertOpt.run('opt-top-coc', 'mg-toppings', 'Κακάο', 'Cocoa Dust', 0, null, null, 0, 1, 2);
    insertOptIng.run('opt-top-coc', 'ing-cocoa-dust', 3, 0, null);
    insertOpt.run('opt-top-whip', 'mg-toppings', 'Σαντιγί', 'Whipped Cream', 0.6, null, null, 0, 1, 3);
    insertOptIng.run('opt-top-whip', 'ing-whipped-cream', 35, 0, null);

    // Group 10: Brunch & Kitchen Extras (Multi)
    insertGroup.run('mg-brunch-extras', 'Πρόσθετα Υλικά', 'Kitchen Add-Ons', 'multiple', 'standard', 0, 0, 4, 9);
    insertOpt.run('opt-ex-egg', 'mg-brunch-extras', 'Extra Αυγό Ποσέ', 'Extra Poached Egg', 1.2, null, null, 0, 1, 1);
    insertOptIng.run('opt-ex-egg', 'ing-eggs', 1, 0, null);
    insertOpt.run('opt-ex-avo', 'mg-brunch-extras', 'Extra Αβοκάντο (½)', 'Extra Half Avocado', 1.5, null, null, 0, 1, 2);
    insertOptIng.run('opt-ex-avo', 'ing-avocado', 0.5, 0, null);
    insertOpt.run('opt-ex-bac', 'mg-brunch-extras', 'Extra Μπέικον', 'Extra Crispy Bacon', 1.4, null, null, 0, 1, 3);
    insertOptIng.run('opt-ex-bac', 'ing-bacon', 40, 0, null);
    insertOpt.run('opt-ex-gouda', 'mg-brunch-extras', 'Extra Τυρί Γκούντα', 'Extra Gouda Cheese', 0.9, null, null, 0, 1, 4);
    insertOptIng.run('opt-ex-gouda', 'ing-gouda', 40, 0, null);

    // 8. Menu Items + Base Recipes + Linked Modifier Groups
    const insertItem = db.prepare(`
      INSERT INTO menu_items
        (id, category_id, department_id, name_el, name_en, description_el, description_en, prep_notes_el, prep_notes_en, prep_time_minutes, base_price, vat_category, accent_color, active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertRecipe = db.prepare(`
      INSERT INTO menu_item_recipes (menu_item_id, ingredient_id, quantity, scales_with_size, takeaway_only)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertItemMg = db.prepare(`
      INSERT INTO menu_item_modifier_groups (menu_item_id, modifier_group_id, sort_order)
      VALUES (?, ?, ?)
    `);

    type SeedMenuItem = {
      id: string;
      cat: string;
      dept: string;
      nameEl: string;
      nameEn: string;
      descEl: string;
      descEn: string;
      price: number;
      vat: 'coffee_beverage' | 'food_bakery';
      color: string;
      order: number;
      recipe: [string, number, boolean, boolean?][];
      groups: string[];
    };

    const menuItems: SeedMenuItem[] = [
      // Cold Coffees (Barista)
      {
        id: 'item-freddo-espresso',
        cat: 'cat-cold-coffee',
        dept: 'dept-barista',
        nameEl: 'Freddo Espresso',
        nameEn: 'Freddo Espresso',
        descEl: 'Διπλός specialty espresso χτυπημένος με κρυστάλλινο πάγο',
        descEn: 'Double specialty espresso shaken over crystal ice',
        price: 3.4,
        vat: 'coffee_beverage',
        color: '#92400e',
        order: 1,
        recipe: [
          ['ing-espresso-beans', 18, true],
          ['ing-ice', 120, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: ['mg-size', 'mg-bean', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots', 'mg-syrups'],
      },
      {
        id: 'item-freddo-cappuccino',
        cat: 'cat-cold-coffee',
        dept: 'dept-barista',
        nameEl: 'Freddo Cappuccino',
        nameEn: 'Freddo Cappuccino',
        descEl: 'Διπλός espresso με βελούδινο κρύο αφρόγαλα',
        descEn: 'Double espresso topped with velvety cold milk foam',
        price: 3.8,
        vat: 'coffee_beverage',
        color: '#b45309',
        order: 2,
        recipe: [
          ['ing-espresso-beans', 18, true],
          ['ing-ice', 110, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: ['mg-size', 'mg-bean', 'mg-cold-foam', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots', 'mg-syrups', 'mg-toppings'],
      },
      {
        id: 'item-iced-latte',
        cat: 'cat-cold-coffee',
        dept: 'dept-barista',
        nameEl: 'Iced Latte',
        nameEn: 'Iced Latte',
        descEl: 'Διπλός espresso με κρύο γάλα της επιλογής σας',
        descEn: 'Double espresso poured over chilled milk and ice',
        price: 4.1,
        vat: 'coffee_beverage',
        color: '#d97706',
        order: 3,
        recipe: [
          ['ing-espresso-beans', 18, true],
          ['ing-ice', 100, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: ['mg-size', 'mg-bean', 'mg-milk', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots', 'mg-syrups', 'mg-toppings'],
      },
      {
        id: 'item-frappe',
        cat: 'cat-cold-coffee',
        dept: 'dept-barista',
        nameEl: 'Φραπέ Κλασικός',
        nameEn: 'Greek Frappe',
        descEl: 'Αυθεντικός ελληνικός φραπέ με πλούσιο αφρό',
        descEn: 'Classic frothy Greek iced instant coffee',
        price: 3.2,
        vat: 'coffee_beverage',
        color: '#78350f',
        order: 4,
        recipe: [
          ['ing-instant-coffee', 6, true],
          ['ing-ice', 110, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: ['mg-sweetness', 'mg-sugar-type', 'mg-cold-foam'],
      },
      {
        id: 'item-iced-matcha',
        cat: 'cat-cold-coffee',
        dept: 'dept-barista',
        nameEl: 'Iced Matcha Latte',
        nameEn: 'Iced Matcha Latte',
        descEl: 'Ιαπωνικό matcha ceremonial με κρύο γάλα',
        descEn: 'Ceremonial grade matcha over ice and milk',
        price: 4.6,
        vat: 'coffee_beverage',
        color: '#15803d',
        order: 5,
        recipe: [
          ['ing-matcha', 4, true],
          ['ing-ice', 100, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: ['mg-size', 'mg-milk', 'mg-sweetness', 'mg-sugar-type', 'mg-syrups'],
      },

      // Hot Coffees (Barista)
      {
        id: 'item-espresso',
        cat: 'cat-hot-coffee',
        dept: 'dept-barista',
        nameEl: 'Espresso Διπλός',
        nameEn: 'Double Espresso',
        descEl: 'Πλούσια εκχύλιση 100% Arabica specialty blend',
        descEn: 'Rich 100% Arabica specialty double extraction',
        price: 2.8,
        vat: 'coffee_beverage',
        color: '#451a03',
        order: 1,
        recipe: [
          ['ing-espresso-beans', 18, true],
          ['ing-hot-cup', 1, false, true],
        ],
        groups: ['mg-bean', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots'],
      },
      {
        id: 'item-cappuccino',
        cat: 'cat-hot-coffee',
        dept: 'dept-barista',
        nameEl: 'Cappuccino',
        nameEn: 'Cappuccino',
        descEl: 'Διπλός espresso με ζεστό βελούδινο αφρόγαλα',
        descEn: 'Double espresso with steamed microfoam milk',
        price: 3.7,
        vat: 'coffee_beverage',
        color: '#b45309',
        order: 2,
        recipe: [
          ['ing-espresso-beans', 18, true],
          ['ing-hot-cup', 1, false, true],
        ],
        groups: ['mg-size', 'mg-bean', 'mg-milk', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots', 'mg-syrups', 'mg-toppings'],
      },
      {
        id: 'item-flat-white',
        cat: 'cat-hot-coffee',
        dept: 'dept-barista',
        nameEl: 'Flat White',
        nameEn: 'Flat White',
        descEl: 'Διπλό ristretto με λεπτό, κρεμώδες microfoam',
        descEn: 'Double ristretto with silky thin microfoam',
        price: 3.9,
        vat: 'coffee_beverage',
        color: '#9a3412',
        order: 3,
        recipe: [
          ['ing-espresso-beans', 20, true],
          ['ing-hot-cup', 1, false, true],
        ],
        groups: ['mg-bean', 'mg-milk', 'mg-sweetness', 'mg-sugar-type', 'mg-extra-shots'],
      },
      {
        id: 'item-greek-coffee',
        cat: 'cat-hot-coffee',
        dept: 'dept-barista',
        nameEl: 'Ελληνικός Καφές Διπλός',
        nameEn: 'Double Greek Coffee',
        descEl: 'Παραδοσιακός ελληνικός καφές στη χόβολη με καϊμάκι',
        descEn: 'Traditional Greek coffee brewed slow with rich kaimaki',
        price: 2.9,
        vat: 'coffee_beverage',
        color: '#713f12',
        order: 4,
        recipe: [
          ['ing-greek-coffee', 14, true],
          ['ing-hot-cup', 1, false, true],
        ],
        groups: ['mg-sweetness', 'mg-sugar-type'],
      },

      // Beverages & Fresh Juices (Barista)
      {
        id: 'item-hot-chocolate',
        cat: 'cat-beverages',
        dept: 'dept-barista',
        nameEl: 'Σοκολάτα Valrhona',
        nameEn: 'Valrhona Hot Chocolate',
        descEl: 'Πυκνή γαλλική σοκολάτα με φρέσκο γάλα',
        descEn: 'Rich French Valrhona chocolate with steamed milk',
        price: 4.2,
        vat: 'coffee_beverage',
        color: '#7c2d12',
        order: 1,
        recipe: [
          ['ing-cocoa-mix', 35, true],
          ['ing-hot-cup', 1, false, true],
        ],
        groups: ['mg-size', 'mg-milk', 'mg-syrups', 'mg-toppings'],
      },
      {
        id: 'item-orange-juice',
        cat: 'cat-beverages',
        dept: 'dept-barista',
        nameEl: 'Φυσικός Χυμός Πορτοκάλι',
        nameEn: 'Fresh Orange Juice',
        descEl: 'Φρεσκοστυμμένα πορτοκάλια Άργους 100%',
        descEn: '100% freshly squeezed Argos oranges',
        price: 4.0,
        vat: 'coffee_beverage',
        color: '#ea580c',
        order: 2,
        recipe: [
          ['ing-oranges', 4, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-lemonade',
        cat: 'cat-beverages',
        dept: 'dept-barista',
        nameEl: 'Σπιτική Λεμονάδα',
        nameEn: 'Homemade Lemonade',
        descEl: 'Φρέσκο λεμόνι με θυμαρίσιο μέλι και πάγο',
        descEn: 'Fresh lemon juice with thyme honey over ice',
        price: 3.9,
        vat: 'coffee_beverage',
        color: '#ca8a04',
        order: 3,
        recipe: [
          ['ing-lemons', 2, false],
          ['ing-honey', 15, false],
          ['ing-ice', 100, false],
          ['ing-cold-cup', 1, false, true],
          ['ing-straw', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-souroti',
        cat: 'cat-beverages',
        dept: 'dept-barista',
        nameEl: 'Σουρωτή Ανθρακούχο',
        nameEn: 'Souroti Sparkling Water',
        descEl: 'Φυσικό μεταλλικό ανθρακούχο νερό 250ml',
        descEn: 'Greek natural sparkling mineral water 250ml',
        price: 2.4,
        vat: 'coffee_beverage',
        color: '#0284c7',
        order: 4,
        recipe: [['ing-sparkling-water', 1, false]],
        groups: [],
      },

      // Brunch & Hot Kitchen
      {
        id: 'item-avo-toast',
        cat: 'cat-brunch',
        dept: 'dept-kitchen',
        nameEl: 'Αβοκάντο Τοστ & Αυγό Ποσέ',
        nameEn: 'Avocado Toast & Poached Egg',
        descEl: 'Προζυμένιο ψωμί με αβοκάντο Χανίων και 2 αυγά ποσέ',
        descEn: 'Sourdough toast with smashed Chania avocado & 2 poached eggs',
        price: 8.5,
        vat: 'food_bakery',
        color: '#16a34a',
        order: 1,
        recipe: [
          ['ing-sourdough', 2, false],
          ['ing-avocado', 1, false],
          ['ing-eggs', 2, false],
          ['ing-bag', 1, false, true],
        ],
        groups: ['mg-brunch-extras'],
      },
      {
        id: 'item-club-sandwich',
        cat: 'cat-brunch',
        dept: 'dept-kitchen',
        nameEl: 'Club Sandwich Κοτόπουλο',
        nameEn: 'Chicken Club Sandwich',
        descEl: 'Τριπλό brioche με ψητό κοτόπουλο, μπέικον και γκούντα',
        descEn: 'Triple-decker brioche with grilled chicken, bacon & gouda',
        price: 9.2,
        vat: 'food_bakery',
        color: '#dc2626',
        order: 2,
        recipe: [
          ['ing-toast-bread', 3, false],
          ['ing-chicken', 130, false],
          ['ing-bacon', 50, false],
          ['ing-gouda', 50, false],
          ['ing-bag', 1, false, true],
        ],
        groups: ['mg-brunch-extras'],
      },
      {
        id: 'item-toast-classic',
        cat: 'cat-brunch',
        dept: 'dept-kitchen',
        nameEl: 'Τοστ Γαλοπούλα & Γκούντα',
        nameEn: 'Turkey & Gouda Toastie',
        descEl: 'Φρυγανισμένο brioche με καπνιστή γαλοπούλα και γκούντα',
        descEn: 'Pressed brioche toastie with smoked turkey & gouda',
        price: 4.2,
        vat: 'food_bakery',
        color: '#d97706',
        order: 3,
        recipe: [
          ['ing-toast-bread', 2, false],
          ['ing-turkey', 60, false],
          ['ing-gouda', 50, false],
          ['ing-bag', 1, false, true],
        ],
        groups: ['mg-brunch-extras'],
      },
      {
        id: 'item-pancakes',
        cat: 'cat-brunch',
        dept: 'dept-kitchen',
        nameEl: 'Pancakes Πραλίνα & Μπανάνα',
        nameEn: 'Praline & Banana Pancakes',
        descEl: 'Τρία αφράτα pancakes με πραλίνα φουντουκιού & φρέσκια μπανάνα',
        descEn: 'Stack of 3 fluffy pancakes with hazelnut praline & banana',
        price: 7.8,
        vat: 'food_bakery',
        color: '#9333ea',
        order: 4,
        recipe: [
          ['ing-pancake-mix', 160, false],
          ['ing-eggs', 1, false],
          ['ing-whole-milk', 80, false],
          ['ing-praline', 65, false],
          ['ing-banana', 1, false],
          ['ing-bag', 1, false, true],
        ],
        groups: ['mg-toppings'],
      },

      // Bakery & Cold Prep
      {
        id: 'item-croissant',
        cat: 'cat-bakery',
        dept: 'dept-bakery',
        nameEl: 'Κρουασάν Βουτύρου',
        nameEn: 'Butter Croissant',
        descEl: 'Φρεσκοψημένο γαλλικό κρουασάν 100% βουτύρου',
        descEn: 'Freshly baked flaky French butter croissant',
        price: 2.6,
        vat: 'food_bakery',
        color: '#d97706',
        order: 1,
        recipe: [
          ['ing-croissant', 1, false],
          ['ing-bag', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-tyropita',
        cat: 'cat-bakery',
        dept: 'dept-bakery',
        nameEl: 'Τυρόπιτα Χωριάτικη',
        nameEn: 'Traditional Feta Pie',
        descEl: 'Τραγανό χειροποίητο φύλλο με φέτα ΠΟΠ',
        descEn: 'Crispy handmade phyllo pastry with PDO feta cheese',
        price: 3.2,
        vat: 'food_bakery',
        color: '#ca8a04',
        order: 2,
        recipe: [
          ['ing-tyropita', 1, false],
          ['ing-bag', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-bougatsa',
        cat: 'cat-bakery',
        dept: 'dept-bakery',
        nameEl: 'Μπουγάτσα Κρέμα',
        nameEn: 'Cream Bougatsa',
        descEl: 'Παραδοσιακή μπουγάτσα Θεσσαλονίκης με άχνη & κανέλα',
        descEn: 'Traditional Thessaloniki custard bougatsa with cinnamon',
        price: 3.5,
        vat: 'food_bakery',
        color: '#b45309',
        order: 3,
        recipe: [
          ['ing-bougatsa', 1, false],
          ['ing-cinnamon', 2, false],
          ['ing-bag', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-cookie',
        cat: 'cat-bakery',
        dept: 'dept-bakery',
        nameEl: 'Soft Cookie Σοκολάτας',
        nameEn: 'Chocolate Chunk Cookie',
        descEl: 'Μαλακό μπισκότο με κομμάτια μαύρης σοκολάτας',
        descEn: 'Chewy artisanal cookie loaded with dark chocolate chunks',
        price: 2.5,
        vat: 'food_bakery',
        color: '#78350f',
        order: 4,
        recipe: [
          ['ing-cookie', 1, false],
          ['ing-bag', 1, false, true],
        ],
        groups: [],
      },
      {
        id: 'item-cheesecake',
        cat: 'cat-bakery',
        dept: 'dept-bakery',
        nameEl: 'Cheesecake Φράουλα',
        nameEn: 'Strawberry Cheesecake',
        descEl: 'Κρεμώδες cheesecake με χειροποίητη μαρμελάδα φράουλα',
        descEn: 'Creamy cheesecake topped with homemade strawberry compote',
        price: 4.8,
        vat: 'food_bakery',
        color: '#e11d48',
        order: 5,
        recipe: [
          ['ing-cheesecake', 1, false],
          ['ing-bag', 1, false, true],
        ],
        groups: [],
      },
    ];

    const PREP_GUIDES: Record<string, { el: string; en: string; min: number }> = {
      'item-freddo-espresso': {
        el: '1. Εκχύλιση διπλού espresso (36-40ml, 27").\n2. Πρόσθεσε ζάχαρη/σιρόπι όσο είναι ζεστός.\n3. Χτύπα στη φραπεδιέρα με 2 παγάκια για 6-8" μέχρι να δημιουργηθεί κρέμα.\n4. Σέρβιρε σε ποτήρι γεμάτο κρυστάλλινο πάγο.',
        en: '1. Pull double espresso (36-40ml, 27s).\n2. Dissolve sugar/syrup while hot.\n3. Blend with 2 ice cubes for 6-8s for silky crema.\n4. Pour over a glass packed with crystal ice.',
        min: 2,
      },
      'item-freddo-cappuccino': {
        el: '1. Ετοίμασε Freddo Espresso όπως την τυποποιημένη συνταγή.\n2. Χτύπα κρύο γάλα (4°C) στη φραπεδιέρα για 15-20" μέχρι να γίνει βελούδινο γυαλιστερό αφρόγαλα.\n3. Στρώσε 2-3 εκ. αφρόγαλα στην κορυφή.\n4. Προαιρετικά πασπάλισε κανέλα ή κακάο.',
        en: '1. Prepare Freddo Espresso base.\n2. Froth chilled milk (4°C) on spindle mixer 15-20s until glossy & dense.\n3. Spoon 2-3cm cold foam on top.\n4. Dust cinnamon or cocoa if requested.',
        min: 3,
      },
      'item-iced-latte': {
        el: '1. Γέμισε ψηλό ποτήρι με πάγο.\n2. Πρόσθεσε σιρόπι (αν ζητηθεί) και κρύο γάλα της επιλογής.\n3. Εκχύλισε διπλό espresso και ρίξε αργά πάνω από το γάλα για στρώσεις.',
        en: '1. Fill tall glass with ice.\n2. Add syrup (if selected) and chilled milk.\n3. Pull double espresso and pour gently over milk for layering.',
        min: 2,
      },
      'item-frappe': {
        el: '1. Βάλε 2 κουταλάκια στιγμιαίο καφέ, ζάχαρη και 30ml νερό στο σέικερ.\n2. Χτύπα δυνατά για 15" μέχρι να σφίξει ο αφρός.\n3. Πρόσθεσε πάγο, κρύο νερό και γάλα (αν ζητηθεί).',
        en: '1. Combine instant coffee, sugar, and 30ml water.\n2. Whip 15s until thick glossy foam forms.\n3. Add ice, cold water, and milk if requested.',
        min: 2,
      },
      'item-iced-matcha': {
        el: '1. Κοσκίνισε 4g Matcha και χτύπα με 40ml ζεστό νερό (75°C) με bamboo whisk.\n2. Γέμισε ποτήρι με πάγο και γάλα.\n3. Ρίξε το χτυπημένο matcha στην κορυφή.',
        en: '1. Sift 4g Matcha and whisk with 40ml 75°C water until smooth.\n2. Fill glass with ice and milk.\n3. Pour matcha over top.',
        min: 3,
      },
      'item-espresso': {
        el: '1. Άλεση 18g specialty espresso, πάτημα 15kg.\n2. Εκχύλιση 36ml σε 26-29" στους 93°C.\n3. Σέρβιρε σε προθερμασμένο φλιτζάνι με ποτήρι δροσερό νερό.',
        en: '1. Dose 18g specialty beans, tamp evenly.\n2. Extract 36ml in 26-29s at 93°C.\n3. Serve in pre-warmed cup with chilled water.',
        min: 2,
      },
      'item-cappuccino': {
        el: '1. Εκχύλιση διπλού espresso σε φλιτζάνι 180ml.\n2. Διόγκωσε γάλα στον ατμό στους 60-65°C με λεπτό microfoam.\n3. Ρίξε με latte art και σέρβιρε άμεσα.',
        en: '1. Pull double espresso into 180ml cup.\n2. Steam milk to 60-65°C with glossy microfoam.\n3. Pour latte art and serve immediately.',
        min: 3,
      },
      'item-flat-white': {
        el: '1. Εκχύλιση διπλού ristretto (20g -> 32ml).\n2. Ζέστανε γάλα στους 60°C με ελάχιστο αφρό (0.5εκ).\n3. Ομογενοποίησε για βελούδινη υφή.',
        en: '1. Pull double ristretto (20g -> 32ml).\n2. Steam milk to 60°C with thin microfoam (0.5cm).\n3. Pour smoothly for velvety texture.',
        min: 3,
      },
      'item-greek-coffee': {
        el: '1. Σε μπρίκι βάλε δροσερό νερό, 14g ελληνικό καφέ και ζάχαρη.\n2. Ψήσε αργά σε χαμηλή φωτιά ανακατεύοντας μόνο στην αρχή.\n3. Αφαίρεσε μόλις φουσκώσει το καϊμάκι — μην βράσει! Σέρβιρε με λουκούμι & νερό.',
        en: '1. Combine cold water, 14g Greek coffee & sugar in briki.\n2. Brew slowly on low heat, stirring once at start.\n3. Remove as soon as kaimaki rises — do not boil! Serve with water.',
        min: 4,
      },
      'item-hot-chocolate': {
        el: '1. Ανακάτεψε 35g Valrhona με το επιλεγμένο γάλα στην κανάτα.\n2. Βράσε στον ατμό μέχρι να δέσει στους 70°C.\n3. Σέρβιρε σε κούπα με σαντιγί αν ζητηθεί.',
        en: '1. Whisk 35g Valrhona cocoa into milk pitcher.\n2. Steam to 70°C until rich and thick.\n3. Top with whipped cream if requested.',
        min: 3,
      },
      'item-orange-juice': {
        el: '1. Στύψε 4 δροσερά πορτοκάλια Άργους.\n2. Σέρβιρε άμεσα σε ψηλό ποτήρι χωρίς ζάχαρη.',
        en: '1. Freshly press 4 chilled Argos oranges.\n2. Serve immediately in tall glass.',
        min: 2,
      },
      'item-lemonade': {
        el: '1. Στύψε 2 φρέσκα λεμόνια και ανακάτεψε με 15g θυμαρίσιο μέλι.\n2. Συμπλήρωσε δροσερό νερό, πάγο και φύλλο δυόσμου.',
        en: '1. Juice 2 fresh lemons and dissolve 15g thyme honey.\n2. Top with cold water, ice & mint leaf.',
        min: 2,
      },
      'item-avo-toast': {
        el: '1. Φρυγάνισε 2 φέτες προζυμένιο ψωμί μέχρι να ροδίσουν.\n2. Λιώσε το αβοκάντο με λίγο λεμόνι και ανθό αλατιού.\n3. Ποσάρισε 2 αυγά σε νερό 85°C με ξύδι για 3 λεπτά.\n4. Στήσε στο πιάτο, πρόσθεσε έξτρα υλικά και σέρβιρε ζεστό.',
        en: '1. Toast 2 sourdough slices until golden.\n2. Smash avocado with lemon & sea salt flakes.\n3. Poach 2 eggs in 85°C acidulated water for 3 min.\n4. Plate with extras and serve hot.',
        min: 7,
      },
      'item-club-sandwich': {
        el: '1. Ψήσε φιλέτο κοτόπουλο (130g) και τραγανό μπέικον στην πλάκα.\n2. Φρυγάνισε 3 φέτες brioche.\n3. Στρώσε μαγιονέζα, μαρούλι, ντομάτα, γκούντα, κοτόπουλο & μπέικον σε 2 ορόφους.\n4. Κόψε διαγώνια σε 4 τρίγωνα με ξυλάκια και σέρβιρε με πατάτες.',
        en: '1. Grill chicken breast (130g) & crisp bacon on flat-top.\n2. Toast 3 brioche slices.\n3. Layer lettuce, tomato, gouda, chicken & bacon across 2 decks.\n4. Skewer and slice into 4 quarters.',
        min: 9,
      },
      'item-toast-classic': {
        el: '1. Τοποθέτησε γαλοπούλα (60g) και γκούντα (50g) ανάμεσα σε 2 φέτες brioche.\n2. Ψήσε στην τοστιέρα για 3-4 λεπτά μέχρι να λιώσει το τυρί.\n3. Κόψε διαγώνια και σέρβιρε ζεστό.',
        en: '1. Layer smoked turkey (60g) and gouda (50g) in brioche.\n2. Press in grill 3-4 min until melted and crisp.\n3. Cut diagonally and serve hot.',
        min: 4,
      },
      'item-pancakes': {
        el: '1. Ψήσε 3 αφράτα pancakes (160g μείγμα) στην πλάκα 2 λεπτά ανά πλευρά.\n2. Στρώσε ζεστή πραλίνα φουντουκιού (65g) ανάμεσα και πάνω.\n3. Κόψε φρέσκια μπανάνα σε ροδέλες και γαρνίρισε.',
        en: '1. Griddle 3 fluffy pancakes (160g batter) 2 min per side.\n2. Drizzle warm hazelnut praline (65g) between layers.\n3. Top with freshly sliced banana.',
        min: 8,
      },
      'item-croissant': {
        el: '1. Ζέστανε ελαφρώς στον φούρνο αέρος για 45" αν ζητηθεί.\n2. Σέρβιρε σε χάρτινο δίσκο ή σακούλα Kraft για πακέτο.',
        en: '1. Optionally warm in convection oven for 45s.\n2. Plate on pastry dish or Kraft bag for takeaway.',
        min: 1,
      },
      'item-tyropita': {
        el: '1. Ζέστανε για 90" στον φούρνο για τραγανό φύλλο.\n2. Σέρβιρε ζεστή με χαρτοπετσέτα.',
        en: '1. Crisp in oven for 90s.\n2. Serve warm.',
        min: 2,
      },
      'item-bougatsa': {
        el: '1. Ζέστανε για 90" στον φούρνο.\n2. Κόψε σε μπουκιές και πασπάλισε άφθονη άχνη ζάχαρη και κανέλα.',
        en: '1. Warm 90s in oven.\n2. Cut into bite-sized squares and dust with icing sugar & cinnamon.',
        min: 2,
      },
    };

    for (const item of menuItems) {
      const guide = PREP_GUIDES[item.id] ?? {
        el: 'Έλεγξε την ποιότητα, γαρνίρισε προσεκτικά και τοποθέτησε στο πάσο παραλαβής.',
        en: 'Quality check, garnish neatly, and place on pickup pass.',
        min: 2,
      };
      insertItem.run(
        item.id,
        item.cat,
        item.dept,
        item.nameEl,
        item.nameEn,
        item.descEl,
        item.descEn,
        guide.el,
        guide.en,
        guide.min,
        item.price,
        item.vat,
        item.color,
        item.order
      );
      for (const [ingId, qty, scales, takeawayOnly] of item.recipe) {
        insertRecipe.run(item.id, ingId, qty, scales ? 1 : 0, takeawayOnly ? 1 : 0);
      }
      item.groups.forEach((gid, idx) => {
        insertItemMg.run(item.id, gid, idx + 1);
      });
    }

    // 9. Seed realistic earlier-today paid orders (for immediate Manager Analytics & Z-Report richness)
    const seedHistoricalOrders: {
      orderNum: number;
      hoursAgo: number;
      orderType: 'dine_in' | 'takeaway';
      tableLabel: string;
      serverId: string;
      serverName: string;
      method: 'cash' | 'eft_pos' | 'iris' | 'apple_google_pay';
      tip: number;
      items: {
        menuItemId: string;
        deptId: string;
        nameEl: string;
        nameEn: string;
        qty: number;
        unitPrice: number;
        unitCost: number;
        vatCategory: 'coffee_beverage' | 'food_bakery';
        selections: { groupId: string; groupNameEl: string; groupNameEn: string; optionId: string; optionNameEl: string; optionNameEn: string; qty: number; unitPriceDelta: number }[];
      }[];
    }[] = [
      {
        orderNum: 1001,
        hoursAgo: 4.5,
        orderType: 'takeaway',
        tableLabel: 'Πακέτο #1001',
        serverId: 'staff-server-1',
        serverName: 'Νίκος Παπαδόπουλος',
        method: 'iris',
        tip: 0,
        items: [
          {
            menuItemId: 'item-freddo-espresso',
            deptId: 'dept-barista',
            nameEl: 'Freddo Espresso',
            nameEn: 'Freddo Espresso',
            qty: 2,
            unitPrice: 3.4,
            unitCost: 0.68,
            vatCategory: 'coffee_beverage',
            selections: [
              { groupId: 'mg-sweetness', groupNameEl: 'Γλυκύτητα', groupNameEn: 'Sweetness', optionId: 'opt-sw-2', optionNameEl: 'Μέτριος', optionNameEn: 'Medium', qty: 1, unitPriceDelta: 0 },
              { groupId: 'mg-sugar-type', groupNameEl: 'Είδος Ζάχαρης', groupNameEn: 'Sugar Type', optionId: 'opt-sg-brown', optionNameEl: 'Καστανή Ζάχαρη', optionNameEn: 'Brown Sugar', qty: 1, unitPriceDelta: 0 },
            ],
          },
          {
            menuItemId: 'item-tyropita',
            deptId: 'dept-bakery',
            nameEl: 'Τυρόπιτα Χωριάτικη',
            nameEn: 'Traditional Feta Pie',
            qty: 1,
            unitPrice: 3.2,
            unitCost: 1.13,
            vatCategory: 'food_bakery',
            selections: [],
          },
        ],
      },
      {
        orderNum: 1002,
        hoursAgo: 3.5,
        orderType: 'dine_in',
        tableLabel: 'Τραπέζι 3',
        serverId: 'staff-server-2',
        serverName: 'Ελένη Κωνσταντίνου',
        method: 'eft_pos',
        tip: 1.5,
        items: [
          {
            menuItemId: 'item-freddo-cappuccino',
            deptId: 'dept-barista',
            nameEl: 'Freddo Cappuccino',
            nameEn: 'Freddo Cappuccino',
            qty: 2,
            unitPrice: 4.4,
            unitCost: 0.85,
            vatCategory: 'coffee_beverage',
            selections: [
              { groupId: 'mg-cold-foam', groupNameEl: 'Αφρόγαλα Freddo', groupNameEn: 'Freddo Cold Foam', optionId: 'opt-cf-oat', optionNameEl: 'Βρώμης (Oat)', optionNameEn: 'Oat Foam', qty: 1, unitPriceDelta: 0.6 },
              { groupId: 'mg-sweetness', groupNameEl: 'Γλυκύτητα', groupNameEn: 'Sweetness', optionId: 'opt-sw-0', optionNameEl: 'Σκέτος', optionNameEn: 'No Sugar', qty: 1, unitPriceDelta: 0 },
            ],
          },
          {
            menuItemId: 'item-avo-toast',
            deptId: 'dept-kitchen',
            nameEl: 'Αβοκάντο Τοστ & Αυγό Ποσέ',
            nameEn: 'Avocado Toast & Poached Egg',
            qty: 1,
            unitPrice: 8.5,
            unitCost: 2.44,
            vatCategory: 'food_bakery',
            selections: [],
          },
          {
            menuItemId: 'item-pancakes',
            deptId: 'dept-kitchen',
            nameEl: 'Pancakes Πραλίνα & Μπανάνα',
            nameEn: 'Praline & Banana Pancakes',
            qty: 1,
            unitPrice: 7.8,
            unitCost: 2.1,
            vatCategory: 'food_bakery',
            selections: [],
          },
        ],
      },
      {
        orderNum: 1003,
        hoursAgo: 2.4,
        orderType: 'takeaway',
        tableLabel: 'Πακέτο #1003',
        serverId: 'staff-server-1',
        serverName: 'Νίκος Παπαδόπουλος',
        method: 'cash',
        tip: 0.5,
        items: [
          {
            menuItemId: 'item-cappuccino',
            deptId: 'dept-barista',
            nameEl: 'Cappuccino',
            nameEn: 'Cappuccino',
            qty: 1,
            unitPrice: 4.3,
            unitCost: 0.95,
            vatCategory: 'coffee_beverage',
            selections: [
              { groupId: 'mg-size', groupNameEl: 'Μέγεθος / Δόση', groupNameEn: 'Size', optionId: 'opt-sz-lrg', optionNameEl: 'Μεγάλος (Τριπλός)', optionNameEn: 'Large', qty: 1, unitPriceDelta: 0.6 },
            ],
          },
          {
            menuItemId: 'item-croissant',
            deptId: 'dept-bakery',
            nameEl: 'Κρουασάν Βουτύρου',
            nameEn: 'Butter Croissant',
            qty: 2,
            unitPrice: 2.6,
            unitCost: 0.93,
            vatCategory: 'food_bakery',
            selections: [],
          },
        ],
      },
      {
        orderNum: 1004,
        hoursAgo: 1.5,
        orderType: 'dine_in',
        tableLabel: 'Πεζόδρομος 2',
        serverId: 'staff-server-2',
        serverName: 'Ελένη Κωνσταντίνου',
        method: 'apple_google_pay',
        tip: 1.0,
        items: [
          {
            menuItemId: 'item-club-sandwich',
            deptId: 'dept-kitchen',
            nameEl: 'Club Sandwich Κοτόπουλο',
            nameEn: 'Chicken Club Sandwich',
            qty: 1,
            unitPrice: 9.2,
            unitCost: 3.42,
            vatCategory: 'food_bakery',
            selections: [],
          },
          {
            menuItemId: 'item-orange-juice',
            deptId: 'dept-barista',
            nameEl: 'Φυσικός Χυμός Πορτοκάλι',
            nameEn: 'Fresh Orange Juice',
            qty: 2,
            unitPrice: 4.0,
            unitCost: 0.88,
            vatCategory: 'coffee_beverage',
            selections: [],
          },
          {
            menuItemId: 'item-bougatsa',
            deptId: 'dept-bakery',
            nameEl: 'Μπουγάτσα Κρέμα',
            nameEn: 'Cream Bougatsa',
            qty: 1,
            unitPrice: 3.5,
            unitCost: 1.2,
            vatCategory: 'food_bakery',
            selections: [],
          },
        ],
      },
      {
        orderNum: 1005,
        hoursAgo: 0.7,
        orderType: 'dine_in',
        tableLabel: 'Τραπέζι 5',
        serverId: 'staff-server-1',
        serverName: 'Νίκος Παπαδόπουλος',
        method: 'eft_pos',
        tip: 2.0,
        items: [
          {
            menuItemId: 'item-flat-white',
            deptId: 'dept-barista',
            nameEl: 'Flat White',
            nameEn: 'Flat White',
            qty: 2,
            unitPrice: 4.5,
            unitCost: 1.15,
            vatCategory: 'coffee_beverage',
            selections: [
              { groupId: 'mg-milk', groupNameEl: 'Επιλογή Γάλακτος', groupNameEn: 'Milk Choice', optionId: 'opt-mlk-oat', optionNameEl: 'Γάλα Βρώμης (Oat)', optionNameEn: 'Oat Milk', qty: 1, unitPriceDelta: 0.6 },
            ],
          },
          {
            menuItemId: 'item-cheesecake',
            deptId: 'dept-bakery',
            nameEl: 'Cheesecake Φράουλα',
            nameEn: 'Strawberry Cheesecake',
            qty: 1,
            unitPrice: 4.8,
            unitCost: 1.65,
            vatCategory: 'food_bakery',
            selections: [],
          },
        ],
      },
    ];

    for (const h of seedHistoricalOrders) {
      const orderId = `ord-seed-${h.orderNum}`;
      const createdAt = isoHoursAgo(h.hoursAgo, 0);
      const startedAt = isoHoursAgo(h.hoursAgo, -1);
      const readyAt = isoHoursAgo(h.hoursAgo, -5);
      const pickedAt = isoHoursAgo(h.hoursAgo, -6);
      const paidAt = isoHoursAgo(h.hoursAgo, -18);

      let subtotal = 0;
      let netTotal = 0;
      let vat13Net = 0;
      let vat13Amount = 0;
      let vat24Net = 0;
      let vat24Amount = 0;
      let totalCost = 0;

      const byDept = new Map<string, typeof h.items>();
      for (const it of h.items) {
        const list = byDept.get(it.deptId) ?? [];
        list.push(it);
        byDept.set(it.deptId, list);
      }

      for (const it of h.items) {
        const gross = roundCurrency(it.unitPrice * it.qty);
        const rate = getGreekVatRate(it.vatCategory, h.orderType);
        const { netAmount, vatAmount } = splitGrossAmount(gross, rate);
        subtotal = roundCurrency(subtotal + gross);
        netTotal = roundCurrency(netTotal + netAmount);
        totalCost = roundCurrency(totalCost + it.unitCost * it.qty);
        if (rate === 0.24) {
          vat24Net = roundCurrency(vat24Net + netAmount);
          vat24Amount = roundCurrency(vat24Amount + vatAmount);
        } else {
          vat13Net = roundCurrency(vat13Net + netAmount);
          vat13Amount = roundCurrency(vat13Amount + vatAmount);
        }
      }

      const vatTotal = roundCurrency(vat13Amount + vat24Amount);
      const grandTotal = subtotal;

      db.prepare(`
        INSERT INTO orders (
          id, order_number, order_type, table_id, table_label, server_id, server_name, customer_name,
          status, payment_status, document_type, mydata_mark,
          subtotal, net_total, vat_13_net, vat_13_amount, vat_24_net, vat_24_amount, vat_total,
          tip_total, grand_total, total_cost, paid_amount, notes, created_at, updated_at, paid_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, '', 'paid', 'paid', 'receipt', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)
      `).run(
        orderId,
        h.orderNum,
        h.orderType,
        h.tableLabel,
        h.serverId,
        h.serverName,
        generateMyDataMark(h.orderNum),
        subtotal,
        netTotal,
        vat13Net,
        vat13Amount,
        vat24Net,
        vat24Amount,
        vatTotal,
        h.tip,
        grandTotal,
        totalCost,
        grandTotal,
        createdAt,
        paidAt,
        paidAt
      );

      for (const [deptId, deptItems] of byDept.entries()) {
        const ticketId = `tkt-seed-${h.orderNum}-${deptId}`;
        db.prepare(`
          INSERT INTO station_tickets (
            id, order_id, order_number, department_id, table_id, table_label, order_type,
            server_id, server_name, status, created_at, started_at, ready_at, picked_up_at
          ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 'picked_up', ?, ?, ?, ?)
        `).run(
          ticketId,
          orderId,
          h.orderNum,
          deptId,
          h.tableLabel,
          h.orderType,
          h.serverId,
          h.serverName,
          createdAt,
          startedAt,
          readyAt,
          pickedAt
        );

        for (const it of deptItems) {
          const gross = roundCurrency(it.unitPrice * it.qty);
          const rate = getGreekVatRate(it.vatCategory, h.orderType);
          const { netAmount, vatAmount } = splitGrossAmount(gross, rate);
          db.prepare(`
            INSERT INTO order_items (
              id, order_id, ticket_id, menu_item_id, department_id, name_el, name_en,
              quantity, unit_price, unit_cost, total_price, total_cost, vat_rate, net_amount, vat_amount,
              selections_json, notes, checked_done, ingredient_deductions_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, '[]')
          `).run(
            crypto.randomUUID(),
            orderId,
            ticketId,
            it.menuItemId,
            it.deptId,
            it.nameEl,
            it.nameEn,
            it.qty,
            it.unitPrice,
            it.unitCost,
            gross,
            roundCurrency(it.unitCost * it.qty),
            rate,
            netAmount,
            vatAmount,
            JSON.stringify(it.selections)
          );
        }
      }

      db.prepare(`
        INSERT INTO payments (
          id, order_id, method, amount, tip_amount, tendered_amount, change_amount,
          provider_name, terminal_id, auth_code, card_last4, iris_reference, staff_id, staff_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        orderId,
        h.method,
        grandTotal,
        h.tip,
        h.method === 'cash' ? Math.ceil((grandTotal + h.tip) / 5) * 5 : null,
        h.method === 'cash' ? roundCurrency(Math.ceil((grandTotal + h.tip) / 5) * 5 - (grandTotal + h.tip)) : null,
        h.method === 'eft_pos' ? 'Viva.com EFT-POS' : h.method === 'iris' ? 'IRIS Payments GR' : h.method === 'apple_google_pay' ? 'Apple Pay / NFC' : null,
        h.method === 'eft_pos' ? 'VIVA-TID-4092' : null,
        h.method === 'eft_pos' || h.method === 'apple_google_pay' ? generateEftPosAuthCode() : null,
        h.method === 'eft_pos' ? '4821' : null,
        h.method === 'iris' ? generateIrisReference(h.orderNum) : null,
        h.serverId,
        h.serverName,
        paidAt
      );
    }

    // 10. Seed 1 active live dine-in order on Table Τ2 so the Floor Map & KDS are immediately vibrant
    const liveOrderId = 'ord-live-1006';
    const liveCreated = isoHoursAgo(0, 4);
    const lItem1Gross = 4.4;
    const lItem1Vat = splitGrossAmount(lItem1Gross, 0.24);
    const lItem2Gross = 8.5;
    const lItem2Vat = splitGrossAmount(lItem2Gross, 0.13);
    const lTotal = roundCurrency(lItem1Gross + lItem2Gross);
    const lNet = roundCurrency(lItem1Vat.netAmount + lItem2Vat.netAmount);
    const lVatTotal = roundCurrency(lItem1Vat.vatAmount + lItem2Vat.vatAmount);

    db.prepare(`
      INSERT INTO orders (
        id, order_number, order_type, table_id, table_label, server_id, server_name, customer_name,
        status, payment_status, document_type, mydata_mark,
        subtotal, net_total, vat_13_net, vat_13_amount, vat_24_net, vat_24_amount, vat_total,
        tip_total, grand_total, total_cost, paid_amount, notes, created_at, updated_at, paid_at
      ) VALUES (?, 1006, 'dine_in', 'tbl-t2', 'Τραπέζι 2', 'staff-server-1', 'Νίκος Παπαδόπουλος', '',
        'in_progress', 'unpaid', 'receipt', NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, 3.29, 0, 'Όχι πολύ πάγο στον καφέ', ?, ?, NULL)
    `).run(
      liveOrderId,
      lTotal,
      lNet,
      lItem2Vat.netAmount,
      lItem2Vat.vatAmount,
      lItem1Vat.netAmount,
      lItem1Vat.vatAmount,
      lVatTotal,
      lTotal,
      liveCreated,
      liveCreated
    );

    db.prepare(`
      INSERT INTO station_tickets (
        id, order_id, order_number, department_id, table_id, table_label, order_type,
        server_id, server_name, status, created_at, started_at, ready_at, picked_up_at
      ) VALUES ('tkt-live-barista', ?, 1006, 'dept-barista', 'tbl-t2', 'Τραπέζι 2', 'dine_in',
        'staff-server-1', 'Νίκος Παπαδόπουλος', 'preparing', ?, ?, NULL, NULL)
    `).run(liveOrderId, liveCreated, isoHoursAgo(0, 2));

    db.prepare(`
      INSERT INTO station_tickets (
        id, order_id, order_number, department_id, table_id, table_label, order_type,
        server_id, server_name, status, created_at, started_at, ready_at, picked_up_at
      ) VALUES ('tkt-live-kitchen', ?, 1006, 'dept-kitchen', 'tbl-t2', 'Τραπέζι 2', 'dine_in',
        'staff-server-1', 'Νίκος Παπαδόπουλος', 'queued', ?, NULL, NULL, NULL)
    `).run(liveOrderId, liveCreated);

    db.prepare(`
      INSERT INTO order_items (
        id, order_id, ticket_id, menu_item_id, department_id, name_el, name_en,
        quantity, unit_price, unit_cost, total_price, total_cost, vat_rate, net_amount, vat_amount,
        selections_json, notes, checked_done, ingredient_deductions_json
      ) VALUES (?, ?, 'tkt-live-barista', 'item-freddo-cappuccino', 'dept-barista', 'Freddo Cappuccino', 'Freddo Cappuccino',
        1, 4.4, 0.85, ?, 0.85, 0.24, ?, ?, ?, 'Λίγο πάγο', 0, '[]')
    `).run(
      crypto.randomUUID(),
      liveOrderId,
      lItem1Gross,
      lItem1Vat.netAmount,
      lItem1Vat.vatAmount,
      JSON.stringify([
        { groupId: 'mg-cold-foam', groupNameEl: 'Αφρόγαλα Freddo', groupNameEn: 'Freddo Cold Foam', optionId: 'opt-cf-oat', optionNameEl: 'Βρώμης (Oat)', optionNameEn: 'Oat Foam', qty: 1, unitPriceDelta: 0.6 },
        { groupId: 'mg-sweetness', groupNameEl: 'Γλυκύτητα', groupNameEn: 'Sweetness', optionId: 'opt-sw-2', optionNameEl: 'Μέτριος', optionNameEn: 'Medium', qty: 1, unitPriceDelta: 0 },
        { groupId: 'mg-sugar-type', groupNameEl: 'Είδος Ζάχαρης', groupNameEn: 'Sugar Type', optionId: 'opt-sg-brown', optionNameEl: 'Καστανή Ζάχαρη', optionNameEn: 'Brown Sugar', qty: 1, unitPriceDelta: 0 },
      ])
    );

    db.prepare(`
      INSERT INTO order_items (
        id, order_id, ticket_id, menu_item_id, department_id, name_el, name_en,
        quantity, unit_price, unit_cost, total_price, total_cost, vat_rate, net_amount, vat_amount,
        selections_json, notes, checked_done, ingredient_deductions_json
      ) VALUES (?, ?, 'tkt-live-kitchen', 'item-avo-toast', 'dept-kitchen', 'Αβοκάντο Τοστ & Αυγό Ποσέ', 'Avocado Toast & Poached Egg',
        1, 8.5, 2.44, ?, 2.44, 0.13, ?, ?, '[]', 'Χωρίς πιπέρι', 0, '[]')
    `).run(
      crypto.randomUUID(),
      liveOrderId,
      lItem2Gross,
      lItem2Vat.netAmount,
      lItem2Vat.vatAmount
    );

    db.prepare(`
      UPDATE floor_tables SET status = 'occupied', active_order_id = ? WHERE id = 'tbl-t2'
    `).run(liveOrderId);

    // Seed initial inventory restock movement for audit log clarity
    db.prepare(`
      INSERT INTO inventory_movements
        (id, ingredient_id, delta, previous_stock, new_stock, reason, reference_id, note, staff_id, staff_name, created_at)
      VALUES (?, 'ing-espresso-beans', 2000, 800, 2800, 'restock', NULL, 'Πρωινή παραλαβή Taf Coffee', 'staff-manager-1', 'Μαρία Νικολάου', ?)
    `).run(crypto.randomUUID(), isoHoursAgo(5, 0));

    db.prepare(`
      INSERT INTO inventory_movements
        (id, ingredient_id, delta, previous_stock, new_stock, reason, reference_id, note, staff_id, staff_name, created_at)
      VALUES (?, 'ing-oat-milk', 2000, 0, 2000, 'restock', NULL, 'Παραλαβή Oatly Barista', 'staff-manager-1', 'Μαρία Νικολάου', ?)
    `).run(crypto.randomUUID(), isoHoursAgo(5, 0));
  });

  seedVendorsIfEmpty();
}
