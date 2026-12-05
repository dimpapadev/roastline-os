import React, { useMemo, useState } from 'react';
import { Coffee, ChefHat, ShieldCheck, UtensilsCrossed, Delete, Globe, Sparkles, Lock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { StaffMember } from '@roastline/shared';

export function LoginScreen() {
  const { lang, setLang, staffList, departments, shifts, settings, loginStaff } = useStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const deptById = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const activeShiftIds = useMemo(
    () => new Set(shifts.filter((s) => s.status !== 'completed').map((s) => s.staffId)),
    [shifts]
  );

  const handleDigit = async (digit: string) => {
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
        setPin('');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const roleMeta = (role: StaffMember['role']) => {
    switch (role) {
      case 'server':
        return { label: t(lang, 'roleServer'), icon: UtensilsCrossed, badge: 'bg-blue-500/15 text-blue-300 border-blue-400/30' };
      case 'barista':
        return { label: t(lang, 'roleBarista'), icon: Coffee, badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30' };
      case 'kitchen':
        return { label: t(lang, 'roleKitchen'), icon: ChefHat, badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30' };
      case 'manager':
        return { label: t(lang, 'roleManager'), icon: ShieldCheck, badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' };
    }
  };

  return (
    <div className="min-h-screen bg-[#0f0c0a] bg-dot-dark text-stone-100 flex flex-col justify-between p-4 md:p-8 relative overflow-hidden">
      {/* Refined atmospheric ambient lighting */}
      <div className="pointer-events-none absolute -top-48 -left-48 w-[560px] h-[560px] rounded-full bg-amber-500/12 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-48 -right-48 w-[560px] h-[560px] rounded-full bg-teal-600/10 blur-[120px]" />

      {/* Top Brand Header */}
      <div className="relative z-10 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-700 flex items-center justify-center shadow-lg shadow-amber-900/50 ring-1 ring-white/20">
            <Coffee className="w-6 h-6 text-stone-950" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-white">
                {settings?.storeName || 'Roastline OS'}
              </h1>
              <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-amber-300 border border-white/10">
                GR Edition
              </span>
            </div>
            <p className="text-xs text-stone-400">{t(lang, 'appTagline')}</p>
          </div>
        </div>

        <button
          onClick={() => setLang(lang === 'el' ? 'en' : 'el')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-stone-200 transition backdrop-blur cursor-pointer"
        >
          <Globe className="w-4 h-4 text-amber-400" />
          <span>{lang === 'el' ? 'Ελληνικά (EL)' : 'English (EN)'}</span>
        </button>
      </div>

      {/* Main Centered Glass Showcase */}
      <div className="relative z-10 max-w-6xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Tactile PIN Terminal */}
        <div className="lg:col-span-5 bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-3xl p-7 md:p-8 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Τερματικό Ταυτοποίησης Τμήματος' : 'Station PIN Access'}</span>
            </div>
            <h2 className="text-2xl font-extrabold text-white">{t(lang, 'loginTitle')}</h2>
            <p className="text-xs text-stone-400 mt-1 leading-relaxed">{t(lang, 'loginSubtitle')}</p>

            {/* PIN Indicators */}
            <div className="flex items-center justify-center gap-3.5 my-7">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-13 h-15 rounded-2xl border-2 flex items-center justify-center text-2xl font-bold transition-all duration-150 ${
                    pin.length > idx
                      ? 'border-amber-400 bg-amber-400/15 text-amber-300 shadow-[0_0_24px_-4px_rgba(251,191,36,0.45)] scale-105'
                      : 'border-white/10 bg-black/30 text-stone-600'
                  }`}
                >
                  {pin.length > idx ? '●' : ''}
                </div>
              ))}
            </div>

            {error && (
              <div className="mb-4 text-center text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl py-2.5 px-3">
                {error}
              </div>
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="h-14 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 border border-white/10 text-xl font-bold text-white transition cursor-pointer font-mono-num"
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
                className="h-14 rounded-2xl bg-black/30 hover:bg-white/[0.08] border border-white/5 text-xs font-bold text-stone-400 transition cursor-pointer"
              >
                {t(lang, 'clear')}
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-14 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 border border-white/10 text-xl font-bold text-white transition cursor-pointer font-mono-num"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="h-14 rounded-2xl bg-black/30 hover:bg-white/[0.08] border border-white/5 flex items-center justify-center text-stone-400 transition cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Role-Isolated Department Stations */}
        <div className="lg:col-span-7 bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-3xl p-7 md:p-8 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
                <Sparkles className="w-4 h-4" />
                <span>{t(lang, 'quickAccess')}</span>
              </div>
              <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {activeShiftIds.size} {lang === 'el' ? 'σε βάρδια' : 'on shift'}
              </span>
            </div>
            <p className="text-xs text-stone-400 mb-6">{t(lang, 'quickAccessHint')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    className="group text-left p-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] hover:-translate-y-0.5 border border-white/10 hover:border-amber-400/50 transition-all duration-200 cursor-pointer flex items-start gap-3.5"
                  >
                    <div className="relative shrink-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-md ring-1 ring-white/20"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {isOnShift && (
                        <span
                          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#161210]"
                          title={lang === 'el' ? 'Εντός βάρδιας' : 'Clocked in'}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-white group-hover:text-amber-300 transition truncate">
                        {member.name}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border truncate ${meta.badge}`}>
                          {dept ? (lang === 'el' ? dept.nameEl : dept.nameEn) : meta.label}
                        </span>
                        <span className="text-[11px] font-mono-num text-stone-500 shrink-0">
                          PIN {member.pin}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-400">
            <div>
              <span className="text-stone-200 font-semibold">{settings?.address}</span>
              {settings?.afm && <span className="ml-2 font-mono-num text-stone-500">• Α.Φ.Μ. {settings.afm}</span>}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-stone-300 text-[11px] font-semibold">EUR €</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-stone-300 text-[11px] font-semibold">ΦΠΑ 13% / 24%</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-stone-300 text-[11px] font-semibold">IRIS • EFT-POS • myDATA</span>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 text-center text-[11px] text-stone-500">
        Roastline Hospitality OS • Real-Time Multi-Department Operations
      </div>
    </div>
  );
}
