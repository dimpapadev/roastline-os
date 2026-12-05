import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  Code2,
  CreditCard,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Smartphone,
  Split,
  Wifi,
  X,
} from 'lucide-react';
import {
  formatEur,
  roundCurrency,
  type DocumentType,
  type Order,
  type PaymentMethod,
  type PaymentSessionInfo,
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

export function GreekPaymentModal({ order: initialOrder, initialReceiptOnly = false, onClose, onOrderUpdated }: Props) {
  const { lang, settings, integrations, currentStaff, showToast } = useStore();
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

  // Live Provider Session state
  const [method, setMethod] = useState<PaymentMethod>('eft_pos');
  const [tipAmount, setTipAmount] = useState<number>(0);
  const [cashTendered, setCashTendered] = useState<string>('');
  const [activeSession, setActiveSession] = useState<PaymentSessionInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Fiscal receipt real QR & XML state
  const [fiscalXml, setFiscalXml] = useState<string | null>(null);
  const [showXml, setShowXml] = useState(false);
  const [retryingMyData, setRetryingMyData] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, []);

  // Load real scannable AADE myDATA QR & XML whenever receipt view is opened
  useEffect(() => {
    if (showReceipt) {
      api
        .getOrderFiscal(order.id)
        .then(({ order: enriched, xml }) => {
          setOrder(enriched);
          setFiscalXml(xml);
        })
        .catch(() => {});
    }
  }, [showReceipt, order.id]);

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

  // Automatically generate a live scannable IRIS QR session when IRIS method is selected
  useEffect(() => {
    if (showReceipt || method !== 'iris' || paymentBaseAmount <= 0) return;
    let cancelled = false;
    setActiveSession(null);

    api
      .initiateIris({
        orderId: order.id,
        amount: paymentBaseAmount,
        tipAmount,
        documentType: docType,
        customerVatNumber: docType === 'invoice' ? customerAfm.trim() : null,
        customerCompanyName: docType === 'invoice' ? customerCompany.trim() : null,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Staff',
      })
      .then((session) => {
        if (!cancelled) setActiveSession(session);
      })
      .catch((err) => {
        if (!cancelled) {
          showToast({ type: 'error', title: err instanceof Error ? err.message : 'IRIS QR error' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [method, paymentBaseAmount, tipAmount, showReceipt, order.id, docType, customerAfm, customerCompany, currentStaff, showToast]);

  const validateInvoiceAfm = () => {
    if (docType === 'invoice' && customerAfm.replace(/\D/g, '').length !== 9) {
      showToast({
        type: 'warning',
        title: lang === 'el' ? 'Απαιτείται έγκυρο 9-ψήφιο Α.Φ.Μ. για Τιμολόγιο' : 'Valid 9-digit Greek AFM required for Invoice',
      });
      return false;
    }
    return true;
  };

  const applySettledOrder = (updated: Order, paidAmt: number) => {
    setOrder(updated);
    onOrderUpdated?.(updated);
    setTipAmount(0);
    setCashTendered('');
    setSelectedItemIds([]);
    setCustomAmount(String(updated.remainingAmount));
    setActiveSession(null);
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    showToast({
      type: 'success',
      title:
        updated.paymentStatus === 'paid'
          ? lang === 'el'
            ? `Παραγγελία #${updated.orderNumber} εξοφλήθηκε!`
            : `Order #${updated.orderNumber} Paid!`
          : lang === 'el'
          ? `Μερική πληρωμή ${formatEur(paidAmt, lang)} καταχωρήθηκε`
          : `Partial payment ${formatEur(paidAmt, lang)} recorded`,
    });
    if (updated.paymentStatus === 'paid') {
      setShowReceipt(true);
    }
  };

  // Direct settlement for Cash & Mobile Wallet NFC
  const commitDirectPayment = async () => {
    if (paymentBaseAmount <= 0 || submitting || !validateInvoiceAfm()) return;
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
        providerName:
          method === 'apple_google_pay'
            ? `${integrations?.wallets.provider || 'viva_nfc'} (${(integrations?.wallets.mode || 'demo').toUpperCase()})`
            : null,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Staff',
      });
      applySettledOrder(updated, paymentBaseAmount);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Payment error' });
    } finally {
      setSubmitting(false);
    }
  };

  // Real Backend-Driven EFT-POS Session (Demo / Sandbox / Live Viva / Greek Bank ECR)
  const startEftPosSession = async () => {
    if (paymentBaseAmount <= 0 || submitting || !validateInvoiceAfm()) return;
    setSubmitting(true);
    try {
      const session = await api.initiateEftPos({
        orderId: order.id,
        amount: paymentBaseAmount,
        tipAmount,
        documentType: docType,
        customerVatNumber: docType === 'invoice' ? customerAfm.trim() : null,
        customerCompanyName: docType === 'invoice' ? customerCompany.trim() : null,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Staff',
      });
      setActiveSession(session);

      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(async () => {
        try {
          const { session: polled, order: settledOrder } = await api.pollPaymentSession(session.sessionId);
          setActiveSession(polled);
          if (settledOrder) {
            setSubmitting(false);
            applySettledOrder(settledOrder, paymentBaseAmount);
          } else if (polled.status === 'declined' || polled.status === 'expired') {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setSubmitting(false);
            showToast({ type: 'error', title: polled.message || 'Transaction declined' });
          }
        } catch {
          // keep polling briefly
        }
      }, 650);
    } catch (err) {
      setSubmitting(false);
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'EFT-POS error' });
    }
  };

  const confirmIrisPaid = async () => {
    if (!activeSession || submitting || !validateInvoiceAfm()) return;
    setSubmitting(true);
    try {
      const updated = await api.confirmPaymentSession(activeSession.sessionId);
      applySettledOrder(updated, paymentBaseAmount);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'IRIS confirmation error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryMyData = async () => {
    setRetryingMyData(true);
    try {
      const updated = await api.retryMyDataTransmit(order.id);
      setOrder(updated);
      const { xml } = await api.getOrderFiscal(order.id);
      setFiscalXml(xml);
      showToast({
        type: updated.mydataStatus === 'failed' ? 'error' : 'success',
        title:
          updated.mydataStatus === 'failed'
            ? updated.mydataError || 'myDATA Error'
            : lang === 'el'
            ? 'Επιτυχής διαβίβαση στο myDATA!'
            : 'Transmitted to myDATA!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'myDATA error' });
    } finally {
      setRetryingMyData(false);
    }
  };

  const modePill = (mode?: string) => {
    const m = (mode || 'demo').toUpperCase();
    const cls =
      m === 'PRODUCTION'
        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
        : m === 'SANDBOX'
        ? 'bg-amber-100 text-amber-900 border-amber-300'
        : 'bg-stone-100 text-stone-600 border-stone-200';
    return <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${cls}`}>{m}</span>;
  };

  if (showReceipt) {
    return (
      <div className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 bg-[#1b1512] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Receipt className="w-4 h-4 text-amber-400" />
              <span>{t(lang, 'viewReceipt')} • #{order.orderNumber}</span>
              {modePill(integrations?.mydata.mode)}
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 bg-stone-100 space-y-4">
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
                  <div><strong>ΠΕΛΑΤΗΣ:</strong> {order.customerCompanyName || '—'}</div>
                  <div><strong>Α.Φ.Μ. ΠΕΛΑΤΗ:</strong> {order.customerVatNumber}</div>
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
                      <span>{it.quantity}x {loc(lang, it.nameEl, it.nameEn)}</span>
                      <span>{formatEur(it.totalPrice, lang)}</span>
                    </div>
                    {it.selections.length > 0 && (
                      <div className="text-[10px] text-stone-500 pl-3">
                        {it.selections.map((s) => `${s.qty > 1 ? `${s.qty}x ` : ''}${loc(lang, s.optionNameEl, s.optionNameEn)}`).join(' • ')}
                      </div>
                    )}
                    <div className="text-[10px] text-stone-400 pl-3">ΦΠΑ {Math.round(it.vatRate * 100)}%</div>
                  </div>
                ))}
              </div>

              {/* VAT Breakdown */}
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between"><span className="text-stone-500">{t(lang, 'netValue')}:</span><span>{formatEur(order.netTotal, lang)}</span></div>
                {order.vat13Amount > 0 && (
                  <div className="flex justify-between"><span className="text-stone-500">{t(lang, 'vat13')} ({formatEur(order.vat13Net, lang)}):</span><span>{formatEur(order.vat13Amount, lang)}</span></div>
                )}
                {order.vat24Amount > 0 && (
                  <div className="flex justify-between"><span className="text-stone-500">{t(lang, 'vat24')} ({formatEur(order.vat24Net, lang)}):</span><span>{formatEur(order.vat24Amount, lang)}</span></div>
                )}
                {order.tipTotal > 0 && (
                  <div className="flex justify-between text-emerald-700"><span>{t(lang, 'tip')}:</span><span>{formatEur(order.tipTotal, lang)}</span></div>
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
                      {p.irisReference && <div className="text-[10px] text-stone-500">IRIS REF: {p.irisReference}</div>}
                    </div>
                  ))}
                </div>
              )}

              {/* Real Scannable AADE myDATA QR & Status */}
              <div className="border-t border-dashed border-stone-300 pt-3 flex flex-col items-center text-center gap-2">
                {order.mydataStatus === 'failed' ? (
                  <div className="w-full bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-rose-800 space-y-1.5 font-sans">
                    <div className="flex items-center justify-center gap-1 font-bold text-xs">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Αποτυχία διαβίβασης myDATA</span>
                    </div>
                    <p className="text-[10px]">{order.mydataError}</p>
                    <button
                      type="button"
                      disabled={retryingMyData}
                      onClick={handleRetryMyData}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${retryingMyData ? 'animate-spin' : ''}`} />
                      <span>Επανάληψη Διαβίβασης</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-sans">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        {order.mydataStatus === 'transmitted'
                          ? t(lang, 'mydataVerified')
                          : 'myDATA (Demo Mode — XML v1.0.8 Έτοιμο)'}
                      </span>
                    </div>
                    {order.mydataMark && <div className="text-[10px] text-stone-500">ΜΑΡΚ: {order.mydataMark}</div>}
                    {order.mydataUid && <div className="text-[9px] text-stone-400 break-all">UID: {order.mydataUid}</div>}
                    {order.mydataQrDataUrl && (
                      <img
                        src={order.mydataQrDataUrl}
                        alt="myDATA QR"
                        className="w-32 h-32 rounded-xl border border-stone-200 bg-white p-1"
                      />
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Collapsible myDATA XML v1.0.8 Inspector */}
            {fiscalXml && (
              <div className="bg-stone-900 text-stone-200 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowXml((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-amber-400 hover:bg-stone-800 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Code2 className="w-4 h-4" />
                    <span>ΑΑΔΕ myDATA XML v1.0.8 Payload</span>
                  </span>
                  <span>{showXml ? '▲' : '▼'}</span>
                </button>
                {showXml && (
                  <pre className="p-3.5 text-[10px] font-mono-num overflow-x-auto max-h-52 text-stone-300 border-t border-stone-800">
                    {fiscalXml}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 bg-white border-t border-stone-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t(lang, 'printReceipt')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer"
            >
              {t(lang, 'close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 md:p-6">
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#1b1512] text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-400" />
              <span>{t(lang, 'paymentTitle')}</span>
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              #{order.orderNumber} • {order.tableLabel} •{' '}
              {order.orderType === 'dine_in' ? t(lang, 'vatNoteDineIn') : t(lang, 'vatNoteTakeaway')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 bg-[#faf8f5]">
          {/* Left Column */}
          <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-stone-200 space-y-5">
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
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">{t(lang, 'remaining')}</span>
                <span className="text-2xl font-extrabold font-mono-num">{formatEur(order.remainingAmount, lang)}</span>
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
                      splitMode === m ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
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
                      <label key={it.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-stone-50">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedItemIds((prev) => (checked ? prev.filter((id) => id !== it.id) : [...prev, it.id]))
                            }
                            className="accent-amber-500 w-4 h-4"
                          />
                          <span className="truncate font-medium">{it.quantity}x {loc(lang, it.nameEl, it.nameEn)}</span>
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
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-num font-bold text-sm"
                  />
                </div>
              )}
            </div>

            {/* Document Type */}
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-stone-700 mb-2">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>{t(lang, 'documentType')}</span>
                </span>
                {modePill(integrations?.mydata.mode)}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDocType('receipt')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    docType === 'receipt' ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-700'
                  }`}
                >
                  {t(lang, 'docReceipt')}
                </button>
                <button
                  type="button"
                  onClick={() => setDocType('invoice')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    docType === 'invoice' ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-700'
                  }`}
                >
                  {t(lang, 'docInvoice')}
                </button>
              </div>
              {docType === 'invoice' && (
                <div className="mt-2.5 space-y-2 bg-white p-3 rounded-xl border border-stone-200">
                  <input type="text" maxLength={9} value={customerAfm} onChange={(e) => setCustomerAfm(e.target.value.replace(/\D/g, ''))} placeholder={t(lang, 'customerAfm')} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-mono-num" />
                  <input type="text" value={customerCompany} onChange={(e) => setCustomerCompany(e.target.value)} placeholder={t(lang, 'customerCompany')} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs" />
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Live Configurable Greek Payment Systems */}
          <div className="lg:col-span-7 p-5 space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              <div>
                <div className="text-xs font-bold text-stone-700 mb-2">{t(lang, 'paymentMethod')}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['eft_pos', t(lang, 'methodEftPos'), CreditCard, integrations?.viva.provider || 'Viva.com', integrations?.viva.enabled !== false],
                      ['iris', t(lang, 'methodIris'), QrCode, integrations?.iris.provider || 'IRIS GR', integrations?.iris.enabled !== false],
                      ['cash', t(lang, 'methodCash'), Banknote, 'Ευρώ €', true],
                      ['apple_google_pay', t(lang, 'methodWallet'), Smartphone, integrations?.wallets.provider || 'NFC', integrations?.wallets.enabled !== false],
                    ] as [PaymentMethod, string, React.ComponentType<{ className?: string }>, string, boolean][]
                  )
                    .filter((x) => x[4])
                    .map(([m, label, Icon, sub]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMethod(m);
                          setActiveSession(null);
                        }}
                        className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                          method === m ? 'border-amber-500 bg-amber-50 shadow-xs' : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <Icon className={`w-5 h-5 mb-2 ${method === m ? 'text-amber-600' : 'text-stone-500'}`} />
                        <div className="text-xs font-extrabold text-stone-900 leading-tight">{label}</div>
                        <div className="text-[10px] text-stone-500 mt-0.5 truncate">{sub}</div>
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

              {/* Active Provider Terminal Panel */}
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
                          {idx === 0 ? `${lang === 'el' ? 'Ακριβές' : 'Exact'} (${formatEur(bill, lang)})` : `${bill} €`}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-500 mb-1">{t(lang, 'cashTendered')} (€)</label>
                        <input type="number" step="0.50" value={cashTendered} onChange={(e) => setCashTendered(e.target.value)} placeholder={totalCharge.toFixed(2)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono-num font-bold text-base" />
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col justify-center">
                        <span className="text-[11px] font-bold text-emerald-700 uppercase">{t(lang, 'changeDue')}</span>
                        <span className="text-xl font-extrabold font-mono-num text-emerald-900">{formatEur(changeDue, lang)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {method === 'eft_pos' && (
                  <div className="text-center space-y-3 py-2">
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                        <Wifi className="w-3.5 h-3.5" />
                        <span>{integrations?.viva.provider || 'viva_cloud_terminal'} • TID: {integrations?.viva.terminalId || 'VIVA-TID-4092'}</span>
                      </span>
                      {modePill(integrations?.viva.mode)}
                    </div>

                    {!activeSession && (
                      <p className="text-xs text-stone-500 max-w-sm mx-auto">
                        {integrations?.viva.mode === 'demo'
                          ? lang === 'el'
                            ? 'Λειτουργία Demo ενεργή — Για ζωντανό τερματικό, μεταβείτε σε Manager → Πληρωμές & myDATA.'
                            : 'Demo mode active — Configure live Viva/Bank terminal in Manager → Payments & myDATA.'
                          : lang === 'el'
                          ? 'Το ποσό θα αποσταλεί ζωντανά στο συνδεδεμένο τερματικό EFT-POS (Α.1098 / ΑΑΔΕ).'
                          : 'Live sale request will be dispatched directly to your paired EFT-POS terminal.'}
                      </p>
                    )}
                    {activeSession?.status === 'connecting' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-amber-700">
                        <Loader2 className="w-8 h-8 animate-spin" />
                        <span className="text-sm font-bold">{activeSession.message}</span>
                      </div>
                    )}
                    {activeSession?.status === 'awaiting_customer' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-blue-700">
                        <CreditCard className="w-9 h-9 animate-bounce" />
                        <span className="text-sm font-bold">{activeSession.message}</span>
                      </div>
                    )}
                    {activeSession?.status === 'approved' && (
                      <div className="flex flex-col items-center gap-2 py-3 text-emerald-600">
                        <CheckCircle2 className="w-9 h-9" />
                        <span className="text-sm font-extrabold">{activeSession.message}</span>
                      </div>
                    )}
                  </div>
                )}

                {method === 'iris' && (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    {activeSession?.qrSvgDataUrl ? (
                      <img
                        src={activeSession.qrSvgDataUrl}
                        alt="Scannable IRIS QR"
                        className="w-36 h-36 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-2xs shrink-0"
                      />
                    ) : (
                      <div className="w-36 h-36 rounded-2xl border border-stone-200 bg-stone-50 flex items-center justify-center shrink-0">
                        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                      </div>
                    )}
                    <div className="space-y-2 text-center sm:text-left">
                      <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                          <QrCode className="w-3.5 h-3.5" />
                          <span>{integrations?.iris.provider || 'viva_iris'}</span>
                        </span>
                        {modePill(integrations?.iris.mode)}
                      </div>
                      <p className="text-xs text-stone-600">{activeSession?.message || t(lang, 'irisScanPrompt')}</p>
                      <div className="text-[11px] font-mono-num text-stone-500">
                        Α.Φ.Μ. {integrations?.iris.merchantAfm} • Ref: {activeSession?.externalRef || '...'}
                      </div>
                      <div className="text-xl font-extrabold font-mono-num text-indigo-700">{formatEur(totalCharge, lang)}</div>
                    </div>
                  </div>
                )}

                {method === 'apple_google_pay' && (
                  <div className="text-center py-4 space-y-2">
                    <div className="flex items-center justify-center gap-2">
                      <Smartphone className="w-8 h-8 text-stone-800" />
                      {modePill(integrations?.wallets.mode)}
                    </div>
                    <div className="text-sm font-bold text-stone-900">
                      {[integrations?.wallets.applePayEnabled ? 'Apple Pay' : '', integrations?.wallets.googlePayEnabled ? 'Google Pay' : '']
                        .filter(Boolean)
                        .join(' & ') || 'Mobile NFC Wallet'}
                    </div>
                    <p className="text-xs text-stone-500">
                      Gateway: <strong>{integrations?.wallets.provider || 'viva_nfc'}</strong>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Submit Action */}
            <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase text-stone-500">{t(lang, 'totalPayable')}</div>
                <div className="text-2xl font-extrabold font-mono-num text-stone-950">{formatEur(totalCharge, lang)}</div>
              </div>

              {method === 'eft_pos' ? (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || submitting}
                  onClick={startEftPosSession}
                  className="px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-stone-300 text-white font-extrabold text-sm shadow-lg transition cursor-pointer inline-flex items-center gap-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                  <span>{t(lang, 'sendToEftPos')}</span>
                </button>
              ) : method === 'iris' ? (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || !activeSession || submitting}
                  onClick={confirmIrisPaid}
                  className="px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-stone-300 text-white font-extrabold text-sm shadow-lg transition cursor-pointer inline-flex items-center gap-2"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{t(lang, 'confirmIrisPayment')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={paymentBaseAmount <= 0 || submitting}
                  onClick={commitDirectPayment}
                  className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 text-white font-extrabold text-sm shadow-lg transition cursor-pointer inline-flex items-center gap-2"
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
