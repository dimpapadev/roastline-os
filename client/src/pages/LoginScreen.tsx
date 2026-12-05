import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Coffee, ChefHat, ShieldCheck, UtensilsCrossed, Delete, Globe, Sparkles, Lock, ArrowUpRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { StaffMember } from '@roastline/shared';

export function LoginScreen() {
  const { lang, setLang, staffList, departments, shifts, settings, loginStaff } = useStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const deptById = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const activeShiftIds = useMemo(
    () => new Set(shifts.filter((s) => s.status !== 'completed').map((s) => s.staffId)),
    [shifts]
  );

  const handleDigit = useCallback(
    async (digit: string) => {
      if (pin.length >= 4 || submitting) return;
      const next = pin + digit;
      setPin(next);
      setError('');
      if (next.length === 4) {
        setSubmitting(true);
        try {
          const member = await api.loginPin(next);
          loginStaff(member);
        } catch {
          setError(t(lang, 'invalidPin'));
          setShake(true);
          window.setTimeout(() => setShake(false), 360);
          setPin('');
        } finally {
          setSubmitting(false);
        }
      }
    },
    [pin, submitting, loginStaff, lang]
  );

  // Full keyboard support for desktop PIN entry
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        setPin((p) => p.slice(0, -1));
      } else if (e.key === 'Escape') {
        setPin('');
        setError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDigit]);

  const roleMeta = (role: StaffMember['role']) => {
    switch (role) {
      case 'server':
        return { label: t(lang, 'roleServer'), icon: UtensilsCrossed, badge: 'bg-sky-500/10 text-sky-300 border-sky-400/20' };
      case 'barista':
        return { label: t(lang, 'roleBarista'), icon: Coffee, badge: 'bg-[#d49b57]/12 text-[#e4b679] border-[#d49b57]/25' };
      case 'kitchen':
        return { label: t(lang, 'roleKitchen'), icon: ChefHat, badge: 'bg-rose-500/10 text-rose-300 border-rose-400/20' };
      case 'manager':
        return { label: t(lang, 'roleManager'), icon: ShieldCheck, badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/20' };
    }
  };

  return (
    <div className="min-h-dvh bg-[#0b0b0e] bg-dot-dark text-zinc-100 flex flex-col justify-between px-4 py-5 sm:p-6 md:p-8 relative overflow-hidden">
      {/* Subtle 2026 ambient architectural light */}
      <div className="pointer-events-none absolute -top-44 -left-44 w-[520px] h-[520px] rounded-full bg-[#c58242]/10 blur-[130px] animate-ambient" />
      <div
        className="pointer-events-none absolute -bottom-44 -right-44 w-[520px] h-[520px] rounded-full bg-teal-600/8 blur-[130px] animate-ambient"
        style={{ animationDelay: '-9s' }}
      />

      {/* Top Brand Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 max-w-6xl w-full mx-auto animate-view-in">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#e2ae6f] via-[#c58242] to-[#8f4f1c] flex items-center justify-center shadow-lg shadow-[#c58242]/20 ring-1 ring-white/20 shrink-0">
            <Coffee className="w-5 h-5 sm:w-5.5 sm:h-5.5 text-zinc-950" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-white truncate">
                {settings?.storeName || 'Roastline OS'}
              </h1>
              <span className="hidden sm:inline-flex items-center text-[10px] font-semibold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/[0.05] text-[#e2ae6f] border border-white/[0.08]">
                GR Edition
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-zinc-400 truncate">{t(lang, 'appTagline')}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setLang(lang === 'el' ? 'en' : 'el')}
          className="btn-tactile shrink-0 flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] text-xs font-medium text-zinc-200 backdrop-blur-md cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#d49b57]" />
          <span className="hidden sm:inline">{lang === 'el' ? 'Ελληνικά (EL)' : 'English (EN)'}</span>
          <span className="sm:hidden font-semibold">{lang.toUpperCase()}</span>
        </button>
      </header>

      {/* Main Centered Glass Showcase */}
      <main className="relative z-10 max-w-6xl w-full mx-auto my-6 sm:my-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Left: Tactile PIN Terminal */}
        <section className="lg:col-span-5 glass-dark border border-white/[0.08] rounded-3xl p-5 sm:p-7 md:p-8 shadow-2xl flex flex-col justify-between animate-view-in">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#d49b57] mb-2">
              <Lock className="w-3 h-3" />
              <span>{lang === 'el' ? 'Τερματικό Ταυτοποίησης' : 'Station PIN Access'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{t(lang, 'loginTitle')}</h2>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{t(lang, 'loginSubtitle')}</p>

            {/* PIN Indicators */}
            <div className={`flex items-center justify-center gap-3 sm:gap-3.5 my-6 sm:my-7 ${shake ? 'animate-pin-shake' : ''}`}>
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-12 h-14 sm:w-14 sm:h-16 rounded-2xl border flex items-center justify-center transition-all duration-200 ${
                    pin.length > idx
                      ? 'border-[#d49b57]/80 bg-[#d49b57]/12 shadow-[0_0_24px_-6px_rgba(212,155,87,0.5)] scale-[1.03]'
                      : 'border-white/[0.08] bg-white/[0.02]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-150 ${
                      pin.length > idx ? 'bg-[#e2ae6f] scale-100' : 'bg-zinc-700/50 scale-75'
                    }`}
                  />
                </div>
              ))}
            </div>

            {error && (
              <div className="mb-4 text-center text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl py-2.5 px-3">
                {error}
              </div>
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 max-w-xs mx-auto lg:max-w-none">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="btn-tactile h-13 sm:h-14 rounded-2xl bg-white/[0.045] hover:bg-white/[0.095] border border-white/[0.07] hover:border-white/[0.14] text-lg sm:text-xl font-semibold text-white cursor-pointer font-mono-num"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin('');
                  setError('');
                }}
                className="btn-tactile h-13 sm:h-14 rounded-2xl bg-transparent hover:bg-white/[0.06] border border-white/[0.05] text-[11px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {t(lang, 'clear')}
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="btn-tactile h-13 sm:h-14 rounded-2xl bg-white/[0.045] hover:bg-white/[0.095] border border-white/[0.07] hover:border-white/[0.14] text-lg sm:text-xl font-semibold text-white cursor-pointer font-mono-num"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                aria-label="Backspace"
                className="btn-tactile h-13 sm:h-14 rounded-2xl bg-transparent hover:bg-white/[0.06] border border-white/[0.05] flex items-center justify-center text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <Delete className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Right: Role-Isolated Department Stations */}
        <section
          className="lg:col-span-7 glass-dark border border-white/[0.08] rounded-3xl p-5 sm:p-7 md:p-8 shadow-2xl flex flex-col justify-between animate-view-in"
          style={{ animationDelay: '70ms' }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 text-[#d49b57] text-[11px] font-semibold uppercase tracking-[0.14em]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t(lang, 'quickAccess')}</span>
              </div>
              <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {activeShiftIds.size} {lang === 'el' ? 'σε βάρδια' : 'on shift'}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mb-5">{t(lang, 'quickAccessHint')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {staffList.map((member) => {
                const meta = roleMeta(member.role);
                const Icon = meta.icon;
                const dept = member.departmentId ? deptById.get(member.departmentId) : null;
                const isOnShift = activeShiftIds.has(member.id);

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => loginStaff(member)}
                    className="btn-tactile group text-left p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] hover:-translate-y-0.5 border border-white/[0.07] hover:border-[#d49b57]/40 cursor-pointer flex items-center gap-3.5"
                  >
                    <div className="relative shrink-0">
                      <div
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-white shadow-md ring-1 ring-white/15"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        <Icon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                      </div>
                      {isOnShift && (
                        <span
                          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#121216]"
                          title={lang === 'el' ? 'Εντός βάρδιας' : 'Clocked in'}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-sm text-white group-hover:text-[#e8bd84] transition truncate">
                          {member.name}
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-[#d49b57] transition shrink-0" />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border truncate ${meta.badge}`}>
                          {dept ? (lang === 'el' ? dept.nameEl : dept.nameEn) : meta.label}
                        </span>
                        <span className="text-[10px] font-mono-num text-zinc-500 shrink-0">
                          PIN {member.pin}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-zinc-400">
            <div className="truncate">
              <span className="text-zinc-200 font-medium">{settings?.address}</span>
              {settings?.afm && <span className="ml-2 font-mono-num text-zinc-500">• Α.Φ.Μ. {settings.afm}</span>}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-zinc-300 text-[10px] font-medium">EUR €</span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-zinc-300 text-[10px] font-medium">ΦΠΑ 13% / 24%</span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-zinc-300 text-[10px] font-medium">IRIS • EFT-POS • myDATA</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 text-center text-[11px] text-zinc-500 pb-safe-sm">
        Roastline Hospitality OS • Real-Time Multi-Department Operations
      </footer>
    </div>
  );
}
