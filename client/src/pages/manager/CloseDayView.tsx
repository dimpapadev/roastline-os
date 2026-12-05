import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  Moon,
  Printer,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatEur, roundCurrency, type DailyClosingReport } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc } from '../../i18n/translations';

export function CloseDayView() {
  const { lang, analytics, orders, shifts, intelligence, closings, settings, currentStaff, showToast } = useStore();

  const cashExpected = useMemo(() => {
    const c = analytics?.paymentBreakdown.find((p) => p.method === 'cash');
    return roundCurrency((c?.amount ?? 0) + (c?.tips ?? 0));
  }, [analytics]);

  const [cashCounted, setCashCounted] = useState<string>(() => cashExpected.toFixed(2));
  const [autoClockOut, setAutoClockOut] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [viewingReport, setViewingReport] = useState<DailyClosingReport | null>(null);

  const openOrdersCount = useMemo(
    () => orders.filter((o) => o.status !== 'voided' && o.paymentStatus !== 'paid').length,
    [orders]
  );
  const activeShiftsCount = useMemo(() => shifts.filter((s) => s.status !== 'completed').length, [shifts]);
  const totalLaborCost = useMemo(() => roundCurrency(shifts.reduce((s, sh) => s + sh.laborCost, 0)), [shifts]);
  const totalStaffHours = useMemo(
    () => roundCurrency(shifts.reduce((s, sh) => s + sh.workedMinutes, 0) / 60),
    [shifts]
  );

  const parsedCounted = parseFloat(cashCounted.replace(',', '.'));
  const cashVariance = Number.isFinite(parsedCounted) ? roundCurrency(parsedCounted - cashExpected) : 0;

  const estNetOperatingProfit = roundCurrency(
    (analytics?.grossProfit ?? 0) - totalLaborCost - (analytics?.wastageCostToday ?? 0)
  );

  const handleCloseStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const report = await api.closeStoreDay({
        cashCounted: Number.isFinite(parsedCounted) ? parsedCounted : cashExpected,
        autoClockOutShifts: autoClockOut,
        notes: notes.trim(),
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Manager',
      });
      setViewingReport(report);
      setNotes('');
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Το κλείσιμο ημέρας & η αναφορά KPI ολοκληρώθηκαν!' : 'Store closed & Daily KPI report generated!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Close Store for the Day Wizard */}
        <form
          onSubmit={handleCloseStore}
          className="xl:col-span-7 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs"
        >
          <div className="p-4 sm:p-5 bg-[#0f0f13] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[#d49b57] text-[11px] font-semibold uppercase tracking-wider">
                <Moon className="w-4 h-4" />
                <span>{lang === 'el' ? 'Κλείσιμο Καταστήματος Ημέρας (End-of-Day)' : 'Close Store for the Day (EOD)'}</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold mt-0.5">
                {lang === 'el' ? 'Έλεγχος Ταμείου, Βαρδιών & Έκδοση KPIs Ημέρας' : 'Cash Reconciliation, Shifts & Daily KPI Snapshot'}
              </h2>
            </div>
            <span className="font-mono-num text-xs bg-white/[0.08] px-3 py-1 rounded-xl text-zinc-300">
              {analytics?.date}
            </span>
          </div>

          <div className="p-5 space-y-5 text-xs">
            {/* Pre-Close Readiness Checklist */}
            <div className="space-y-2">
              <div className="font-extrabold text-stone-700 uppercase tracking-wider text-[11px]">
                {lang === 'el' ? '1. Έλεγχος Ετοιμότητας Κλεισίματος' : '1. Pre-Close Readiness Checks'}
              </div>

              <div
                className={`p-3 rounded-xl border flex items-center justify-between ${
                  openOrdersCount > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {openOrdersCount > 0 ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {openOrdersCount > 0
                      ? lang === 'el'
                        ? `Υπάρχουν ${openOrdersCount} ανεξόφλητες/ανοιχτές παραγγελίες`
                        : `${openOrdersCount} open/unpaid orders still active`
                      : lang === 'el'
                      ? 'Όλα τα τραπέζια & παραγγελίες έχουν εξοφληθεί!'
                      : 'All tables and orders are settled!'}
                  </span>
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  activeShiftsCount > 0 ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <ClipboardCheck className="w-4 h-4" />
                  <span>
                    {activeShiftsCount > 0
                      ? lang === 'el'
                        ? `${activeShiftsCount} εργαζόμενοι είναι ακόμα εντός βάρδιας`
                        : `${activeShiftsCount} staff members are still clocked in`
                      : lang === 'el'
                      ? 'Όλες οι βάρδιες προσωπικού έχουν ολοκληρωθεί'
                      : 'All staff shifts are clocked out'}
                  </span>
                </div>
                {activeShiftsCount > 0 && (
                  <label className="inline-flex items-center gap-1.5 font-extrabold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoClockOut}
                      onChange={(e) => setAutoClockOut(e.target.checked)}
                      className="accent-blue-600 w-4 h-4"
                    />
                    <span>{lang === 'el' ? 'Αυτόματη λήξη βαρδιών στο κλείσιμο' : 'Auto clock-out shifts on close'}</span>
                  </label>
                )}
              </div>
            </div>

            {/* Cash Drawer Reconciliation */}
            <div className="space-y-2.5">
              <div className="font-extrabold text-stone-700 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-emerald-600" />
                <span>{lang === 'el' ? '2. Καταμέτρηση Συρταριού Μετρητών' : '2. Cash Drawer Reconciliation'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                  <div className="text-[10px] font-bold text-stone-500 uppercase">
                    {lang === 'el' ? 'Αναμενόμενα Μετρητά' : 'Expected Cash'}
                  </div>
                  <div className="text-lg font-black font-mono-num text-stone-950 mt-1">
                    {formatEur(cashExpected, lang)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white border-2 border-amber-400">
                  <label className="block text-[10px] font-bold text-amber-800 uppercase">
                    {lang === 'el' ? 'Καταμετρημένα (€)' : 'Counted Cash (€)'}
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    value={cashCounted}
                    onChange={(e) => setCashCounted(e.target.value)}
                    className="w-full mt-1 font-mono-num font-black text-lg text-stone-950 focus:outline-none"
                  />
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    Math.abs(cashVariance) < 0.01
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : cashVariance > 0
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase">{lang === 'el' ? 'Διαφορά Ταμείου' : 'Variance'}</div>
                  <div className="text-lg font-black font-mono-num mt-1">
                    {cashVariance > 0 ? '+' : ''}
                    {formatEur(cashVariance, lang)}
                  </div>
                </div>
              </div>
            </div>

            {/* Live P&L Preview before closing */}
            <div className="bg-stone-900 text-white rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-400 font-extrabold text-[11px] uppercase">
                <TrendingUp className="w-4 h-4" />
                <span>{lang === 'el' ? 'Προεπισκόπηση Ημερήσιου Κέρδους (P&L)' : 'Daily P&L Preview'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 font-mono-num">
                <div>
                  <div className="text-[10px] text-stone-400">{lang === 'el' ? 'Καθαρός Τζίρος' : 'Net Sales'}</div>
                  <div className="text-sm font-extrabold">{formatEur(analytics?.netRevenue ?? 0, lang)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400">COGS ({lang === 'el' ? 'Υλικά' : 'Food/Bev'})</div>
                  <div className="text-sm font-extrabold text-amber-300">-{formatEur(analytics?.totalCogs ?? 0, lang)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400">
                    {lang === 'el' ? 'Προσωπικό' : 'Labor'} ({totalStaffHours}h)
                  </div>
                  <div className="text-sm font-extrabold text-amber-300">-{formatEur(totalLaborCost, lang)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400">{lang === 'el' ? 'Λειτουργικό Κέρδος' : 'Net Profit'}</div>
                  <div
                    className={`text-base font-black ${
                      estNetOperatingProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatEur(estNetOperatingProfit, lang)}
                  </div>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-bold text-stone-700 mb-1">
                {lang === 'el' ? 'Σημειώσεις Κλεισίματος Βάρδιας' : 'Closing Notes'}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={lang === 'el' ? 'π.χ. Παρατηρήσεις ημέρας, εξοπλισμός, παράδοση κλειδιών...' : 'Daily notes, maintenance, handover...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile w-full py-3.5 px-4 rounded-2xl bg-[#141418] hover:bg-zinc-800 text-[#e2ae6f] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <FileBarChart2 className="w-5 h-5" />
              <span>
                {lang === 'el'
                  ? 'Οριστικό Κλείσιμο Ημέρας & Δημιουργία Αναφοράς KPI'
                  : 'Close Store for Day & Generate Daily KPI Report'}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Archive of Past Daily Closing Reports */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs flex flex-col">
          <div className="px-5 py-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-stone-900">
              {lang === 'el' ? 'Αρχείο Αναφορών Κλεισίματος (Z-KPI)' : 'Past Daily Closing Reports'}
            </h3>
            <span className="text-xs font-mono-num font-bold bg-stone-200 px-2 py-0.5 rounded-full">
              {closings.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {closings.length === 0 ? (
              <div className="py-16 text-center text-xs text-stone-400">
                {lang === 'el'
                  ? 'Δεν έχει εκδοθεί ακόμα κλείσιμο ημέρας. Χρησιμοποιήστε τη φόρμα αριστερά για να εκδώσετε το σημερινό.'
                  : 'No daily closings generated yet. Use the form on the left to close today and snapshot KPIs.'}
              </div>
            ) : (
              closings.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setViewingReport(c)}
                  className="w-full text-left p-4 rounded-2xl border border-stone-200 hover:border-amber-400 bg-[#faf8f5] transition cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-black text-sm text-stone-950">{c.businessDate}</span>
                    <span className="text-[10px] font-mono-num text-stone-500">
                      {new Date(c.closedAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
                    <div>
                      <div className="text-[10px] text-stone-500">{lang === 'el' ? 'Τζίρος' : 'Revenue'}</div>
                      <div className="font-extrabold text-stone-900">{formatEur(c.totalRevenue, lang)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-stone-500">{lang === 'el' ? 'Κέρδος' : 'Net Profit'}</div>
                      <div className={`font-extrabold ${c.netOperatingProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {formatEur(c.netOperatingProfit, lang)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-stone-500">{lang === 'el' ? 'Παραγγ.' : 'Orders'}</div>
                      <div className="font-extrabold text-stone-900">{c.totalOrders}</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {lang === 'el' ? 'Κλείσιμο από:' : 'Closed by:'} <strong>{c.closedByStaffName}</strong>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Full Printable Executive Daily KPI Closing Report Modal */}
      {viewingReport && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
          <div className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold truncate">
                    {lang === 'el' ? 'Εκτελεστική Αναφορά Κλεισίματος (KPIs & Z-Report)' : 'End-of-Day Executive KPI Report'}
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">
                    {settings?.storeName} • {viewingReport.businessDate} • Α.Φ.Μ. {settings?.afm}
                  </p>
                </div>
                <button onClick={() => setViewingReport(null)} className="btn-tactile p-2 rounded-xl bg-white/[0.08] cursor-pointer shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs bg-[#faf8f5]">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                <div className="bg-white rounded-2xl p-3.5 border border-stone-200">
                  <div className="text-[10px] text-stone-500 font-sans font-bold uppercase">{lang === 'el' ? 'Μικτά Έσοδα' : 'Gross Revenue'}</div>
                  <div className="text-lg font-black text-stone-950 mt-1">{formatEur(viewingReport.totalRevenue, lang)}</div>
                </div>
                <div className="bg-white rounded-2xl p-3.5 border border-stone-200">
                  <div className="text-[10px] text-stone-500 font-sans font-bold uppercase">{lang === 'el' ? 'Μικτό Κέρδος' : 'Gross Profit'}</div>
                  <div className="text-lg font-black text-emerald-700 mt-1">
                    {formatEur(viewingReport.grossProfit, lang)} ({viewingReport.grossMarginPct}%)
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-3.5 border border-stone-200">
                  <div className="text-[10px] text-stone-500 font-sans font-bold uppercase">{lang === 'el' ? 'Κόστος Εργασίας' : 'Labor Cost'}</div>
                  <div className="text-lg font-black text-amber-700 mt-1">
                    {formatEur(viewingReport.laborCost, lang)} ({viewingReport.laborPct}%)
                  </div>
                </div>
                <div className="bg-stone-900 text-white rounded-2xl p-3.5">
                  <div className="text-[10px] text-amber-400 font-sans font-bold uppercase">{lang === 'el' ? 'Καθαρό Κέρδος' : 'Operating Profit'}</div>
                  <div className="text-lg font-black text-emerald-400 mt-1">
                    {formatEur(viewingReport.netOperatingProfit, lang)}
                  </div>
                </div>
              </div>

              {/* Payments & Cash Reconciliation */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 font-mono-num">
                  <div className="font-sans font-extrabold text-stone-900 mb-2">
                    {lang === 'el' ? 'Ανάλυση Πληρωμών & ΦΠΑ' : 'Payments & VAT Breakdown'}
                  </div>
                  <div className="flex justify-between"><span>Μετρητά (Αναμενόμενα):</span><strong>{formatEur(viewingReport.cashExpected, lang)}</strong></div>
                  <div className="flex justify-between"><span>Μετρητά (Καταμετρημένα):</span><strong>{formatEur(viewingReport.cashCounted, lang)}</strong></div>
                  <div className="flex justify-between"><span>Διαφορά Μετρητών:</span><strong className={viewingReport.cashVariance < 0 ? 'text-red-600' : 'text-emerald-700'}>{formatEur(viewingReport.cashVariance, lang)}</strong></div>
                  <div className="flex justify-between pt-1 border-t border-stone-100"><span>EFT-POS (Κάρτες):</span><strong>{formatEur(viewingReport.eftPosTotal, lang)}</strong></div>
                  <div className="flex justify-between"><span>IRIS Payments:</span><strong>{formatEur(viewingReport.irisTotal, lang)}</strong></div>
                  <div className="flex justify-between"><span>Apple / Google Pay:</span><strong>{formatEur(viewingReport.walletTotal, lang)}</strong></div>
                </div>

                <div className="space-y-1.5 font-mono-num">
                  <div className="font-sans font-extrabold text-stone-900 mb-2">
                    {lang === 'el' ? 'Λειτουργικά KPIs' : 'Operational KPIs'}
                  </div>
                  <div className="flex justify-between"><span>Καθαρή Αξία:</span><strong>{formatEur(viewingReport.netRevenue, lang)}</strong></div>
                  <div className="flex justify-between"><span>ΦΠΑ 13%:</span><strong>{formatEur(viewingReport.vat13Total, lang)}</strong></div>
                  <div className="flex justify-between"><span>ΦΠΑ 24%:</span><strong>{formatEur(viewingReport.vat24Total, lang)}</strong></div>
                  <div className="flex justify-between pt-1 border-t border-stone-100"><span>Παραγγελίες / Μέση Απόδειξη:</span><strong>{viewingReport.totalOrders} / {formatEur(viewingReport.averageTicketValue, lang)}</strong></div>
                  <div className="flex justify-between"><span>Ώρες Προσωπικού ({viewingReport.shiftsCount} βάρδιες):</span><strong>{viewingReport.totalStaffHours}h</strong></div>
                  <div className="flex justify-between"><span>Κόστος Φύρας:</span><strong className="text-red-600">{formatEur(viewingReport.wastageCost, lang)}</strong></div>
                </div>
              </div>

              {/* Tomorrow's Restock Summary */}
              {viewingReport.restockItems.length > 0 && (
                <div className="bg-white rounded-2xl border border-stone-200 p-4">
                  <div className="font-extrabold text-stone-900 mb-2">
                    {lang === 'el' ? 'Λίστα Αναπλήρωσης για Αύριο' : 'Tomorrow’s Restock List'} ({viewingReport.restockItems.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {viewingReport.restockItems.slice(0, 12).map((r) => (
                      <span key={r.ingredientId} className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 font-semibold">
                        {loc(lang, r.nameEl, r.nameEn)}: <strong className="font-mono-num">+{r.suggestedFillQty}{r.unit}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {viewingReport.notes && (
                <div className="bg-white rounded-2xl border border-stone-200 p-4">
                  <div className="font-extrabold text-stone-900 mb-1">{lang === 'el' ? 'Σημειώσεις:' : 'Notes:'}</div>
                  <p className="text-stone-700">{viewingReport.notes}</p>
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'el' ? 'Εκτύπωση' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingReport(null)}
                className="btn-tactile px-5 py-2.5 sm:py-2 rounded-xl bg-[#141418] text-white text-xs font-semibold cursor-pointer"
              >
                {lang === 'el' ? 'Κλείσιμο' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
