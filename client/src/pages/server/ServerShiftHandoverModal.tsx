import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  ShieldAlert,
  Square,
  Users,
  X,
} from 'lucide-react';
import { formatEur, type Order } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc } from '../../i18n/translations';
import { GreekPaymentModal } from './GreekPaymentModal';

interface Props {
  onClose: () => void;
}

export function ServerShiftHandoverModal({ onClose }: Props) {
  const { lang, currentStaff, orders, staffList, shifts, activeStaffShift, showToast } = useStore();
  const [bulkTargetId, setBulkTargetId] = useState('');
  const [perOrderTarget, setPerOrderTarget] = useState<Record<string, string>>({});
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  const myPendingOrders = useMemo(() => {
    if (!currentStaff) return [];
    return orders.filter(
      (o) =>
        o.serverId === currentStaff.id &&
        o.status !== 'voided' &&
        o.paymentStatus !== 'paid'
    );
  }, [orders, currentStaff]);

  const activeShiftStaffIds = useMemo(
    () => new Set(shifts.filter((s) => s.status !== 'completed').map((s) => s.staffId)),
    [shifts]
  );

  const otherServers = useMemo(() => {
    if (!currentStaff) return [];
    return staffList
      .filter((s) => s.id !== currentStaff.id && (s.role === 'server' || s.role === 'manager'))
      .sort((a, b) => Number(activeShiftStaffIds.has(b.id)) - Number(activeShiftStaffIds.has(a.id)));
  }, [staffList, currentStaff, activeShiftStaffIds]);

  const totalPendingAmount = useMemo(
    () => myPendingOrders.reduce((sum, o) => sum + o.remainingAmount, 0),
    [myPendingOrders]
  );

  const handleBulkHandover = async () => {
    if (!currentStaff || busy) return;
    const targetId = bulkTargetId || otherServers[0]?.id;
    if (!targetId) return;
    setBusy(true);
    try {
      await api.reassignAllServerOrders(currentStaff.id, targetId);
      const target = otherServers.find((s) => s.id === targetId);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Όλες οι παραγγελίες μεταβιβάστηκαν!' : 'All pending orders handed over!',
        description: target ? `→ ${target.name}` : undefined,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Handover failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleReassignSingle = async (orderId: string) => {
    const targetId = perOrderTarget[orderId] || otherServers[0]?.id;
    if (!targetId || busy) return;
    setBusy(true);
    try {
      await api.reassignOrderServer(orderId, targetId);
      const target = otherServers.find((s) => s.id === targetId);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η παραγγελία μεταβιβάστηκε!' : 'Order reassigned!',
        description: target ? `→ ${target.name}` : undefined,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusy(false);
    }
  };

  const handleFinalClockOut = async () => {
    if (!activeStaffShift || myPendingOrders.length > 0 || busy) return;
    setBusy(true);
    try {
      await api.clockOut(activeStaffShift.id);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η βάρδιά σας ολοκληρώθηκε επιτυχώς!' : 'Shift clocked out cleanly!',
      });
      onClose();
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Cannot clock out' });
    } finally {
      setBusy(false);
    }
  };

  const canCloseShift = myPendingOrders.length === 0;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
        <div className="bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-zinc-200/80 w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden animate-modal-in">
          {/* Header */}
          <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[#d49b57] text-[11px] font-semibold uppercase tracking-wider">
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'el' ? 'Παράδοση & Λήξη Βάρδιας' : 'Shift Handover & Clock-Out'}</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold mt-0.5 truncate">{currentStaff?.name}</h2>
              </div>
              <button onClick={onClose} className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#f7f6f3]">
            {/* Clear-as-day Readiness Banner */}
            {canCloseShift ? (
              <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 p-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-emerald-950">
                    {lang === 'el' ? 'Όλα καθαρά! Έτοιμος για Λήξη Βάρδιας' : 'All Clear! Ready to Clock Out'}
                  </h3>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {lang === 'el'
                      ? 'Δεν έχετε κανένα ανοιχτό ή ανεξόφλητο τραπέζι στο όνομά σας.'
                      : 'You have 0 open or unpaid tables assigned to you.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-red-50 border-2 border-red-300 p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-red-950">
                      {lang === 'el'
                        ? `Απαιτείται Ενέργεια: Έχετε ${myPendingOrders.length} ανοιχτές παραγγελίες (${formatEur(totalPendingAmount, lang)})`
                        : `Action Required: ${myPendingOrders.length} open orders pending (${formatEur(totalPendingAmount, lang)})`}
                    </h3>
                    <p className="text-xs text-red-800 mt-0.5 leading-relaxed">
                      {lang === 'el'
                        ? 'Δεν μπορείτε να κλείσετε τη βάρδιά σας όσο υπάρχουν ανοιχτά τραπέζια. Εξοφλήστε τα ή μεταβιβάστε τα σε συνάδελφο παρακάτω.'
                        : 'You cannot clock out while open tables remain assigned to you. Settle payment or transfer them to another server below.'}
                    </p>
                  </div>
                </div>

                {/* One-Click Bulk Handover Box */}
                {otherServers.length > 0 && (
                  <div className="bg-white rounded-xl border border-red-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-stone-800">
                      <Users className="w-4 h-4 text-amber-600" />
                      <span>{lang === 'el' ? 'Γρήγορη Μεταβίβαση Όλων σε:' : 'Hand Over All Orders to:'}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={bulkTargetId || otherServers[0]?.id || ''}
                        onChange={(e) => setBulkTargetId(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-stone-300 text-xs font-bold bg-stone-50"
                      >
                        {otherServers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {activeShiftStaffIds.has(s.id) ? '🟢 ' : '⚪ '}
                            {s.name} ({s.role})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleBulkHandover}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-black cursor-pointer shadow-sm"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'el' ? `Μεταβίβαση Όλων (${myPendingOrders.length})` : `Transfer All (${myPendingOrders.length})`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pending Orders List */}
            {myPendingOrders.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>{lang === 'el' ? 'Εκκρεμή Τραπέζια & Παραγγελίες σας' : 'Your Pending Tables & Orders'}</span>
                </div>
                {myPendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="bg-white rounded-2xl border border-stone-200 p-4 shadow-card space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-black text-sm text-stone-950">#{ord.orderNumber}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 text-xs font-extrabold">
                            {ord.tableLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500 mt-1">
                          {ord.items.map((i) => `${i.quantity}x ${loc(lang, i.nameEl, i.nameEn)}`).join(', ')}
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="text-base font-black text-stone-950">{formatEur(ord.remainingAmount, lang)}</div>
                        <div className="text-[10px] font-bold text-red-600 uppercase">
                          {ord.paymentStatus === 'partial'
                            ? lang === 'el' ? 'Μερικώς Εξοφλ.' : 'Partial'
                            : lang === 'el' ? 'Ανεξόφλητο' : 'Unpaid'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                      {otherServers.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={perOrderTarget[ord.id] || otherServers[0]?.id || ''}
                            onChange={(e) => setPerOrderTarget({ ...perOrderTarget, [ord.id]: e.target.value })}
                            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold"
                          >
                            {otherServers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {activeShiftStaffIds.has(s.id) ? '🟢 ' : '⚪ '}
                                {s.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReassignSingle(ord.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-extrabold cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>{lang === 'el' ? 'Μεταβίβαση' : 'Transfer'}</span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPayingOrder(ord)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-extrabold cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{lang === 'el' ? 'Εξόφληση Τώρα' : 'Pay & Close'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200/80 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-semibold cursor-pointer"
            >
              {lang === 'el' ? 'Επιστροφή' : 'Back'}
            </button>
            <button
              type="button"
              disabled={!canCloseShift || !activeStaffShift || busy}
              onClick={handleFinalClockOut}
              className="btn-tactile inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-300 disabled:text-zinc-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>{lang === 'el' ? 'Οριστική Λήξη Βάρδιας' : 'Confirm Clock Out'}</span>
            </button>
          </div>
        </div>
      </div>

      {payingOrder && (
        <GreekPaymentModal
          order={payingOrder}
          onClose={() => setPayingOrder(null)}
        />
      )}
    </>
  );
}
