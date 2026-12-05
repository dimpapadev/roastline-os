import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  Receipt,
  ShoppingBag,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { formatEur, type FloorTable, type Order, type TableZone } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { loc, t } from '../../i18n/translations';
import { api } from '../../api/client';

interface Props {
  onSelectTableToOrder: (table: FloorTable, existingOrder: Order | null) => void;
  onManageActiveTable: (table: FloorTable, activeOrder: Order) => void;
  onOpenHandover: () => void;
  onStartTakeaway: () => void;
  onOpenPayment: (order: Order, receiptOnly?: boolean) => void;
}

export function FloorMapView({
  onSelectTableToOrder,
  onManageActiveTable,
  onOpenHandover,
  onStartTakeaway,
  onOpenPayment,
}: Props) {
  const { lang, tables, orders, tickets, currentStaff, showToast } = useStore();
  const [selectedZone, setSelectedZone] = useState<'ALL' | TableZone>('ALL');

  const orderById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);

  const myPendingOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.serverId === currentStaff?.id &&
          o.status !== 'voided' &&
          o.paymentStatus !== 'paid'
      ),
    [orders, currentStaff]
  );

  const myPendingTotal = useMemo(
    () => myPendingOrders.reduce((s, o) => s + o.remainingAmount, 0),
    [myPendingOrders]
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'voided' && (o.paymentStatus !== 'paid' || o.tickets.some((tk) => tk.status !== 'picked_up'))),
    [orders]
  );

  const readyTickets = useMemo(() => tickets.filter((tk) => tk.status === 'ready'), [tickets]);

  const filteredTables = useMemo(
    () => (selectedZone === 'ALL' ? tables : tables.filter((tb) => tb.zone === selectedZone)),
    [tables, selectedZone]
  );

  const handlePickup = async (ticketId: string) => {
    try {
      await api.updateTicketStatus(ticketId, 'picked_up');
      showToast({ type: 'success', title: t(lang, 'markPickedUp') });
    } catch {
      // ignore
    }
  };

  const handleRequestCheck = async (tableId: string) => {
    try {
      await api.requestTableCheck(tableId);
      showToast({ type: 'info', title: t(lang, 'tableCheckRequested') });
    } catch {
      // ignore
    }
  };

  const zoneLabels: Record<'ALL' | TableZone, string> = {
    ALL: t(lang, 'allCategories'),
    MAIN_HALL: t(lang, 'zoneMainHall'),
    PATIO: t(lang, 'zonePatio'),
    BAR: t(lang, 'zoneBar'),
  };

  const statusStyles: Record<FloorTable['status'], { card: string; badge: string; label: string }> = {
    available: {
      card: 'bg-white border-stone-200 hover:border-amber-400',
      badge: 'bg-stone-100 text-stone-600',
      label: t(lang, 'tableAvailable'),
    },
    occupied: {
      card: 'bg-blue-50/70 border-blue-300 hover:border-blue-500',
      badge: 'bg-blue-600 text-white',
      label: t(lang, 'tableOccupied'),
    },
    ready_pickup: {
      card: 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/40 animate-pickup-pulse',
      badge: 'bg-emerald-600 text-white',
      label: t(lang, 'tableReady'),
    },
    check_requested: {
      card: 'bg-amber-50 border-amber-400',
      badge: 'bg-amber-500 text-stone-950',
      label: t(lang, 'tableCheckRequested'),
    },
  };

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:p-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left 8 cols: Interactive Floor Map */}
      <div className="xl:col-span-8 space-y-5">
        {/* Server Personal Shift & Pending Tables Status Strip */}
        <div className="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-mono-num font-black text-sm ${
                myPendingOrders.length > 0
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
            >
              {myPendingOrders.length}
            </div>
            <div>
              <div className="text-xs font-extrabold text-stone-900">
                {myPendingOrders.length > 0
                  ? lang === 'el'
                    ? `Δικά σας Ανοιχτά Τραπέζια / Εκκρεμότητες: ${myPendingOrders.length} (${formatEur(myPendingTotal, lang)})`
                    : `Your Open Pending Orders: ${myPendingOrders.length} (${formatEur(myPendingTotal, lang)})`
                  : lang === 'el'
                  ? 'Δεν έχετε εκκρεμή ανοιχτά τραπέζια — έτοιμος για παράδοση βάρδιας'
                  : '0 pending tables on your account — ready for shift handover'}
              </div>
              <div className="text-[11px] text-stone-500">
                {myPendingOrders.length > 0
                  ? myPendingOrders.map((o) => `${o.tableLabel} (#${o.orderNumber})`).join(' • ')
                  : lang === 'el'
                  ? 'Επιλέξτε ένα τραπέζι παρακάτω για νέα παραγγελία'
                  : 'Tap any available table below to open an order'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHandover}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-extrabold transition cursor-pointer shadow-xs"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'el' ? 'Παράδοση Βάρδιας / Μεταβίβαση' : 'Shift Handover / Transfer'}</span>
          </button>
        </div>

        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-card">
          <div className="flex items-center gap-2 flex-wrap">
            {(['ALL', 'MAIN_HALL', 'PATIO', 'BAR'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setSelectedZone(z)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedZone === z
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                }`}
              >
                {zoneLabels[z]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onStartTakeaway}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-extrabold text-xs shadow-md shadow-amber-500/20 transition cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t(lang, 'takeawayOrder')}</span>
          </button>
        </div>

        {/* Ready-for-Pickup Quick Strip */}
        {readyTickets.length > 0 && (
          <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-xs uppercase tracking-wider">
              <BellRing className="w-4 h-4" />
              <span>
                {t(lang, 'readyForPickup')} ({readyTickets.length})
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {readyTickets.map((tk) => (
                <div
                  key={tk.id}
                  className="bg-white rounded-xl border border-emerald-200 p-3 flex items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: tk.departmentColor }}
                      >
                        {loc(lang, tk.departmentNameEl, tk.departmentNameEn)}
                      </span>
                      <span className="text-xs font-extrabold text-stone-900">
                        #{tk.orderNumber} • {tk.tableLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600 mt-1 truncate">
                      {tk.items.map((i) => `${i.quantity}x ${loc(lang, i.nameEl, i.nameEn)}`).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePickup(tk.id)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lang === 'el' ? 'Παραλαβή' : 'Serve'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Visual Floor Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {filteredTables.map((table) => {
            const activeOrder = table.activeOrderId ? orderById.get(table.activeOrderId) ?? null : null;
            const st = statusStyles[table.status];
            const elapsedMins = activeOrder
              ? Math.max(1, Math.round((Date.now() - new Date(activeOrder.createdAt).getTime()) / 60000))
              : 0;

            return (
              <div
                key={table.id}
                className={`rounded-2xl border-2 p-4 transition-all flex flex-col justify-between min-h-[168px] shadow-2xs ${st.card}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-9 h-9 flex items-center justify-center font-extrabold text-sm font-mono-num bg-stone-900 text-white ${
                          table.shape === 'round' ? 'rounded-full' : 'rounded-xl'
                        }`}
                      >
                        {table.code}
                      </span>
                      <div>
                        <div className="text-xs font-extrabold text-stone-900">
                          {loc(lang, table.nameEl, table.nameEn)}
                        </div>
                        <div className="text-[11px] text-stone-500 flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>
                            {table.seats} {t(lang, 'seats')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badge}`}>
                      {st.label}
                    </span>
                    {activeOrder && (
                      <span className="text-[11px] text-stone-500 font-mono-num flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        {elapsedMins}m
                      </span>
                    )}
                  </div>

                  {activeOrder && (
                    <div className="mt-2.5 flex items-baseline justify-between">
                      <span className="text-[11px] text-stone-500">
                        #{activeOrder.orderNumber} • {activeOrder.items.reduce((s, i) => s + i.quantity, 0)}{' '}
                        {lang === 'el' ? 'είδη' : 'items'}
                      </span>
                      <span className="text-sm font-extrabold font-mono-num text-stone-950">
                        {formatEur(activeOrder.remainingAmount, lang)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-stone-200/70 flex items-center gap-1.5">
                  {activeOrder ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onManageActiveTable(table, activeOrder)}
                        className="flex-1 py-1.5 px-2 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                        title={lang === 'el' ? 'Επεξεργασία / Προσθήκη / Μεταφορά' : 'Edit / Add / Transfer'}
                      >
                        <UtensilsCrossed className="w-3.5 h-3.5" />
                        <span>{lang === 'el' ? 'Διαχείριση' : 'Manage'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTableToOrder(table, activeOrder)}
                        className="p-1.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-800 cursor-pointer"
                        title={t(lang, 'addMoreItems')}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPayment(activeOrder)}
                        className="flex-1 py-1.5 px-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{t(lang, 'payNow')}</span>
                      </button>
                      {table.status !== 'check_requested' && (
                        <button
                          type="button"
                          onClick={() => handleRequestCheck(table.id)}
                          className="p-1.5 rounded-xl bg-stone-100 hover:bg-amber-200 text-stone-700 cursor-pointer"
                          title={t(lang, 'requestCheck')}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTableToOrder(table, null)}
                      className="w-full py-2 px-3 rounded-xl bg-stone-900 hover:bg-amber-500 hover:text-stone-950 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" />
                      <span>{t(lang, 'openOrderForTable')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right 4 cols: Active Orders & Takeaway Live Feed */}
      <div className="xl:col-span-4 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden flex flex-col max-h-[calc(100vh-8rem)]">
          <div className="px-4 py-3.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-stone-900">{t(lang, 'activeOrders')}</h2>
            <span className="text-xs font-mono-num font-bold bg-stone-900 text-white px-2 py-0.5 rounded-full">
              {activeOrders.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {activeOrders.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400">
                {lang === 'el' ? 'Καμία ενεργή παραγγελία αυτή τη στιγμή' : 'No active orders right now'}
              </div>
            ) : (
              activeOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-stone-200 bg-[#faf8f5] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-extrabold text-sm text-stone-900">
                          #{ord.orderNumber}
                        </span>
                        <span className="text-xs font-bold text-stone-700">{ord.tableLabel}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        {ord.serverName} • {new Date(ord.createdAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num font-extrabold text-sm text-stone-950">
                        {formatEur(ord.grandTotal, lang)}
                      </div>
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${
                          ord.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ord.paymentStatus === 'partial'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {ord.paymentStatus === 'paid'
                          ? t(lang, 'paid')
                          : ord.paymentStatus === 'partial'
                          ? `${t(lang, 'partial')} (${formatEur(ord.remainingAmount, lang)})`
                          : t(lang, 'unpaid')}
                      </span>
                    </div>
                  </div>

                  {/* Per-department ticket status pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {ord.tickets.map((tk) => (
                      <div
                        key={tk.id}
                        className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-1 rounded-lg bg-white border border-stone-200"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: tk.departmentColor }}
                        />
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
                          {t(lang, tk.status === 'picked_up' ? 'pickedUp' : tk.status === 'queued' ? 'queued' : tk.status === 'preparing' ? 'preparing' : 'ready')}
                        </span>
                        {tk.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => handlePickup(tk.id)}
                            className="ml-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            OK
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {ord.paymentStatus !== 'paid' ? (
                      <button
                        type="button"
                        onClick={() => onOpenPayment(ord)}
                        className="flex-1 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{t(lang, 'payNow')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenPayment(ord, true)}
                        className="flex-1 py-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>{t(lang, 'viewReceipt')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
