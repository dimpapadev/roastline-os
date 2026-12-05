import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { getDb, toPlain } from '../db/connection.js';
import {
  generateEftPosAuthCode,
  generateIrisReference,
  generateMyDataMark,
  roundCurrency,
  type DocumentType,
  type Order,
  type PaymentMethod,
  type PaymentSessionInfo,
  type StoreSettings,
} from '@roastline/shared';
import { getStoreSettings } from './adminService.js';
import {
  getIrisConfigInternal,
  getMyDataConfigInternal,
  getVivaConfigInternal,
  getWalletConfigInternal,
  updateIrisConfig,
  updateMyDataConfig,
  updateVivaConfig,
  updateWalletConfig,
} from './integrationsService.js';
import { getOrderById, recordOrderPayment } from './orderService.js';

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: { dark: '#111827', light: '#ffffff' },
  });
}

// ---------------------------------------------------------------------------
// 1. VIVA.COM CLOUD TERMINAL ADAPTER (Demo / Sandbox / Production)
// ---------------------------------------------------------------------------

function getVivaEndpoints(mode: 'demo' | 'sandbox' | 'production') {
  if (mode === 'production') {
    return {
      accounts: 'https://accounts.vivapayments.com',
      api: 'https://api.vivapayments.com',
      checkout: 'https://www.vivapayments.com/web/checkout?ref=',
    };
  }
  return {
    accounts: 'https://demo-accounts.vivapayments.com',
    api: 'https://demo-api.vivapayments.com',
    checkout: 'https://demo.vivapayments.com/web/checkout?ref=',
  };
}

async function fetchVivaAccessToken(mode: 'sandbox' | 'production', clientId: string, clientSecret: string): Promise<string> {
  if (!clientId || !clientSecret) {
    throw new Error('Viva.com Client ID and Client Secret are required in Sandbox/Production mode.');
  }
  const { accounts } = getVivaEndpoints(mode);
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${accounts}/connect/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Viva OAuth2 failed (HTTP ${res.status}): ${txt.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error('Viva OAuth2 did not return an access_token');
  return data.access_token;
}

export async function testVivaConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const cfg = getVivaConfigInternal();
  const t0 = Date.now();
  try {
    if (cfg.mode === 'demo') {
      const msg = `Demo Mode ενεργό (${cfg.provider}) — Τερματικό ${cfg.terminalId} έτοιμο για τοπική προσομοίωση.`;
      updateVivaConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: Date.now() - t0, message: msg };
    }
    if (cfg.provider === 'viva_cloud_terminal') {
      await fetchVivaAccessToken(cfg.mode, cfg.clientId, cfg.clientSecret);
      const ms = Date.now() - t0;
      const msg = `Επιτυχής σύνδεση OAuth2 με Viva.com (${cfg.mode.toUpperCase()}) σε ${ms}ms • TID: ${cfg.terminalId}`;
      updateVivaConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: ms, message: msg };
    }
    if (!cfg.apiBaseUrl) {
      throw new Error(`Απαιτείται API Base URL / Local ECR Bridge URL για ${cfg.provider} σε ${cfg.mode} mode.`);
    }
    const res = await fetch(cfg.apiBaseUrl, { method: 'GET' });
    const ms = Date.now() - t0;
    const msg = `Επικοινωνία με ${cfg.provider} (${res.status}) σε ${ms}ms • TID: ${cfg.terminalId}`;
    updateVivaConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
    return { ok: true, latencyMs: ms, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'EFT-POS connection test failed';
    updateVivaConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'error', lastTestMessage: msg });
    return { ok: false, latencyMs: Date.now() - t0, message: msg };
  }
}

export async function testWalletConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const cfg = getWalletConfigInternal();
  const t0 = Date.now();
  try {
    if (cfg.mode === 'demo' || cfg.provider === 'pos_nfc_passthrough') {
      const active = [cfg.applePayEnabled ? 'Apple Pay' : '', cfg.googlePayEnabled ? 'Google Pay' : '']
        .filter(Boolean)
        .join(' & ');
      const msg = `${active || 'Wallets'} (${cfg.provider} / ${cfg.mode.toUpperCase()}) έτοιμο.`;
      updateWalletConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: Date.now() - t0, message: msg };
    }
    if (cfg.provider === 'viva_nfc') {
      const viva = getVivaConfigInternal();
      await fetchVivaAccessToken(cfg.mode, viva.clientId, viva.clientSecret);
      const ms = Date.now() - t0;
      const msg = `Apple Pay / Google Pay μέσω Viva.com (${cfg.mode.toUpperCase()}) επαληθεύτηκε σε ${ms}ms.`;
      updateWalletConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: ms, message: msg };
    }
    if (!cfg.gatewayApiUrl) {
      throw new Error('Δεν έχει ρυθμιστεί Gateway API URL για Apple Pay / Google Pay.');
    }
    const res = await fetch(cfg.gatewayApiUrl, {
      headers: cfg.gatewayApiKey ? { Authorization: `Bearer ${cfg.gatewayApiKey}` } : {},
    });
    const ms = Date.now() - t0;
    const msg = `Wallet Gateway (${cfg.provider}) απάντησε HTTP ${res.status} σε ${ms}ms.`;
    updateWalletConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
    return { ok: true, latencyMs: ms, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Wallet connection test failed';
    updateWalletConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'error', lastTestMessage: msg });
    return { ok: false, latencyMs: Date.now() - t0, message: msg };
  }
}

export async function initiateEftPosSession(input: {
  orderId: string;
  amount: number;
  tipAmount?: number;
  documentType?: DocumentType;
  customerVatNumber?: string | null;
  customerCompanyName?: string | null;
  staffId?: string | null;
  staffName: string;
}): Promise<PaymentSessionInfo> {
  const cfg = getVivaConfigInternal();
  const order = getOrderById(input.orderId);
  if (!order) throw new Error('Order not found');

  const sessionId = crypto.randomUUID();
  const amount = roundCurrency(Math.min(order.remainingAmount, Math.max(0.01, Number(input.amount) || 0)));
  const tipAmount = roundCurrency(Math.max(0, Number(input.tipAmount) || 0));
  const now = new Date().toISOString();

  let status: PaymentSessionInfo['status'] = 'connecting';
  let externalRef: string | null = sessionId;
  let message =
    cfg.mode === 'demo'
      ? `Προσομοίωση αποστολής στο ${cfg.terminalId}...`
      : `Αποστολή συναλλαγής στο Viva.com Cloud Terminal (${cfg.terminalId})...`;

  if (cfg.mode !== 'demo' && cfg.provider === 'viva_cloud_terminal') {
    const token = await fetchVivaAccessToken(cfg.mode, cfg.clientId, cfg.clientSecret);
    const { api } = getVivaEndpoints(cfg.mode);
    const amountCents = Math.round(amount * 100);
    const tipCents = Math.round(tipAmount * 100);

    const salePayload: Record<string, unknown> = {
      sessionId,
      terminalId: cfg.terminalId,
      cashRegisterId: cfg.cashRegisterId || 'ECR-01',
      amount: amountCents,
      tipAmount: tipCents,
      currencyCode: '978', // EUR
      merchantReference: `ROASTLINE-${order.orderNumber}`,
      customerTrns: `Order #${order.orderNumber} (${order.tableLabel})`,
      showTransactionResult: true,
      showReceipt: true,
    };

    const res = await fetch(`${api}/ecr/v1/transactions:sale`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(salePayload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Viva EFT-POS sale rejected (HTTP ${res.status}): ${errText.slice(0, 220)}`);
    }
    status = 'awaiting_customer';
    message = `Αναμονή κάρτας / NFC στο τερματικό ${cfg.terminalId}...`;
  } else if (cfg.mode !== 'demo') {
    // Generic Greek EFT-POS ECR Bridge (Cardlink / Worldline / Nexi / epay / Eurobank / NBG Pay)
    if (!cfg.apiBaseUrl) {
      throw new Error(`Ρυθμίστε το ECR API Base URL για ${cfg.provider} στις Διασυνδέσεις.`);
    }
    const res = await fetch(`${cfg.apiBaseUrl.replace(/\/$/, '')}/sale`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.clientSecret ? { Authorization: `Bearer ${cfg.clientSecret}` } : {}),
      },
      body: JSON.stringify({
        sessionId,
        terminalId: cfg.terminalId,
        cashRegisterId: cfg.cashRegisterId,
        amount: roundCurrency(amount + tipAmount),
        currency: 'EUR',
        orderNumber: order.orderNumber,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`${cfg.provider} EFT-POS rejected (HTTP ${res.status}): ${errText.slice(0, 220)}`);
    }
    status = 'awaiting_customer';
    message = `Αναμονή κάρτας στο τερματικό ${cfg.provider} (${cfg.terminalId})...`;
  }

  const db = getDb();
  db.prepare(`
    INSERT INTO payment_sessions (
      session_id, order_id, method, mode, provider, amount, tip_amount,
      document_type, customer_vat_number, customer_company_name,
      staff_id, staff_name, status, qr_payload, external_ref,
      auth_code, card_last4, message, settled, created_at, updated_at
    ) VALUES (?, ?, 'eft_pos', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL, ?, 0, ?, ?)
  `).run(
    sessionId,
    order.id,
    cfg.mode,
    cfg.provider,
    amount,
    tipAmount,
    input.documentType || 'receipt',
    input.customerVatNumber ?? null,
    input.customerCompanyName ?? null,
    input.staffId ?? null,
    input.staffName,
    status,
    externalRef,
    message,
    now,
    now
  );

  return {
    sessionId,
    orderId: order.id,
    method: 'eft_pos',
    mode: cfg.mode,
    provider: cfg.provider,
    amount,
    tipAmount,
    status,
    externalRef,
    message,
    createdAt: now,
  };
}

// ---------------------------------------------------------------------------
// 2. IRIS PAYMENTS ADAPTER (Real Scannable QR + Viva/DIAS Live Modes)
// ---------------------------------------------------------------------------

export async function testIrisConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const cfg = getIrisConfigInternal();
  const t0 = Date.now();
  try {
    if (cfg.mode === 'demo' || cfg.provider === 'static_qr_manual') {
      const msg = `IRIS (${cfg.mode.toUpperCase()} / ${cfg.provider}) έτοιμο • Α.Φ.Μ. ${cfg.merchantAfm} • Scannable QR ενεργό.`;
      updateIrisConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: Date.now() - t0, message: msg };
    }
    if (cfg.provider === 'viva_iris') {
      const viva = getVivaConfigInternal();
      await fetchVivaAccessToken(cfg.mode, viva.clientId, viva.clientSecret);
      const ms = Date.now() - t0;
      const msg = `Επιτυχής σύνδεση IRIS μέσω Viva.com (${cfg.mode.toUpperCase()}) σε ${ms}ms.`;
      updateIrisConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: ms, message: msg };
    }
    if (!cfg.apiBaseUrl) {
      throw new Error('Δεν έχει οριστεί το API Base URL της τράπεζας / DIAS για IRIS.');
    }
    const res = await fetch(cfg.apiBaseUrl, {
      method: 'GET',
      headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {},
    });
    const ms = Date.now() - t0;
    const msg = `Επικοινωνία με DIAS/Bank IRIS endpoint (${res.status}) σε ${ms}ms.`;
    updateIrisConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
    return { ok: true, latencyMs: ms, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'IRIS connection test failed';
    updateIrisConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'error', lastTestMessage: msg });
    return { ok: false, latencyMs: Date.now() - t0, message: msg };
  }
}

export async function initiateIrisSession(input: {
  orderId: string;
  amount: number;
  tipAmount?: number;
  documentType?: DocumentType;
  customerVatNumber?: string | null;
  customerCompanyName?: string | null;
  staffId?: string | null;
  staffName: string;
}): Promise<PaymentSessionInfo> {
  const cfg = getIrisConfigInternal();
  const order = getOrderById(input.orderId);
  if (!order) throw new Error('Order not found');

  const sessionId = crypto.randomUUID();
  const amount = roundCurrency(Math.min(order.remainingAmount, Math.max(0.01, Number(input.amount) || 0)));
  const tipAmount = roundCurrency(Math.max(0, Number(input.tipAmount) || 0));
  const totalCharge = roundCurrency(amount + tipAmount);
  const irisRef = generateIrisReference(order.orderNumber);
  const now = new Date().toISOString();

  let qrPayload = `IRIS://PAY?merchant=${encodeURIComponent(cfg.merchantId)}&afm=${encodeURIComponent(
    cfg.merchantAfm
  )}&amount=${totalCharge.toFixed(2)}&currency=EUR&ref=${encodeURIComponent(irisRef)}`;
  let externalRef = irisRef;
  let message = 'Σαρώστε το QR με το Mobile Banking σας (IRIS Payments Greece)';

  if (cfg.mode !== 'demo' && cfg.provider === 'viva_iris') {
    const viva = getVivaConfigInternal();
    const token = await fetchVivaAccessToken(cfg.mode, viva.clientId, viva.clientSecret);
    const { api, checkout } = getVivaEndpoints(cfg.mode);
    const res = await fetch(`${api}/checkout/v2/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(totalCharge * 100),
        customerTrns: `Order #${order.orderNumber} (${order.tableLabel})`,
        merchantTrns: irisRef,
        sourceCode: viva.sourceCode || 'Default',
        paymentTimeout: 600,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Viva IRIS Payment Order failed (HTTP ${res.status}): ${txt.slice(0, 200)}`);
    }
    const data = (await res.json()) as { orderCode?: number | string };
    if (data.orderCode) {
      externalRef = String(data.orderCode);
      qrPayload = `${checkout}${data.orderCode}`;
      message = `Επίσημο Viva / IRIS QR (${cfg.mode.toUpperCase()}) • OrderCode: ${data.orderCode}`;
    }
  } else if (cfg.mode !== 'demo' && cfg.provider === 'dias_direct') {
    if (!cfg.apiBaseUrl) {
      throw new Error('Δεν έχει ρυθμιστεί το Bank / DIAS API Base URL στις Διασυνδέσεις.');
    }
    const res = await fetch(`${cfg.apiBaseUrl.replace(/\/$/, '')}/iris/qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        merchantId: cfg.merchantId,
        afm: cfg.merchantAfm,
        iban: cfg.iban,
        amount: totalCharge,
        currency: 'EUR',
        reference: irisRef,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`DIAS IRIS QR request failed (HTTP ${res.status}): ${txt.slice(0, 200)}`);
    }
    const data = (await res.json()) as { qrPayload?: string; reference?: string };
    if (data.qrPayload) qrPayload = data.qrPayload;
    if (data.reference) externalRef = data.reference;
  }

  const qrSvgDataUrl = await generateQrDataUrl(qrPayload);

  const db = getDb();
  db.prepare(`
    INSERT INTO payment_sessions (
      session_id, order_id, method, mode, provider, amount, tip_amount,
      document_type, customer_vat_number, customer_company_name,
      staff_id, staff_name, status, qr_payload, external_ref,
      auth_code, card_last4, message, settled, created_at, updated_at
    ) VALUES (?, ?, 'iris', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_customer', ?, ?, NULL, NULL, ?, 0, ?, ?)
  `).run(
    sessionId,
    order.id,
    cfg.mode,
    cfg.provider,
    amount,
    tipAmount,
    input.documentType || 'receipt',
    input.customerVatNumber ?? null,
    input.customerCompanyName ?? null,
    input.staffId ?? null,
    input.staffName,
    qrPayload,
    externalRef,
    message,
    now,
    now
  );

  return {
    sessionId,
    orderId: order.id,
    method: 'iris',
    mode: cfg.mode,
    provider: cfg.provider,
    amount,
    tipAmount,
    status: 'awaiting_customer',
    qrPayload,
    qrSvgDataUrl,
    externalRef,
    message,
    createdAt: now,
  };
}

// ---------------------------------------------------------------------------
// 3. SESSION POLLING, SETTLEMENT & WEBHOOKS
// ---------------------------------------------------------------------------

export async function pollPaymentSession(sessionId: string): Promise<{
  session: PaymentSessionInfo;
  order: Order | null;
}> {
  const db = getDb();
  const row = db.prepare('SELECT * FROM payment_sessions WHERE session_id = ?').get(sessionId);
  if (!row) throw new Error('Payment session not found');
  const s = toPlain<Record<string, unknown>>(row);

  let status = String(s.status) as PaymentSessionInfo['status'];
  let authCode = s.auth_code ? String(s.auth_code) : null;
  let cardLast4 = s.card_last4 ? String(s.card_last4) : null;
  let message = s.message ? String(s.message) : null;
  let settled = Boolean(s.settled);
  const mode = String(s.mode) as PaymentSessionInfo['mode'];
  const method = String(s.method) as PaymentMethod;

  // Demo mode timed progression for EFT-POS so checkout mirrors real Viva Cloud Terminal polling!
  if (!settled && mode === 'demo' && method === 'eft_pos') {
    const elapsedMs = Date.now() - new Date(String(s.created_at)).getTime();
    if (elapsedMs < 750) {
      status = 'connecting';
      message = 'Σύνδεση με τερματικό Viva.com EFT-POS (Demo)...';
    } else if (elapsedMs < 1700) {
      status = 'awaiting_customer';
      message = 'Περάστε ή πλησιάστε την κάρτα (Contactless NFC)...';
    } else {
      status = 'approved';
      authCode = authCode || generateEftPosAuthCode();
      cardLast4 = cardLast4 || String(Math.floor(1000 + Math.random() * 9000));
      message = 'Συναλλαγή Εγκρίθηκε!';
    }
    db.prepare(
      'UPDATE payment_sessions SET status = ?, auth_code = ?, card_last4 = ?, message = ?, updated_at = ? WHERE session_id = ?'
    ).run(status, authCode, cardLast4, message, new Date().toISOString(), sessionId);
  }

  // Live Sandbox / Production polling for Viva Cloud Terminal
  if (!settled && mode !== 'demo' && method === 'eft_pos') {
    const cfg = getVivaConfigInternal();
    const token = await fetchVivaAccessToken(mode, cfg.clientId, cfg.clientSecret);
    const { api } = getVivaEndpoints(mode);
    const res = await fetch(`${api}/ecr/v1/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        statusId?: string;
        authorisationCode?: string;
        cardNumber?: string;
        message?: string;
      };
      if (data.success === true || data.statusId === 'F') {
        status = 'approved';
        authCode = data.authorisationCode || generateEftPosAuthCode();
        cardLast4 = data.cardNumber ? data.cardNumber.slice(-4) : null;
        message = 'Συναλλαγή Εγκρίθηκε από Viva.com!';
      } else if (data.success === false && data.statusId === 'E') {
        status = 'declined';
        message = data.message || 'Η συναλλαγή απορρίφθηκε από το τερματικό.';
      }
      db.prepare(
        'UPDATE payment_sessions SET status = ?, auth_code = ?, card_last4 = ?, message = ?, updated_at = ? WHERE session_id = ?'
      ).run(status, authCode, cardLast4, message, new Date().toISOString(), sessionId);
    }
  }

  let updatedOrder: Order | null = null;
  if (status === 'approved' && !settled) {
    updatedOrder = await settlePaymentSession(sessionId, authCode, cardLast4);
    settled = true;
  }

  const qrPayload = s.qr_payload ? String(s.qr_payload) : null;
  return {
    session: {
      sessionId,
      orderId: String(s.order_id),
      method,
      mode,
      provider: String(s.provider),
      amount: Number(s.amount) || 0,
      tipAmount: Number(s.tip_amount) || 0,
      status,
      qrPayload,
      qrSvgDataUrl: qrPayload ? await generateQrDataUrl(qrPayload) : null,
      externalRef: s.external_ref ? String(s.external_ref) : null,
      authCode,
      cardLast4,
      message,
      createdAt: String(s.created_at),
    },
    order: updatedOrder,
  };
}

export async function settlePaymentSession(
  sessionId: string,
  authCode?: string | null,
  cardLast4?: string | null
): Promise<Order> {
  const db = getDb();
  const row = db.prepare('SELECT * FROM payment_sessions WHERE session_id = ?').get(sessionId);
  if (!row) throw new Error('Payment session not found');
  const s = toPlain<Record<string, unknown>>(row);

  if (s.settled) {
    return getOrderById(String(s.order_id))!;
  }

  const method = String(s.method) as PaymentMethod;
  const order = recordOrderPayment({
    orderId: String(s.order_id),
    method,
    amount: Number(s.amount) || 0,
    tipAmount: Number(s.tip_amount) || 0,
    documentType: (s.document_type as DocumentType) || 'receipt',
    customerVatNumber: s.customer_vat_number ? String(s.customer_vat_number) : null,
    customerCompanyName: s.customer_company_name ? String(s.customer_company_name) : null,
    providerName: `${String(s.provider)} (${String(s.mode).toUpperCase()})`,
    cardLast4: cardLast4 ?? (s.card_last4 ? String(s.card_last4) : null),
    irisReference: method === 'iris' && s.external_ref ? String(s.external_ref) : null,
    staffId: s.staff_id ? String(s.staff_id) : null,
    staffName: String(s.staff_name || 'Staff'),
  });

  db.prepare(
    "UPDATE payment_sessions SET status = 'approved', auth_code = COALESCE(?, auth_code), card_last4 = COALESCE(?, card_last4), settled = 1, updated_at = ? WHERE session_id = ?"
  ).run(authCode ?? null, cardLast4 ?? null, new Date().toISOString(), sessionId);

  if (order.paymentStatus === 'paid') {
    const mydataCfg = getMyDataConfigInternal();
    if (mydataCfg.enabled && mydataCfg.autoTransmitOnPay) {
      await transmitOrderToMyData(order.id);
    }
  }

  return (await enrichOrderQr(getOrderById(order.id)!));
}

// ---------------------------------------------------------------------------
// 4. AADE myDATA / ΥΠΑΗΕΣ ADAPTER (Real v1.0.8 XML + Sandbox/Prod Transmission)
// ---------------------------------------------------------------------------

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMyDataInvoicesXml(order: Order, settings: StoreSettings): string {
  const cfg = getMyDataConfigInternal();
  const isInvoice = order.documentType === 'invoice';
  const invoiceType = isInvoice ? '1.1' : '11.1'; // 11.1 = Α.Λ.Π., 1.1 = Τιμολόγιο Πώλησης
  const series = isInvoice ? cfg.invoiceSeries || 'Τ' : cfg.receiptSeries || 'Α';
  const issueDate = (order.paidAt || order.createdAt).slice(0, 10);

  const paymentLines = (order.payments.length > 0 ? order.payments : [{ method: 'cash', amount: order.grandTotal }])
    .map((p) => {
      // AADE Payment Method Types: 3 = Cash, 7 = POS/e-POS, 1 = Domestic Bank Transfer / IRIS
      const typeCode = p.method === 'cash' ? 3 : p.method === 'iris' ? 1 : 7;
      return `      <paymentMethodDetails>
        <type>${typeCode}</type>
        <amount>${Number(p.amount).toFixed(2)}</amount>
      </paymentMethodDetails>`;
    })
    .join('\n');

  const detailsXml = order.items
    .map((it, idx) => {
      // Greek VAT categories: 1 = 24%, 2 = 13%
      const vatCategory = Math.abs(it.vatRate - 0.24) < 0.01 ? 1 : 2;
      const e3Cat = isInvoice ? 'category1_1' : 'category1_3';
      return `    <invoiceDetails>
      <lineNumber>${idx + 1}</lineNumber>
      <netValue>${it.netAmount.toFixed(2)}</netValue>
      <vatCategory>${vatCategory}</vatCategory>
      <vatAmount>${it.vatAmount.toFixed(2)}</vatAmount>
      <incomeClassification>
        <icls:classificationType>E3_561_003</icls:classificationType>
        <icls:classificationCategory>${e3Cat}</icls:classificationCategory>
        <icls:amount>${it.netAmount.toFixed(2)}</icls:amount>
      </incomeClassification>
    </invoiceDetails>`;
    })
    .join('\n');

  const counterpartXml = isInvoice && order.customerVatNumber
    ? `    <counterpart>
      <vatNumber>${xmlEscape(order.customerVatNumber)}</vatNumber>
      <country>GR</country>
      <branch>0</branch>
      <name>${xmlEscape(order.customerCompanyName || 'Πελάτης')}</name>
    </counterpart>\n`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<InvoicesDoc xmlns="http://www.aade.gr/myDATA/invoice/v1.0"
             xmlns:icls="https://www.aade.gr/myDATA/incomeClassificaton/v1.0">
  <invoice>
    <issuer>
      <vatNumber>${xmlEscape(settings.afm)}</vatNumber>
      <country>GR</country>
      <branch>${cfg.branchCode}</branch>
    </issuer>
${counterpartXml}    <invoiceHeader>
      <series>${xmlEscape(series)}</series>
      <aa>${order.orderNumber}</aa>
      <issueDate>${issueDate}</issueDate>
      <invoiceType>${invoiceType}</invoiceType>
      <currency>EUR</currency>
    </invoiceHeader>
    <paymentMethods>
${paymentLines}
    </paymentMethods>
${detailsXml}
    <invoiceSummary>
      <totalNetValue>${order.netTotal.toFixed(2)}</totalNetValue>
      <totalVatAmount>${order.vatTotal.toFixed(2)}</totalVatAmount>
      <totalWithheldAmount>0.00</totalWithheldAmount>
      <totalFeesAmount>0.00</totalFeesAmount>
      <totalStampDutyAmount>0.00</totalStampDutyAmount>
      <totalOtherTaxesAmount>0.00</totalOtherTaxesAmount>
      <totalDeductionsAmount>0.00</totalDeductionsAmount>
      <totalGrossValue>${order.grandTotal.toFixed(2)}</totalGrossValue>
    </invoiceSummary>
  </invoice>
</InvoicesDoc>`;
}

export async function testMyDataConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const cfg = getMyDataConfigInternal();
  const t0 = Date.now();
  try {
    if (cfg.mode === 'demo') {
      const msg = `myDATA Demo Mode ενεργό — Παραγωγή έγκυρου XML v1.0.8 & τοπικού δοκιμαστικού ΜΑΡΚ.`;
      updateMyDataConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: Date.now() - t0, message: msg };
    }

    if (cfg.provider === 'aade_mydata_direct') {
      if (!cfg.aadeUserId || !cfg.subscriptionKey) {
        throw new Error('Απαιτούνται aade-user-id και Ocp-Apim-Subscription-Key για σύνδεση με ΑΑΔΕ myDATA.');
      }
      const base = cfg.mode === 'production' ? 'https://mydatapi.aade.gr/myDATA' : 'https://mydataapidev.aade.gr';
      const res = await fetch(`${base}/RequestTransmittedDocs?mark=0`, {
        headers: {
          'aade-user-id': cfg.aadeUserId,
          'Ocp-Apim-Subscription-Key': cfg.subscriptionKey,
        },
      });
      const ms = Date.now() - t0;
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`ΑΑΔΕ myDATA HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const msg = `Επιτυχής σύνδεση με ΑΑΔΕ myDATA (${cfg.mode.toUpperCase()}) σε ${ms}ms.`;
      updateMyDataConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
      return { ok: true, latencyMs: ms, message: msg };
    }

    // ΥΠΑΗΕΣ Provider endpoint check
    if (!cfg.ypahesApiUrl) {
      throw new Error('Δεν έχει συμπληρωθεί το API URL του παρόχου ΥΠΑΗΕΣ.');
    }
    const res = await fetch(cfg.ypahesApiUrl, {
      method: 'GET',
      headers: cfg.ypahesApiKey ? { Authorization: `Bearer ${cfg.ypahesApiKey}` } : {},
    });
    const ms = Date.now() - t0;
    const msg = `Σύνδεση με πάροχο ΥΠΑΗΕΣ (${cfg.provider}) — HTTP ${res.status} σε ${ms}ms.`;
    updateMyDataConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'ok', lastTestMessage: msg });
    return { ok: true, latencyMs: ms, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'myDATA connection test failed';
    updateMyDataConfig({ lastTestedAt: new Date().toISOString(), lastTestStatus: 'error', lastTestMessage: msg });
    return { ok: false, latencyMs: Date.now() - t0, message: msg };
  }
}

export async function transmitOrderToMyData(orderId: string): Promise<Order> {
  const db = getDb();
  const order = getOrderById(orderId);
  if (!order) throw new Error('Order not found');
  const settings = getStoreSettings();
  const cfg = getMyDataConfigInternal();
  const xml = buildMyDataInvoicesXml(order, settings);

  if (cfg.mode === 'demo' || !cfg.enabled) {
    const mark = order.mydataMark || generateMyDataMark(order.orderNumber);
    const uid = crypto.createHash('sha1').update(`${settings.afm}-${order.orderNumber}-${mark}`).digest('hex').toUpperCase();
    const qrUrl = `https://mydata.aade.gr/Timologio1/qr?mark=${mark}&uid=${uid}`;
    db.prepare(`
      UPDATE orders SET mydata_mark = ?, mydata_uid = ?, mydata_qr_url = ?, mydata_status = 'demo', mydata_error = NULL, mydata_xml = ?
      WHERE id = ?
    `).run(mark, uid, qrUrl, xml, order.id);
    return enrichOrderQr(getOrderById(order.id)!);
  }

  try {
    if (cfg.provider === 'aade_mydata_direct') {
      const base = cfg.mode === 'production' ? 'https://mydatapi.aade.gr/myDATA' : 'https://mydataapidev.aade.gr';
      const res = await fetch(`${base}/SendInvoices`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'aade-user-id': cfg.aadeUserId,
          'Ocp-Apim-Subscription-Key': cfg.subscriptionKey,
        },
        body: xml,
      });
      const body = await res.text();
      if (!res.ok || !body.includes('<invoiceMark>')) {
        throw new Error(`AADE SendInvoices failed (${res.status}): ${body.slice(0, 260)}`);
      }
      const markMatch = body.match(/<invoiceMark>([^<]+)<\/invoiceMark>/);
      const uidMatch = body.match(/<invoiceUid>([^<]+)<\/invoiceUid>/);
      const qrMatch = body.match(/<qrUrl>([^<]+)<\/qrUrl>/);
      const mark = markMatch?.[1] || generateMyDataMark(order.orderNumber);
      const uid = uidMatch?.[1] || null;
      const qrUrl = qrMatch?.[1] || `https://mydata.aade.gr/Timologio1/qr?mark=${mark}`;

      db.prepare(`
        UPDATE orders SET mydata_mark = ?, mydata_uid = ?, mydata_qr_url = ?, mydata_status = 'transmitted', mydata_error = NULL, mydata_xml = ?
        WHERE id = ?
      `).run(mark, uid, qrUrl, xml, order.id);
    } else {
      const res = await fetch(`${cfg.ypahesApiUrl.replace(/\/$/, '')}/documents/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cfg.ypahesApiKey ? { Authorization: `Bearer ${cfg.ypahesApiKey}` } : {}),
        },
        body: JSON.stringify({ order, settings, xml }),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`ΥΠΑΗΕΣ issue failed (${res.status}): ${txt.slice(0, 240)}`);
      }
      const data = (await res.json()) as { mark?: string; uid?: string; qrUrl?: string };
      db.prepare(`
        UPDATE orders SET mydata_mark = ?, mydata_uid = ?, mydata_qr_url = ?, mydata_status = 'transmitted', mydata_error = NULL, mydata_xml = ?
        WHERE id = ?
      `).run(data.mark ?? null, data.uid ?? null, data.qrUrl ?? null, xml, order.id);
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'myDATA transmission failed';
    db.prepare("UPDATE orders SET mydata_status = 'failed', mydata_error = ?, mydata_xml = ? WHERE id = ?").run(
      errMsg,
      xml,
      order.id
    );
  }

  return enrichOrderQr(getOrderById(order.id)!);
}

export async function enrichOrderQr(order: Order): Promise<Order> {
  const qrPayload =
    order.mydataQrUrl ||
    (order.mydataMark ? `https://mydata.aade.gr/Timologio1/qr?mark=${order.mydataMark}` : null);
  if (!qrPayload) return order;
  return {
    ...order,
    mydataQrDataUrl: await generateQrDataUrl(qrPayload),
  };
}
