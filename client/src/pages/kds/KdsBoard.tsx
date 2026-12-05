import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  Megaphone,
  Package,
  Play,
  RotateCcw,
  Send,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  buildStockMap,
  computeItemRequirements,
  type OrderItem,
  type ServerCallEvent,
  type StationTicket,
  type TicketStatus,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';
import { QuickWastageModal } from './QuickWastageModal';

function formatElapsed(iso: string, nowMs: number): { text: string; minutes: number } {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return {
    text: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    minutes: mins,
  };
}

export function KdsBoard() {
  const { lang, departments, tickets: liveTickets, menuItems, modifierGroups, ingredients, currentStaff, showToast } =
    useStore();

  // Strictly scoped to the logged-in staff member's assigned department!
  const lockedDeptId = currentStaff?.departmentId ?? departments[0]?.id ?? 'ALL';
  const myDepartment = departments.find((d) => d.id === lockedDeptId) ?? null;

  const [showCompleted, setShowCompleted] = useState(false);
  const [completedTickets, setCompletedTickets] = useState<StationTicket[]>([]);
  const [showWastage, setShowWastage] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);

  // Recipe & Preparation Steps Modal state
  const [recipeModal, setRecipeModal] = useState<{ item: OrderItem; ticket: StationTicket } | null>(null);

  // Call Server Modal state
  const [callModal, setCallModal] = useState<{ ticket: StationTicket | null } | null>(null);
  const [callReason, setCallReason] = useState<ServerCallEvent['reason']>('pickup');
  const [callMessage, setCallMessage] = useState('');
  const [callingServer, setCallingServer] = useState(false);

  const menuMap = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const ingLookup = useMemo(() => buildIngredientLookup(ingredients), [ingredients]);
  const grpLookup = useMemo(() => buildModifierGroupLookup(modifierGroups), [modifierGroups]);
  const stockMap = useMemo(() => buildStockMap(ingredients), [ingredients]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (showCompleted) {
      api.listTickets(lockedDeptId, true).then((list) => {
        setCompletedTickets(list.filter((tk) => tk.status === 'picked_up').slice(-16).reverse());
      });
    }
  }, [showCompleted, lockedDeptId, liveTickets]);

  const displayedTickets = useMemo(() => {
    const base =
      lockedDeptId === 'ALL'
        ? liveTickets
        : liveTickets.filter((tk) => tk.departmentId === lockedDeptId);

    const rank: Record<TicketStatus, number> = {
      preparing: 1,
      queued: 2,
      ready: 3,
      picked_up: 4,
      voided: 5,
    };
    return [...base].sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [liveTickets, lockedDeptId]);

  const queuedCount = displayedTickets.filter((tk) => tk.status === 'queued').length;
  const preparingCount = displayedTickets.filter((tk) => tk.status === 'preparing').length;
  const readyCount = displayedTickets.filter((tk) => tk.status === 'ready').length;

  const handleTransition = async (ticketId: string, nextStatus: TicketStatus) => {
    setBusyTicketId(ticketId);
    try {
      await api.updateTicketStatus(ticketId, nextStatus);
      if (nextStatus === 'ready') {
        showToast({
          type: 'success',
          title: lang === 'el' ? 'Ο σερβιτόρος ειδοποιήθηκε για παραλαβή!' : 'Server notified for pickup!',
        });
      }
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleToggleItem = async (itemId: string) => {
    try {
      await api.toggleOrderItemCheck(itemId);
    } catch {
      // ignore
    }
  };

  const openCallModal = (ticket: StationTicket | null) => {
    setCallModal({ ticket });
    setCallReason(ticket ? 'pickup' : 'assistance');
    setCallMessage(
      ticket
        ? lang === 'el'
          ? `Παρακαλώ περάστε από το πάσο για την #${ticket.orderNumber} (${ticket.tableLabel})`
          : `Please come to the pass for #${ticket.orderNumber} (${ticket.tableLabel})`
        : lang === 'el'
        ? 'Χρειάζομαι σερβιτόρο στο πάσο παραλαβής!'
        : 'Server needed at the pickup pass!'
    );
  };

  const handleSendServerCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callModal || callingServer) return;
    setCallingServer(true);
    try {
      await api.callServer({
        departmentId: lockedDeptId,
        ticketId: callModal.ticket?.id ?? null,
        orderNumber: callModal.ticket?.orderNumber ?? null,
        tableLabel: callModal.ticket?.tableLabel ?? null,
        senderName: currentStaff?.name ?? 'KDS',
        reason: callReason,
        message: callMessage.trim() || (lang === 'el' ? 'Κλήση σερβιτόρου στο πάσο!' : 'Server needed at pass!'),
      });
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η κλήση εστάλη στους σερβιτόρους!' : 'Call alert sent to servers!',
      });
      setCallModal(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setCallingServer(false);
    }
  };

  // Compute exact recipe breakdown for the currently inspected item
  const inspectedRecipeData = useMemo(() => {
    if (!recipeModal) return null;
    const menu = menuMap.get(recipeModal.item.menuItemId);
    if (!menu) return null;

    // Prefer exact stored deductions; fallback to live calculation for seeded items
    let ingredientsList = recipeModal.item.ingredientDeductions;
    if (!ingredientsList || ingredientsList.length === 0) {
      const calc = computeItemRequirements(
        menu,
        recipeModal.item.selections.map((s) => ({ groupId: s.groupId, optionId: s.optionId, qty: s.qty })),
        recipeModal.item.quantity,
        recipeModal.ticket.orderType,
        grpLookup,
        ingLookup,
        stockMap
      );
      ingredientsList = calc.totalIngredients;
    }

    return { menu, ingredientsList };
  }, [recipeModal, menuMap, grpLookup, ingLookup, stockMap]);

  return (
    <div className="min-h-[calc(100dvh-3.75rem)] bg-[#0b0b0e] bg-dot-dark text-zinc-100 p-3.5 sm:p-5 md:p-6">
      <div className="max-w-[1680px] mx-auto space-y-4 sm:space-y-5">
        {/* Role-Dedicated Station Header */}
        <div className="glass-dark border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shadow-lg ring-1 ring-white/15 shrink-0"
                style={{ backgroundColor: myDepartment?.color || '#b86f2d' }}
              >
                <ChefHat className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-white leading-tight truncate">
                  {myDepartment ? loc(lang, myDepartment.nameEl, myDepartment.nameEn) : t(lang, 'kdsTitle')}
                </h1>
                <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                  {lang === 'el'
                    ? 'Προετοιμασία παραγγελιών, συνταγές & κλήση σερβιτόρων'
                    : 'Station order preparation, live recipes & server calls'}
                </p>
              </div>
            </div>

            {/* Live Queue Counters */}
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold overflow-x-auto no-scrollbar">
              <span className="shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl bg-sky-500/12 text-sky-300 border border-sky-500/25 font-mono-num">
                {t(lang, 'queued')}: {queuedCount}
              </span>
              <span className="shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#d49b57]/12 text-[#e8bd84] border border-[#d49b57]/25 font-mono-num">
                {t(lang, 'preparing')}: {preparingCount}
              </span>
              <span className="shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 font-mono-num">
                {t(lang, 'ready')}: {readyCount}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Prominent Call Server Button */}
            <button
              type="button"
              onClick={() => openCallModal(null)}
              className="btn-tactile flex-1 sm:flex-none px-4 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#d49b57] to-[#b86f2d] hover:from-[#e2ae6f] hover:to-[#c58242] text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Κλήση Σερβιτόρου' : 'Call Server'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className={`btn-tactile px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                showCompleted
                  ? 'bg-white/[0.12] border-white/[0.2] text-white'
                  : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{t(lang, 'showCompleted')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWastage(true)}
              className="btn-tactile px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{t(lang, 'reportWastage')}</span>
            </button>
          </div>
        </div>

        {/* Active Station Tickets Grid */}
        {displayedTickets.length === 0 ? (
          <div className="glass-dark border border-white/[0.08] rounded-3xl py-20 px-4 text-center space-y-2">
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto opacity-80" />
            <h3 className="text-lg font-bold text-white">{t(lang, 'noActiveTickets')}</h3>
            <p className="text-sm text-zinc-400">{t(lang, 'allCaughtUp')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 items-start">
            {displayedTickets.map((ticket) => {
              const elapsed = formatElapsed(ticket.createdAt, nowMs);
              const timerBadge =
                elapsed.minutes >= 10
                  ? 'bg-rose-600 text-white animate-pulse'
                  : elapsed.minutes >= 5
                  ? 'bg-[#d49b57] text-zinc-950'
                  : 'bg-black/30 text-zinc-100';

              const borderClass =
                ticket.status === 'ready'
                  ? 'border-emerald-500/70 ring-1 ring-emerald-500/25'
                  : ticket.status === 'preparing'
                  ? 'border-[#d49b57]/65'
                  : 'border-white/[0.09]';

              return (
                <div
                  key={ticket.id}
                  className={`bg-[#141419] rounded-2xl border overflow-hidden shadow-xl flex flex-col transition-all duration-200 ${borderClass}`}
                >
                  {/* Ticket Header */}
                  <div
                    className="px-4 py-3 flex items-center justify-between gap-2"
                    style={{
                      background:
                        ticket.status === 'ready'
                          ? 'linear-gradient(135deg, #059669, #047857)'
                          : ticket.status === 'preparing'
                          ? 'linear-gradient(135deg, #b86f2d, #92521b)'
                          : '#1c1c24',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-lg font-black text-white">
                          #{ticket.orderNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/25 text-white text-xs font-bold truncate">
                          {ticket.orderType === 'takeaway' ? (
                            <ShoppingBag className="w-3 h-3 shrink-0" />
                          ) : (
                            <UtensilsCrossed className="w-3 h-3 shrink-0" />
                          )}
                          <span>{ticket.tableLabel}</span>
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-white/85 font-semibold truncate">
                        {lang === 'el' ? 'Σερβιτόρος:' : 'Server:'} {ticket.serverName}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCallModal(ticket)}
                        className="p-1.5 rounded-xl bg-black/25 hover:bg-black/45 text-white transition cursor-pointer"
                        title={lang === 'el' ? 'Κλήση Σερβιτόρου για αυτή την παραγγελία' : 'Call Server about this ticket'}
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                      </button>
                      <div className={`px-2.5 py-1 rounded-xl font-mono-num text-xs font-extrabold flex items-center gap-1 ${timerBadge}`}>
                        <Clock className="w-3.5 h-3.5" />
                        <span>{elapsed.text}</span>
                      </div>
                    </div>
                  </div>

                  {/* Ticket Line Items with Built-In Recipe & Prep Guide Trigger */}
                  <div className="p-3.5 space-y-2.5 flex-1">
                    {ticket.items.map((item) => {
                      const menu = menuMap.get(item.menuItemId);
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border transition overflow-hidden ${
                            item.checkedDone
                              ? 'bg-emerald-950/35 border-emerald-700/50 opacity-80'
                              : 'bg-[#121620] border-stone-800'
                          }`}
                        >
                          <div className="p-3 flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleItem(item.id)}
                              className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 font-mono-num text-xs font-black ${
                                  item.checkedDone
                                    ? 'bg-emerald-500 text-stone-950'
                                    : 'bg-amber-500 text-stone-950'
                                }`}
                              >
                                {item.checkedDone ? <Check className="w-4 h-4" /> : `${item.quantity}x`}
                              </span>
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-extrabold leading-snug ${
                                    item.checkedDone ? 'line-through text-stone-400' : 'text-white'
                                  }`}
                                >
                                  {item.quantity > 1 && item.checkedDone ? `${item.quantity}x ` : ''}
                                  {loc(lang, item.nameEl, item.nameEn)}
                                </div>

                                {item.selections.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {item.selections.map((sel, idx) => (
                                      <span
                                        key={idx}
                                        className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                      >
                                        {sel.qty > 1 ? `${sel.qty}× ` : ''}
                                        {loc(lang, sel.optionNameEl, sel.optionNameEn)}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {item.notes && (
                                  <div className="mt-2 text-xs font-bold text-yellow-200 bg-yellow-500/15 border border-yellow-500/40 rounded-lg px-2.5 py-1">
                                    ⚠ {item.notes}
                                  </div>
                                )}
                              </div>
                            </button>

                            {/* Recipe Ingredients & Prep Instructions Button */}
                            <button
                              type="button"
                              onClick={() => setRecipeModal({ item, ticket })}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-amber-500 hover:text-stone-950 text-stone-200 text-[11px] font-bold transition cursor-pointer"
                              title={lang === 'el' ? 'Δες Υλικά & Οδηγίες Παρασκευής' : 'View Ingredients & Prep Guide'}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{lang === 'el' ? 'Συνταγή' : 'Prep'}</span>
                            </button>
                          </div>

                          {menu && (
                            <div className="px-3 py-1.5 bg-black/25 border-t border-stone-800/80 flex items-center justify-between text-[10px] text-stone-400">
                              <span>
                                {lang === 'el' ? 'Στόχος παρασκευής:' : 'Target prep:'}{' '}
                                <strong className="text-stone-200 font-mono-num">{menu.prepTimeMinutes}m</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => setRecipeModal({ item, ticket })}
                                className="text-amber-400 hover:underline font-semibold cursor-pointer"
                              >
                                {lang === 'el' ? 'Υλικά & Βήματα →' : 'Ingredients & Steps →'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Ticket Action Footer */}
                  <div className="p-3 bg-[#141822] border-t border-stone-800 flex items-center gap-2">
                    {ticket.status === 'queued' && (
                      <>
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => handleTransition(ticket.id, 'preparing')}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                          <span>{t(lang, 'startPreparing')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => handleTransition(ticket.id, 'ready')}
                          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                          title={t(lang, 'markReadyPickup')}
                        >
                          <BellRing className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    {ticket.status === 'preparing' && (
                      <button
                        type="button"
                        disabled={busyTicketId === ticket.id}
                        onClick={() => handleTransition(ticket.id, 'ready')}
                        className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition cursor-pointer"
                      >
                        <BellRing className="w-4 h-4" />
                        <span>{t(lang, 'markReadyPickup')}</span>
                      </button>
                    )}

                    {ticket.status === 'ready' && (
                      <>
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => openCallModal(ticket)}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Megaphone className="w-4 h-4" />
                          <span>{lang === 'el' ? 'Κλήση Σερβιτόρου Ξανά' : 'Ping Server Again'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => handleTransition(ticket.id, 'picked_up')}
                          className="py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs cursor-pointer"
                          title={t(lang, 'markPickedUp')}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => handleTransition(ticket.id, 'preparing')}
                          className="p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer"
                          title={t(lang, 'recallTicket')}
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recently Completed Shelf */}
        {showCompleted && completedTickets.length > 0 && (
          <div className="pt-4 border-t border-stone-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-400">
              <Flame className="w-4 h-4 text-emerald-500" />
              <span>{lang === 'el' ? 'Πρόσφατα Ολοκληρωμένες' : 'Recently Completed Tickets'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {completedTickets.map((tk) => (
                <div
                  key={tk.id}
                  className="bg-[#181c26] border border-stone-800 rounded-xl p-3 flex items-center justify-between gap-2 opacity-80"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">
                      #{tk.orderNumber} • {tk.tableLabel}
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">
                      {tk.items.map((i) => `${i.quantity}x ${loc(lang, i.nameEl, i.nameEn)}`).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTransition(tk.id, 'preparing')}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-amber-500 hover:text-stone-950 text-stone-300 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t(lang, 'recallTicket')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recipe Ingredients & Step-by-Step Preparation Guide Modal */}
      {recipeModal && inspectedRecipeData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <div className="bg-[#15151b] text-zinc-100 border border-white/10 rounded-t-[28px] sm:rounded-3xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0e0e13] border-b border-white/[0.08]">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[#d49b57] text-[11px] font-semibold uppercase tracking-wider">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lang === 'el' ? 'Κάρτα Συνταγής & Εκτέλεσης' : 'Recipe & Preparation Card'}</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white mt-0.5 truncate">
                    {recipeModal.item.quantity}x {loc(lang, recipeModal.item.nameEl, recipeModal.item.nameEn)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRecipeModal(null)}
                  className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Customer Selections Highlight */}
              {recipeModal.item.selections.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mb-2">
                    {lang === 'el' ? 'Επιλογές Πελάτη' : 'Customer Customizations'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recipeModal.item.selections.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-extrabold"
                      >
                        {s.qty > 1 ? `${s.qty}× ` : ''}
                        {loc(lang, s.optionNameEl, s.optionNameEn)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {recipeModal.item.notes && (
                <div className="p-3 rounded-xl bg-yellow-500/15 border border-yellow-500/40 text-yellow-200 text-xs font-bold">
                  ⚠ {lang === 'el' ? 'Σημείωση Πελάτη:' : 'Customer Note:'} {recipeModal.item.notes}
                </div>
              )}

              {/* Exact Ingredients & Grams/ml */}
              <div className="bg-[#121620] rounded-2xl border border-stone-800 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-400 uppercase">
                    <Package className="w-4 h-4" />
                    <span>{lang === 'el' ? 'Ακριβείς Ποσότητες Υλικών' : 'Exact Ingredient Quantities'}</span>
                  </div>
                  <span className="text-[11px] text-stone-400 font-mono-num">
                    {recipeModal.ticket.orderType === 'takeaway' ? 'Takeaway' : 'Dine-In'}
                  </span>
                </div>

                <div className="divide-y divide-stone-800/80">
                  {inspectedRecipeData.ingredientsList.map((u) => {
                    const ing = ingLookup.get(u.ingredientId);
                    return (
                      <div key={u.ingredientId} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-200">
                          {ing ? loc(lang, ing.nameEl, ing.nameEn) : u.ingredientId}
                        </span>
                        <span className="font-mono-num font-black text-amber-300 text-sm">
                          {u.quantity} {ing?.unit}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preparation Steps */}
              <div className="bg-[#121620] rounded-2xl border border-stone-800 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-emerald-400 uppercase">
                  <span>{lang === 'el' ? 'Οδηγίες Παρασκευής' : 'Preparation Steps'}</span>
                  <span className="font-mono-num text-stone-400">
                    ~{inspectedRecipeData.menu.prepTimeMinutes} {lang === 'el' ? 'λεπτά' : 'min'}
                  </span>
                </div>
                <div className="text-sm text-stone-200 whitespace-pre-line leading-relaxed">
                  {loc(lang, inspectedRecipeData.menu.prepNotesEl, inspectedRecipeData.menu.prepNotesEn) ||
                    (lang === 'el' ? 'Τυπική εκτέλεση συνταγής.' : 'Standard preparation.')}
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 pb-safe-sm sm:pb-3.5 bg-[#0e0e13] border-t border-white/[0.08] flex justify-end">
              <button
                type="button"
                onClick={() => setRecipeModal(null)}
                className="btn-tactile w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-[#d49b57] text-zinc-950 font-bold text-xs cursor-pointer"
              >
                {t(lang, 'close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call Server Modal */}
      {callModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <form
            onSubmit={handleSendServerCall}
            className="bg-[#15151b] text-zinc-100 border border-white/10 rounded-t-[28px] sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-modal-in"
          >
            <div className="px-5 pt-3 sm:py-4 pb-4 bg-gradient-to-r from-[#d49b57] to-[#b86f2d] text-zinc-950">
              <div className="sm:hidden w-10 h-1 rounded-full bg-black/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Megaphone className="w-4 h-4" />
                  <span>
                    {lang === 'el' ? 'Κλήση Σερβιτόρου' : 'Call Server'}
                    {callModal.ticket ? ` • #${callModal.ticket.orderNumber}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCallModal(null)}
                  className="p-1.5 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['pickup', lang === 'el' ? 'Έτοιμο στο Πάσο' : 'Ready at Pass'],
                    ['question', lang === 'el' ? 'Ερώτηση Παραγγελίας' : 'Order Question'],
                    ['urgent', lang === 'el' ? 'Επείγον!' : 'Urgent!'],
                    ['assistance', lang === 'el' ? 'Βοήθεια / Υλικά' : 'Need Assistance'],
                  ] as [ServerCallEvent['reason'], string][]
                ).map(([r, label]) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setCallReason(r)}
                    className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer ${
                      callReason === r
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-stone-900 border-stone-700 text-stone-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-bold text-stone-400 mb-1.5">
                  {lang === 'el' ? 'Μήνυμα προς Σερβιτόρους' : 'Message to Servers'}
                </label>
                <textarea
                  rows={3}
                  value={callMessage}
                  onChange={(e) => setCallMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-700 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-4 pb-safe-sm sm:pb-4 border-t border-white/[0.08] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCallModal(null)}
                className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-white/[0.08] text-xs font-semibold cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={callingServer}
                className="btn-tactile inline-flex items-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-[#d49b57] hover:bg-[#e2ae6f] text-zinc-950 text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? 'Αποστολή Κλήσης' : 'Send Call'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {showWastage && <QuickWastageModal onClose={() => setShowWastage(false)} />}
    </div>
  );
}
