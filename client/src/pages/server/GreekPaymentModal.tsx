import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  Smartphone,
  Split,
  Wifi,
  X,
} from 'lucide-react';
import {
  formatEur,
  generateIrisReference,
  roundCurrency,
  type DocumentType,
  type Order,
  type PaymentMethod,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, paymentMethodLabel, t } from '../../i18n/translations';

interface Props {
  order: Order;
  initialReceiptOnly?: boolean;
  onClose: () => void;
  onOrderUpdated?: (order: Order) => void;
}

type SplitMode = 'full' | 'equal' | 'items' | 'custom';
type TerminalStage = 'idle' | 'connecting' | 'tap' | 'approved';

/** Deterministic pseudo-QR SVG pattern for Greek IRIS Payments & myDATA Receipt */
function DeterministicQr({ seed, size = 148 }: { seed: string; size?: number }) {
  const cells = 21;
  const grid = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const matrix: boolean[][] = [];
    for (let r = 0; r < cells; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < cells; c++) {
        // Finder patterns in 3 corners
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= cells - 7;
        const inBottomLeft = r >= cells - 7 && c < 7;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = inBottomLeft ? r - (cells - 7) : r;
          const lc = inTopRight ? c - (cells - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          row.push(border || center);
        } else {
          hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
          row.push((hash & 3) === 0 || (hash & 5) === 1);
        }
      }
      matrix.push(row);
    }
    return matrix;
  }, [seed]);

  const cellSize = size / cells;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="bg-white p-2 rounded-xl border border-stone-200">
      {grid.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize + 0.3}
              height={cellSize + 0.3}
              fill="#111827"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function GreekPaymentModal({ order: initialOrder, initialReceiptOnly = false, onClose, onOrderUpdated }: Props) {
  const { lang, settings, currentStaff, showToast } = useStore();
  const [order, setOrder] = useState<Order>(initialOrder);
  const [showReceipt, setShowReceipt] = useState(initialReceiptOnly || initialOrder.paymentStatus === 'paid');

  // Split & Amount state
  const [splitMode, setSplitMode] = useState<SplitMode>('full');
  const [splitWays, setSplitWays] = useState<number>(2);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [customAmount, setCustomAmount] = useState<string>(String(initialOrder.remainingAmount));

  // Greek Fiscal Document state
  const [docType, setDocType] = useState<DocumentType>(initialOrder.documentType || 'receipt');
  const [customerAfm, setCustomerAfm] = useState<string>(initialOrder.customerVatNumber || '');
  const [customerCompany, setCustomerCompany] = useState<string>(initialOrder.customerCompanyName || '');

  // Payment method state
  const [method, setMethod] = useState<PaymentMethod>('eft_pos');
  const [tipAmount, setTipAmount] = useState<number>(0);
  const [cashTendered, setCashTendered] = useState<string>('');
  const [terminalStage, setTerminalStage] = useState<TerminalStage>('idle');
  const [irisRef] = useState(() => generateIrisReference(initialOrder.orderNumber));
  const [submitting, setSubmitting] = useState(false);

  const paymentBaseAmount = useMemo(() => {
    if (order.remainingAmount <= 0) return 0;
    if (splitMode === 'full') return order.remainingAmount;
    if (splitMode === 'equal') {
      return roundCurrency(Math.min(order.remainingAmount, order.remainingAmount / Math.max(2, splitWays)));
    }
    if (splitMode === 'items') {
      const sum = order.items
        .filter((it) => selectedItemIds.includes(it.id))
        .reduce((acc, it) => acc + it.totalPrice, 0);
      return roundCurrency(Math.min(order.remainingAmount, sum));
    }
    const parsed = parseFloat(customAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return roundCurrency(Math.min(order.remainingAmount, parsed));
  }, [order, splitMode, splitWays, selectedItemIds, customAmount]);

  const totalCharge = roundCurrency(paymentBaseAmount + tipAmount);
  const parsedCash = parseFloat(cashTendered.replace(',', '.'));
  const effectiveCash = Number.isFinite(parsedCash) && parsedCash >= totalCharge ? parsedCash : totalCharge;
  const changeDue = method === 'cash' ? roundCurrency(Math.max(0, effectiveCash - totalCharge)) : 0;

  const commitPayment = async (extra?: { cardLast4?: string; irisReference?: string }) => {
    if (paymentBaseAmount <= 0 || submitting) return;
    if (docType === 'invoice' && customerAfm.replace(/\D/g, '').length !== 9) {
      showToast({
        type: 'warning',
        title: lang === 'el' ? 'Απαιτείται έγκυρο 9-ψήφιο Α.Φ.Μ. για Τιμολόγιο' : 'Valid 9-digit Greek AFM required for Invoice',
      });
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.recordPayment(order.id, {
        method,
        amount: paymentBaseAmount,
        tipAmount,
        tenderedAmount: method === 'cash' ? effectiveCash : null,
        documentType: docType,
        customerVatNumber: docType === 'invoice' ? customerAfm.trim() : null,
        customerCompanyName: docType === 'invoice' ? customerCompany.trim() : null,
        cardLast4: extra?.cardLast4 ?? null,
        irisReference: extra?.irisReference ?? null,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Staff',
      });
      setOrder(updated);
      onOrderUpdated?.(updated);
      setTipAmount(0);
      setCashTendered('');
      setSelectedItemIds([]);
      setCustomAmount(String(updated.remainingAmount));
      setTerminalStage('idle');

      showToast({
        type: 'success',
        title:
          updated.paymentStatus === 'paid'
            ? lang === 'el'
              ? `Παραγγελία #${updated.orderNumber} εξοφλήθηκε!`
              : `Order #${updated.orderNumber} Paid!`
            : lang === 'el'
            ? `Μερική πληρωμή ${formatEur(paymentBaseAmount, lang)} καταχωρήθηκε`
            : `Partial payment ${formatEur(paymentBaseAmount, lang)} recorded`,
      });

      if (updated.paymentStatus === 'paid') {
        setShowReceipt(true);
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Payment error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const runEftPosSimulation = () => {
    if (paymentBaseAmount <= 0 || terminalStage !== 'idle') return;
    setTerminalStage('connecting');
    setTimeout(() => setTerminalStage('tap'), 700);
    setTimeout(() => setTerminalStage('approved'), 1550);
    setTimeout(() => {
      commitPayment({ cardLast4: String(Math.floor(1000 + Math.random() * 9000)) });
    }, 2100);
  };

  if (showReceipt) {
    return (
      <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
        <div className="bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-zinc-200/80 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden animate-modal-in">
          <div className="px-5 pt-3 sm:py-3.5 pb-3.5 bg-[#0f0f13] text-white">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Receipt className="w-4 h-4 text-[#d49b57]" />
                <span>{t(lang, 'viewReceipt')} • #{order.orderNumber}</span>
              </div>
              <button onClick={onClose} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Authentic Greek Fiscal Receipt */}
          <div className="flex-1 overflow-y-auto p-6 bg-stone-100">
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 font-mono-num text-xs text-stone-800 space-y-3">
              <div className="text-center border-b border-dashed border-stone-300 pb-3">
                <div className="text-sm font-extrabold text-stone-950">{settings?.storeName}</div>
                <div className="text-[11px] text-stone-500">{settings?.address}</div>
                <div className="text-[11px] text-stone-500">
                  Α.Φ.Μ.: {settings?.afm} • Δ.Ο.Υ.: {settings?.doy}
                </div>
                <div className="text-[11px] text-stone-500">ΤΗΛ.: {settings?.phone}</div>
                <div className="mt-2 inline-block px-2.5 py-0.5 rounded bg-stone-900 text-white font-bold text-[10px]">
                  {order.documentType === 'invoice' ? t(lang, 'invoiceHeader') : t(lang, 'receiptHeader')}
                </div>
              </div>

              {order.documentType === 'invoice' && order.customerVatNumber && (
                <div className="bg-stone-50 p-2.5 rounded-lg border border-stone-200 text-[11px]">
                  <div>
                    <strong>ΠΕΛΑΤΗΣ:</strong> {order.customerCompanyName || '—'}
                  </div>
                  <div>
                    <strong>Α.Φ.Μ. ΠΕΛΑΤΗ:</strong> {order.customerVatNumber}
                  </div>
                </div>
              )}

              <div className="flex justify-between text-[11px] text-stone-500">
                <span>#{order.orderNumber} • {order.tableLabel}</span>
                <span>{new Date(order.paidAt || order.createdAt).toLocaleString('el-GR')}</span>
              </div>

              {/* Line Items */}
              <div className="border-t border-b border-dashed border-stone-300 py-2.5 space-y-2">
                {order.items.map((it) => (
                  <div key={it.id}>
                    <div className="flex justify-between gap-2 font-semibold text-stone-900">
                      <span>
                        {it.quantity}x {loc(lang, it.nameEl, it.nameEn)}
                      </span>
                      <span>{formatEur(it.totalPrice, lang)}</span>
                    </div>
                    {it.selections.length > 0 && (
                      <div className="text-[10px] text-stone-500 pl-3">
                        {it.selections
                          .map((s) => `${s.qty > 1 ? `${s.qty}x ` : ''}${loc(lang, s.optionNameEl, s.optionNameEn)}`)
                          .join(' • ')}
                      </div>
                    )}
                    <div className="text-[10px] text-stone-400 pl-3">
                      ΦΠΑ {Math.round(it.vatRate * 100)}%
                    </div>
                  </div>
                ))}
              </div>

              {/* Greek VAT Breakdown */}
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-stone-500">{t(lang, 'netValue')}:</span>
                  <span>{formatEur(order.netTotal, lang)}</span>
                </div>
                {order.vat13Amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-stone-500">
                      {t(lang, 'vat13')} ({lang === 'el' ? 'επί' : 'on'} {formatEur(order.vat13Net, lang)}):
                    </span>
                    <span>{formatEur(order.vat13Amount, lang)}</span>
                  </div>
                )}
                {order.vat24Amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-stone-500">
                      {t(lang, 'vat24')} ({lang === 'el' ? 'επί' : 'on'} {formatEur(order.vat24Net, lang)}):
                    </span>
                    <span>{formatEur(order.vat24Amount, lang)}</span>
                  </div>
                )}
                {order.tipTotal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{t(lang, 'tip')}:</span>
                    <span>{formatEur(order.tipTotal, lang)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-stone-950 pt-2 border-t border-stone-200">
                  <span>ΣΥΝΟΛΟ / TOTAL</span>
                  <span>{formatEur(order.grandTotal + order.tipTotal, lang)}</span>
                </div>
              </div>

              {/* Payments Detail */}
              {order.payments.length > 0 && (
                <div className="border-t border-dashed border-stone-300 pt-2.5 space-y-1.5 text-[11px]">
                  {order.payments.map((p) => (
                    <div key={p.id} className="bg-stone-50 rounded-lg p-2">
                      <div className="flex justify-between font-bold">
                        <span>{paymentMethodLabel(lang, p.method)}</span>
                        <span>{formatEur(p.amount + p.tipAmount, lang)}</span>
                      </div>
                      {p.authCode && (
                        <div className="text-[10px] text-stone-500">
                          {p.providerName} • AUTH: {p.authCode} {p.cardLast4 ? `• ****${p.cardLast4}` : ''}
                        </div>
                      )}
                      {p.irisReference && (
                        <div className="text-[10px] text-stone-500">IRIS REF: {p.irisReference}</div>
                      )}
                      {p.method === 'cash' && p.changeAmount != null && p.changeAmount > 0 && (
                        <div className="text-[10px] text-stone-500">
                          {t(lang, 'cashTendered')}: {formatEur(p.tenderedAmount ?? 0, lang)} • {t(lang, 'changeDue')}:{' '}
                          {formatEur(p.changeAmount, lang)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* AADE myDATA Stamp & QR */}
              {order.mydataMark && (
                <div className="border-t border-dashed border-stone-300 pt-3 flex flex-col items-center text-center gap-2">
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{t(lang, 'mydataVerified')}</span>
                  </div>
                  <div className="text-[10px] text-stone-500">ΜΑΡΚ: {order.mydataMark}</div>
                  <DeterministicQr seed={`AADE-MYDATA-${settings?.afm}-${order.mydataMark}`} size={108} />
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-3.5 pb-safe-sm sm:pb-3.5 bg-white border-t border-zinc-200/80 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t(lang, 'printReceipt')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile px-5 py-2.5 sm:py-2 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
            >
              {t(lang, 'close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
      <div className="bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-zinc-200/80 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
          <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#d49b57] shrink-0" />
                <span className="truncate">{t(lang, 'paymentTitle')}</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5 truncate">
                #{order.orderNumber} • {order.tableLabel} •{' '}
                {order.orderType === 'dine_in' ? t(lang, 'vatNoteDineIn') : t(lang, 'vatNoteTakeaway')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-zinc-300 cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Body 2-column layout */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 bg-[#f7f6f3]">
          {/* Left Column: Order Summary, Split Mode & Greek Fiscal Doc */}
          <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-stone-200 space-y-5">
            {/* Totals Banner */}
            <div className="bg-stone-900 text-white rounded-2xl p-4 space-y-2">
              <div className="flex justify-between text-xs text-stone-400">
                <span>{t(lang, 'subtotal')}</span>
                <span className="font-mono-num">{formatEur(order.grandTotal, lang)}</span>
              </div>
              {order.paidAmount > 0 && (
                <div className="flex justify-between text-xs text-emerald-400">
                  <span>{t(lang, 'paid')}</span>
                  <span className="font-mono-num">-{formatEur(order.paidAmount, lang)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-stone-800">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  {t(lang, 'remaining')}
                </span>
                <span className="text-2xl font-extrabold font-mono-num">
                  {formatEur(order.remainingAmount, lang)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1 text-[10px] text-stone-400 font-mono-num">
                <span>{t(lang, 'netValue')}: {formatEur(order.netTotal, lang)}</span>
                {order.vat13Amount > 0 && <span>• ΦΠΑ 13%: {formatEur(order.vat13Amount, lang)}</span>}
                {order.vat24Amount > 0 && <span>• ΦΠΑ 24%: {formatEur(order.vat24Amount, lang)}</span>}
              </div>
            </div>

            {/* Split Options */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 mb-2">
                <Split className="w-3.5 h-3.5 text-amber-600" />
                <span>{lang === 'el' ? 'Τρόπος Επιμερισμού' : 'Bill Split Mode'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['full', t(lang, 'payFull')],
                    ['equal', t(lang, 'splitEqual')],
                    ['items', t(lang, 'splitByItems')],
                    ['custom', t(lang, 'splitCustom')],
                  ] as [SplitMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSplitMode(m)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      splitMode === m
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {splitMode === 'equal' && (
                <div className="mt-3 flex items-center justify-between bg-white p-3 rounded-xl border border-stone-200">
                  <span className="text-xs font-semibold text-stone-600">{t(lang, 'splitWays')}</span>
                  <div className="flex items-center gap-1.5">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSplitWays(n)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold font-mono-num cursor-pointer ${
                          splitWays === n ? 'bg-amber-500 text-stone-950' : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {splitMode === 'items' && (
                <div className="mt-3 bg-white rounded-xl border border-stone-200 divide-y divide-stone-100 max-h-40 overflow-y-auto">
                  {order.items.map((it) => {
                    const checked = selectedItemIds.includes(it.id);
                    return (
                      <label
                        key={it.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-stone-50"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedItemIds((prev) =>
                                checked ? prev.filter((id) => id !== it.id) : [...prev, it.id]
                              )
                            }
                            className="accent-amber-500 w-4 h-4"
                          />
                          <span className="truncate font-medium">
                            {it.quantity}x {loc(lang, it.nameEl, it.nameEn)}
                          </span>
                        </div>
                        <span className="font-mono-num font-bold">{formatEur(it.totalPrice, lang)}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {splitMode === 'custom' && (
                <div className="mt-3 bg-white p-3 rounded-xl border border-stone-200">
                  <label className="block text-[11px] font-bold text-stone-500 mb-1">
                    {lang === 'el' ? 'Ποσό Πληρωμής (€)' : 'Partial Amount (€)'}
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    min="0.01"
                    max={order.remainingAmount}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-num font-bold text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Greek Fiscal Document (Α.Λ.Π. vs Τιμολόγιο) */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 mb-2">
                <Building2 className="w-3.5 h-3.5 text-amber-600" />
                <span>{t(lang, 'documentType')}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDocType('receipt')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    docType === 'receipt'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700'
                  }`}
                >
                  {t(lang, 'docReceipt')}
                </button>
                <button
                  type="button"
                  onClick={() => setDocType('invoice')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    docType === 'invoice'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700'
                  }`}
                >
                  {t(lang, 'docInvoice')}
                </button>
              </div>
              {docType === 'invoice' && (
                <div className="mt-2.5 space-y-2 bg-white p-3 rounded-xl border border-stone-200">
                  <input
                    type="text"
                    maxLength={9}
                    value={customerAfm}
                    onChange={(e) => setCustomerAfm(e.target.value.replace(/\D/g, ''))}
                    placeholder={t(lang, 'customerAfm')}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-mono-num"
                  />
                  <input
                    type="text"
                    value={customerCompany}
                    onChange={(e) => setCustomerCompany(e.target.value)}
                    placeholder={t(lang, 'customerCompany')}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Prior partial payments */}
            {order.payments.length > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1">
                <div className="text-[11px] font-bold text-emerald-800 uppercase">
                  {lang === 'el' ? 'Καταχωρημένες Πληρωμές' : 'Recorded Payments'}
                </div>
                {order.payments.map((p) => (
                  <div key={p.id} className="flex justify-between text-xs text-emerald-900">
                    <span>{paymentMethodLabel(lang, p.method)}</span>
                    <span className="font-mono-num font-bold">{formatEur(p.amount, lang)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Greek Payment Systems & Tip */}
          <div className="lg:col-span-7 p-5 space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Payment Methods Grid */}
              <div>
                <div className="text-xs font-bold text-stone-700 mb-2">{t(lang, 'paymentMethod')}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['eft_pos', t(lang, 'methodEftPos'), CreditCard, 'Viva.com / NFC'],
                      ['iris', t(lang, 'methodIris'), QrCode, 'Άμεσο QR GR'],
                      ['cash', t(lang, 'methodCash'), Banknote, 'Ευρώ €'],
                      ['apple_google_pay', t(lang, 'methodWallet'), Smartphone, 'Contactless'],
                    ] as [PaymentMethod, string, React.ComponentType<{ className?: string }>, string][]
                  ).map(([m, label, Icon, sub]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMethod(m);
                        setTerminalStage('idle');
                      }}
                      className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                        method === m
                          ? 'border-amber-500 bg-amber-50 shadow-xs'
                          : 'border-stone-200 bg-white hover:border-stone-300'
                      }`}
                    >
                      <Icon className={`w-5 h-5 mb-2 ${method === m ? 'text-amber-600' : 'text-stone-500'}`} />
                      <div className="text-xs font-extrabold text-stone-900 leading-tight">{label}</div>
                      <div className="text-[10px] text-stone-500 mt-0.5">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tip Presets */}
              <div>
                <div className="text-xs font-bold text-stone-700 mb-2">{t(lang, 'tip')}</div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: t(lang, 'noTip'), val: 0 },
                    { label: '+0,50 €', val: 0.5 },
                    { label: '+1,00 €', val: 1 },
                    { label: '+2,00 €', val: 2 },
                    { label: '10%', val: roundCurrency(paymentBaseAmount * 0.1) },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setTipAmount(preset.val)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer font-mono-num ${
                        Math.abs(tipAmount - preset.val) < 0.01
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Method-Specific Interactive Terminal Panel */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5">
                {method === 'cash' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {[totalCharge, 5, 10, 20, 50].map((bill, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCashTendered(String(bill))}
                          className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-amber-100 text-stone-900 text-xs font-extrabold font-mono-num transition cursor-pointer"
                        >
                          {idx === 0
                            ? `${lang === 'el' ? 'Ακριβές' : 'Exact'} (${formatEur(bill, lang)})`
                            : `${bill} €`}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-500 mb-1">
                          {t(lang, 'cashTendered')} (€)
                        </label>
                        <input
                          type="number"
                          step="0.50"
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                          placeholder={totalCharge.toFixed(2)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono-num font-bold text-base focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col justify-center">
                        <span className="text-[11px] font-bold text-emerald-700 uppercase">{t(lang, 'changeDue')}</span>
                        <span className="text-xl font-extrabold font-mono-num text-emerald-900">
                          {formatEur(changeDue, lang)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {method === 'eft_pos' && (
                  <div className="text-center space-y-3 py-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                      <Wifi className="w-3.5 h-3.5" />
                      <span>{settings?.eftPosProvider || 'Viva.com EFT-POS'} • AADE Διασύνδεση</span>
                    </div>

                    {terminalStage === 'idle' && (
                      <p className="text-xs text-stone-500 max-w-sm mx-auto">
                        {lang === 'el'
                          ? 'Το ποσό θα αποσταλεί αυτόματα στο διασυνδεδεμένο τερματικό EFT-POS (Α.1098 / ΑΑΔΕ) για ανέπαφη πληρωμή.'
                          : 'Amount will be sent directly to the AADE-linked Greek EFT-POS terminal for contactless card payment.'}
                      </p>
                    )}
                    {terminalStage === 'connecting' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-amber-700">
                        <Loader2 className="w-8 h-8 animate-spin" />
                        <span className="text-sm font-bold">{t(lang, 'eftPosConnecting')}</span>
                      </div>
                    )}
                    {terminalStage === 'tap' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-blue-700">
                        <CreditCard className="w-9 h-9 animate-bounce" />
                        <span className="text-sm font-bold">{t(lang, 'eftPosTapCard')}</span>
                      </div>
                    )}
                    {terminalStage === 'approved' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-emerald-600">
                        <CheckCircle2 className="w-9 h-9" />
                        <span className="text-sm font-extrabold">{t(lang, 'eftPosApproved')}</span>
                      </div>
                    )}
                  </div>
                )}

                {method === 'iris' && (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <DeterministicQr seed={`${settings?.irisMerchantId}|${irisRef}|${totalCharge.toFixed(2)}`} size={140} />
                    <div className="space-y-2 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                        <QrCode className="w-3.5 h-3.5" />
                        <span>IRIS Payments Greece • 0% Προμήθεια</span>
                      </div>
                      <p className="text-xs text-stone-600">{t(lang, 'irisScanPrompt')}</p>
                      <div className="text-[11px] font-mono-num text-stone-500">
                        Merchant: {settings?.irisMerchantId} • Ref: {irisRef}
                      </div>
                      <div className="text-xl font-extrabold font-mono-num text-indigo-700">
                        {formatEur(totalCharge, lang)}
                      </div>
                    </div>
                  </div>
                )}

                {method === 'apple_google_pay' && (
                  <div className="text-center py-4 space-y-2">
                    <Smartphone className="w-9 h-9 text-stone-800 mx-auto" />
                    <div className="text-sm font-bold text-stone-900">Apple Pay / Google Pay NFC</div>
                    <p className="text-xs text-stone-500">
                      {lang === 'el'
                        ? 'Έτοιμο για ανέπαφη πληρωμή μέσω κινητού ή smartwatch.'
                        : 'Ready for instant mobile or smartwatch contactless tap.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Action Submit Button */}
            <div className="pt-3 pb-safe-sm lg:pb-0 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase text-zinc-500">{t(lang, 'totalPayable')}</div>
                <div className="text-2xl font-bold font-mono-num text-zinc-950">
                  {formatEur(totalCharge, lang)}
                </div>
              </div>

              {method === 'eft_pos' ? (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || terminalStage !== 'idle' || submitting}
                  onClick={runEftPosSimulation}
                  className="btn-tactile w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-300 text-white font-semibold text-sm shadow-sm cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{t(lang, 'sendToEftPos')}</span>
                </button>
              ) : method === 'iris' ? (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || submitting}
                  onClick={() => commitPayment({ irisReference: irisRef })}
                  className="btn-tactile w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-300 text-white font-semibold text-sm shadow-sm cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{t(lang, 'confirmIrisPayment')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || submitting}
                  onClick={() => commitPayment()}
                  className="btn-tactile w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-300 text-white font-semibold text-sm shadow-sm cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t(lang, 'completePayment')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
