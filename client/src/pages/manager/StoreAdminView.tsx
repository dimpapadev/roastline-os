import React, { useState } from 'react';
import { Building2, ChefHat, Edit3, Plus, Save, Snowflake, Sparkles, Trash2, Users, UtensilsCrossed, X } from 'lucide-react';
import type { Department, FloorTable, StaffMember, StaffRole, TableZone } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

export function StoreAdminView() {
  const { lang, settings, departments, tables, staffList, refreshAll, snowEnabled, toggleSnow, showToast } = useStore();

  const [storeForm, setStoreForm] = useState({
    storeName: settings?.storeName ?? '',
    afm: settings?.afm ?? '',
    doy: settings?.doy ?? '',
    address: settings?.address ?? '',
    phone: settings?.phone ?? '',
    eftPosProvider: settings?.eftPosProvider ?? 'Viva.com EFT-POS',
    irisMerchantId: settings?.irisMerchantId ?? '',
  });

  // Department Create/Edit
  const [deptForm, setDeptForm] = useState<{ id?: string; code: string; nameEl: string; nameEn: string; color: string }>({
    code: '',
    nameEl: '',
    nameEn: '',
    color: '#0284c7',
  });

  // Table Create/Edit
  const [tableForm, setTableForm] = useState<{
    id?: string;
    code: string;
    nameEl: string;
    nameEn: string;
    zone: TableZone;
    seats: string;
    shape: 'round' | 'rect';
  }>({
    code: '',
    nameEl: '',
    nameEn: '',
    zone: 'MAIN_HALL',
    seats: '4',
    shape: 'rect',
  });

  // Staff Create/Edit
  const [staffForm, setStaffForm] = useState<{
    id?: string;
    name: string;
    role: StaffRole;
    departmentId: string;
    pin: string;
    hourlyRate: string;
    avatarColor: string;
  }>({
    name: '',
    role: 'server',
    departmentId: '',
    pin: '',
    hourlyRate: '7.50',
    avatarColor: '#2563eb',
  });

  const saveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSettings(storeForm);
      await refreshAll();
      showToast({ type: 'success', title: lang === 'el' ? 'Τα στοιχεία καταστήματος ενημερώθηκαν' : 'Store settings updated' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const saveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.code.trim() || !deptForm.nameEl.trim()) return;
    try {
      if (deptForm.id) {
        await api.updateDepartment(deptForm.id, deptForm);
        showToast({ type: 'success', title: lang === 'el' ? 'Το τμήμα ενημερώθηκε!' : 'Department updated!' });
      } else {
        await api.createDepartment(deptForm);
        showToast({ type: 'success', title: lang === 'el' ? 'Νέο τμήμα προστέθηκε!' : 'Department created!' });
      }
      await refreshAll();
      setDeptForm({ code: '', nameEl: '', nameEn: '', color: '#0284c7' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const removeDept = async (d: Department) => {
    if (!window.confirm(lang === 'el' ? `Διαγραφή τμήματος "${d.nameEl}";` : `Delete department "${d.nameEn}"?`)) return;
    try {
      await api.deleteDepartment(d.id);
      await refreshAll();
      showToast({ type: 'info', title: lang === 'el' ? 'Το τμήμα διαγράφηκε' : 'Department deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const saveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableForm.code.trim() || !tableForm.nameEl.trim()) return;
    try {
      const payload = {
        code: tableForm.code,
        nameEl: tableForm.nameEl,
        nameEn: tableForm.nameEn || tableForm.nameEl,
        zone: tableForm.zone,
        seats: parseInt(tableForm.seats, 10) || 2,
        shape: tableForm.shape,
      };
      if (tableForm.id) {
        await api.updateTable(tableForm.id, payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Το τραπέζι ενημερώθηκε!' : 'Table updated!' });
      } else {
        await api.createTable(payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Νέο τραπέζι προστέθηκε!' : 'Table created!' });
      }
      await refreshAll();
      setTableForm({ code: '', nameEl: '', nameEn: '', zone: 'MAIN_HALL', seats: '4', shape: 'rect' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const removeTable = async (tb: FloorTable) => {
    if (!window.confirm(lang === 'el' ? `Διαγραφή τραπεζιού "${tb.nameEl}";` : `Delete table "${tb.nameEn}"?`)) return;
    try {
      await api.deleteTable(tb.id);
      await refreshAll();
      showToast({ type: 'info', title: lang === 'el' ? 'Το τραπέζι διαγράφηκε' : 'Table deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const saveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.name.trim() || staffForm.pin.trim().length !== 4) return;
    try {
      const payload = {
        name: staffForm.name,
        role: staffForm.role,
        departmentId: staffForm.departmentId || null,
        pin: staffForm.pin,
        hourlyRate: parseFloat(staffForm.hourlyRate.replace(',', '.')) || 7.5,
        avatarColor: staffForm.avatarColor,
      };
      if (staffForm.id) {
        await api.updateStaff(staffForm.id, payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Ο εργαζόμενος ενημερώθηκε!' : 'Staff member updated!' });
      } else {
        await api.createStaff(payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Νέος εργαζόμενος προστέθηκε!' : 'Staff member added!' });
      }
      await refreshAll();
      setStaffForm({ name: '', role: 'server', departmentId: '', pin: '', hourlyRate: '7.50', avatarColor: '#2563eb' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const removeStaff = async (s: StaffMember) => {
    if (!window.confirm(lang === 'el' ? `Διαγραφή εργαζόμενου "${s.name}";` : `Delete staff member "${s.name}"?`)) return;
    try {
      await api.deleteStaff(s.id);
      await refreshAll();
      showToast({ type: 'info', title: lang === 'el' ? 'Ο εργαζόμενος διαγράφηκε' : 'Staff member deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Seasonal Ambience & Falling Snow Control Card */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition ${
              snowEnabled
                ? 'bg-sky-500/12 text-sky-600 border border-sky-300/60'
                : 'bg-zinc-100 text-zinc-500 border border-zinc-200/80'
            }`}
          >
            <Snowflake className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-zinc-900">
                {lang === 'el' ? 'Εποχιακή Ατμόσφαιρα — Χιονόπτωση (Falling Snow)' : 'Seasonal Ambience — Falling Snow'}
              </h3>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  snowEnabled
                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                    : 'bg-zinc-100 text-zinc-500'
                }`}
              >
                {snowEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">
              {lang === 'el'
                ? 'Ενεργοποιήστε ή απενεργοποιήστε το διακριτικό εφέ χιονιού σε πραγματικό χρόνο σε όλα τα τερματικά (Σάλα, KDS, Σύνδεση & Διεύθυνση).'
                : 'Toggle the subtle falling snow animation in real time across every station (Floor POS, KDS, Login & Manager).'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await toggleSnow();
            showToast({
              type: 'info',
              title: !snowEnabled
                ? lang === 'el'
                  ? 'Ενεργοποιήθηκε το εφέ χιονιού σε όλο το κατάστημα!'
                  : 'Falling snow enabled store-wide!'
                : lang === 'el'
                ? 'Απενεργοποιήθηκε το εφέ χιονιού'
                : 'Falling snow turned off',
            });
          }}
          className={`btn-tactile shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs cursor-pointer ${
            snowEnabled
              ? 'bg-[#141418] hover:bg-zinc-800 text-white'
              : 'bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white shadow-sm'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {snowEnabled
              ? lang === 'el'
                ? 'Απενεργοποίηση Χιονιού'
                : 'Turn Snow Off'
              : lang === 'el'
              ? 'Ενεργοποίηση Χιονιού'
              : 'Turn Snow On'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
      {/* Greek Store & Fiscal Settings */}
      <form onSubmit={saveStore} className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 space-y-4 shadow-card">
        <div className="flex items-center gap-2 font-bold text-sm text-zinc-900">
          <Building2 className="w-4 h-4 text-[#b86f2d]" />
          <span>{lang === 'el' ? 'Στοιχεία Επιχείρησης & Πληρωμών (myDATA / EFT-POS)' : 'Greek Fiscal & Payment Settings'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-semibold text-zinc-500 mb-1">{lang === 'el' ? 'Επωνυμία Καταστήματος' : 'Store Name'}</label>
            <input value={storeForm.storeName} onChange={(e) => setStoreForm({ ...storeForm, storeName: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-300" />
          </div>
          <div>
            <label className="block font-semibold text-zinc-500 mb-1">Α.Φ.Μ.</label>
            <input value={storeForm.afm} onChange={(e) => setStoreForm({ ...storeForm, afm: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-300 font-mono-num" />
          </div>
          <div>
            <label className="block font-semibold text-zinc-500 mb-1">Δ.Ο.Υ.</label>
            <input value={storeForm.doy} onChange={(e) => setStoreForm({ ...storeForm, doy: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-zinc-500 mb-1">{lang === 'el' ? 'Διεύθυνση' : 'Address'}</label>
            <input value={storeForm.address} onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-300" />
          </div>
          <div>
            <label className="block font-bold text-stone-500 mb-1">{lang === 'el' ? 'Πάροχος EFT-POS' : 'EFT-POS Provider'}</label>
            <select value={storeForm.eftPosProvider} onChange={(e) => setStoreForm({ ...storeForm, eftPosProvider: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300">
              <option value="Viva.com EFT-POS">Viva.com EFT-POS</option>
              <option value="Cardlink / Worldline GR">Cardlink / Worldline GR</option>
              <option value="Nexi Greece EFT-POS">Nexi Greece EFT-POS</option>
              <option value="Euronet / epay POS">Euronet / epay POS</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-stone-500 mb-1">IRIS Merchant ID</label>
            <input value={storeForm.irisMerchantId} onChange={(e) => setStoreForm({ ...storeForm, irisMerchantId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white font-bold cursor-pointer">
          <Save className="w-3.5 h-3.5" />
          <span>{t(lang, 'save')}</span>
        </button>
      </form>

      {/* Departments / Stations Full CRUD */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4 shadow-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-stone-900">
            <ChefHat className="w-4 h-4 text-amber-600" />
            <span>{lang === 'el' ? 'Τμήματα Προετοιμασίας (Σταθμοί KDS)' : 'Preparation Departments'}</span>
          </div>
          {deptForm.id && (
            <button type="button" onClick={() => setDeptForm({ code: '', nameEl: '', nameEn: '', color: '#0284c7' })} className="text-stone-400 hover:text-stone-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {departments.map((d) => (
            <div key={d.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#faf8f5] border border-stone-200">
              <div className="flex items-center gap-2 font-bold">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                <span>{loc(lang, d.nameEl, d.nameEn)}</span>
                <span className="text-[10px] font-mono-num text-stone-400">({d.code})</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDeptForm({ id: d.id, code: d.code, nameEl: d.nameEl, nameEn: d.nameEn, color: d.color })}
                  className="p-1 rounded-lg hover:bg-amber-100 text-stone-600 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeDept(d)}
                  className="p-1 rounded-lg hover:bg-red-100 text-stone-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={saveDept} className="grid grid-cols-2 gap-2.5 pt-2 border-t border-stone-100">
          <input placeholder="CODE (π.χ. COCKTAIL)" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          <input type="color" value={deptForm.color} onChange={(e) => setDeptForm({ ...deptForm, color: e.target.value })} className="h-9 w-full rounded-xl border border-stone-300 p-1 cursor-pointer" />
          <input placeholder={lang === 'el' ? 'Όνομα (Ελληνικά)' : 'Name (Greek)'} value={deptForm.nameEl} onChange={(e) => setDeptForm({ ...deptForm, nameEl: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300" />
          <input placeholder={lang === 'el' ? 'Όνομα (Αγγλικά)' : 'Name (English)'} value={deptForm.nameEn} onChange={(e) => setDeptForm({ ...deptForm, nameEn: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300" />
          <button type="submit" className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-500 text-stone-950 font-extrabold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{deptForm.id ? t(lang, 'save') : lang === 'el' ? 'Προσθήκη Τμήματος' : 'Add Department'}</span>
          </button>
        </form>
      </div>

      {/* Staff Accounts Full CRUD */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4 shadow-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-stone-900">
            <Users className="w-4 h-4 text-amber-600" />
            <span>{lang === 'el' ? 'Προσωπικό, Ωρομίσθια & PIN' : 'Staff, Rates & PINs'}</span>
          </div>
          {staffForm.id && (
            <button type="button" onClick={() => setStaffForm({ name: '', role: 'server', departmentId: '', pin: '', hourlyRate: '7.50', avatarColor: '#2563eb' })} className="text-stone-400 hover:text-stone-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="divide-y divide-stone-100 max-h-52 overflow-y-auto">
          {staffList.map((s) => (
            <div key={s.id} className="py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg text-white font-bold flex items-center justify-center text-[11px] shrink-0" style={{ backgroundColor: s.avatarColor }}>
                  {s.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-stone-900 truncate">{s.name}</div>
                  <div className="text-[10px] uppercase text-stone-500">
                    {s.role} • {s.hourlyRate.toFixed(2)}€/h • PIN {s.pin}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setStaffForm({
                      id: s.id,
                      name: s.name,
                      role: s.role,
                      departmentId: s.departmentId ?? '',
                      pin: s.pin,
                      hourlyRate: String(s.hourlyRate),
                      avatarColor: s.avatarColor,
                    })
                  }
                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeStaff(s)}
                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={saveStaff} className="grid grid-cols-2 gap-2.5 pt-2 border-t border-stone-100">
          <input placeholder={lang === 'el' ? 'Ονοματεπώνυμο' : 'Full Name'} value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="col-span-2 px-3 py-2 rounded-xl border border-stone-300" />
          <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as StaffRole })} className="px-3 py-2 rounded-xl border border-stone-300">
            <option value="server">Server</option>
            <option value="barista">Barista</option>
            <option value="kitchen">Kitchen / Prep</option>
            <option value="manager">Manager</option>
          </select>
          <select value={staffForm.departmentId} onChange={(e) => setStaffForm({ ...staffForm, departmentId: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300">
            <option value="">{lang === 'el' ? 'Χωρίς σταθμό (Σάλα/Διεύθ.)' : 'No Station'}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{loc(lang, d.nameEl, d.nameEn)}</option>
            ))}
          </select>
          <input maxLength={4} placeholder="4-digit PIN" value={staffForm.pin} onChange={(e) => setStaffForm({ ...staffForm, pin: e.target.value.replace(/\D/g, '') })} className="px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          <input type="number" step="0.10" placeholder="€/ώρα" value={staffForm.hourlyRate} onChange={(e) => setStaffForm({ ...staffForm, hourlyRate: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          <button type="submit" className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-stone-900 text-white font-bold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{staffForm.id ? t(lang, 'save') : lang === 'el' ? 'Προσθήκη Προσωπικού' : 'Add Staff Member'}</span>
          </button>
        </form>
      </div>

      {/* Floor Tables Full CRUD */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4 shadow-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-stone-900">
            <UtensilsCrossed className="w-4 h-4 text-amber-600" />
            <span>{lang === 'el' ? 'Τραπέζια Σάλας & Πεζοδρόμου' : 'Floor Tables'} ({tables.length})</span>
          </div>
          {tableForm.id && (
            <button type="button" onClick={() => setTableForm({ code: '', nameEl: '', nameEn: '', zone: 'MAIN_HALL', seats: '4', shape: 'rect' })} className="text-stone-400 hover:text-stone-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="divide-y divide-stone-100 max-h-52 overflow-y-auto">
          {tables.map((tb) => (
            <div key={tb.id} className="py-1.5 flex items-center justify-between gap-2">
              <div className="font-bold text-stone-900">
                <span className="font-mono-num bg-stone-100 px-1.5 py-0.5 rounded mr-1.5">{tb.code}</span>
                {loc(lang, tb.nameEl, tb.nameEn)}{' '}
                <span className="text-[10px] text-stone-400 font-normal">({tb.seats} • {tb.zone})</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTableForm({
                      id: tb.id,
                      code: tb.code,
                      nameEl: tb.nameEl,
                      nameEn: tb.nameEn,
                      zone: tb.zone,
                      seats: String(tb.seats),
                      shape: tb.shape,
                    })
                  }
                  className="p-1 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeTable(tb)}
                  className="p-1 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={saveTable} className="grid grid-cols-2 gap-2.5 pt-2 border-t border-stone-100">
          <input placeholder="Code (π.χ. Τ7)" value={tableForm.code} onChange={(e) => setTableForm({ ...tableForm, code: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          <input type="number" min="1" max="16" placeholder="Seats" value={tableForm.seats} onChange={(e) => setTableForm({ ...tableForm, seats: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
          <input placeholder={lang === 'el' ? 'Όνομα (π.χ. Τραπέζι 7)' : 'Name (e.g. Table 7)'} value={tableForm.nameEl} onChange={(e) => setTableForm({ ...tableForm, nameEl: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300" />
          <select value={tableForm.zone} onChange={(e) => setTableForm({ ...tableForm, zone: e.target.value as TableZone })} className="px-3 py-2 rounded-xl border border-stone-300">
            <option value="MAIN_HALL">{t(lang, 'zoneMainHall')}</option>
            <option value="PATIO">{t(lang, 'zonePatio')}</option>
            <option value="BAR">{t(lang, 'zoneBar')}</option>
          </select>
          <button type="submit" className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#141418] text-white font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{tableForm.id ? t(lang, 'save') : lang === 'el' ? 'Προσθήκη Τραπεζιού' : 'Add Table'}</span>
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
