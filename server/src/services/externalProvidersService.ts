import net from 'node:net';
import { getDb, toPlain } from '../db/connection.js';
import { roundCurrency } from '@roastline/shared';
import type {
  ErganiIntegrationPublicConfig,
  GsisIntegrationPublicConfig,
  IntegrationMode,
  NotificationsIntegrationPublicConfig,
  OcrIntegrationPublicConfig,
  OperationalIntegrationsPublicState,
  PrinterIntegrationPublicConfig,
  WeatherIntegrationPublicConfig,
} from '@roastline/shared';
import { decryptSecrets, encryptSecrets, maskSecret } from './cryptoVault.js';
import { getStoreSettings } from './adminService.js';
import { listIngredients } from './inventoryService.js';
import { lookupGreekAfm, saveB2BCustomer, validateGreekAfm } from './greekMarketService.js';
import { generateEscPosReceiptPayload, parseSupplierInvoiceOcrText } from './supplyChainIntelService.js';

export type OpsModuleId = 'gsis' | 'ergani' | 'printer' | 'ocr' | 'weather' | 'notifications';

function readOpsRow(moduleId: OpsModuleId): { config: Record<string, unknown>; secrets: Record<string, string> } {
  const row = getDb()
    .prepare('SELECT config_json, encrypted_secrets_json FROM integration_configs WHERE module_id = ?')
    .get(moduleId);
  if (!row) return { config: {}, secrets: {} };
  const plain = toPlain<{ config_json: string; encrypted_secrets_json: string }>(row);
  let config: Record<string, unknown> = {};
  try {
    config = JSON.parse(plain.config_json || '{}') as Record<string, unknown>;
  } catch {
    config = {};
  }
  return { config, secrets: decryptSecrets(plain.encrypted_secrets_json || '') };
}

function writeOpsRow(moduleId: OpsModuleId, config: Record<string, unknown>, secrets: Record<string, string>): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(`
      INSERT INTO integration_configs (module_id, config_json, encrypted_secrets_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(module_id) DO UPDATE SET
        config_json = excluded.config_json,
        encrypted_secrets_json = excluded.encrypted_secrets_json,
        updated_at = excluded.updated_at
    `)
    .run(moduleId, JSON.stringify(config), encryptSecrets(secrets), now);
}

function saveOpsTest(moduleId: OpsModuleId, status: 'ok' | 'error', message: string): void {
  const { config, secrets } = readOpsRow(moduleId);
  writeOpsRow(
    moduleId,
    { ...config, lastTestedAt: new Date().toISOString(), lastTestStatus: status, lastTestMessage: message },
    secrets
  );
}

// =============================================================================
// INTERNAL CONFIG GETTERS (ENV VAR OVERRIDES + ENCRYPTED SQLITE VAULT)
// =============================================================================

export function getGsisInternal() {
  const { config, secrets } = readOpsRow('gsis');
  const settings = getStoreSettings();
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.GSIS_MODE as 'demo' | 'production') || (config.mode as 'demo' | 'production') || 'demo'),
    endpointUrl: String(
      process.env.GSIS_SOAP_URL || config.endpointUrl || 'https://www1.gsis.gr/wsaade/RgWsPublic2/RgWsPublic2'
    ),
    taxisUsername: String(process.env.GSIS_TAXIS_USERNAME || config.taxisUsername || ''),
    taxisPassword: String(process.env.GSIS_TAXIS_PASSWORD || secrets.taxisPassword || ''),
    callerAfm: String(config.callerAfm || settings.afm || ''),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getErganiInternal() {
  const { config, secrets } = readOpsRow('ergani');
  const settings = getStoreSettings();
  const mode = ((process.env.ERGANI_MODE as IntegrationMode) || (config.mode as IntegrationMode) || 'demo');
  const defaultUrl =
    mode === 'production'
      ? 'https://eservices.yeka.gr/WebServicesAPI/api'
      : 'https://trialeservices.yeka.gr/WebServicesAPI/api';
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode,
    apiBaseUrl: String(process.env.ERGANI_API_URL || config.apiBaseUrl || defaultUrl),
    employerAfm: String(process.env.ERGANI_EMPLOYER_AFM || config.employerAfm || settings.afm || ''),
    branchNumber: String(config.branchNumber || '0'),
    username: String(process.env.ERGANI_USERNAME || config.username || ''),
    password: String(process.env.ERGANI_PASSWORD || secrets.password || ''),
    autoSubmitClockEvents: config.autoSubmitClockEvents !== undefined ? Boolean(config.autoSubmitClockEvents) : false,
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getPrinterInternal() {
  const { config } = readOpsRow('printer');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.PRINTER_MODE as 'demo' | 'production') || (config.mode as 'demo' | 'production') || 'demo'),
    receiptPrinterHost: String(process.env.RECEIPT_PRINTER_HOST || config.receiptPrinterHost || '192.168.1.200'),
    receiptPrinterPort: Number(process.env.RECEIPT_PRINTER_PORT || config.receiptPrinterPort || 9100),
    baristaPrinterHost: String(config.baristaPrinterHost || ''),
    baristaPrinterPort: Number(config.baristaPrinterPort || 9100),
    kitchenPrinterHost: String(config.kitchenPrinterHost || ''),
    kitchenPrinterPort: Number(config.kitchenPrinterPort || 9100),
    autoPrintReceipt: Boolean(config.autoPrintReceipt),
    autoPrintKitchenChit: Boolean(config.autoPrintKitchenChit),
    openDrawerOnCash: config.openDrawerOnCash !== undefined ? Boolean(config.openDrawerOnCash) : true,
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getOcrInternal() {
  const { config, secrets } = readOpsRow('ocr');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.OCR_MODE as 'demo' | 'production') || (config.mode as 'demo' | 'production') || 'demo'),
    provider: (config.provider as 'gemini_vision' | 'custom_ocr_webhook') || 'gemini_vision',
    model: String(config.model || 'gemini-2.5-flash'),
    customEndpointUrl: String(config.customEndpointUrl || ''),
    apiKey: String(process.env.GEMINI_API_KEY || secrets.apiKey || ''),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getWeatherInternal() {
  const { config } = readOpsRow('weather');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((config.mode as 'demo' | 'production') || 'production'), // Open-Meteo is free & needs no key!
    cityName: String(config.cityName || 'Αθήνα (Κολωνάκι)'),
    latitude: Number(config.latitude ?? 37.9838),
    longitude: Number(config.longitude ?? 23.7275),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getNotificationsInternal() {
  const { config, secrets } = readOpsRow('notifications');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.NOTIFY_MODE as 'demo' | 'production') || (config.mode as 'demo' | 'production') || 'demo'),
    provider:
      (config.provider as 'webhook' | 'twilio_sms' | 'viber_business' | 'sendgrid_email') || 'webhook',
    apiUrl: String(process.env.NOTIFY_API_URL || config.apiUrl || ''),
    senderId: String(config.senderId || 'ROASTLINE'),
    ownerNotifyTarget: String(config.ownerNotifyTarget || ''),
    apiKey: String(process.env.NOTIFY_API_KEY || secrets.apiKey || ''),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getOperationalIntegrationsPublic(): OperationalIntegrationsPublicState {
  const gsis = getGsisInternal();
  const ergani = getErganiInternal();
  const printer = getPrinterInternal();
  const ocr = getOcrInternal();
  const weather = getWeatherInternal();
  const notif = getNotificationsInternal();

  return {
    gsis: {
      enabled: gsis.enabled,
      mode: gsis.mode,
      endpointUrl: gsis.endpointUrl,
      taxisUsername: gsis.taxisUsername,
      hasTaxisPassword: Boolean(gsis.taxisPassword),
      taxisPasswordPreview: maskSecret(gsis.taxisPassword),
      callerAfm: gsis.callerAfm,
      lastTestedAt: gsis.lastTestedAt,
      lastTestStatus: gsis.lastTestStatus,
      lastTestMessage: gsis.lastTestMessage,
    } as GsisIntegrationPublicConfig,
    ergani: {
      enabled: ergani.enabled,
      mode: ergani.mode,
      apiBaseUrl: ergani.apiBaseUrl,
      employerAfm: ergani.employerAfm,
      branchNumber: ergani.branchNumber,
      username: ergani.username,
      hasPassword: Boolean(ergani.password),
      passwordPreview: maskSecret(ergani.password),
      autoSubmitClockEvents: ergani.autoSubmitClockEvents,
      lastTestedAt: ergani.lastTestedAt,
      lastTestStatus: ergani.lastTestStatus,
      lastTestMessage: ergani.lastTestMessage,
    } as ErganiIntegrationPublicConfig,
    printer: printer as PrinterIntegrationPublicConfig,
    ocr: {
      enabled: ocr.enabled,
      mode: ocr.mode,
      provider: ocr.provider,
      model: ocr.model,
      customEndpointUrl: ocr.customEndpointUrl,
      hasApiKey: Boolean(ocr.apiKey),
      apiKeyPreview: maskSecret(ocr.apiKey),
      lastTestedAt: ocr.lastTestedAt,
      lastTestStatus: ocr.lastTestStatus,
      lastTestMessage: ocr.lastTestMessage,
    } as OcrIntegrationPublicConfig,
    weather: weather as WeatherIntegrationPublicConfig,
    notifications: {
      enabled: notif.enabled,
      mode: notif.mode,
      provider: notif.provider,
      apiUrl: notif.apiUrl,
      senderId: notif.senderId,
      ownerNotifyTarget: notif.ownerNotifyTarget,
      hasApiKey: Boolean(notif.apiKey),
      apiKeyPreview: maskSecret(notif.apiKey),
      lastTestedAt: notif.lastTestedAt,
      lastTestStatus: notif.lastTestStatus,
      lastTestMessage: notif.lastTestMessage,
    } as NotificationsIntegrationPublicConfig,
  };
}

export function updateOperationalIntegration(
  moduleId: OpsModuleId,
  patch: Record<string, unknown>
): OperationalIntegrationsPublicState {
  const { config, secrets } = readOpsRow(moduleId);
  const nextConfig = { ...config };
  const nextSecrets = { ...secrets };

  const secretFields = ['taxisPassword', 'password', 'apiKey'];
  for (const [k, v] of Object.entries(patch)) {
    if (secretFields.includes(k)) {
      if (typeof v === 'string' && v.trim() !== '') {
        nextSecrets[k] = v.trim();
      }
    } else if (v !== undefined) {
      nextConfig[k] = v;
    }
  }

  writeOpsRow(moduleId, nextConfig, nextSecrets);
  return getOperationalIntegrationsPublic();
}

// =============================================================================
// 1. REAL GREEK AADE / GSIS RgWsPublic2 SOAP ΑΦΜ LOOKUP
// =============================================================================

function xmlTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<[^:>]*:?${tag}[^>]*>([^<]*)</[^:>]*:?${tag}>`, 'i'));
  return m ? m[1].trim() : '';
}

export async function lookupGreekAfmLive(rawAfm: string): Promise<{
  afm: string;
  validChecksum: boolean;
  source: 'gsis_live' | 'directory' | 'gsis_demo' | 'generated';
  companyName: string;
  doy: string;
  address: string;
  professionKad: string;
  email: string;
}> {
  const afm = rawAfm.replace(/\D/g, '');
  if (!/^\d{9}$/.test(afm)) throw new Error('Εισάγετε έγκυρο 9-ψήφιο ΑΦΜ');
  const validChecksum = validateGreekAfm(afm);
  const cfg = getGsisInternal();

  if (cfg.mode === 'production' && cfg.taxisUsername && cfg.taxisPassword) {
    const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope"
              xmlns:ns1="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"
              xmlns:ns2="http://rgwspublic2/RgWsPublic2Service"
              xmlns:ns3="http://rgwspublic2/RgWsPublic2">
  <env:Header>
    <ns1:Security>
      <ns1:UsernameToken>
        <ns1:Username>${cfg.taxisUsername}</ns1:Username>
        <ns1:Password>${cfg.taxisPassword}</ns1:Password>
      </ns1:UsernameToken>
    </ns1:Security>
  </env:Header>
  <env:Body>
    <ns2:rgWsPublic2AfmMethod>
      <ns2:INPUT_REC>
        <ns3:afm_called_by>${cfg.callerAfm.replace(/\D/g, '')}</ns3:afm_called_by>
        <ns3:afm_called_for>${afm}</ns3:afm_called_for>
      </ns2:INPUT_REC>
    </ns2:rgWsPublic2AfmMethod>
  </env:Body>
</env:Envelope>`;

    const res = await fetch(cfg.endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' },
      body: soapEnvelope,
      signal: AbortSignal.timeout(9000),
    });
    const xml = await res.text();
    const errDescr = xmlTag(xml, 'error_descr');
    if (!res.ok || (errDescr && !xmlTag(xml, 'onomasia'))) {
      throw new Error(`ΑΑΔΕ/ΓΓΠΣ RgWsPublic2: ${errDescr || `HTTP ${res.status}`}`);
    }
    const companyName = xmlTag(xml, 'onomasia');
    const doy = xmlTag(xml, 'doy_descr');
    const street = `${xmlTag(xml, 'postal_address')} ${xmlTag(xml, 'postal_address_no')}`.trim();
    const area = `${xmlTag(xml, 'postal_zip_code')} ${xmlTag(xml, 'postal_area_description')}`.trim();
    const address = [street, area].filter(Boolean).join(', ');
    const kad = xmlTag(xml, 'firm_act_descr');

    if (companyName) {
      try {
        saveB2BCustomer({ afm, companyName, doy, address, professionKad: kad });
      } catch {
        // non-blocking cache
      }
      return { afm, validChecksum, source: 'gsis_live', companyName, doy, address, professionKad: kad, email: '' };
    }
  }

  return lookupGreekAfm(afm);
}

// =============================================================================
// 2. REAL ERGANI II (eservices.yeka.gr) AUTH + WTO SCHEDULE & WORK CARD
// =============================================================================

async function authenticateErgani(cfg: ReturnType<typeof getErganiInternal>): Promise<string> {
  const base = cfg.apiBaseUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/Authentication`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Username: cfg.username,
      Password: cfg.password,
      UserType: '01',
    }),
    signal: AbortSignal.timeout(9000),
  });
  const data = (await res.json().catch(() => ({}))) as { accessToken?: string; message?: string };
  if (!res.ok || !data.accessToken) {
    throw new Error(`ΕΡΓΑΝΗ ΙΙ Auth Failed (HTTP ${res.status}): ${data.message || 'Ελέγξτε κωδικούς ΕΡΓΑΝΗ'}`);
  }
  return data.accessToken;
}

export async function submitErganiDeclarationLive(payload: {
  kind: 'schedule' | 'work_card';
  staffName: string;
  workDate: string;
  startTime: string;
  endTime: string;
  eventType?: 0 | 1; // 0=ClockIn, 1=ClockOut
}): Promise<{ protocol: string; mode: IntegrationMode; message: string }> {
  const cfg = getErganiInternal();
  if (cfg.mode === 'demo') {
    const proto = `ERG2-DEMO-${payload.workDate.replace(/-/g, '')}-${Math.floor(10000 + Math.random() * 89999)}`;
    return { protocol: proto, mode: 'demo', message: 'Demo declaration generated locally (switch ERGANI to Sandbox/Production for live submission).' };
  }

  if (!cfg.username || !cfg.password || !cfg.employerAfm) {
    throw new Error('Συμπληρώστε ΑΦΜ Εργοδότη, Username & Password ΕΡΓΑΝΗ ΙΙ στις Ρυθμίσεις Συνδέσεων.');
  }

  const token = await authenticateErgani(cfg);
  const base = cfg.apiBaseUrl.replace(/\/$/, '');
  const endpoint = payload.kind === 'work_card' ? `${base}/Documents/WTODigitalWorkCard` : `${base}/Documents/WTO`;
  const body =
    payload.kind === 'work_card'
      ? {
          Cards: {
            Card: [
              {
                f_branch_number: Number(cfg.branchNumber) || 0,
                f_comments: `Roastline OS • ${payload.staffName}`,
                CardDetails: [
                  {
                    f_type: payload.eventType ?? 0,
                    f_reference_date: payload.workDate,
                    f_date: new Date().toISOString(),
                    f_aitiologia: null,
                  },
                ],
              },
            ],
          },
        }
      : {
          WTOS: {
            WTO: [
              {
                f_branch_number: Number(cfg.branchNumber) || 0,
                f_from_date: payload.workDate,
                f_to_date: payload.workDate,
                f_comments: `Roastline OS • ${payload.staffName} (${payload.startTime}-${payload.endTime})`,
              },
            ],
          },
        };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const respData = (await res.json().catch(() => ({}))) as { id?: string; protocol?: string; message?: string };
  if (!res.ok) {
    throw new Error(`ΕΡΓΑΝΗ ΙΙ σφάλμα (HTTP ${res.status}): ${respData.message || 'Απορρίφθηκε'}`);
  }
  const protocol = String(respData.protocol || respData.id || `ERG2-${Date.now()}`);
  return { protocol, mode: cfg.mode, message: `Επιτυχής υποβολή στο ΕΡΓΑΝΗ ΙΙ (${cfg.mode.toUpperCase()})` };
}

// =============================================================================
// 3. REAL ESC/POS LAN THERMAL PRINTER & CASH DRAWER (DIRECT TCP PORT 9100)
// =============================================================================

export function sendRawEscPosTcp(host: string, port: number, buffer: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    socket.setTimeout(4000);
    socket.on('error', (err) => {
      socket.destroy();
      reject(err);
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error(`Printer timeout (${host}:${port})`));
    });
    socket.connect(port, host, () => {
      socket.write(buffer, (err) => {
        socket.end();
        if (err) reject(err);
        else resolve();
      });
    });
  });
}

export async function printOrderToThermalPrinter(
  orderId: string,
  target: 'receipt' | 'barista' | 'kitchen' = 'receipt',
  openDrawer = false
): Promise<{ printed: boolean; mode: 'demo' | 'production'; host: string; port: number; escPosText: string; message: string }> {
  const cfg = getPrinterInternal();
  const payload = generateEscPosReceiptPayload(orderId);
  const host =
    target === 'barista'
      ? cfg.baristaPrinterHost || cfg.receiptPrinterHost
      : target === 'kitchen'
      ? cfg.kitchenPrinterHost || cfg.receiptPrinterHost
      : cfg.receiptPrinterHost;
  const port =
    target === 'barista'
      ? cfg.baristaPrinterPort
      : target === 'kitchen'
      ? cfg.kitchenPrinterPort
      : cfg.receiptPrinterPort;

  if (cfg.mode === 'demo' || !host) {
    return {
      printed: false,
      mode: 'demo',
      host: host || 'demo',
      port,
      escPosText: payload.escPosText,
      message: 'Demo mode — ESC/POS payload έτοιμο για προεπισκόπηση. Ορίστε IP εκτυπωτή & Production mode για άμεση εκτύπωση LAN :9100.',
    };
  }

  let buf = Buffer.from(payload.escPosBase64, 'base64');
  if (openDrawer && cfg.openDrawerOnCash) {
    // Standard ESC/POS cash drawer kick pulse (pin 2)
    buf = Buffer.concat([buf, Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa])]);
  }
  await sendRawEscPosTcp(host, port, buf);
  return {
    printed: true,
    mode: 'production',
    host,
    port,
    escPosText: payload.escPosText,
    message: `Εκτυπώθηκε επιτυχώς στον θερμικό εκτυπωτή ${host}:${port}${openDrawer ? ' (+ άνοιγμα συρταριού)' : ''}.`,
  };
}

// =============================================================================
// 4. REAL INVOICE PHOTO OCR (GEMINI VISION API / CUSTOM OCR ENDPOINT)
// =============================================================================

export async function parseSupplierInvoiceImageLive(input: {
  base64Data: string;
  mimeType: string;
}): Promise<{
  mode: 'demo' | 'production';
  vendorName: string;
  invoiceNumber: string;
  matchedLines: { ingredientId: string; nameEl: string; unit: string; qty: number; totalEur: number; unitCost: number }[];
  unmatchedLines: string[];
}> {
  const cfg = getOcrInternal();
  const cleanBase64 = input.base64Data.replace(/^data:[^;]+;base64,/, '');

  if (cfg.mode === 'demo' || !cfg.apiKey) {
    throw new Error('Για σάρωση φωτογραφίας/PDF τιμολογίου ενεργοποιήστε το Invoice OCR (Gemini Vision API Key) στις Συνδέσεις.');
  }

  const ings = listIngredients();
  const catalogHint = ings.map((i) => `${i.nameEl} (${i.nameEn}, unit: ${i.unit})`).join('; ');

  if (cfg.provider === 'custom_ocr_webhook' && cfg.customEndpointUrl) {
    const res = await fetch(cfg.customEndpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ imageBase64: cleanBase64, mimeType: input.mimeType, catalogHint }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Custom OCR endpoint error (HTTP ${res.status})`);
    const raw = (await res.json()) as { text?: string; vendorName?: string; invoiceNumber?: string };
    const parsed = parseSupplierInvoiceOcrText(raw.text || '');
    return { mode: 'production', vendorName: raw.vendorName || '', invoiceNumber: raw.invoiceNumber || '', ...parsed };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const prompt = `Extract this Greek/European hospitality supplier invoice into strict JSON with shape:
{"vendorName":"...","invoiceNumber":"...","lines":[{"name":"...","qty":1000,"totalEur":24.5}]}
Use these known store ingredient names when matching: ${catalogHint}. Return ONLY valid JSON.`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: input.mimeType || 'image/jpeg', data: cleanBase64 } },
          ],
        },
      ],
      generationConfig: { responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const txt = (await res.text().catch(() => '')).slice(0, 160);
    throw new Error(`Gemini Vision OCR failed (HTTP ${res.status}): ${txt}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const extracted = JSON.parse(rawJsonText) as {
    vendorName?: string;
    invoiceNumber?: string;
    lines?: { name: string; qty: number; totalEur: number }[];
  };

  const textLines = (extracted.lines ?? []).map((l) => `${l.name} ${l.qty} ${l.totalEur}`).join('\n');
  const parsed = parseSupplierInvoiceOcrText(textLines);
  return {
    mode: 'production',
    vendorName: extracted.vendorName || '',
    invoiceNumber: extracted.invoiceNumber || '',
    ...parsed,
  };
}

// =============================================================================
// 5. REAL LIVE TOMORROW WEATHER (OPEN-METEO API)
// =============================================================================

export async function fetchLiveTomorrowWeather(): Promise<{
  cityName: string;
  tempC: number;
  precipMm: number;
  bucket: 'sunny_hot' | 'mild' | 'rainy_cold';
  source: 'open_meteo_live' | 'fallback';
}> {
  const cfg = getWeatherInternal();
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${cfg.latitude}&longitude=${cfg.longitude}&daily=temperature_2m_max,precipitation_sum&timezone=Europe%2FAthens&forecast_days=2`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      daily?: { temperature_2m_max?: number[]; precipitation_sum?: number[] };
    };
    const tempC = Math.round(data.daily?.temperature_2m_max?.[1] ?? data.daily?.temperature_2m_max?.[0] ?? 22);
    const precipMm = roundCurrency(data.daily?.precipitation_sum?.[1] ?? 0);
    const bucket: 'sunny_hot' | 'mild' | 'rainy_cold' =
      precipMm >= 2.5 || tempC <= 15 ? 'rainy_cold' : tempC >= 27 ? 'sunny_hot' : 'mild';
    return { cityName: cfg.cityName, tempC, precipMm, bucket, source: 'open_meteo_live' };
  } catch {
    return { cityName: cfg.cityName, tempC: 23, precipMm: 0, bucket: 'mild', source: 'fallback' };
  }
}

// =============================================================================
// 6. REAL NOTIFICATIONS DISPATCHER (WEBHOOK / SMS / VIBER / EMAIL)
// =============================================================================

export async function dispatchExternalNotification(input: {
  recipient?: string;
  subject: string;
  message: string;
}): Promise<{ ok: boolean; mode: 'demo' | 'production'; detail: string }> {
  const cfg = getNotificationsInternal();
  const target = input.recipient || cfg.ownerNotifyTarget;
  if (cfg.mode === 'demo' || !cfg.apiUrl) {
    return {
      ok: true,
      mode: 'demo',
      detail: `Demo notification logged (${cfg.provider}) to ${target || 'owner'}: ${input.subject}`,
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
  };

  const res = await fetch(cfg.apiUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider: cfg.provider,
      sender: cfg.senderId,
      to: target,
      subject: input.subject,
      text: input.message,
      timestamp: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Notification provider error (HTTP ${res.status})`);
  }
  return { ok: true, mode: 'production', detail: `Απεστάλη επιτυχώς μέσω ${cfg.provider} (HTTP ${res.status})` };
}

// =============================================================================
// UNIFIED LIVE CONNECTION TESTER FOR ALL 6 OPERATIONAL MODULES
// =============================================================================

export async function testOperationalIntegration(moduleId: OpsModuleId): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
  state: OperationalIntegrationsPublicState;
}> {
  const start = Date.now();
  try {
    if (moduleId === 'gsis') {
      const cfg = getGsisInternal();
      if (cfg.mode === 'demo') {
        const msg = 'GSIS Demo Mode ενεργό (Mod-11 έλεγχος + τοπικό ευρετήριο). Αλλάξτε σε Production με κωδικούς Ειδικού Σκοπού TAXISnet.';
        saveOpsTest('gsis', 'ok', msg);
        return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
      }
      const res = await lookupGreekAfmLive(cfg.callerAfm || '094014201');
      const msg = `Επιτυχής σύνδεση ΓΓΠΣ RgWsPublic2 (${res.source}): ${res.companyName || res.afm}`;
      saveOpsTest('gsis', 'ok', msg);
      return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
    }

    if (moduleId === 'ergani') {
      const cfg = getErganiInternal();
      if (cfg.mode === 'demo') {
        const msg = 'ΕΡΓΑΝΗ ΙΙ Demo Mode ενεργό. Αλλάξτε σε Sandbox (trialeservices.yeka.gr) ή Production για ζωντανό token.';
        saveOpsTest('ergani', 'ok', msg);
        return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
      }
      await authenticateErgani(cfg);
      const msg = `Επιτυχής πιστοποίηση ΕΡΓΑΝΗ ΙΙ (${cfg.mode.toUpperCase()}) • JWT Token ελήφθη!`;
      saveOpsTest('ergani', 'ok', msg);
      return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
    }

    if (moduleId === 'printer') {
      const cfg = getPrinterInternal();
      if (cfg.mode === 'demo') {
        const msg = 'ESC/POS Demo Mode ενεργό. Αλλάξτε σε Production και εισάγετε LAN IP (:9100) για δοκιμαστική εκτύπωση.';
        saveOpsTest('printer', 'ok', msg);
        return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
      }
      const testBuf = Buffer.concat([
        Buffer.from([0x1b, 0x40]),
        Buffer.from(`ROASTLINE OS TEST PRINT\nHOST: ${cfg.receiptPrinterHost}:${cfg.receiptPrinterPort}\n${new Date().toLocaleString('el-GR')}\n\n\n\n`, 'utf8'),
        Buffer.from([0x1d, 0x56, 0x01]),
      ]);
      await sendRawEscPosTcp(cfg.receiptPrinterHost, cfg.receiptPrinterPort, testBuf);
      const msg = `Επιτυχής δοκιμαστική εκτύπωση στον ${cfg.receiptPrinterHost}:${cfg.receiptPrinterPort}!`;
      saveOpsTest('printer', 'ok', msg);
      return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
    }

    if (moduleId === 'ocr') {
      const cfg = getOcrInternal();
      if (cfg.mode === 'demo') {
        const msg = 'Invoice OCR Demo Mode (text parser). Αλλάξτε σε Production με Gemini API Key για σάρωση φωτογραφιών τιμολογίων.';
        saveOpsTest('ocr', 'ok', msg);
        return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
      }
      if (!cfg.apiKey) throw new Error('Απαιτείται Gemini API Key ή OCR API Key.');
      if (cfg.provider === 'gemini_vision') {
        const probe = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}?key=${encodeURIComponent(cfg.apiKey)}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!probe.ok) throw new Error(`Gemini API HTTP ${probe.status}`);
      }
      const msg = `Επιτυχής σύνδεση Invoice Vision OCR (${cfg.provider} / ${cfg.model})!`;
      saveOpsTest('ocr', 'ok', msg);
      return { ok: true, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
    }

    if (moduleId === 'weather') {
      const w = await fetchLiveTomorrowWeather();
      const msg =
        w.source === 'open_meteo_live'
          ? `Ζωντανή πρόγνωση Open-Meteo (${w.cityName}): Αύριο ${w.tempC}°C, βροχή ${w.precipMm}mm (${w.bucket})`
          : `Fallback καιρός (${w.cityName}): ${w.tempC}°C (ελέγξτε πρόσβαση στο api.open-meteo.com)`;
      saveOpsTest('weather', w.source === 'open_meteo_live' ? 'ok' : 'error', msg);
      return {
        ok: w.source === 'open_meteo_live',
        latencyMs: Date.now() - start,
        message: msg,
        state: getOperationalIntegrationsPublic(),
      };
    }

    const r = await dispatchExternalNotification({
      subject: 'Roastline OS Test Alert',
      message: `Δοκιμαστική ειδοποίηση από Roastline OS (${new Date().toLocaleTimeString('el-GR')})`,
    });
    saveOpsTest('notifications', 'ok', r.detail);
    return { ok: true, latencyMs: Date.now() - start, message: r.detail, state: getOperationalIntegrationsPublic() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Test failed';
    saveOpsTest(moduleId, 'error', msg);
    return { ok: false, latencyMs: Date.now() - start, message: msg, state: getOperationalIntegrationsPublic() };
  }
}
