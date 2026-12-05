import { getDb } from './connection.js';

export function initSchema(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL,
      store_subtitle TEXT NOT NULL,
      afm TEXT NOT NULL,
      doy TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      eft_pos_provider TEXT NOT NULL,
      iris_merchant_id TEXT NOT NULL,
      snow_enabled INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      color TEXT NOT NULL,
      icon TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      pin TEXT NOT NULL UNIQUE,
      active INTEGER NOT NULL DEFAULT 1,
      avatar_color TEXT NOT NULL,
      hourly_rate REAL NOT NULL DEFAULT 7.5
    );

    CREATE TABLE IF NOT EXISTS staff_shifts (
      id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      staff_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department_id TEXT,
      hourly_rate REAL NOT NULL DEFAULT 7.5,
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      break_started_at TEXT,
      break_minutes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS daily_closings (
      id TEXT PRIMARY KEY,
      business_date TEXT NOT NULL,
      closed_by_staff_id TEXT,
      closed_by_staff_name TEXT NOT NULL,
      closed_at TEXT NOT NULL,
      total_revenue REAL NOT NULL,
      net_revenue REAL NOT NULL,
      vat_13_total REAL NOT NULL,
      vat_24_total REAL NOT NULL,
      total_vat REAL NOT NULL,
      total_cogs REAL NOT NULL,
      gross_profit REAL NOT NULL,
      gross_margin_pct REAL NOT NULL,
      labor_cost REAL NOT NULL,
      labor_pct REAL NOT NULL,
      wastage_cost REAL NOT NULL,
      net_operating_profit REAL NOT NULL,
      total_orders INTEGER NOT NULL,
      paid_orders INTEGER NOT NULL,
      voided_orders INTEGER NOT NULL,
      average_ticket_value REAL NOT NULL,
      tips_total REAL NOT NULL,
      cash_expected REAL NOT NULL,
      cash_counted REAL NOT NULL,
      cash_variance REAL NOT NULL,
      eft_pos_total REAL NOT NULL,
      iris_total REAL NOT NULL,
      wallet_total REAL NOT NULL,
      total_staff_hours REAL NOT NULL,
      shifts_count INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      top_products_json TEXT NOT NULL DEFAULT '[]',
      restock_items_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS floor_tables (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      zone TEXT NOT NULL,
      seats INTEGER NOT NULL DEFAULT 2,
      pos_x INTEGER NOT NULL DEFAULT 0,
      pos_y INTEGER NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 120,
      height INTEGER NOT NULL DEFAULT 90,
      shape TEXT NOT NULL DEFAULT 'rect',
      status TEXT NOT NULL DEFAULT 'available',
      active_order_id TEXT
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      contact_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      afm TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'general',
      lead_time_days INTEGER NOT NULL DEFAULT 1,
      payment_terms TEXT NOT NULL DEFAULT '30 ημέρες',
      min_order_eur REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      current_stock REAL NOT NULL DEFAULT 0,
      min_threshold REAL NOT NULL DEFAULT 0,
      par_level REAL NOT NULL DEFAULT 0,
      cost_per_unit REAL NOT NULL DEFAULT 0,
      vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL,
      supplier TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      delta REAL NOT NULL,
      previous_stock REAL NOT NULL,
      new_stock REAL NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      staff_id TEXT,
      staff_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_categories (
      id TEXT PRIMARY KEY,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'Coffee',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS modifier_groups (
      id TEXT PRIMARY KEY,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      selection_type TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'standard',
      required INTEGER NOT NULL DEFAULT 0,
      min_select INTEGER NOT NULL DEFAULT 0,
      max_select INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS modifier_options (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      price_delta REAL NOT NULL DEFAULT 0,
      size_multiplier REAL,
      multiplier_value REAL,
      is_default INTEGER NOT NULL DEFAULT 0,
      max_qty INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS modifier_option_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      option_id TEXT NOT NULL REFERENCES modifier_options(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      scales_with_size INTEGER NOT NULL DEFAULT 0,
      replaces_ingredient_id TEXT
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE RESTRICT,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_el TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      prep_notes_el TEXT NOT NULL DEFAULT '',
      prep_notes_en TEXT NOT NULL DEFAULT '',
      prep_time_minutes INTEGER NOT NULL DEFAULT 3,
      base_price REAL NOT NULL,
      vat_category TEXT NOT NULL DEFAULT 'coffee_beverage',
      accent_color TEXT NOT NULL DEFAULT '#b45309',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_item_recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      scales_with_size INTEGER NOT NULL DEFAULT 0,
      takeaway_only INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_item_modifier_groups (
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      modifier_group_id TEXT NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (menu_item_id, modifier_group_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number INTEGER NOT NULL,
      order_type TEXT NOT NULL,
      table_id TEXT REFERENCES floor_tables(id) ON DELETE SET NULL,
      table_label TEXT NOT NULL,
      server_id TEXT,
      server_name TEXT NOT NULL,
      customer_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      document_type TEXT NOT NULL DEFAULT 'receipt',
      customer_vat_number TEXT,
      customer_company_name TEXT,
      mydata_mark TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      net_total REAL NOT NULL DEFAULT 0,
      vat_13_net REAL NOT NULL DEFAULT 0,
      vat_13_amount REAL NOT NULL DEFAULT 0,
      vat_24_net REAL NOT NULL DEFAULT 0,
      vat_24_amount REAL NOT NULL DEFAULT 0,
      vat_total REAL NOT NULL DEFAULT 0,
      tip_total REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS station_tickets (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      order_number INTEGER NOT NULL,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      table_id TEXT,
      table_label TEXT NOT NULL,
      order_type TEXT NOT NULL,
      server_id TEXT,
      server_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL,
      started_at TEXT,
      ready_at TEXT,
      picked_up_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      ticket_id TEXT REFERENCES station_tickets(id) ON DELETE SET NULL,
      menu_item_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      name_el TEXT NOT NULL,
      name_en TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      unit_cost REAL NOT NULL,
      total_price REAL NOT NULL,
      total_cost REAL NOT NULL,
      vat_rate REAL NOT NULL,
      net_amount REAL NOT NULL,
      vat_amount REAL NOT NULL,
      selections_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      checked_done INTEGER NOT NULL DEFAULT 0,
      ingredient_deductions_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      tip_amount REAL NOT NULL DEFAULT 0,
      tendered_amount REAL,
      change_amount REAL,
      provider_name TEXT,
      terminal_id TEXT,
      auth_code TEXT,
      card_last4 TEXT,
      iris_reference TEXT,
      staff_id TEXT,
      staff_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_movements_ingredient ON inventory_movements(ingredient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_dept_status ON station_tickets(department_id, status);
    CREATE TABLE IF NOT EXISTS department_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_dept_id TEXT,
      target_channel TEXT NOT NULL DEFAULT 'ALL',
      body TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_configs (
      module_id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      encrypted_secrets_json TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_sessions (
      session_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      mode TEXT NOT NULL,
      provider TEXT NOT NULL,
      amount REAL NOT NULL,
      tip_amount REAL NOT NULL DEFAULT 0,
      document_type TEXT NOT NULL DEFAULT 'receipt',
      customer_vat_number TEXT,
      customer_company_name TEXT,
      staff_id TEXT,
      staff_name TEXT NOT NULL DEFAULT 'Staff',
      status TEXT NOT NULL DEFAULT 'connecting',
      qr_payload TEXT,
      external_ref TEXT,
      auth_code TEXT,
      card_last4 TEXT,
      message TEXT,
      settled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_created ON department_messages(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
  `);

  // Safe live migrations for existing SQLite files (zero data loss)
  const ingCols = db.prepare('PRAGMA table_info(ingredients)').all() as { name: string }[];
  if (!ingCols.some((c) => c.name === 'vendor_id')) {
    db.exec('ALTER TABLE ingredients ADD COLUMN vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL;');
  }
  const settingsCols = db.prepare('PRAGMA table_info(store_settings)').all() as { name: string }[];
  if (!settingsCols.some((c) => c.name === 'snow_enabled')) {
    db.exec('ALTER TABLE store_settings ADD COLUMN snow_enabled INTEGER NOT NULL DEFAULT 0;');
  }

  const ordCols = db.prepare('PRAGMA table_info(orders)').all() as { name: string }[];
  const ensureOrderCol = (name: string, def: string) => {
    if (!ordCols.some((c) => c.name === name)) {
      db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${def};`);
    }
  };
  ensureOrderCol('mydata_uid', 'TEXT');
  ensureOrderCol('mydata_qr_url', 'TEXT');
  ensureOrderCol('mydata_status', "TEXT NOT NULL DEFAULT 'none'");
  ensureOrderCol('mydata_error', 'TEXT');
  ensureOrderCol('mydata_xml', 'TEXT');
}
