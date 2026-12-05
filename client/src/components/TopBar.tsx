import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Globe,
  LayoutDashboard,
  Lock,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Square,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { loc, t } from '../i18n/translations';
import { api } from '../api/client';
import { DepartmentChatDrawer } from './DepartmentChatDrawer';
import { ServerShiftHandoverModal } from '../pages/server/ServerShiftHandoverModal';

function formatShiftDuration(clockInIso: string, breakMins: number, breakStartedAt: string | null, nowMs: number): string {
  const totalElapsed = Math.max(0, Math.floor((nowMs - new Date(clockInIso).getTime()) / 60000));
  const activeBreak = breakStartedAt ? Math.max(0, Math.floor((nowMs - new Date(breakStartedAt).getTime()) / 60000)) : 0;
  const worked = Math.max(0, totalElapsed - breakMins - activeBreak);
  const h = Math.floor(worked / 60);
  const m = worked % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function TopBar() {
  const {
    lang,
    setLang,
    wsConnected,
    currentStaff,
    departments,
    orders,
    activeWorkspace,
    logout,
    settings,
    pickupAlerts,
    dismissPickupAlert,
    serverCalls,
    dismissServerCall,
    ingredients,
    activeStaffShift,
    unreadMessagesCount,
    showToast,
  } = useStore();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shiftBusy, setShiftBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const staffDept = currentStaff?.departmentId
    ? departments.find((d) => d.id === currentStaff.departmentId) ?? null
    : null;

  const myOpenServerOrdersCount = useMemo(() => {
    if (!currentStaff || currentStaff.role !== 'server') return 0;
    return orders.filter(
      (o) => o.serverId === currentStaff.id && o.status !== 'voided' && o.paymentStatus !== 'paid'
    ).length;
  }, [orders, currentStaff]);

  const criticalOrLowCount = ingredients.filter((i) => i.currentStock <= i.minThreshold).length;

  const handleClockIn = async () => {
    if (!currentStaff || shiftBusy) return;
    setShiftBusy(true);
    try {
      await api.clockIn(currentStaff.id);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η βάρδιά σας ξεκίνησε!' : 'Shift clocked in!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleToggleBreak = async () => {
    if (!activeStaffShift || shiftBusy) return;
    setShiftBusy(true);
    try {
      const updated = await api.toggleBreak(activeStaffShift.id);
      showToast({
        type: 'info',
        title:
          updated.status === 'on_break'
            ? lang === 'el' ? 'Έναρξη διαλείμματος' : 'Break started'
            : lang === 'el' ? 'Επιστροφή στη βάρδια' : 'Back on shift',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleClockOutClick = async () => {
    if (!activeStaffShift || shiftBusy) return;
    // For servers, ALWAYS open the clear-as-day Shift Handover & Pending Orders dashboard!
    if (currentStaff?.role === 'server') {
      setHandoverOpen(true);
      return;
    }
    setShiftBusy(true);
    try {
      await api.clockOut(activeStaffShift.id);
      showToast({
        type: 'info',
        title: lang === 'el' ? 'Η βάρδιά σας ολοκληρώθηκε!' : 'Shift clocked out!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleMarkPickedUp = async (ticketId: string) => {
    try {
      await api.updateTicketStatus(ticketId, 'picked_up');
      dismissPickupAlert(ticketId);
      showToast({ type: 'success', title: t(lang, 'markPickedUp') });
    } catch {
      // ignore
    }
  };

  const stationMeta =
    activeWorkspace === 'manager'
      ? {
          icon: LayoutDashboard,
          label: lang === 'el' ? 'Πίνακας Διεύθυνσης' : 'Manager Center',
          color: '#0f766e',
        }
      : activeWorkspace === 'kds'
      ? {
          icon: ChefHat,
          label: staffDept ? `${loc(lang, staffDept.nameEl, staffDept.nameEn)} — KDS` : 'KDS',
          color: staffDept?.color || '#d97706',
        }
      : {
          icon: UtensilsCrossed,
          label: lang === 'el' ? 'Σάλα & POS' : 'Floor POS',
          color: '#2563eb',
        };

  const StationIcon = stationMeta.icon;

  return (
    <>
      <header className="sticky top-0 z-40">
        <div className="bg-[#161210]/95 backdrop-blur-xl text-stone-100 border-b border-white/10 px-3 md:px-5 h-16 flex items-center justify-between gap-3">
          {/* Left: Brand & Dedicated Role Station Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-700 flex items-center justify-center shrink-0 shadow-md ring-1 ring-white/20">
              <Coffee className="w-5 h-5 text-stone-950" />
            </div>
            <div className="hidden md:block truncate">
              <div className="text-sm font-extrabold tracking-tight text-white leading-tight truncate">
                {settings?.storeName || 'Roastline OS'}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                {wsConnected ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400 font-medium">{t(lang, 'liveConnected')}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-red-400" />
                    <span className="text-red-400 font-medium">{t(lang, 'reconnecting')}</span>
                  </>
                )}
              </div>
            </div>

            <div className="hidden sm:block h-6 w-px bg-white/10" />

            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-extrabold text-white shadow-sm ring-1 ring-white/15"
              style={{ backgroundColor: stationMeta.color }}
            >
              <StationIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{stationMeta.label}</span>
            </div>
          </div>

          {/* Right: Shift Controls, Team Chat, Language, Staff Identity, Lock/Switch PIN */}
          <div className="flex items-center gap-2">
            {/* Employee Shift Status Pill */}
            {activeStaffShift ? (
              <div className="flex items-center gap-1.5 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    activeStaffShift.status === 'on_break' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <Clock className="w-3.5 h-3.5 text-stone-400 hidden sm:block" />
                <span className="text-xs font-mono-num font-bold text-white">
                  {formatShiftDuration(
                    activeStaffShift.clockIn,
                    activeStaffShift.breakMinutes,
                    activeStaffShift.breakStartedAt,
                    nowMs
                  )}
                </span>
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={handleToggleBreak}
                  className={`ml-1 px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition ${
                    activeStaffShift.status === 'on_break'
                      ? 'bg-amber-400 text-stone-950'
                      : 'bg-white/10 hover:bg-white/15 text-stone-200'
                  }`}
                  title={lang === 'el' ? 'Διάλειμμα' : 'Break'}
                >
                  {activeStaffShift.status === 'on_break' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  <span className="hidden lg:inline">
                    {activeStaffShift.status === 'on_break' ? (lang === 'el' ? 'Επιστροφή' : 'Resume') : lang === 'el' ? 'Διάλειμμα' : 'Break'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={handleClockOutClick}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition ${
                    currentStaff?.role === 'server' && myOpenServerOrdersCount > 0
                      ? 'bg-amber-500/25 hover:bg-amber-500/35 text-amber-300 border border-amber-400/30'
                      : 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-200'
                  }`}
                  title={lang === 'el' ? 'Παράδοση & Λήξη Βάρδιας' : 'Handover & Clock Out'}
                >
                  {currentStaff?.role === 'server' ? (
                    <ArrowRightLeft className="w-3 h-3" />
                  ) : (
                    <Square className="w-2.5 h-2.5 fill-current" />
                  )}
                  <span className="hidden md:inline">
                    {currentStaff?.role === 'server'
                      ? lang === 'el'
                        ? `Λήξη${myOpenServerOrdersCount > 0 ? ` (${myOpenServerOrdersCount})` : ''}`
                        : `Handover${myOpenServerOrdersCount > 0 ? ` (${myOpenServerOrdersCount})` : ''}`
                      : lang === 'el'
                      ? 'Λήξη'
                      : 'Out'}
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={shiftBusy}
                onClick={handleClockIn}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer shadow-sm"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? 'Έναρξη Βάρδιας' : 'Clock In'}</span>
              </button>
            )}

            {/* Live Inter-Department Team Chat Button */}
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-stone-100 transition cursor-pointer"
              title={lang === 'el' ? 'Επικοινωνία Τμημάτων' : 'Department Chat'}
            >
              <MessageSquare className="w-4 h-4 text-amber-400" />
              <span className="hidden lg:inline">{lang === 'el' ? 'Μηνύματα' : 'Chat'}</span>
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'el' ? 'en' : 'el')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-stone-200 transition cursor-pointer"
              title={t(lang, 'language')}
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/10">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: currentStaff?.avatarColor || '#d97706' }}
              >
                {currentStaff?.name.slice(0, 2).toUpperCase()}
              </span>
              <div className="hidden xl:block text-left">
                <div className="text-xs font-semibold text-white leading-tight max-w-[125px] truncate">
                  {currentStaff?.name}
                </div>
                <div className="text-[10px] text-amber-400 uppercase tracking-wide font-semibold">
                  {currentStaff?.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-rose-900/70 hover:text-rose-100 border border-white/10 text-xs font-bold text-stone-300 transition cursor-pointer"
              title={t(lang, 'logout')}
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{lang === 'el' ? 'PIN' : 'Switch'}</span>
            </button>
          </div>
        </div>

        {/* SERVER-ONLY: Live Kitchen/Barista "Call for Server" Urgent Banner */}
        {activeWorkspace === 'server' && serverCalls.length > 0 && (
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-stone-950 px-4 py-2 shadow-lg border-b border-amber-600/40">
            <div className="max-w-[1600px] mx-auto flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 font-black text-xs uppercase tracking-wider bg-stone-950 text-amber-400 px-2.5 py-1 rounded-full">
                <Megaphone className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? 'Κλήση από Κουζίνα / Μπαρ!' : 'Kitchen / Bar Call!'}</span>
              </div>
              {serverCalls.slice(0, 3).map((call) => (
                <div key={call.id} className="flex items-center gap-2 bg-white/90 px-3 py-1 rounded-xl text-xs font-bold shadow-xs">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: call.departmentColor }} />
                  <span>
                    <strong>{loc(lang, call.departmentNameEl, call.departmentNameEn)}</strong>
                    {call.orderNumber ? ` (#${call.orderNumber}${call.tableLabel ? ` • ${call.tableLabel}` : ''})` : ''}:{' '}
                    {call.message}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissServerCall(call.id)}
                    className="ml-1 px-2.5 py-0.5 rounded-lg bg-stone-950 text-white hover:bg-stone-800 text-[11px] font-extrabold cursor-pointer"
                  >
                    {lang === 'el' ? 'Έρχομαι' : 'On My Way'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SERVER-ONLY: Live Ready-For-Pickup Banner */}
        {activeWorkspace === 'server' && pickupAlerts.length > 0 && (
          <div className="bg-emerald-600 text-white px-4 py-2 shadow-lg border-b border-emerald-500">
            <div className="max-w-[1600px] mx-auto flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 font-extrabold text-xs uppercase tracking-wider bg-emerald-800/70 px-2.5 py-1 rounded-full animate-pickup-pulse">
                <BellRing className="w-3.5 h-3.5" />
                <span>{t(lang, 'readyForPickup')}</span>
              </div>
              {pickupAlerts.slice(0, 3).map((alert) => (
                <div key={alert.ticketId} className="flex items-center gap-2 bg-white/15 backdrop-blur px-3 py-1 rounded-xl text-xs font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: alert.departmentColor }} />
                  <span>
                    #{alert.orderNumber} • <strong>{alert.tableLabel}</strong> —{' '}
                    {loc(lang, alert.departmentNameEl, alert.departmentNameEn)} ({alert.itemCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMarkPickedUp(alert.ticketId)}
                    className="ml-1 inline-flex items-center gap-1 bg-white text-emerald-800 hover:bg-emerald-50 px-2 py-0.5 rounded-lg font-bold transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Παραλαβή' : 'Picked Up'}</span>
                  </button>
                  <button type="button" onClick={() => dismissPickupAlert(alert.ticketId)} className="p-0.5 hover:bg-white/20 rounded cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MANAGER-ONLY: Live Low-Stock Inventory Alert Strip */}
        {activeWorkspace === 'manager' && criticalOrLowCount > 0 && (
          <div className="bg-gradient-to-r from-rose-600 to-red-600 text-white px-4 py-1.5 border-b border-red-700/60">
            <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3 text-xs font-bold">
              <div className="flex items-center gap-2 truncate">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-200" />
                <span className="truncate">
                  {lang === 'el'
                    ? `Ειδοποίηση Αποθήκης: ${criticalOrLowCount} υλικά βρίσκονται σε χαμηλό ή μηδενικό απόθεμα!`
                    : `Inventory Alert: ${criticalOrLowCount} ingredients are low or out of stock!`}
                </span>
              </div>
              <span className="hidden sm:inline text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full">
                {ingredients
                  .filter((i) => i.currentStock <= i.minThreshold)
                  .slice(0, 3)
                  .map((i) => `${loc(lang, i.nameEl, i.nameEn)} (${i.currentStock}${i.unit})`)
                  .join(' • ')}
              </span>
            </div>
          </div>
        )}
      </header>

      <DepartmentChatDrawer open={chatOpen} onClose={() => setChatOpen(false)} />
      {handoverOpen && <ServerShiftHandoverModal onClose={() => setHandoverOpen(false)} />}
    </>
  );
}
