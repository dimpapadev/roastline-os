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
  Menu,
  MessageSquare,
  Pause,
  Play,
  Snowflake,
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
    snowEnabled,
    toggleSnow,
    showToast,
  } = useStore();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shiftBusy, setShiftBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    setMobileMenuOpen(false);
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

  const handleToggleSnow = async () => {
    await toggleSnow();
    showToast({
      type: 'info',
      title: !snowEnabled
        ? lang === 'el'
          ? 'Ενεργοποιήθηκε το εφέ χιονιού σε όλους τους σταθμούς'
          : 'Falling snow enabled across all stations'
        : lang === 'el'
        ? 'Απενεργοποιήθηκε το εφέ χιονιού'
        : 'Falling snow disabled',
    });
  };

  const stationMeta =
    activeWorkspace === 'manager'
      ? {
          icon: LayoutDashboard,
          label: lang === 'el' ? 'Διεύθυνση' : 'Manager',
          desktopLabel: lang === 'el' ? 'Πίνακας Διεύθυνσης' : 'Manager Center',
          color: '#0f766e',
        }
      : activeWorkspace === 'kds'
      ? {
          icon: ChefHat,
          label: staffDept ? loc(lang, staffDept.nameEl, staffDept.nameEn) : 'KDS',
          desktopLabel: staffDept ? `${loc(lang, staffDept.nameEl, staffDept.nameEn)} — KDS` : 'KDS',
          color: staffDept?.color || '#b86f2d',
        }
      : {
          icon: UtensilsCrossed,
          label: lang === 'el' ? 'Σάλα POS' : 'Floor POS',
          desktopLabel: lang === 'el' ? 'Σάλα & POS' : 'Floor POS',
          color: '#2563eb',
        };

  const StationIcon = stationMeta.icon;

  return (
    <>
      <header className="sticky top-0 z-40">
        <div className="bg-[#0e0e12]/92 backdrop-blur-2xl text-zinc-100 border-b border-white/[0.08] px-3 sm:px-4 md:px-5 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand & Dedicated Role Station Pill */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="relative w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#e2ae6f] via-[#c58242] to-[#8f4f1c] flex items-center justify-center shrink-0 shadow-md ring-1 ring-white/15">
              <Coffee className="w-4.5 h-4.5 text-zinc-950" />
              <span
                className={`md:hidden absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#0e0e12] ${
                  wsConnected ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
              />
            </div>

            <div className="hidden md:block truncate">
              <div className="text-sm font-bold tracking-tight text-white leading-tight truncate">
                {settings?.storeName || 'Roastline OS'}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-0.5">
                {wsConnected ? (
                  <>
                    <Wifi className="w-2.5 h-2.5 text-emerald-400" />
                    <span className="text-emerald-400/90 font-medium">{t(lang, 'liveConnected')}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-2.5 h-2.5 text-rose-400" />
                    <span className="text-rose-400 font-medium">{t(lang, 'reconnecting')}</span>
                  </>
                )}
              </div>
            </div>

            <div className="hidden md:block h-5 w-px bg-white/[0.08]" />

            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-semibold text-white min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: stationMeta.color }}
              />
              <StationIcon className="w-3.5 h-3.5 shrink-0 text-zinc-300 hidden sm:block" />
              <span className="truncate sm:hidden">{stationMeta.label}</span>
              <span className="truncate hidden sm:inline">{stationMeta.desktopLabel}</span>
            </div>
          </div>

          {/* Right: Desktop Full Controls + Mobile Clean Action Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Manager-Only Snowfall Effect Toggle */}
            {activeWorkspace === 'manager' && (
              <button
                type="button"
                onClick={handleToggleSnow}
                className={`btn-tactile flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  snowEnabled
                    ? 'bg-sky-400/15 border-sky-300/35 text-sky-200 shadow-[0_0_16px_-4px_rgba(56,189,248,0.45)]'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-zinc-300'
                }`}
                title={lang === 'el' ? 'Εφέ Χιονιού (On/Off)' : 'Falling Snow Effect (On/Off)'}
              >
                <Snowflake className={`w-3.5 h-3.5 ${snowEnabled ? 'text-sky-300 animate-spin' : 'text-zinc-400'}`} style={snowEnabled ? { animationDuration: '9s' } : undefined} />
                <span className="hidden xl:inline">
                  {lang === 'el' ? (snowEnabled ? 'Χιόνι ON' : 'Χιόνι') : snowEnabled ? 'Snow ON' : 'Snow'}
                </span>
              </button>
            )}

            {/* Desktop Shift Status Pill */}
            <div className="hidden md:flex items-center">
              {activeStaffShift ? (
                <div className="flex items-center gap-1.5 bg-white/[0.04] border border-white/[0.08] rounded-xl px-2.5 py-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeStaffShift.status === 'on_break' ? 'bg-[#d49b57]' : 'bg-emerald-400 animate-pulse'
                    }`}
                  />
                  <Clock className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="text-xs font-mono-num font-semibold text-white">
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
                    className={`btn-tactile ml-1 px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                      activeStaffShift.status === 'on_break'
                        ? 'bg-[#d49b57] text-zinc-950'
                        : 'bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200'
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
                    className={`btn-tactile px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                      currentStaff?.role === 'server' && myOpenServerOrdersCount > 0
                        ? 'bg-[#c58242]/25 hover:bg-[#c58242]/35 text-[#f0c790] border border-[#d49b57]/30'
                        : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/20'
                    }`}
                    title={lang === 'el' ? 'Παράδοση & Λήξη Βάρδιας' : 'Handover & Clock Out'}
                  >
                    {currentStaff?.role === 'server' ? (
                      <ArrowRightLeft className="w-3 h-3" />
                    ) : (
                      <Square className="w-2.5 h-2.5 fill-current" />
                    )}
                    <span>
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
                  className="btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shadow-sm"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'el' ? 'Έναρξη Βάρδιας' : 'Clock In'}</span>
                </button>
              )}
            </div>

            {/* Mobile compact shift badge (opens menu) or quick Clock-In */}
            <div className="flex md:hidden items-center">
              {activeStaffShift ? (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="btn-tactile flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono-num font-semibold text-white cursor-pointer"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeStaffShift.status === 'on_break' ? 'bg-[#d49b57]' : 'bg-emerald-400 animate-pulse'
                    }`}
                  />
                  <span>
                    {formatShiftDuration(
                      activeStaffShift.clockIn,
                      activeStaffShift.breakMinutes,
                      activeStaffShift.breakStartedAt,
                      nowMs
                    )}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={handleClockIn}
                  className="btn-tactile flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>{lang === 'el' ? 'Βάρδια' : 'In'}</span>
                </button>
              )}
            </div>

            {/* Live Inter-Department Team Chat Button */}
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="btn-tactile relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-zinc-100 cursor-pointer"
              title={lang === 'el' ? 'Επικοινωνία Τμημάτων' : 'Department Chat'}
            >
              <MessageSquare className="w-4 h-4 text-[#d49b57]" />
              <span className="hidden lg:inline">{lang === 'el' ? 'Μηνύματα' : 'Chat'}</span>
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </span>
              )}
            </button>

            {/* Desktop Language, Staff Identity & Lock */}
            <button
              type="button"
              onClick={() => setLang(lang === 'el' ? 'en' : 'el')}
              className="hidden md:flex btn-tactile items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-zinc-200 cursor-pointer"
              title={t(lang, 'language')}
            >
              <Globe className="w-3.5 h-3.5 text-[#d49b57]" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <div className="hidden md:flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold text-white"
                style={{ backgroundColor: currentStaff?.avatarColor || '#b86f2d' }}
              >
                {currentStaff?.name.slice(0, 2).toUpperCase()}
              </span>
              <div className="hidden xl:block text-left">
                <div className="text-xs font-semibold text-white leading-tight max-w-[125px] truncate">
                  {currentStaff?.name}
                </div>
                <div className="text-[10px] text-[#d49b57] uppercase tracking-wider font-medium">
                  {currentStaff?.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="hidden md:flex btn-tactile items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 hover:text-rose-200 hover:border-rose-500/30 border border-white/[0.08] text-xs font-semibold text-zinc-300 cursor-pointer"
              title={t(lang, 'logout')}
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{lang === 'el' ? 'PIN' : 'Switch'}</span>
            </button>

            {/* Mobile Drawer Trigger (Avatar + Menu) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Station menu"
              className="md:hidden btn-tactile flex items-center gap-1.5 p-1.5 pr-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-zinc-100 cursor-pointer"
            >
              <span
                className="w-6.5 h-6.5 rounded-lg flex items-center justify-center text-[10px] font-bold text-white"
                style={{ backgroundColor: currentStaff?.avatarColor || '#b86f2d' }}
              >
                {currentStaff?.name.slice(0, 2).toUpperCase()}
              </span>
              <Menu className="w-4 h-4 text-zinc-300" />
            </button>
          </div>
        </div>

        {/* SERVER-ONLY: Live Kitchen/Barista "Call for Server" Urgent Banner */}
        {activeWorkspace === 'server' && serverCalls.length > 0 && (
          <div className="bg-gradient-to-r from-[#d49b57] to-[#c27832] text-zinc-950 px-3 sm:px-4 py-2 shadow-lg border-b border-amber-700/30 animate-view-in">
            <div className="max-w-[1600px] mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar">
              <div className="shrink-0 flex items-center gap-1.5 font-bold text-[11px] uppercase tracking-wider bg-zinc-950 text-[#e8bd84] px-2.5 py-1 rounded-full">
                <Megaphone className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? 'Κλήση!' : 'Call!'}</span>
              </div>
              {serverCalls.slice(0, 3).map((call) => (
                <div key={call.id} className="shrink-0 flex items-center gap-2 bg-white/92 backdrop-blur px-3 py-1 rounded-xl text-xs font-semibold shadow-xs">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: call.departmentColor }} />
                  <span className="whitespace-nowrap">
                    <strong>{loc(lang, call.departmentNameEl, call.departmentNameEn)}</strong>
                    {call.orderNumber ? ` (#${call.orderNumber}${call.tableLabel ? ` • ${call.tableLabel}` : ''})` : ''}:{' '}
                    {call.message}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissServerCall(call.id)}
                    className="btn-tactile ml-1 px-2.5 py-0.5 rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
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
          <div className="bg-emerald-700 text-white px-3 sm:px-4 py-2 shadow-lg border-b border-emerald-600/50 animate-view-in">
            <div className="max-w-[1600px] mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar">
              <div className="shrink-0 flex items-center gap-1.5 font-bold text-[11px] uppercase tracking-wider bg-emerald-950/60 px-2.5 py-1 rounded-full animate-pickup-pulse">
                <BellRing className="w-3.5 h-3.5" />
                <span>{t(lang, 'readyForPickup')}</span>
              </div>
              {pickupAlerts.slice(0, 3).map((alert) => (
                <div key={alert.ticketId} className="shrink-0 flex items-center gap-2 bg-white/12 backdrop-blur px-3 py-1 rounded-xl text-xs font-medium whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: alert.departmentColor }} />
                  <span>
                    #{alert.orderNumber} • <strong>{alert.tableLabel}</strong> —{' '}
                    {loc(lang, alert.departmentNameEl, alert.departmentNameEn)} ({alert.itemCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMarkPickedUp(alert.ticketId)}
                    className="btn-tactile ml-1 inline-flex items-center gap-1 bg-white text-emerald-900 hover:bg-emerald-50 px-2 py-0.5 rounded-lg font-semibold cursor-pointer"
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
          <div className="bg-[#9f1d2f] text-white px-3 sm:px-4 py-1.5 border-b border-rose-900/40">
            <div className="max-w-[1680px] mx-auto flex items-center justify-between gap-3 text-[11px] sm:text-xs font-medium">
              <div className="flex items-center gap-2 truncate">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-200" />
                <span className="truncate">
                  {lang === 'el'
                    ? `Ειδοποίηση Αποθήκης: ${criticalOrLowCount} υλικά σε χαμηλό ή μηδενικό απόθεμα`
                    : `Inventory Alert: ${criticalOrLowCount} ingredients low or out of stock`}
                </span>
              </div>
              <span className="hidden md:inline text-[11px] bg-white/12 px-2.5 py-0.5 rounded-full truncate max-w-md">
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

      {/* Mobile Utility Bottom Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-xs flex items-end animate-backdrop-in">
          <div className="fixed inset-0" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-full bg-[#131318] text-zinc-100 border-t border-white/10 rounded-t-[28px] p-5 pb-safe space-y-4 shadow-2xl animate-modal-in">
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 mb-2" />

            {/* Staff Card */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-sm font-bold text-white shrink-0"
                  style={{ backgroundColor: currentStaff?.avatarColor || '#b86f2d' }}
                >
                  {currentStaff?.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{currentStaff?.name}</div>
                  <div className="text-xs text-[#d49b57] uppercase tracking-wider font-medium flex items-center gap-2">
                    <span>{currentStaff?.role}</span>
                    <span className={`inline-flex items-center gap-1 normal-case tracking-normal ${wsConnected ? 'text-emerald-400' : 'text-rose-400'}`}>
                      • {wsConnected ? t(lang, 'liveConnected') : t(lang, 'reconnecting')}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-white/[0.06] text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Shift Actions */}
            {activeStaffShift ? (
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 font-medium">{lang === 'el' ? 'Ενεργή Βάρδια' : 'Active Shift'}</span>
                  <span className="font-mono-num font-bold text-white text-sm">
                    {formatShiftDuration(
                      activeStaffShift.clockIn,
                      activeStaffShift.breakMinutes,
                      activeStaffShift.breakStartedAt,
                      nowMs
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={shiftBusy}
                    onClick={() => {
                      handleToggleBreak();
                      setMobileMenuOpen(false);
                    }}
                    className={`btn-tactile py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      activeStaffShift.status === 'on_break'
                        ? 'bg-[#d49b57] text-zinc-950'
                        : 'bg-white/[0.08] text-zinc-100'
                    }`}
                  >
                    {activeStaffShift.status === 'on_break' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>
                      {activeStaffShift.status === 'on_break' ? (lang === 'el' ? 'Επιστροφή' : 'Resume') : lang === 'el' ? 'Διάλειμμα' : 'Break'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={shiftBusy}
                    onClick={handleClockOutClick}
                    className="btn-tactile py-2.5 px-3 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {currentStaff?.role === 'server' ? <ArrowRightLeft className="w-3.5 h-3.5" /> : <Square className="w-3 h-3 fill-current" />}
                    <span>
                      {currentStaff?.role === 'server'
                        ? lang === 'el'
                          ? `Παράδοση${myOpenServerOrdersCount > 0 ? ` (${myOpenServerOrdersCount})` : ''}`
                          : `Handover${myOpenServerOrdersCount > 0 ? ` (${myOpenServerOrdersCount})` : ''}`
                        : lang === 'el'
                        ? 'Λήξη Βάρδιας'
                        : 'Clock Out'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={shiftBusy}
                onClick={() => {
                  handleClockIn();
                  setMobileMenuOpen(false);
                }}
                className="btn-tactile w-full py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{lang === 'el' ? 'Έναρξη Βάρδιας' : 'Clock In Shift'}</span>
              </button>
            )}

            {/* Quick Preferences Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLang(lang === 'el' ? 'en' : 'el')}
                className="btn-tactile py-3 px-3 rounded-2xl bg-white/[0.05] border border-white/[0.08] text-xs font-semibold text-zinc-100 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-[#d49b57]" />
                <span>{lang === 'el' ? 'Ελληνικά (EL)' : 'English (EN)'}</span>
              </button>

              {activeWorkspace === 'manager' ? (
                <button
                  type="button"
                  onClick={handleToggleSnow}
                  className={`btn-tactile py-3 px-3 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                    snowEnabled
                      ? 'bg-sky-400/15 border-sky-300/35 text-sky-200'
                      : 'bg-white/[0.05] border-white/[0.08] text-zinc-200'
                  }`}
                >
                  <Snowflake className="w-4 h-4 text-sky-300" />
                  <span>{lang === 'el' ? (snowEnabled ? 'Χιόνι ON' : 'Χιόνι OFF') : snowEnabled ? 'Snow ON' : 'Snow OFF'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setChatOpen(true);
                  }}
                  className="btn-tactile py-3 px-3 rounded-2xl bg-white/[0.05] border border-white/[0.08] text-xs font-semibold text-zinc-100 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-[#d49b57]" />
                  <span>{lang === 'el' ? 'Μηνύματα' : 'Team Chat'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="btn-tactile w-full py-3 rounded-2xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.08] text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{lang === 'el' ? 'Κλείδωμα / Αλλαγή Χρήστη (PIN)' : 'Lock / Switch Staff (PIN)'}</span>
            </button>
          </div>
        </div>
      )}

      <DepartmentChatDrawer open={chatOpen} onClose={() => setChatOpen(false)} />
      {handoverOpen && <ServerShiftHandoverModal onClose={() => setHandoverOpen(false)} />}
    </>
  );
}
