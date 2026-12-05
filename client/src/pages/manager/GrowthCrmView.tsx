import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Flame, Gift, Plus, Search, Trash2 } from 'lucide-react';
import { formatEur, type B2BCustomer, type ComboRule, type LoyaltyMember } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

export function GrowthCrmView() {
  const { lang, showToast } = useStore();
  const [subTab, setSubTab] = useState<'loyalty' | 'combos' | 'b2b'>('loyalty');

  const [members, setMembers] = useState<LoyaltyMember[]>([]);
  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');

  const [combos, setCombos] = useState<ComboRule[]>([]);
  const [comboName, setComboName] = useState('');
  const [comboStart, setComboStart] = useState(7);
  const [comboEnd, setComboEnd] = useState(11);
  const [comboVal, setComboVal] = useState(15);

  const [b2bList, setB2bList] = useState<B2BCustomer[]>([]);
  const [afmInput, setAfmInput] = useState('');
  const [companyInput, setCompanyInput] = useState('');
  const [doyInput, setDoyInput] = useState('');
  const [addrInput, setAddrInput] = useState('');

  const load = useCallback(() => {
    api.listLoyalty().then(setMembers).catch(() => {});
    api.listCombos().then(setCombos).catch(() => {});
    api.listB2BCustomers().then(setB2bList).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddLoyalty = async () => {
    if (!newPhone.trim()) return;
    try {
      await api.upsertLoyalty({ phone: newPhone.trim(), name: newName.trim() || 'Πελάτης' });
      setNewPhone('');
      setNewName('');
      load();
      showToast({ type: 'success', title: lang === 'el' ? 'Μέλος προστέθηκε!' : 'Member added!' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleAddCombo = async () => {
    if (!comboName.trim()) return;
    await api.saveCombo({
      nameEl: comboName.trim(),
      nameEn: comboName.trim(),
      descriptionEl: `${comboStart}:00–${comboEnd}:00 • -${comboVal}%`,
      descriptionEn: `${comboStart}:00–${comboEnd}:00 • -${comboVal}%`,
      startHour: comboStart,
      endHour: comboEnd,
      discountType: 'percent',
      discountValue: comboVal,
      active: true,
    });
    setComboName('');
    load();
    showToast({ type: 'success', title: lang === 'el' ? 'Η προσφορά αποθηκεύτηκε' : 'Combo rule saved' });
  };

  const handleLookupAfm = async (code?: string) => {
    const target = (code ?? afmInput).replace(/\D/g, '');
    if (target.length !== 9) return;
    setAfmInput(target);
    try {
      const info = await api.lookupAfm(target);
      setCompanyInput(info.companyName);
      setDoyInput(info.doy);
      setAddrInput(info.address);
      showToast({
        type: info.validChecksum ? 'success' : 'warning',
        title: info.validChecksum ? `ΑΦΜ ${target} OK (${info.source})` : 'Μη έγκυρο check digit ΑΦΜ',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Lookup failed' });
    }
  };

  const handleSaveB2B = async () => {
    if (afmInput.length !== 9 || !companyInput.trim()) return;
    try {
      await api.saveB2BCustomer({
        afm: afmInput,
        companyName: companyInput,
        doy: doyInput,
        address: addrInput,
      });
      setAfmInput('');
      setCompanyInput('');
      setDoyInput('');
      setAddrInput('');
      load();
      showToast({ type: 'success', title: lang === 'el' ? 'Πελάτης B2B αποθηκεύτηκε' : 'B2B customer saved' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-card">
        {(
          [
            ['loyalty', lang === 'el' ? 'Loyalty & Σφραγίδες Καφέ' : 'Loyalty & Stamp Card', Gift],
            ['combos', lang === 'el' ? 'Happy Hour & Combos' : 'Combos & Happy Hour', Flame],
            ['b2b', lang === 'el' ? 'Πελάτες B2B & Έλεγχος ΑΦΜ' : 'B2B Invoices & AFM', Building2],
          ] as ['loyalty' | 'combos' | 'b2b', string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === id ? 'bg-[#141418] text-white' : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {subTab === 'loyalty' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-4 shadow-card flex flex-wrap gap-2">
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder={lang === 'el' ? 'Κινητό (π.χ. 6971234567)' : 'Phone (e.g. 6971234567)'}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num flex-1 min-w-[160px]"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={lang === 'el' ? 'Ονοματεπώνυμο πελάτη' : 'Member full name'}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs flex-1 min-w-[160px]"
            />
            <button
              type="button"
              onClick={handleAddLoyalty}
              className="px-4 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Εγγραφή Μέλους' : 'Enroll Member'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {members.map((m) => (
              <div key={m.id} className="bg-white rounded-2xl border border-zinc-200/80 p-4 shadow-card space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-extrabold text-zinc-900">{m.name}</div>
                    <div className="text-xs font-mono-num text-zinc-500">{m.phone}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                    {m.tier}
                  </span>
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: m.stampsPerReward }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 flex-1 rounded-full ${idx < m.stamps ? 'bg-amber-500' : 'bg-zinc-200'}`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-600 font-mono-num">
                  <span>
                    {m.stamps}/{m.stampsPerReward} stamps • {m.points} pts
                  </span>
                  <span>{formatEur(m.totalSpent, lang)}</span>
                </div>
                {m.freeCoffeesAvailable > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.redeemLoyalty(m.id);
                      load();
                      showToast({ type: 'success', title: 'Free coffee redeemed!' });
                    }}
                    className="w-full py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'el' ? `Εξαργύρωση Δωρεάν Καφέ (${m.freeCoffeesAvailable})` : `Redeem Free Coffee (${m.freeCoffeesAvailable})`}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'combos' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-4 shadow-card grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              value={comboName}
              onChange={(e) => setComboName(e.target.value)}
              placeholder={lang === 'el' ? 'Όνομα Combo / Happy Hour' : 'Promo / Happy Hour name'}
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-300 text-xs"
            />
            <input
              type="number"
              min={0}
              max={23}
              value={comboStart}
              onChange={(e) => setComboStart(Number(e.target.value))}
              placeholder="From hr"
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
            />
            <input
              type="number"
              min={0}
              max={23}
              value={comboEnd}
              onChange={(e) => setComboEnd(Number(e.target.value))}
              placeholder="To hr"
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
            />
            <button
              type="button"
              onClick={handleAddCombo}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
            >
              + {comboVal}% OFF
            </button>
          </div>
          <div className="space-y-2.5">
            {combos.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-zinc-200/80 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-extrabold text-zinc-900">{lang === 'el' ? c.nameEl : c.nameEn}</div>
                  <div className="text-xs text-zinc-500">
                    {c.startHour}:00–{c.endHour}:00 •{' '}
                    {c.discountType === 'percent' ? `-${c.discountValue}%` : `-${formatEur(c.discountValue, lang)}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.saveCombo({ ...c, active: !c.active });
                      load();
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                      c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {c.active ? 'ACTIVE' : 'PAUSED'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteCombo(c.id);
                      load();
                    }}
                    className="p-2 rounded-xl bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'b2b' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={9}
                value={afmInput}
                onChange={(e) => setAfmInput(e.target.value.replace(/\D/g, ''))}
                placeholder="9-ψήφιο ΑΦΜ (π.χ. 094014201)"
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num w-48"
              />
              <button
                type="button"
                onClick={() => handleLookupAfm()}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Έλεγχος ΓΓΠΣ / ΑΑΔΕ</span>
              </button>
              <button
                type="button"
                onClick={() => handleLookupAfm('094019245')}
                className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
              >
                Δοκιμή: 094019245
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={companyInput}
                onChange={(e) => setCompanyInput(e.target.value)}
                placeholder={lang === 'el' ? 'Επωνυμία Εταιρείας' : 'Company Name'}
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
              <input
                type="text"
                value={doyInput}
                onChange={(e) => setDoyInput(e.target.value)}
                placeholder="Δ.Ο.Υ."
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
              <input
                type="text"
                value={addrInput}
                onChange={(e) => setAddrInput(e.target.value)}
                placeholder={lang === 'el' ? 'Έδρα / Διεύθυνση' : 'Address'}
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveB2B}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'el' ? 'Αποθήκευση στο Ευρετήριο Τιμολογίων' : 'Save to B2B Invoice Directory'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {b2bList.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-zinc-200/80 p-4 flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-zinc-900">{c.companyName}</div>
                  <div className="text-xs font-mono-num text-amber-800">ΑΦΜ: {c.afm} • {c.doy}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{c.address}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteB2BCustomer(c.id);
                    load();
                  }}
                  className="p-2 rounded-xl bg-rose-50 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
