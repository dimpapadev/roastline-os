import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  LayoutGrid,
  Monitor,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { formatEur, type FloorTable, type GuestServiceRequest, type Order, type TableZone } from '@roastline/shared';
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
  const [mobileSection, setMobileSection] = useState<'floor' | 'orders'>('floor');
  const [guestRequests, setGuestRequests] = useState<GuestServiceRequest[]>([]);

  useEffect(() => {
    const load = () => {
      api.listGuestRequests().then(setGuestRequests).catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 8000);
    return () => window.clearInterval(timer);
  }, [orders.length]);

  const handleAckGuestRequest = async (id: string) => {
    try {
      await api.ackGuestRequest(id);
      setGuestRequests((prev) => prev.filter((r) => r.id !== id));
      showToast({ type: 'success', title: lang === 'el' ? 'Κλήση τραπεζιού εξυπηρετήθηκε' : 'Guest call acknowledged' });
    } catch {
      // ignore
    }
  };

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
    () =>
      orders.filter(
        (o) =>
          o.status !== 'voided' &&
          (o.paymentStatus !== 'paid' || o.tickets.some((tk) => tk.status !== 'picked_up'))
      ),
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

  const statusStyles: Record<FloorTable['status'], { card: string; badge: string; dot: string; label: string }> = {
    available: {
      card: 'bg-white border-zinc-200/80 hover:border-zinc-400',
      badge: 'bg-zinc-100 text-zinc-600',
      dot: 'bg-zinc-400',
      label: t(lang, 'tableAvailable'),
    },
    occupied: {
      card: 'bg-white border-sky-200/90 hover:border-sky-400 ring-1 ring-sky-500/10',
      badge: 'bg-sky-50 text-sky-700 border border-sky-200/70',
      dot: 'bg-sky-500',
      label: t(lang, 'tableOccupied'),
    },
    ready_pickup: {
      card: 'bg-emerald-50/40 border-emerald-400 ring-2 ring-emerald-500/20 animate-pickup-pulse',
      badge: 'bg-emerald-600 text-white',
      dot: 'bg-emerald-400',
      label: t(lang, 'tableReady'),
    },
    check_requested: {
      card: 'bg-[#fdf8f2] border-[#d49b57] ring-1 ring-[#d49b57]/20',
      badge: 'bg-[#f9efe5] text-[#8f4f1c] border border-[#d49b57]/40',
      dot: 'bg-[#c58242]',
      label: t(lang, 'tableCheckRequested'),
    },
  };

  return (
    <div className="max-w-[1640px] mx-auto px-3.5 py-4 sm:p-5 md:p-6 space-y-4">
      {/* Mobile-only Section Switcher (Floor Map vs Active Orders) */}
      <div className="xl:hidden flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-zinc-200/80 shadow-card">
        <button
          type="button"
          onClick={() => setMobileSection('floor')}
          className={`btn-tactile flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
            mobileSection === 'floor'
              ? 'bg-[#141418] text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>{lang === 'el' ? 'Κάτοψη Τραπεζιών' : 'Floor Map'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('orders')}
          className={`btn-tactile flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
            mobileSection === 'orders'
              ? 'bg-[#141418] text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>{t(lang, 'activeOrders')}</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold leading-none ${
              mobileSection === 'orders' ? 'bg-white/15 text-white' : 'bg-zinc-200 text-zinc-700'
            }`}
          >
            {activeOrders.length}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        {/* Left 8 cols: Interactive Floor Map */}
        <div className={`xl:col-span-8 space-y-4 sm:space-y-5 ${mobileSection === 'orders' ? 'hidden xl:block' : 'block'}`}>
          {/* Server Personal Shift & Pending Tables Status Strip */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-3.5 sm:p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-mono-num font-bold text-sm ${
                  myPendingOrders.length > 0
                    ? 'bg-[#f9efe5] text-[#8f4f1c] border border-[#d49b57]/40'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                }`}
              >
                {myPendingOrders.length}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 leading-snug">
                  {myPendingOrders.length > 0
                    ? lang === 'el'
                      ? `Δικά σας Ανοιχτά Τραπέζια: ${myPendingOrders.length} (${formatEur(myPendingTotal, lang)})`
                      : `Your Open Pending Orders: ${myPendingOrders.length} (${formatEur(myPendingTotal, lang)})`
                    : lang === 'el'
                    ? '0 εκκρεμή τραπέζια — έτοιμος για παράδοση βάρδιας'
                    : '0 pending tables on your account — ready for handover'}
                </div>
                <div className="text-[11px] text-zinc-500 truncate mt-0.5">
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
              className="btn-tactile shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#d49b57]" />
              <span>{lang === 'el' ? 'Παράδοση Βάρδιας' : 'Shift Handover'}</span>
            </button>
          </div>

          {/* Top Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-3 sm:p-3.5 rounded-2xl border border-zinc-200/80 shadow-card">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['ALL', 'MAIN_HALL', 'PATIO', 'BAR'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className={`btn-tactile px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    selectedZone === z
                      ? 'bg-[#141418] text-white shadow-xs'
                      : 'bg-zinc-100/80 hover:bg-zinc-200/70 text-zinc-700'
                  }`}
                >
                  {zoneLabels[z]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/display/pickup"
                target="_blank"
                rel="noreferrer"
                className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs cursor-pointer"
                title={lang === 'el' ? 'Οθόνη Παραλαβής Πελατών (TV)' : 'Customer Pickup Display Screen'}
              >
                <Monitor className="w-4 h-4 text-[#b06b2c]" />
                <span className="hidden md:inline">{lang === 'el' ? 'Οθόνη Παραλαβής' : 'Pickup TV'}</span>
              </a>
              <button
                type="button"
                onClick={onStartTakeaway}
                className="btn-tactile inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] hover:from-[#b87638] hover:to-[#9e5d22] text-white font-semibold text-xs shadow-sm cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{t(lang, 'takeawayOrder')}</span>
              </button>
            </div>
          </div>

          {/* Live Guest QR Service Requests Banner */}
          {guestRequests.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2 animate-view-in">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>
                  {lang === 'el' ? 'Κλήσεις Πελατών από QR Τραπεζιού' : 'Live QR Table Calls'} ({guestRequests.length})
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {guestRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white rounded-xl border border-amber-200 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-zinc-900">
                        {req.tableLabel} •{' '}
                        <span className="text-amber-700 uppercase">{req.type}</span>
                      </div>
                      {req.note && <div className="text-[11px] text-zinc-500 truncate">{req.note}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAckGuestRequest(req.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      {lang === 'el' ? 'ΟΚ / Πάω' : 'Ack'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ready-for-Pickup Quick Strip */}
          {readyTickets.length > 0 && (
            <div className="bg-emerald-50/70 border border-emerald-300/80 rounded-2xl p-3.5 sm:p-4 space-y-2.5 animate-view-in">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wider">
                <BellRing className="w-4 h-4" />
                <span>
                  {t(lang, 'readyForPickup')} ({readyTickets.length})
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {readyTickets.map((tk) => (
                  <div
                    key={tk.id}
                    className="bg-white rounded-xl border border-emerald-200/80 p-3 flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: tk.departmentColor }}
                        >
                          {loc(lang, tk.departmentNameEl, tk.departmentNameEn)}
                        </span>
                        <span className="text-xs font-bold text-zinc-900">
                          #{tk.orderNumber} • {tk.tableLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1 truncate">
                        {tk.items.map((i) => `${i.quantity}x ${loc(lang, i.nameEl, i.nameEn)}`).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePickup(tk.id)}
                      className="btn-tactile shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'el' ? 'Παραλαβή' : 'Serve'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Visual Floor Grid */}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-3.5">
            {filteredTables.map((table) => {
              const activeOrder = table.activeOrderId ? orderById.get(table.activeOrderId) ?? null : null;
              const st = statusStyles[table.status];
              const elapsedMins = activeOrder
                ? Math.max(1, Math.round((Date.now() - new Date(activeOrder.createdAt).getTime()) / 60000))
                : 0;

              return (
                <div
                  key={table.id}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover flex flex-col justify-between min-h-[164px] shadow-card ${st.card}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 flex items-center justify-center font-bold text-xs font-mono-num bg-[#141418] text-white shrink-0 ${
                            table.shape === 'round' ? 'rounded-full' : 'rounded-xl'
                          }`}
                        >
                          {table.code}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 truncate">
                            {loc(lang, table.nameEl, table.nameEn)}
                          </div>
                          <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                            <Users className="w-3 h-3 shrink-0" />
                            <span>
                              {table.seats} {t(lang, 'seats')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-1.5">
                      <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full truncate ${st.badge}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                        <span className="truncate">{st.label}</span>
                      </span>
                      {activeOrder && (
                        <span
                          className={`text-[11px] font-mono-num flex items-center gap-0.5 shrink-0 px-1.5 py-0.5 rounded-md font-bold ${
                            elapsedMins >= 90
                              ? 'bg-rose-100 text-rose-700'
                              : elapsedMins >= 45
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-zinc-500'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {elapsedMins}m
                        </span>
                      )}
                    </div>

                    {activeOrder && (
                      <div className="mt-2.5 flex items-baseline justify-between gap-1">
                        <span className="text-[11px] text-zinc-500 truncate">
                          #{activeOrder.orderNumber} • {activeOrder.items.reduce((s, i) => s + i.quantity, 0)}{' '}
                          {lang === 'el' ? 'είδη' : 'items'}
                        </span>
                        <span className="text-sm font-bold font-mono-num text-zinc-950 shrink-0">
                          {formatEur(activeOrder.remainingAmount, lang)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 pt-2.5 border-t border-zinc-200/70">
                    {activeOrder ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onManageActiveTable(table, activeOrder)}
                            className="btn-tactile py-2 px-2 rounded-xl bg-[#f9efe5] hover:bg-[#f3dfc9] border border-[#d49b57]/35 text-[#7a4114] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                            title={lang === 'el' ? 'Επεξεργασία / Προσθήκη / Μεταφορά' : 'Edit / Add / Transfer'}
                          >
                            <UtensilsCrossed className="w-3 h-3 shrink-0" />
                            <span className="truncate">{lang === 'el' ? 'Διαχείριση' : 'Manage'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPayment(activeOrder)}
                            className="btn-tactile py-2 px-2 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <CreditCard className="w-3 h-3 shrink-0" />
                            <span className="truncate">{t(lang, 'payNow')}</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectTableToOrder(table, activeOrder)}
                            className="btn-tactile flex-1 py-1.5 px-2 rounded-lg bg-zinc-100/90 hover:bg-zinc-200/80 text-zinc-700 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                            title={t(lang, 'addMoreItems')}
                          >
                            <Plus className="w-3 h-3" />
                            <span>{lang === 'el' ? 'Προσθήκη' : 'Add'}</span>
                          </button>
                          {table.status !== 'check_requested' && (
                            <button
                              type="button"
                              onClick={() => handleRequestCheck(table.id)}
                              className="btn-tactile py-1.5 px-2.5 rounded-lg bg-zinc-100/90 hover:bg-[#f9efe5] text-zinc-600 hover:text-[#8f4f1c] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              title={t(lang, 'requestCheck')}
                            >
                              <Receipt className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectTableToOrder(table, null)}
                        className="btn-tactile w-full py-2.5 px-3 rounded-xl bg-[#141418] hover:bg-[#b86f2d] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
        <div className={`xl:col-span-4 space-y-4 ${mobileSection === 'floor' ? 'hidden xl:block' : 'block'}`}>
          <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-card overflow-hidden flex flex-col xl:max-h-[calc(100vh-8rem)]">
            <div className="px-4 py-3.5 bg-zinc-50/70 border-b border-zinc-200/70 flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900">{t(lang, 'activeOrders')}</h2>
              <span className="text-xs font-mono-num font-semibold bg-[#141418] text-white px-2.5 py-0.5 rounded-full">
                {activeOrders.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {activeOrders.length === 0 ? (
                <div className="py-14 text-center text-xs text-zinc-400">
                  {lang === 'el' ? 'Καμία ενεργή παραγγελία αυτή τη στιγμή' : 'No active orders right now'}
                </div>
              ) : (
                activeOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-zinc-200/80 bg-[#f9f8f6] p-3.5 space-y-2.5 hover:border-zinc-300 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-sm text-zinc-950">
                            #{ord.orderNumber}
                          </span>
                          <span className="text-xs font-semibold text-zinc-700 truncate">{ord.tableLabel}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                          {ord.serverName} • {new Date(ord.createdAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num font-bold text-sm text-zinc-950">
                          {formatEur(ord.grandTotal, lang)}
                        </div>
                        <span
                          className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mt-0.5 ${
                            ord.paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                              : ord.paymentStatus === 'partial'
                              ? 'bg-[#f9efe5] text-[#8f4f1c] border border-[#d49b57]/40'
                              : 'bg-zinc-200/70 text-zinc-700'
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
                          className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-lg bg-white border border-zinc-200/80"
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
                                ? 'text-[#b86f2d]'
                                : tk.status === 'picked_up'
                                ? 'text-zinc-400'
                                : 'text-sky-600'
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
                              onClick={() => handlePickup(tk.id)}
                              className="btn-tactile ml-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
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
                          className="btn-tactile flex-1 py-2.5 sm:py-2 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{t(lang, 'payNow')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenPayment(ord, true)}
                          className="btn-tactile flex-1 py-2.5 sm:py-2 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
    </div>
  );
}
