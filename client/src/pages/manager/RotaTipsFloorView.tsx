import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  ExternalLink,
  LayoutGrid,
  Monitor,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  formatEur,
  type FloorTable,
  type ShiftScheduleEntry,
  type TableReservation,
  type TipPoolDistribution,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

export function RotaTipsFloorView() {
  const { lang, staffList, tables, currentStaff, showToast } = useStore();
  const [subTab, setSubTab] = useState<'rota' | 'tips' | 'floor_qr'>('rota');

  // ERGANI II Rota state
  const [rota, setRota] = useState<ShiftScheduleEntry[]>([]);
  const [staffId, setStaffId] = useState(staffList[0]?.id || '');
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');

  // Tip Pool state
  const [tipMethod, setTipMethod] = useState<'role_weighted' | 'hours' | 'equal'>('role_weighted');
  const [customTipTotal, setCustomTipTotal] = useState('');
  const [tipPreview, setTipPreview] = useState<{
    totalTips: number;
    method: 'hours' | 'equal' | 'role_weighted';
    entries: TipPoolDistribution['entries'];
  } | null>(null);
  const [tipHistory, setTipHistory] = useState<TipPoolDistribution[]>([]);

  // Visual Floor Plan & Reservations state
  const [layoutDraft, setLayoutDraft] = useState<FloorTable[]>(tables);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [reservations, setReservations] = useState<TableReservation[]>([]);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resParty, setResParty] = useState(2);
  const [resTableId, setResTableId] = useState('');
  const [resTime, setResTime] = useState(`${new Date().toISOString().slice(0, 10)}T20:00`);

  const loadAll = useCallback(() => {
    api.listRota().then(setRota).catch(() => {});
    api.listTipHistory().then(setTipHistory).catch(() => {});
    api.listReservations().then(setReservations).catch(() => {});
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setLayoutDraft(tables);
  }, [tables]);

  useEffect(() => {
    const customNum = customTipTotal.trim() !== '' ? Number(customTipTotal) : undefined;
    api.previewTips(tipMethod, customNum).then(setTipPreview).catch(() => {});
  }, [tipMethod, customTipTotal]);

  const handleAddRota = async () => {
    if (!staffId) return;
    await api.createRota({ staffId, workDate, startTime, endTime, declareErgani: false });
    loadAll();
    showToast({ type: 'success', title: lang === 'el' ? 'Η βάρδια προστέθηκε στο πρόγραμμα' : 'Shift added to rota' });
  };

  const handleDeclareErgani = async (id: string) => {
    const updated = await api.declareErgani(id);
    loadAll();
    showToast({
      type: 'success',
      title: `ΕΡΓΑΝΗ ΙΙ Δηλώθηκε! (${updated.erganiProtocol})`,
    });
  };

  const handleDistributeTips = async () => {
    const customNum = customTipTotal.trim() !== '' ? Number(customTipTotal) : undefined;
    await api.distributeTips({
      method: tipMethod,
      totalTips: customNum,
      createdBy: currentStaff?.name ?? 'Manager',
    });
    loadAll();
    showToast({ type: 'success', title: lang === 'el' ? 'Η διανομή Tips καταχωρήθηκε!' : 'Tip pool distribution recorded!' });
  };

  const handleCanvasDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!draggingId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(rect.width - 110, e.clientX - rect.left - 50));
    const y = Math.max(8, Math.min(rect.height - 64, e.clientY - rect.top - 28));
    setLayoutDraft((prev) => prev.map((tb) => (tb.id === draggingId ? { ...tb, posX: Math.round(x), posY: Math.round(y) } : tb)));
    setDraggingId(null);
  };

  const handleSaveLayout = async () => {
    await api.saveFloorLayout(layoutDraft.map((t) => ({ id: t.id, posX: t.posX, posY: t.posY, shape: t.shape })));
    showToast({ type: 'success', title: lang === 'el' ? 'Η κάτοψη αποθηκεύτηκε!' : 'Floor layout saved!' });
  };

  const handleCreateReservation = async () => {
    if (!resName.trim()) return;
    await api.createReservation({
      guestName: resName.trim(),
      guestPhone: resPhone.trim(),
      partySize: resParty,
      tableId: resTableId || null,
      reservedAt: resTime,
    });
    setResName('');
    setResPhone('');
    loadAll();
    showToast({ type: 'success', title: lang === 'el' ? 'Η κράτηση καταχωρήθηκε!' : 'Reservation created!' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-card">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['rota', lang === 'el' ? 'ΕΡΓΑΝΗ ΙΙ & Εβδομαδιαίο Πρόγραμμα' : 'ERGANI II & Weekly Rota', Calendar],
              ['tips', lang === 'el' ? 'Διανομή Tips (Tip Pool)' : 'Automated Tip Pool', Coins],
              ['floor_qr', lang === 'el' ? 'Κάτοψη, QR Τραπεζιών & Κρατήσεις' : 'Floor Editor, QR & Reservations', LayoutGrid],
            ] as ['rota' | 'tips' | 'floor_qr', string, React.ComponentType<{ className?: string }>][]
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

        <a
          href="/display/pickup"
          target="_blank"
          rel="noreferrer"
          className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1.5"
        >
          <Monitor className="w-3.5 h-3.5" />
          <span>{lang === 'el' ? 'Άνοιγμα Οθόνης Παραλαβής (TV)' : 'Open Pickup TV Display'}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* 1. ERGANI II Weekly Rota */}
      {subTab === 'rota' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-4 shadow-card grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold"
            >
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
            />
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
            />
            <button
              type="button"
              onClick={handleAddRota}
              className="px-4 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Προσθήκη Βάρδιας' : 'Add Shift'}</span>
            </button>
          </div>

          <div className="space-y-2">
            {rota.map((r) => (
              <div key={r.id} className="bg-white rounded-2xl border border-zinc-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-extrabold text-zinc-900">
                    {r.staffName} <span className="text-xs font-semibold text-zinc-500">({r.role})</span>
                  </div>
                  <div className="text-xs font-mono-num text-zinc-600 mt-0.5">
                    {r.workDate} • {r.startTime}–{r.endTime} ({r.plannedHours}h • {formatEur(r.plannedCostEur, lang)})
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.erganiProtocol ? (
                    <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1 font-mono-num">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {r.erganiProtocol}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDeclareErgani(r.id)}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'el' ? 'Δήλωση ΕΡΓΑΝΗ ΙΙ' : 'Declare ERGANI II'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteRota(r.id);
                      loadAll();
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

      {/* 2. Automated Tip Pool */}
      {subTab === 'tips' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1.5">
                {(
                  [
                    ['role_weighted', lang === 'el' ? 'Βάσει Ρόλου & Ωρών' : 'Role + Hours'],
                    ['hours', lang === 'el' ? 'Βάσει Ωρών' : 'Hours Only'],
                    ['equal', lang === 'el' ? 'Ισόποσα' : 'Equal Split'],
                  ] as ['role_weighted' | 'hours' | 'equal', string][]
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTipMethod(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      tipMethod === m ? 'bg-amber-600 text-white' : 'bg-zinc-100 text-zinc-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.5"
                value={customTipTotal}
                onChange={(e) => setCustomTipTotal(e.target.value)}
                placeholder={lang === 'el' ? `Σύνολο (${tipPreview?.totalTips ?? 0}€)` : `Total (€${tipPreview?.totalTips ?? 0})`}
                className="px-3 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num w-40"
              />
            </div>

            <div className="divide-y divide-zinc-100">
              {tipPreview?.entries.map((e) => (
                <div key={e.staffId} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-zinc-900">{e.staffName}</span>{' '}
                    <span className="text-zinc-500">({e.role} • {e.hoursWorked}h)</span>
                  </div>
                  <div className="font-mono-num text-right">
                    <span className="text-zinc-400 mr-2">{e.sharePct}%</span>
                    <span className="font-extrabold text-emerald-700">{formatEur(e.amountEur, lang)}</span>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDistributeTips}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'el'
                ? `Καταχώρηση Διανομής Tips (${formatEur(tipPreview?.totalTips ?? 0, lang)})`
                : `Save Tip Pool Distribution (${formatEur(tipPreview?.totalTips ?? 0, lang)})`}
            </button>
          </div>

          <div className="lg:col-span-5 bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <h3 className="text-sm font-extrabold text-zinc-900">
              {lang === 'el' ? 'Ιστορικό Διανομών Tips' : 'Tip Distribution History'}
            </h3>
            {tipHistory.map((h) => (
              <div key={h.id} className="bg-zinc-50 rounded-2xl p-3 border border-zinc-200/70 text-xs">
                <div className="flex justify-between font-bold">
                  <span>{h.businessDate} • {h.method}</span>
                  <span className="font-mono-num text-emerald-700">{formatEur(h.totalTips, lang)}</span>
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {h.entries.map((e) => `${e.staffName}: ${formatEur(e.amountEur, lang)}`).join(' | ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Visual Floor Plan Editor, Printable QR Links & Reservations */}
      {subTab === 'floor_qr' && (
        <div className="space-y-5">
          {/* Interactive Drag-and-Drop Floor Plan Canvas */}
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">
                  {lang === 'el' ? 'Οπτικός Σχεδιαστής Κάτοψης (Drag & Drop)' : 'Visual Drag-and-Drop Floor Plan Editor'}
                </h3>
                <p className="text-xs text-zinc-500">
                  {lang === 'el' ? 'Σύρετε τα τραπέζια στη θέση που θέλετε και πατήστε Αποθήκευση.' : 'Drag tables into place and click Save Layout.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveLayout}
                className="px-4 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#d49b57]" />
                <span>{lang === 'el' ? 'Αποθήκευση Κάτοψης' : 'Save Layout'}</span>
              </button>
            </div>

            <div
              onDragOver={handleCanvasDragOver}
              onDrop={handleCanvasDrop}
              className="relative h-80 rounded-2xl bg-[#f7f5f1] border-2 border-dashed border-zinc-300 overflow-hidden"
            >
              {layoutDraft.map((tb, idx) => {
                const x = tb.posX || 20 + (idx % 5) * 140;
                const y = tb.posY || 20 + Math.floor(idx / 5) * 95;
                return (
                  <div
                    key={tb.id}
                    draggable
                    onDragStart={() => setDraggingId(tb.id)}
                    style={{ left: x, top: y }}
                    className={`absolute w-28 h-16 bg-white border-2 border-zinc-300 hover:border-amber-500 shadow-sm flex flex-col items-center justify-center cursor-move select-none ${
                      tb.shape === 'round' ? 'rounded-full' : 'rounded-2xl'
                    }`}
                  >
                    <div className="text-xs font-black text-zinc-900">{tb.code}</div>
                    <div className="text-[10px] text-zinc-500">{tb.seats} seats</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Printable Table QR Links */}
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <h3 className="text-sm font-extrabold text-zinc-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-amber-600" />
              <span>{lang === 'el' ? 'QR Links Αυτοεξυπηρέτησης & Πληρωμής Τραπεζιών' : 'Table QR Self-Order & Pay-at-Table Links'}</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {tables.map((tb) => {
                const url = `/t/${tb.qrToken || tb.id}`;
                return (
                  <a
                    key={tb.id}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-2xl border border-zinc-200 hover:border-amber-500 bg-zinc-50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-zinc-900 truncate">{lang === 'el' ? tb.nameEl : tb.nameEn}</div>
                      <div className="text-[10px] font-mono-num text-zinc-500 truncate">{url}</div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Reservations & Waitlist */}
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-4">
            <h3 className="text-sm font-extrabold text-zinc-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-600" />
              <span>{lang === 'el' ? 'Κρατήσεις Τραπεζιών & Λίστα Αναμονής' : 'Table Reservations & Walk-In Waitlist'}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <input
                type="text"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder={lang === 'el' ? 'Όνομα πελάτη' : 'Guest name'}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
              <input
                type="tel"
                value={resPhone}
                onChange={(e) => setResPhone(e.target.value)}
                placeholder={lang === 'el' ? 'Τηλέφωνο' : 'Phone'}
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={resParty}
                onChange={(e) => setResParty(Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
              />
              <select
                value={resTableId}
                onChange={(e) => setResTableId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              >
                <option value="">{lang === 'el' ? 'Οποιοδήποτε τραπέζι' : 'Any table'}</option>
                {tables.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    {tb.code} ({tb.seats})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCreateReservation}
                className="px-3 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold cursor-pointer"
              >
                + {lang === 'el' ? 'Κράτηση' : 'Book'}
              </button>
            </div>

            <div className="space-y-2">
              {reservations.map((r) => (
                <div key={r.id} className="bg-zinc-50 rounded-2xl p-3 border border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-extrabold text-zinc-900">{r.guestName}</span>{' '}
                    <span className="text-zinc-500">
                      ({r.partySize} άτομα • {r.guestPhone || '—'} • {r.tableLabel || 'Waitlist'})
                    </span>
                    <div className="text-[11px] font-mono-num text-zinc-500">{r.reservedAt.replace('T', ' ')}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {r.status !== 'seated' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateReservation(r.id, { status: 'seated' });
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{lang === 'el' ? 'Καθίσαμε' : 'Seat'}</span>
                      </button>
                    )}
                    <span className="px-2 py-1 rounded-lg bg-zinc-200 text-zinc-700 text-[10px] font-bold uppercase">
                      {r.status}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteReservation(r.id);
                        loadAll();
                      }}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
