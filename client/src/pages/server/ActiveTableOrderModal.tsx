import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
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
  const [transferring, setTransferring] = useState(false);

  const availableTables = useMemo(
    () => tables.filter((tb) => tb.status === 'available' && tb.id !== table.id),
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

  const handleMarkTicketPickedUp = async (ticketId: string) => {
    try {
      await api.updateTicketStatus(ticketId, 'picked_up');
      showToast({ type: 'success', title: t(lang, 'markPickedUp') });
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 md:p-6">
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#1b1512] text-white flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-amber-400" />
              <h2 className="text-lg font-extrabold">
                {loc(lang, table.nameEl, table.nameEn)} • #{order.orderNumber}
              </h2>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              {lang === 'el'
                ? 'Προσθήκη, αλλαγή ποσοτήτων, μεταφορά τραπεζιού ή εξόφληση όσο οι πελάτες κάθονται'
                : 'Add items, update quantities, transfer table, or settle bill while guests are seated'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#faf8f5]">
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
              <div className="flex items-center gap-2">
                <select
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 text-xs font-semibold bg-stone-50"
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
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'el' ? 'Μεταφορά' : 'Move'}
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
        <div className="px-6 py-4 bg-white border-t border-stone-200 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddMoreItems(table, order);
            }}
            className="flex-1 py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'el' ? 'Προσθήκη Νέων Ειδών' : 'Add More Items'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPayOrder(order);
            }}
            className="flex-1 py-3 px-4 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {order.paymentStatus === 'paid' ? <Receipt className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
            <span>{t(lang, 'payNow')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
