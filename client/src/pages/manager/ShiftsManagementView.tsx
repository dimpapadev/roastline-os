import React, { useMemo, useState } from 'react';
import {
  Clock,
  Download,
  Edit3,
  Euro,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatEur, roundCurrency, type ShiftStatus, type StaffShift } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ShiftsManagementView() {
  const { lang, shifts, staffList, departments, analytics, showToast } = useStore();
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Full Create / Edit Shift Modal
  const [shiftModal, setShiftModal] = useState<{
    id?: string;
    staffId: string;
    clockIn: string;
    clockOut: string;
    breakMinutes: string;
    hourlyRate: string;
    status: ShiftStatus;
    notes: string;
  } | null>(null);

  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const activeShifts = useMemo(() => shifts.filter((s) => s.status !== 'completed'), [shifts]);
  const activeStaffIds = useMemo(() => new Set(activeShifts.map((s) => s.staffId)), [activeShifts]);
  const offShiftStaff = useMemo(() => staffList.filter((s) => !activeStaffIds.has(s.id)), [staffList, activeStaffIds]);

  const totalMinutes = useMemo(() => shifts.reduce((acc, s) => acc + s.workedMinutes, 0), [shifts]);
  const totalLaborCost = useMemo(() => roundCurrency(shifts.reduce((acc, s) => acc + s.laborCost, 0)), [shifts]);
  const laborPct = analytics && analytics.netRevenue > 0 ? roundCurrency((totalLaborCost / analytics.netRevenue) * 100) : 0;

  const handleClockIn = async () => {
    const id = selectedStaffId || offShiftStaff[0]?.id;
    if (!id) return;
    setBusyId(id);
    try {
      await api.clockIn(id);
      setSelectedStaffId('');
      showToast({ type: 'success', title: lang === 'el' ? 'Η βάρδια ξεκίνησε!' : 'Staff clocked in!' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleBreak = async (shiftId: string) => {
    setBusyId(shiftId);
    try {
      await api.toggleBreak(shiftId);
    } finally {
      setBusyId(null);
    }
  };

  const handleClockOut = async (shiftId: string) => {
    setBusyId(shiftId);
    try {
      await api.clockOut(shiftId, undefined, true);
      showToast({ type: 'info', title: lang === 'el' ? 'Η βάρδια έκλεισε' : 'Shift clocked out' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const openManualCreate = () => {
    const first = staffList[0];
    const now = new Date();
    const fourHoursAgo = new Date(now.getTime() - 4 * 3600_000);
    setShiftModal({
      staffId: first?.id ?? '',
      clockIn: toLocalDateTimeInput(fourHoursAgo.toISOString()),
      clockOut: toLocalDateTimeInput(now.toISOString()),
      breakMinutes: '15',
      hourlyRate: String(first?.hourlyRate ?? 7.5),
      status: 'completed',
      notes: '',
    });
  };

  const openEditShift = (s: StaffShift) => {
    setShiftModal({
      id: s.id,
      staffId: s.staffId,
      clockIn: toLocalDateTimeInput(s.clockIn),
      clockOut: toLocalDateTimeInput(s.clockOut),
      breakMinutes: String(s.breakMinutes),
      hourlyRate: String(s.hourlyRate),
      status: s.status,
      notes: s.notes,
    });
  };

  const saveShiftModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftModal) return;
    try {
      const clockInIso = new Date(shiftModal.clockIn).toISOString();
      const clockOutIso = shiftModal.clockOut ? new Date(shiftModal.clockOut).toISOString() : null;
      if (shiftModal.id) {
        await api.updateShift(shiftModal.id, {
          clockIn: clockInIso,
          clockOut: clockOutIso,
          breakMinutes: parseInt(shiftModal.breakMinutes, 10) || 0,
          hourlyRate: parseFloat(shiftModal.hourlyRate.replace(',', '.')) || 7.5,
          status: clockOutIso ? 'completed' : shiftModal.status === 'completed' ? 'active' : shiftModal.status,
          notes: shiftModal.notes,
        });
        showToast({ type: 'success', title: lang === 'el' ? 'Η βάρδια ενημερώθηκε!' : 'Shift updated!' });
      } else {
        await api.createManualShift({
          staffId: shiftModal.staffId,
          clockIn: clockInIso,
          clockOut: clockOutIso,
          breakMinutes: parseInt(shiftModal.breakMinutes, 10) || 0,
          hourlyRate: parseFloat(shiftModal.hourlyRate.replace(',', '.')) || 7.5,
          notes: shiftModal.notes,
        });
        showToast({ type: 'success', title: lang === 'el' ? 'Η βάρδια καταχωρήθηκε!' : 'Manual shift added!' });
      }
      setShiftModal(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDeleteShift = async (s: StaffShift) => {
    if (!window.confirm(lang === 'el' ? `Διαγραφή βάρδιας για ${s.staffName};` : `Delete shift for ${s.staffName}?`)) {
      return;
    }
    try {
      await api.deleteShift(s.id);
      showToast({ type: 'info', title: lang === 'el' ? 'Η βάρδια διαγράφηκε' : 'Shift deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const exportShiftsCsv = () => {
    const headers = ['Εργαζόμενος', 'Ρόλος', 'Κατάσταση', 'Έναρξη', 'Λήξη', 'Διάλειμμα (λ)', 'Καθαρές Ώρες (λ)', 'Ωρομίσθιο (€)', 'Κόστος (€)', 'Σημειώσεις'];
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.map(esc).join(','),
      ...shifts.map((s) =>
        [
          s.staffName,
          s.role,
          s.status,
          new Date(s.clockIn).toLocaleString('el-GR'),
          s.clockOut ? new Date(s.clockOut).toLocaleString('el-GR') : 'Ενεργή',
          s.breakMinutes,
          s.workedMinutes,
          s.hourlyRate.toFixed(2),
          s.laborCost.toFixed(2),
          s.notes,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roastline-shifts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Shift KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
            <span>{lang === 'el' ? 'Εντός Βάρδιας Τώρα' : 'On Shift Right Now'}</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono-num text-stone-950">
            {activeShifts.length} / {staffList.length}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">
            {activeShifts.filter((s) => s.status === 'on_break').length}{' '}
            {lang === 'el' ? 'σε διάλειμμα' : 'on break'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
            <span>{lang === 'el' ? 'Συνολικές Ώρες Ημέρας' : 'Total Hours Today'}</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono-num text-stone-950">{formatMins(totalMinutes)}</div>
          <div className="text-[11px] text-stone-500 mt-1">
            {shifts.length} {lang === 'el' ? 'καταγεγραμμένες βάρδιες' : 'logged shifts'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
            <span>{lang === 'el' ? 'Κόστος Εργασίας Ημέρας' : 'Daily Labor Cost'}</span>
            <Euro className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono-num text-stone-950">
            {formatEur(totalLaborCost, lang)}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            {lang === 'el' ? 'Βάσει ωρομισθίου προσωπικού' : 'Based on staff hourly rates'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
            <span>{lang === 'el' ? 'Κόστος Εργασίας % Τζίρου' : 'Labor % of Net Sales'}</span>
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <div className={`mt-2 text-2xl font-black font-mono-num ${laborPct > 35 ? 'text-red-600' : 'text-emerald-700'}`}>
            {laborPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            {lang === 'el' ? 'Στόχος εστίασης: < 30%' : 'Hospitality target: < 30%'}
          </div>
        </div>
      </div>

      {/* Action Bar: Quick Clock-In + Manual Shift + Export CSV */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          {offShiftStaff.length > 0 && (
            <>
              <select
                value={selectedStaffId || offShiftStaff[0]?.id || ''}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold bg-zinc-50"
              >
                {offShiftStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role} • {formatEur(s.hourlyRate, lang)}/h)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleClockIn}
                className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? 'Έναρξη Βάρδιας' : 'Clock In'}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={exportShiftsCsv}
            className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Εξαγωγή CSV' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={openManualCreate}
            className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'el' ? 'Χειροκίνητη Βάρδια' : 'Add Shift'}</span>
          </button>
        </div>
      </div>

      {/* Active Shifts Cards */}
      {activeShifts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-stone-900">
            {lang === 'el' ? 'Ενεργές Βάρδιες Αυτή τη Στιγμή' : 'Active Live Shifts'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeShifts.map((s) => {
              const dept = s.departmentId ? deptMap.get(s.departmentId) : null;
              return (
                <div
                  key={s.id}
                  className={`bg-white rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 shadow-card ${
                    s.status === 'on_break' ? 'border-amber-300 bg-amber-50/30' : 'border-emerald-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${s.status === 'on_break' ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
                        <span className="font-extrabold text-sm text-stone-900">{s.staffName}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-stone-500">
                        <span className="uppercase font-bold text-stone-700">{s.role}</span>
                        {dept && <span>• {loc(lang, dept.nameEl, dept.nameEn)}</span>}
                        <span>• {formatEur(s.hourlyRate, lang)}/h</span>
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-base font-black text-stone-950">{formatMins(s.workedMinutes)}</div>
                      <div className="text-[11px] font-bold text-emerald-700">{formatEur(s.laborCost, lang)}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-stone-500 font-mono-num bg-stone-50 px-3 py-1.5 rounded-xl">
                    <span>
                      {lang === 'el' ? 'Έναρξη:' : 'In:'}{' '}
                      {new Date(s.clockIn).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>{lang === 'el' ? 'Διάλειμμα:' : 'Break:'} {s.breakMinutes}m</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => handleBreak(s.id)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        s.status === 'on_break' ? 'bg-amber-500 text-stone-950' : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                      }`}
                    >
                      {s.status === 'on_break' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{s.status === 'on_break' ? (lang === 'el' ? 'Επιστροφή' : 'Resume') : lang === 'el' ? 'Διάλειμμα' : 'Break'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => handleClockOut(s.id)}
                      className="flex-1 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>{lang === 'el' ? 'Λήξη' : 'Out'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditShift(s)}
                      className="p-2 rounded-xl bg-stone-100 hover:bg-amber-100 text-stone-700 cursor-pointer"
                      title={lang === 'el' ? 'Επεξεργασία' : 'Edit'}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full Editable Timesheet Table */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-card">
        <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 text-xs font-extrabold text-stone-800">
          {lang === 'el' ? 'Παρουσιολόγιο & Ιστορικό Ωρών Ημέρας (Πλήρης Επεξεργασία)' : 'Daily Timesheet & Labor Log (Editable)'}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50/70 border-b border-stone-200 text-[10px] uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">{lang === 'el' ? 'Εργαζόμενος' : 'Staff'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Κατάσταση' : 'Status'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Έναρξη / Λήξη' : 'Clock In / Out'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Διάλειμμα' : 'Break'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Καθαρές Ώρες' : 'Worked'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Κόστος (€)' : 'Labor Cost'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Ενέργειες' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {shifts.map((s) => (
                <tr key={s.id} className="hover:bg-[#faf8f5]">
                  <td className="px-4 py-3">
                    <div className="font-bold text-stone-900">{s.staffName}</div>
                    <div className="text-[10px] text-stone-400 uppercase">
                      {s.role} • {formatEur(s.hourlyRate, lang)}/h
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.status === 'on_break'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {s.status === 'active' ? (lang === 'el' ? 'Ενεργή' : 'Active') : s.status === 'on_break' ? (lang === 'el' ? 'Διάλειμμα' : 'Break') : lang === 'el' ? 'Ολοκληρωμένη' : 'Completed'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono-num text-stone-700">
                    {new Date(s.clockIn).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })} —{' '}
                    {s.clockOut ? new Date(s.clockOut).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) : lang === 'el' ? 'Τώρα' : 'Now'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num text-stone-500">{s.breakMinutes}m</td>
                  <td className="px-4 py-3 text-right font-mono-num font-bold text-stone-900">{formatMins(s.workedMinutes)}</td>
                  <td className="px-4 py-3 text-right font-mono-num font-extrabold text-stone-950">{formatEur(s.laborCost, lang)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditShift(s)}
                        className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                        title={lang === 'el' ? 'Επεξεργασία Βάρδιας' : 'Edit Shift'}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteShift(s)}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-700 cursor-pointer"
                        title={t(lang, 'delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Shift Modal */}
      {shiftModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <form onSubmit={saveShiftModal} className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">
                  {shiftModal.id
                    ? lang === 'el' ? 'Επεξεργασία Βάρδιας' : 'Edit Shift'
                    : lang === 'el' ? 'Καταχώρηση Χειροκίνητης Βάρδιας' : 'Log Manual Shift'}
                </span>
                <button type="button" onClick={() => setShiftModal(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              {!shiftModal.id && (
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Εργαζόμενος' : 'Staff Member'}</label>
                  <select
                    value={shiftModal.staffId}
                    onChange={(e) => {
                      const s = staffList.find((x) => x.id === e.target.value);
                      setShiftModal({ ...shiftModal, staffId: e.target.value, hourlyRate: String(s?.hourlyRate ?? 7.5) });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Ώρα Έναρξης' : 'Clock In'}</label>
                <input
                  required
                  type="datetime-local"
                  value={shiftModal.clockIn}
                  onChange={(e) => setShiftModal({ ...shiftModal, clockIn: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">
                  {lang === 'el' ? 'Ώρα Λήξης (κενό = Ενεργή)' : 'Clock Out (empty = Active)'}
                </label>
                <input
                  type="datetime-local"
                  value={shiftModal.clockOut}
                  onChange={(e) => setShiftModal({ ...shiftModal, clockOut: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Διάλειμμα (λεπτά)' : 'Break (min)'}</label>
                  <input
                    type="number"
                    min="0"
                    value={shiftModal.breakMinutes}
                    onChange={(e) => setShiftModal({ ...shiftModal, breakMinutes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Ωρομίσθιο (€)' : 'Hourly Rate (€)'}</label>
                  <input
                    type="number"
                    step="0.10"
                    value={shiftModal.hourlyRate}
                    onChange={(e) => setShiftModal({ ...shiftModal, hourlyRate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Σημειώσεις' : 'Notes'}</label>
                <input
                  value={shiftModal.notes}
                  onChange={(e) => setShiftModal({ ...shiftModal, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
            </div>
            <div className="px-5 py-4 pb-safe-sm sm:pb-4 border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setShiftModal(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button type="submit" className="btn-tactile px-5 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold cursor-pointer">
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
