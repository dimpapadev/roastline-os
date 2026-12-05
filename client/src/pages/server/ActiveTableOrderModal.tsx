import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Flame,
  GitMerge,
  Minus,
  PauseCircle,
  Plus,
  QrCode,
  Receipt,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatEur, type FloorTable, type Order } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

interface Props {
  table: FloorTable;
  order: Order;
  onClose: () => void;
  onAddMoreItems: (table: FloorTable, order: Order) => void;
  onPayOrder: (order: Order) => void;
}

export function ActiveTableOrderModal({ table, order: initialOrder, onClose, onAddMoreItems, onPayOrder }: Props) {
  const { lang, orders, tables, currentStaff, showToast } = useStore();
  // Always read freshest live order from WebSocket-synced store
  const order = useMemo(() => orders.find((o) => o.id === initialOrder.id) ?? initialOrder, [orders, initialOrder]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [transferring, setTransferring] = useState(false);

  const availableTables = useMemo(
    () => tables.filter((tb) => tb.status === 'available' && tb.id !== table.id),
    [tables, table.id]
  );

  const occupiedOtherTables = useMemo(
    () => tables.filter((tb) => tb.status !== 'available' && tb.activeOrderId && tb.id !== table.id),
    [tables, table.id]
  );

  const ticketById = useMemo(() => new Map(order.tickets.map((tk) => [tk.id, tk])), [order.tickets]);

  const handleQtyChange = async (itemId: string, nextQty: number) => {
    setBusyId(itemId);
    try {
      const updated = await api.updateOrderItem(order.id, itemId, {
        quantity: nextQty,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Server',
      });
      showToast({
        type: 'info',
        title:
          nextQty === 0
            ? lang === 'el'
              ? 'Το είδος αφαιρέθηκε & τα υλικά επιστράφηκαν'
              : 'Item removed & ingredients restored'
            : lang === 'el'
            ? 'Η παραγγελία του τραπεζιού ενημερώθηκε'
            : 'Table order updated',
      });
      if (updated.status === 'voided' || updated.items.length === 0) {
        onClose();
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Failed to update item',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTransfer = async () => {
    if (!transferTarget || transferring) return;
    setTransferring(true);
    try {
      await api.transferOrder(order.id, transferTarget);
      const dest = tables.find((tb) => tb.id === transferTarget);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η παραγγελία μεταφέρθηκε!' : 'Table transferred!',
        description: dest ? loc(lang, dest.nameEl, dest.nameEn) : undefined,
      });
      onClose();
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Transfer error' });
    } finally {
      setTransferring(false);
    }
  };

  const handleMerge = async () => {
    if (!mergeTarget || transferring) return;
    setTransferring(true);
    try {
      await api.mergeTables(table.id, mergeTarget);
      const dest = tables.find((tb) => tb.id === mergeTarget);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Τα τραπέζια ενοποιήθηκαν!' : 'Tables merged!',
        description: dest ? loc(lang, dest.nameEl, dest.nameEn) : undefined,
      });
      onClose();
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Merge error' });
    } finally {
      setTransferring(false);
    }
  };

  const handleToggleCourseHold = async (ticketId: string, currentHold: boolean) => {
    try {
      await api.setTicketCourseHold(ticketId, !currentHold);
      showToast({
        type: 'info',
        title: !currentHold
          ? lang === 'el'
            ? 'Πάσο σε αναμονή (Hold Course)'
            : 'Course placed on Hold'
          : lang === 'el'
          ? 'Εκκίνηση πιάτων (Fire Course!)'
          : 'Course Fired to Kitchen!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Course update failed' });
    }
  };

  const handleMarkTicketPickedUp = async (ticketId: string) => {
    try {
      await api.updateTicketStatus(ticketId, 'picked_up');
      showToast({ type: 'success', title: t(lang, 'markPickedUp') });
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
      <div className="bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-zinc-200/80 w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
          <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-[#d49b57] shrink-0" />
                <h2 className="text-base sm:text-lg font-bold truncate">
                  {loc(lang, table.nameEl, table.nameEn)} • #{order.orderNumber}
                </h2>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5 truncate">
                {lang === 'el'
                  ? 'Προσθήκη, αλλαγή ποσοτήτων, μεταφορά τραπεζιού ή εξόφληση'
                  : 'Add items, update quantities, transfer table, or settle bill'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`/t/${table.qrToken || table.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold"
                title={lang === 'el' ? 'Άνοιγμα Guest QR Μενού / Πληρωμής' : 'Open Guest QR Menu / Pay'}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">QR</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-zinc-300 cursor-pointer shrink-0"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#f7f6f3]">
          {/* Station Tickets Quick Status */}
          <div className="flex flex-wrap gap-2">
            {order.tickets.map((tk) => (
              <div
                key={tk.id}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-xs font-bold shadow-2xs"
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: tk.departmentColor }} />
                <span>{loc(lang, tk.departmentNameEl, tk.departmentNameEn)}:</span>
                <span
                  className={
                    tk.status === 'ready'
                      ? 'text-emerald-600'
                      : tk.status === 'preparing'
                      ? 'text-amber-600'
                      : tk.status === 'picked_up'
                      ? 'text-stone-400'
                      : 'text-blue-600'
                  }
                >
                  {t(
                    lang,
                    tk.status === 'picked_up'
                      ? 'pickedUp'
                      : tk.status === 'queued'
                      ? 'queued'
                      : tk.status === 'preparing'
                      ? 'preparing'
                      : 'ready'
                  )}
                </span>
                {tk.status === 'queued' && (
                  <button
                    type="button"
                    onClick={() => handleToggleCourseHold(tk.id, Boolean(tk.courseHold))}
                    className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                      tk.courseHold
                        ? 'bg-orange-600 hover:bg-orange-700 text-white'
                        : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                    }`}
                  >
                    {tk.courseHold ? <Flame className="w-3 h-3" /> : <PauseCircle className="w-3 h-3" />}
                    <span>{tk.courseHold ? (lang === 'el' ? 'Fire!' : 'Fire!') : 'Hold'}</span>
                  </button>
                )}
                {tk.status === 'ready' && (
                  <button
                    type="button"
                    onClick={() => handleMarkTicketPickedUp(tk.id)}
                    className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{lang === 'el' ? 'Παραλαβή' : 'Served'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Itemized Active Order Lines with Live Edit Controls */}
          <div className="space-y-2.5">
            {order.items.map((item) => {
              const tk = item.ticketId ? ticketById.get(item.ticketId) : null;
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-stone-200 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-stone-900">
                        {loc(lang, item.nameEl, item.nameEn)}
                      </span>
                      {tk && (
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: tk.departmentColor }}
                        >
                          {loc(lang, tk.departmentNameEl, tk.departmentNameEn)}
                        </span>
                      )}
                    </div>

                    {item.selections.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.selections.map((s, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-stone-100 text-stone-700"
                          >
                            {s.qty > 1 ? `${s.qty}× ` : ''}
                            {loc(lang, s.optionNameEl, s.optionNameEn)}
                          </span>
                        ))}
                      </div>
                    )}

                    {item.notes && (
                      <div className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-0.5 inline-block">
                        “{item.notes}”
                      </div>
                    )}
                  </div>

                  {/* Qty Editor + Price */}
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="font-mono-num font-extrabold text-sm text-stone-950">
                      {formatEur(item.totalPrice, lang)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                        className="w-7 h-7 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-200 flex items-center justify-center cursor-pointer"
                        title={lang === 'el' ? 'Μείωση ποσότητας' : 'Decrease qty'}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-extrabold font-mono-num">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                        className="w-7 h-7 rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 flex items-center justify-center cursor-pointer"
                        title={lang === 'el' ? 'Αύξηση ποσότητας (ελέγχει αποθήκη)' : 'Increase qty (checks stock)'}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQtyChange(item.id, 0)}
                        className="ml-1 w-7 h-7 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                        title={lang === 'el' ? 'Αφαίρεση & επιστροφή υλικών' : 'Remove & restore stock'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Transfer Table Box */}
          {availableTables.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-700">
                <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                <span>{lang === 'el' ? 'Μεταφορά πελατών σε άλλο τραπέζι:' : 'Transfer table to:'}</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold bg-zinc-50"
                >
                  <option value="">{lang === 'el' ? 'Επιλέξτε ελεύθερο τραπέζι...' : 'Select available table...'}</option>
                  {availableTables.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.code} • {loc(lang, tb.nameEl, tb.nameEn)} ({tb.seats})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!transferTarget || transferring}
                  onClick={handleTransfer}
                  className="btn-tactile px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-300 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  {lang === 'el' ? 'Μεταφορά' : 'Move'}
                </button>
              </div>
            </div>
          )}

          {/* Merge with Occupied Table Box */}
          {occupiedOtherTables.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-700">
                <GitMerge className="w-4 h-4 text-violet-600" />
                <span>{lang === 'el' ? 'Ενοποίηση λογαριασμού με άλλο τραπέζι:' : 'Merge bill into occupied table:'}</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={mergeTarget}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold bg-zinc-50"
                >
                  <option value="">{lang === 'el' ? 'Επιλέξτε κατειλημμένο τραπέζι...' : 'Select occupied table...'}</option>
                  {occupiedOtherTables.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.code} • {loc(lang, tb.nameEl, tb.nameEn)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!mergeTarget || transferring}
                  onClick={handleMerge}
                  className="btn-tactile px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-zinc-300 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  {lang === 'el' ? 'Ενοποίηση' : 'Merge'}
                </button>
              </div>
            </div>
          )}

          {/* Totals Summary */}
          <div className="bg-stone-900 text-white rounded-2xl p-4 flex items-center justify-between">
            <div className="text-xs space-y-0.5 text-stone-400 font-mono-num">
              <div>
                {t(lang, 'netValue')}: {formatEur(order.netTotal, lang)} • ΦΠΑ: {formatEur(order.vatTotal, lang)}
              </div>
              {order.paidAmount > 0 && (
                <div className="text-emerald-400">
                  {t(lang, 'paid')}: {formatEur(order.paidAmount, lang)}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-amber-400">{t(lang, 'remaining')}</div>
              <div className="text-2xl font-black font-mono-num">{formatEur(order.remainingAmount, lang)}</div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200/80 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddMoreItems(table, order);
            }}
            className="btn-tactile py-3 px-3 sm:px-4 rounded-2xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] hover:from-[#b87638] hover:to-[#9e5d22] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{lang === 'el' ? 'Προσθήκη Ειδών' : 'Add Items'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPayOrder(order);
            }}
            className="btn-tactile py-3 px-3 sm:px-4 rounded-2xl bg-[#141418] hover:bg-zinc-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {order.paymentStatus === 'paid' ? <Receipt className="w-4 h-4 shrink-0" /> : <CreditCard className="w-4 h-4 shrink-0" />}
            <span className="truncate">{t(lang, 'payNow')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
