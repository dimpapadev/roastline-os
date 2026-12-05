import type { OrderType, VatCategory } from './types.js';

/**
 * Greek Hospitality VAT (ΦΠΑ) Rules:
 * - Food & bakery items: 13% (dine-in and takeaway)
 * - Coffee & non-alcoholic beverages:
 *     - Takeaway / Πακέτο: 13%
 *     - Served Dine-In / Σερβιριζόμενος: 24%
 *
 * Prices in Greek hospitality menus are VAT-inclusive (μικτές τιμές με ΦΠΑ).
 */
export function getGreekVatRate(vatCategory: VatCategory, orderType: OrderType): number {
  if (vatCategory === 'food_bakery') {
    return 0.13;
  }
  return orderType === 'dine_in' ? 0.24 : 0.13;
}

export function splitGrossAmount(grossAmount: number, vatRate: number): {
  netAmount: number;
  vatAmount: number;
} {
  const netAmount = roundCurrency(grossAmount / (1 + vatRate));
  const vatAmount = roundCurrency(grossAmount - netAmount);
  return { netAmount, vatAmount };
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatEur(amount: number, lang: 'el' | 'en' = 'el'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(lang === 'el' ? 'el-GR' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function generateMyDataMark(orderNumber: number): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(orderNumber).padStart(5, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `4000${y}${m}${d}${seq}${rand}`;
}

export function generateEftPosAuthCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateIrisReference(orderNumber: number): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  return `IRIS-GR-${orderNumber}-${ts}`;
}
