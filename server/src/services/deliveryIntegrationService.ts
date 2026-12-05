import crypto from 'node:crypto';
import { getDb, toPlain, toPlainArray } from '../db/connection.js';
import { roundCurrency } from '@roastline/shared';
import type {
  DeliveryChannelConfig,
  DeliveryConnectionType,
  DeliveryPlatform,
  IntegrationMode,
  Order,
} from '@roastline/shared';
import { decryptSecrets, encryptSecrets, maskSecret } from './cryptoVault.js';
import { createOrAppendOrder, getOrderById } from './orderService.js';
import { listMenuItems } from './menuService.js';
import { listIngredients } from './inventoryService.js';

interface DeliveryInternalRow {
  platform: DeliveryPlatform;
  name: string;
  enabled: boolean;
  mode: IntegrationMode;
  connectionType: DeliveryConnectionType;
  apiBaseUrl: string;
  commissionPct: number;
  autoAccept: boolean;
  autoPush86: boolean;
  storeExternalId: string;
  apiKey: string;
  webhookSecret: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

const DEFAULT_BASE_URLS: Record<DeliveryPlatform, Record<DeliveryConnectionType, string>> = {
  efood: {
    direct_partner_api: 'https://api.e-food.gr/partner/v1',
    deliverect: 'https://api.deliverect.com',
    otter: 'https://api.tryotter.com/v1',
    custom_webhook: '',
  },
  wolt: {
    direct_partner_api: 'https://pos-integration-service.wolt.com',
    deliverect: 'https://api.deliverect.com',
    otter: 'https://api.tryotter.com/v1',
    custom_webhook: '',
  },
  box: {
    direct_partner_api: 'https://api.box.gr/partner/v1',
    deliverect: 'https://api.deliverect.com',
    otter: 'https://api.tryotter.com/v1',
    custom_webhook: '',
  },
  direct_web: {
    direct_partner_api: '',
    deliverect: '',
    otter: '',
    custom_webhook: '',
  },
};

export function ensureDefaultDeliveryChannels(): void {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM delivery_channels').get() as { c: number }).c;
  if (count > 0) return;
  const now = new Date().toISOString();
  const defaults: [DeliveryPlatform, string, number, number, string][] = [
    ['efood', 'efood Greece', 1, 24, DEFAULT_BASE_URLS.efood.direct_partner_api],
    ['wolt', 'Wolt Greece', 1, 26, DEFAULT_BASE_URLS.wolt.direct_partner_api],
    ['box', 'BOX (Cosmote)', 1, 18, DEFAULT_BASE_URLS.box.direct_partner_api],
    ['direct_web', 'Direct Click & Collect (0% Comm.)', 1, 0, ''],
  ];
  const ins = db.prepare(`
    INSERT OR IGNORE INTO delivery_channels
      (platform, name, enabled, mode, connection_type, api_base_url, commission_pct, auto_accept, auto_push_86, store_external_id, encrypted_secrets_json, updated_at)
    VALUES (?, ?, ?, 'demo', 'direct_partner_api', ?, ?, 1, 1, ?, '', ?)
  `);
  for (const [platform, name, enabled, comm, url] of defaults) {
    ins.run(platform, name, enabled, url, comm, `ROASTLINE-${platform.toUpperCase()}`, now);
  }
}

function getDeliveryChannelInternal(platform: DeliveryPlatform): DeliveryInternalRow {
  ensureDefaultDeliveryChannels();
  const row = getDb().prepare('SELECT * FROM delivery_channels WHERE platform = ?').get(platform);
  if (!row) throw new Error(`Delivery platform ${platform} not found`);
  const r = toPlain<Record<string, unknown>>(row);
  const secrets = decryptSecrets(String(r.encrypted_secrets_json ?? ''));
  const connType = (r.connection_type as DeliveryConnectionType) || 'direct_partner_api';
  const envPrefix = platform.toUpperCase();
  return {
    platform,
    name: String(r.name),
    enabled: Boolean(r.enabled),
    mode: ((process.env[`${envPrefix}_MODE`] as IntegrationMode) || (r.mode as IntegrationMode) || 'demo'),
    connectionType: connType,
    apiBaseUrl: String(process.env[`${envPrefix}_API_URL`] || r.api_base_url || DEFAULT_BASE_URLS[platform][connType] || ''),
    commissionPct: Number(r.commission_pct) || 0,
    autoAccept: Boolean(r.auto_accept),
    autoPush86: r.auto_push_86 !== undefined ? Boolean(r.auto_push_86) : true,
    storeExternalId: String(process.env[`${envPrefix}_STORE_ID`] || r.store_external_id || ''),
    apiKey: String(process.env[`${envPrefix}_API_KEY`] || secrets.apiKey || ''),
    webhookSecret: String(process.env[`${envPrefix}_WEBHOOK_SECRET`] || secrets.webhookSecret || ''),
    lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : null,
    lastTestStatus: (r.last_test_status as 'ok' | 'error' | null) ?? null,
    lastTestMessage: r.last_test_message ? String(r.last_test_message) : null,
  };
}

export function listDeliveryChannelsPublic(): DeliveryChannelConfig[] {
  ensureDefaultDeliveryChannels();
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT platform FROM delivery_channels ORDER BY commission_pct DESC').all()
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

  return rows.map((row) => {
    const c = getDeliveryChannelInternal(String(row.platform) as DeliveryPlatform);
    const st = statsMap.get(c.platform) ?? { cnt: 0, gross: 0, comm: 0 };
    const commToday = st.comm > 0 ? st.comm : roundCurrency((st.gross * c.commissionPct) / 100);
    return {
      platform: c.platform,
      name: c.name,
      enabled: c.enabled,
      mode: c.mode,
      connectionType: c.connectionType,
      apiBaseUrl: c.apiBaseUrl,
      commissionPct: c.commissionPct,
      autoAccept: c.autoAccept,
      autoPush86: c.autoPush86,
      storeExternalId: c.storeExternalId,
      hasApiKey: Boolean(c.apiKey),
      apiKeyPreview: maskSecret(c.apiKey),
      hasWebhookSecret: Boolean(c.webhookSecret),
      webhookSecretPreview: maskSecret(c.webhookSecret),
      webhookUrl: `/api/webhooks/delivery/${c.platform}`,
      lastTestedAt: c.lastTestedAt,
      lastTestStatus: c.lastTestStatus,
      lastTestMessage: c.lastTestMessage,
      ordersToday: st.cnt,
      grossToday: st.gross,
      commissionToday: commToday,
      netToday: roundCurrency(Math.max(0, st.gross - commToday)),
    };
  });
}

export function updateDeliveryChannelConfig(
  platform: DeliveryPlatform,
  patch: Partial<{
    enabled: boolean;
    mode: IntegrationMode;
    connectionType: DeliveryConnectionType;
    apiBaseUrl: string;
    commissionPct: number;
    autoAccept: boolean;
    autoPush86: boolean;
    storeExternalId: string;
    apiKey: string;
    webhookSecret: string;
  }>
): DeliveryChannelConfig {
  const cur = getDeliveryChannelInternal(platform);
  const nextConn = patch.connectionType ?? cur.connectionType;
  const nextApiUrl =
    patch.apiBaseUrl !== undefined
      ? patch.apiBaseUrl.trim()
      : patch.connectionType && patch.connectionType !== cur.connectionType
      ? DEFAULT_BASE_URLS[platform][nextConn]
      : cur.apiBaseUrl;

  const nextSecrets: Record<string, string> = {
    apiKey: patch.apiKey !== undefined && patch.apiKey.trim() !== '' ? patch.apiKey.trim() : cur.apiKey,
    webhookSecret:
      patch.webhookSecret !== undefined && patch.webhookSecret.trim() !== ''
        ? patch.webhookSecret.trim()
        : cur.webhookSecret,
  };

  getDb()
    .prepare(`
      UPDATE delivery_channels
      SET enabled = ?, mode = ?, connection_type = ?, api_base_url = ?, commission_pct = ?,
          auto_accept = ?, auto_push_86 = ?, store_external_id = ?, encrypted_secrets_json = ?, updated_at = ?
      WHERE platform = ?
    `)
    .run(
      (patch.enabled ?? cur.enabled) ? 1 : 0,
      patch.mode ?? cur.mode,
      nextConn,
      nextApiUrl,
      patch.commissionPct ?? cur.commissionPct,
      (patch.autoAccept ?? cur.autoAccept) ? 1 : 0,
      (patch.autoPush86 ?? cur.autoPush86) ? 1 : 0,
      (patch.storeExternalId ?? cur.storeExternalId).trim(),
      encryptSecrets(nextSecrets),
      new Date().toISOString(),
      platform
    );

  return listDeliveryChannelsPublic().find((c) => c.platform === platform)!;
}

function recordDeliveryTest(platform: DeliveryPlatform, status: 'ok' | 'error', message: string): void {
  getDb()
    .prepare('UPDATE delivery_channels SET last_tested_at = ?, last_test_status = ?, last_test_message = ? WHERE platform = ?')
    .run(new Date().toISOString(), status, message, platform);
}

/**
 * Real live connectivity test against Wolt / efood / BOX / Deliverect / Otter APIs.
 */
export async function testDeliveryChannelConnection(platform: DeliveryPlatform): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
  channel: DeliveryChannelConfig;
}> {
  const cfg = getDeliveryChannelInternal(platform);
  const start = Date.now();

  if (cfg.mode === 'demo' || platform === 'direct_web') {
    const msg =
      platform === 'direct_web'
        ? 'Direct Click & Collect ενεργό (0% προμήθεια — έτοιμο για web παραγγελίες).'
        : `Demo Mode ενεργό για ${cfg.name} (${cfg.connectionType}). Αλλάξτε σε Sandbox ή Production και εισάγετε API Key για ζωντανή σύνδεση.`;
    recordDeliveryTest(platform, 'ok', msg);
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: msg,
      channel: listDeliveryChannelsPublic().find((c) => c.platform === platform)!,
    };
  }

  if (!cfg.apiBaseUrl || !cfg.apiKey || !cfg.storeExternalId) {
    const msg = 'Απαιτούνται API Base URL, Store/Venue External ID και API Key για Sandbox/Production σύνδεση.';
    recordDeliveryTest(platform, 'error', msg);
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: msg,
      channel: listDeliveryChannelsPublic().find((c) => c.platform === platform)!,
    };
  }

  const base = cfg.apiBaseUrl.replace(/\/$/, '');
  const probeUrl =
    cfg.connectionType === 'deliverect'
      ? `${base}/locations/${encodeURIComponent(cfg.storeExternalId)}`
      : platform === 'wolt'
      ? `${base}/venues/${encodeURIComponent(cfg.storeExternalId)}/status`
      : `${base}/stores/${encodeURIComponent(cfg.storeExternalId)}/status`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(platform === 'wolt' && cfg.connectionType === 'direct_partner_api'
      ? { 'WOLT-API-KEY': cfg.apiKey }
      : { Authorization: `Bearer ${cfg.apiKey}` }),
  };

  try {
    const res = await fetch(probeUrl, { method: 'GET', headers, signal: AbortSignal.timeout(7000) });
    const latencyMs = Date.now() - start;
    if (res.ok) {
      const msg = `Επιτυχής ζωντανή σύνδεση ${cfg.name} (${cfg.mode.toUpperCase()} • HTTP ${res.status}, ${latencyMs}ms).`;
      recordDeliveryTest(platform, 'ok', msg);
      return { ok: true, latencyMs, message: msg, channel: listDeliveryChannelsPublic().find((c) => c.platform === platform)! };
    }
    const text = (await res.text().catch(() => '')).slice(0, 140);
    const msg = `${cfg.name} API απέρριψε το αίτημα (HTTP ${res.status}): ${text || 'Ελέγξτε API Key & Venue ID'}`;
    recordDeliveryTest(platform, 'error', msg);
    return { ok: false, latencyMs, message: msg, channel: listDeliveryChannelsPublic().find((c) => c.platform === platform)! };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const msg = `Αδυναμία επικοινωνίας με ${probeUrl}: ${err instanceof Error ? err.message : 'Network error'}`;
    recordDeliveryTest(platform, 'error', msg);
    return { ok: false, latencyMs, message: msg, channel: listDeliveryChannelsPublic().find((c) => c.platform === platform)! };
  }
}

/**
 * Verifies HMAC-SHA256 webhook signatures from Wolt / Deliverect / efood / BOX when configured in Sandbox/Production.
 */
export function verifyDeliveryWebhookSignature(
  platform: DeliveryPlatform,
  rawBody: string,
  headers: Record<string, string | string[] | undefined>
): { valid: boolean; reason?: string } {
  const cfg = getDeliveryChannelInternal(platform);
  if (cfg.mode === 'demo' || !cfg.webhookSecret) {
    return { valid: true };
  }

  const sigHeader =
    headers['x-wolt-signature'] ||
    headers['x-deliverect-signature'] ||
    headers['x-efood-signature'] ||
    headers['x-box-signature'] ||
    headers['x-hub-signature-256'] ||
    headers['x-webhook-signature'];

  const provided = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (!provided) {
    return { valid: false, reason: 'Missing HMAC signature header in production/sandbox mode' };
  }

  const cleanProvided = provided.replace(/^sha256=/i, '').trim();
  const expectedHex = crypto.createHmac('sha256', cfg.webhookSecret).update(rawBody, 'utf8').digest('hex');

  try {
    const a = Buffer.from(cleanProvided, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true };
    }
  } catch {
    // fallback compare base64
    const expectedB64 = crypto.createHmac('sha256', cfg.webhookSecret).update(rawBody, 'utf8').digest('base64');
    if (cleanProvided === expectedB64) return { valid: true };
  }

  return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature' };
}

/**
 * Normalizes incoming real payloads from Wolt Venue API, Deliverect, efood POS API, BOX, or Roastline direct format.
 */
function normalizeIncomingPayload(
  platform: DeliveryPlatform,
  body: Record<string, unknown>
): {
  externalOrderId: string;
  customerName: string;
  notes: string;
  items: { menuItemId: string; quantity: number }[];
} {
  const menu = listMenuItems().filter((m) => m.active);
  const byId = new Map(menu.map((m) => [m.id.toLowerCase(), m]));
  const byPlu = new Map(menu.filter((m) => m.externalPlu).map((m) => [m.externalPlu!.toLowerCase(), m]));

  const matchItem = (pluOrId?: string, name?: string) => {
    if (pluOrId) {
      const k = pluOrId.toLowerCase().trim();
      if (byPlu.has(k)) return byPlu.get(k)!;
      if (byId.has(k)) return byId.get(k)!;
    }
    if (name) {
      const lower = name.toLowerCase().trim();
      const found = menu.find(
        (m) =>
          m.nameEl.toLowerCase() === lower ||
          m.nameEn.toLowerCase() === lower ||
          m.nameEn.toLowerCase().includes(lower) ||
          lower.includes(m.nameEn.toLowerCase())
      );
      if (found) return found;
    }
    return menu[0] ?? null;
  };

  // Detect raw items array across Wolt (`items`), Deliverect (`items`), efood/BOX (`products`)
  const rawList = (Array.isArray(body.items)
    ? body.items
    : Array.isArray(body.products)
    ? body.products
    : []) as Record<string, unknown>[];

  const mappedItems: { menuItemId: string; quantity: number }[] = [];
  for (const raw of rawList) {
    const plu = String(raw.menuItemId || raw.plu || raw.pos_id || raw.sku || raw.code || '');
    const name = String(raw.name || raw.title || '');
    const qty = Math.max(1, Number(raw.quantity ?? raw.count ?? 1) || 1);
    const matched = matchItem(plu, name);
    if (matched) {
      mappedItems.push({ menuItemId: matched.id, quantity: qty });
    }
  }

  const externalOrderId = String(
    body.externalOrderCode ||
      body.id ||
      body._id ||
      body.order_id ||
      body.channelOrderDisplayId ||
      body.order_number ||
      `${platform.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
  );

  const customerObj = (body.customer && typeof body.customer === 'object'
    ? (body.customer as Record<string, unknown>)
    : null);
  const customerName = String(
    body.customerName ||
      body.consumer_name ||
      body.customer_name ||
      customerObj?.name ||
      `${platform.toUpperCase()} #${externalOrderId.slice(-4)}`
  );

  const notes = String(
    body.notes || body.consumer_comment || body.note || body.comments || `Delivery via ${platform.toUpperCase()} (${externalOrderId})`
  );

  return { externalOrderId, customerName, notes, items: mappedItems };
}

export async function ingestDeliveryWebhookOrder(
  platform: DeliveryPlatform,
  body: Record<string, unknown>
): Promise<{ order: Order; externalAcceptStatus: string }> {
  const cfg = getDeliveryChannelInternal(platform);
  if (!cfg.enabled) {
    throw new Error(`Το κανάλι ${cfg.name} είναι απενεργοποιημένο.`);
  }

  const normalized = normalizeIncomingPayload(platform, body);
  let items = normalized.items;

  // If empty payload in demo mode (manual "Simulate" button click), pick 2 real active menu items
  if (items.length === 0) {
    if (cfg.mode !== 'demo') {
      throw new Error('Incoming delivery webhook contained zero mappable menu items. Check External PLU mappings.');
    }
    const menu = listMenuItems().filter((m) => m.active);
    if (menu.length === 0) throw new Error('No active menu items available');
    const coffee = menu.find((m) => m.departmentId === 'dept-barista') ?? menu[0];
    const food = menu.find((m) => m.departmentId !== 'dept-barista') ?? menu[Math.min(1, menu.length - 1)];
    items = [
      { menuItemId: coffee.id, quantity: 2 },
      ...(food && food.id !== coffee.id ? [{ menuItemId: food.id, quantity: 1 }] : []),
    ];
  }

  const labelPrefix = platform === 'efood' ? 'efood' : platform === 'wolt' ? 'Wolt' : platform === 'box' ? 'BOX' : 'Web';
  const order = createOrAppendOrder({
    orderType: 'takeaway',
    tableId: null,
    serverId: null,
    serverName: cfg.name,
    customerName: normalized.customerName,
    notes: normalized.notes,
    channel: platform,
    commissionRate: cfg.commissionPct,
    items: items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity, selections: [] })),
  });

  const displayLabel = `${labelPrefix} • ${normalized.customerName.replace(new RegExp(`^${labelPrefix}\\s*`, 'i'), '')}`;
  getDb()
    .prepare('UPDATE orders SET table_label = ?, external_order_id = ? WHERE id = ?')
    .run(displayLabel, normalized.externalOrderId, order.id);
  getDb()
    .prepare('UPDATE station_tickets SET table_label = ? WHERE order_id = ?')
    .run(displayLabel, order.id);

  let externalAcceptStatus = 'demo_accepted';
  if (cfg.autoAccept && cfg.mode !== 'demo' && cfg.apiBaseUrl && cfg.apiKey) {
    externalAcceptStatus = await sendOutboundOrderStatus(cfg, normalized.externalOrderId, 'accepted');
  }

  return { order: getOrderById(order.id)!, externalAcceptStatus };
}

async function sendOutboundOrderStatus(
  cfg: DeliveryInternalRow,
  externalOrderId: string,
  status: 'accepted' | 'ready'
): Promise<string> {
  if (!cfg.apiBaseUrl || !cfg.apiKey || cfg.mode === 'demo') return 'skipped_demo';
  const base = cfg.apiBaseUrl.replace(/\/$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(cfg.platform === 'wolt' && cfg.connectionType === 'direct_partner_api'
      ? { 'WOLT-API-KEY': cfg.apiKey }
      : { Authorization: `Bearer ${cfg.apiKey}` }),
  };

  try {
    let url = `${base}/orders/${encodeURIComponent(externalOrderId)}/${status === 'accepted' ? 'accept' : 'ready'}`;
    let method = 'PUT';
    let payload: Record<string, unknown> = { status };

    if (cfg.connectionType === 'deliverect') {
      url = `${base}/orderStatus/${encodeURIComponent(externalOrderId)}`;
      method = 'POST';
      payload = { orderId: externalOrderId, status: status === 'accepted' ? 20 : 70 };
    }

    const res = await fetch(url, {
      method,
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    return res.ok ? `synced_http_${res.status}` : `failed_http_${res.status}`;
  } catch (err) {
    return `error_${err instanceof Error ? err.message.slice(0, 40) : 'network'}`;
  }
}

/**
 * Automatically notifies Wolt / efood / BOX / Deliverect when a delivery order becomes Ready in KDS.
 */
export async function notifyDeliveryOrderReadyIfApplicable(orderId: string): Promise<void> {
  const row = getDb()
    .prepare('SELECT channel, external_order_id FROM orders WHERE id = ?')
    .get(orderId) as { channel?: string; external_order_id?: string | null } | undefined;
  if (!row?.external_order_id) return;
  if (!row.channel || !['efood', 'wolt', 'box'].includes(row.channel)) return;
  const cfg = getDeliveryChannelInternal(row.channel as DeliveryPlatform);
  if (cfg.mode === 'demo') return;
  await sendOutboundOrderStatus(cfg, row.external_order_id, 'ready');
}

export function getAuto86SyncStatus(): {
  outOfStockIngredients: { id: string; nameEl: string; nameEn: string }[];
  autoDisabledMenuItems: { id: string; externalPlu: string; nameEl: string; nameEn: string; missingEl: string[] }[];
} {
  const ings = listIngredients();
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const oosIngs = ings
    .filter((i) => i.currentStock <= 0.001)
    .map((i) => ({ id: i.id, nameEl: i.nameEl, nameEn: i.nameEn }));

  const menu = listMenuItems().filter((m) => m.active);
  const disabled: { id: string; externalPlu: string; nameEl: string; nameEn: string; missingEl: string[] }[] = [];
  for (const m of menu) {
    const missing = m.recipe
      .filter((r) => (ingMap.get(r.ingredientId)?.currentStock ?? 0) < r.quantity)
      .map((r) => ingMap.get(r.ingredientId)?.nameEl ?? r.ingredientId);
    if (missing.length > 0) {
      disabled.push({
        id: m.id,
        externalPlu: m.externalPlu || m.id,
        nameEl: m.nameEl,
        nameEn: m.nameEn,
        missingEl: missing,
      });
    }
  }
  return { outOfStockIngredients: oosIngs, autoDisabledMenuItems: disabled };
}

/**
 * Pushes real Out-of-Stock (Auto-86) item availability to Wolt / Deliverect / efood / BOX APIs.
 */
export async function pushAuto86ToPlatform(platform: DeliveryPlatform): Promise<{
  ok: boolean;
  mode: IntegrationMode;
  pushedCount: number;
  message: string;
}> {
  const cfg = getDeliveryChannelInternal(platform);
  const { autoDisabledMenuItems } = getAuto86SyncStatus();

  if (cfg.mode === 'demo' || platform === 'direct_web') {
    return {
      ok: true,
      mode: cfg.mode,
      pushedCount: autoDisabledMenuItems.length,
      message: `Demo/Local sync: ${autoDisabledMenuItems.length} είδη εκτός αποθέματος έτοιμα για αποστολή στο ${cfg.name}.`,
    };
  }

  if (!cfg.apiBaseUrl || !cfg.apiKey || !cfg.storeExternalId) {
    return {
      ok: false,
      mode: cfg.mode,
      pushedCount: 0,
      message: 'Ελλιπή στοιχεία σύνδεσης (API URL, Store ID ή API Key).',
    };
  }

  const base = cfg.apiBaseUrl.replace(/\/$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(platform === 'wolt' && cfg.connectionType === 'direct_partner_api'
      ? { 'WOLT-API-KEY': cfg.apiKey }
      : { Authorization: `Bearer ${cfg.apiKey}` }),
  };

  try {
    const url =
      cfg.connectionType === 'deliverect'
        ? `${base}/catalog/snooze`
        : platform === 'wolt'
        ? `${base}/venues/${encodeURIComponent(cfg.storeExternalId)}/items`
        : `${base}/stores/${encodeURIComponent(cfg.storeExternalId)}/availability`;

    const payload =
      cfg.connectionType === 'deliverect'
        ? {
            locationId: cfg.storeExternalId,
            operations: autoDisabledMenuItems.map((i) => ({ plu: i.externalPlu, action: 'snooze' })),
          }
        : {
            data: autoDisabledMenuItems.map((i) => ({ external_id: i.externalPlu, enabled: false })),
          };

    const res = await fetch(url, {
      method: platform === 'wolt' ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      return {
        ok: true,
        mode: cfg.mode,
        pushedCount: autoDisabledMenuItems.length,
        message: `Απεστάλησαν επιτυχώς ${autoDisabledMenuItems.length} παύσεις προϊόντων στο ${cfg.name} (HTTP ${res.status}).`,
      };
    }
    const errTxt = (await res.text().catch(() => '')).slice(0, 120);
    return {
      ok: false,
      mode: cfg.mode,
      pushedCount: 0,
      message: `${cfg.name} Auto-86 απέτυχε (HTTP ${res.status}): ${errTxt}`,
    };
  } catch (err) {
    return {
      ok: false,
      mode: cfg.mode,
      pushedCount: 0,
      message: `Σφάλμα δικτύου Auto-86: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}
