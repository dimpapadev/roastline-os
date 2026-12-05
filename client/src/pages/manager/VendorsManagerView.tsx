import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { formatEur, type IngredientCategory, type Vendor } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

const VENDOR_CATEGORIES: { id: 'general' | IngredientCategory; el: string; en: string }[] = [
  { id: 'general', el: 'Γενικός Προμηθευτής', en: 'General Supplier' },
  { id: 'coffee', el: 'Καφέδες / Roastery', en: 'Coffee / Roastery' },
  { id: 'dairy', el: 'Γαλακτοκομικά & Φυτικά', en: 'Dairy & Alt-Milks' },
  { id: 'sweeteners', el: 'Γλυκαντικά & Μέλι', en: 'Sweeteners & Honey' },
  { id: 'syrups', el: 'Σιρόπια & Πάγος', en: 'Syrups & Ice' },
  { id: 'beverages', el: 'Φρούτα & Ποτά', en: 'Produce & Beverages' },
  { id: 'bakery', el: 'Αρτοποιείο & Ζαχαροπλαστική', en: 'Bakery & Pastry' },
  { id: 'kitchen', el: 'Κουζίνα & Τρόφιμα', en: 'Kitchen & Food' },
  { id: 'packaging', el: 'Συσκευασία & Αναλώσιμα', en: 'Packaging & Supplies' },
];

export function VendorsManagerView() {
  const { lang, vendors, ingredients, showToast } = useStore();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{
    id?: string;
    name: string;
    contactName: string;
    phone: string;
    email: string;
    afm: string;
    category: IngredientCategory | 'general';
    leadTimeDays: string;
    paymentTerms: string;
    minOrderEur: string;
    notes: string;
    active: boolean;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (!q) return true;
      return `${v.name} ${v.contactName} ${v.phone} ${v.email} ${v.afm}`.toLowerCase().includes(q);
    });
  }, [vendors, search]);

  const openCreate = () => {
    setEditing({
      name: '',
      contactName: '',
      phone: '',
      email: '',
      afm: '',
      category: 'general',
      leadTimeDays: '1',
      paymentTerms: '30 ημέρες',
      minOrderEur: '50',
      notes: '',
      active: true,
    });
  };

  const openEdit = (v: Vendor) => {
    setEditing({
      id: v.id,
      name: v.name,
      contactName: v.contactName,
      phone: v.phone,
      email: v.email,
      afm: v.afm,
      category: v.category,
      leadTimeDays: String(v.leadTimeDays),
      paymentTerms: v.paymentTerms,
      minOrderEur: String(v.minOrderEur),
      notes: v.notes,
      active: v.active,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    try {
      const payload = {
        name: editing.name.trim(),
        contactName: editing.contactName.trim(),
        phone: editing.phone.trim(),
        email: editing.email.trim(),
        afm: editing.afm.trim(),
        category: editing.category,
        leadTimeDays: parseInt(editing.leadTimeDays, 10) || 1,
        paymentTerms: editing.paymentTerms.trim(),
        minOrderEur: parseFloat(editing.minOrderEur.replace(',', '.')) || 0,
        notes: editing.notes.trim(),
        active: editing.active,
      };
      if (editing.id) {
        await api.updateVendor(editing.id, payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Ο προμηθευτής ενημερώθηκε!' : 'Vendor updated!' });
      } else {
        await api.createVendor(payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Νέος προμηθευτής προστέθηκε!' : 'Vendor created!' });
      }
      setEditing(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDelete = async (v: Vendor) => {
    if (!window.confirm(lang === 'el' ? `Διαγραφή προμηθευτή "${v.name}";` : `Delete vendor "${v.name}"?`)) {
      return;
    }
    try {
      await api.deleteVendor(v.id);
      showToast({ type: 'info', title: lang === 'el' ? 'Ο προμηθευτής διαγράφηκε' : 'Vendor deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const exportVendorsCsv = () => {
    const headers = ['Όνομα', 'Επαφή', 'Τηλέφωνο', 'Email', 'Α.Φ.Μ.', 'Κατηγορία', 'Χρόνος Παράδοσης (Ημ.)', 'Όροι Πληρωμής', 'Ελάχιστη Παραγγελία (€)', 'Σημειώσεις'];
    const esc = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.map(esc).join(','),
      ...vendors.map((v) =>
        [v.name, v.contactName, v.phone, v.email, v.afm, v.category, v.leadTimeDays, v.paymentTerms, v.minOrderEur.toFixed(2), v.notes]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roastline-vendors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-3.5 sm:p-4 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'el' ? 'Αναζήτηση προμηθευτή, Α.Φ.Μ., τηλ...' : 'Search vendor, AFM, phone...'}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50 text-xs focus:bg-white focus:border-[#b86f2d] focus:outline-none"
            />
          </div>
          <span className="text-xs font-semibold text-zinc-500">
            {vendors.length} {lang === 'el' ? 'προμηθευτές' : 'vendors'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={exportVendorsCsv}
            className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Εξαγωγή CSV' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'el' ? 'Νέος Προμηθευτής' : 'New Vendor'}</span>
          </button>
        </div>
      </div>

      {/* Vendors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((v) => {
          const linkedItems = ingredients.filter((i) => i.vendorId === v.id || (!i.vendorId && i.supplier === v.name));
          const lowItems = linkedItems.filter((i) => i.currentStock <= i.minThreshold);
          const catMeta = VENDOR_CATEGORIES.find((c) => c.id === v.category);

          return (
            <div
              key={v.id}
              className={`bg-white rounded-2xl border p-4 shadow-2xs flex flex-col justify-between gap-3 ${
                v.active ? 'border-stone-200' : 'border-stone-200 opacity-60'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-amber-600 shrink-0" />
                      <h3 className="font-extrabold text-sm text-stone-950">{v.name}</h3>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                        {catMeta ? (lang === 'el' ? catMeta.el : catMeta.en) : v.category}
                      </span>
                      {v.afm && (
                        <span className="text-[10px] font-mono-num text-stone-500">Α.Φ.Μ. {v.afm}</span>
                      )}
                      {lowItems.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                          <AlertTriangle className="w-3 h-3" />
                          {lowItems.length} {lang === 'el' ? 'χαμηλά' : 'low'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 cursor-pointer"
                      title={lang === 'el' ? 'Επεξεργασία' : 'Edit'}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-700 cursor-pointer"
                      title={t(lang, 'delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#faf8f5] rounded-xl p-3 border border-stone-200/70 space-y-1 text-xs text-stone-700">
                  {v.contactName && (
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-stone-400" />
                      <span className="font-semibold">{v.contactName}</span>
                    </div>
                  )}
                  {v.phone && (
                    <div className="flex items-center gap-2 font-mono-num">
                      <Phone className="w-3.5 h-3.5 text-stone-400" />
                      <span>{v.phone}</span>
                    </div>
                  )}
                  {v.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-stone-400" />
                      <span className="truncate">{v.email}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center">
                  <div className="bg-stone-50 rounded-lg p-1.5 border border-stone-200/70">
                    <div className="text-stone-400">{lang === 'el' ? 'Παράδοση' : 'Lead Time'}</div>
                    <div className="font-mono-num font-bold text-stone-800">{v.leadTimeDays}d</div>
                  </div>
                  <div className="bg-stone-50 rounded-lg p-1.5 border border-stone-200/70">
                    <div className="text-stone-400">{lang === 'el' ? 'Ελάχ. Παρ.' : 'Min Order'}</div>
                    <div className="font-mono-num font-bold text-stone-800">{formatEur(v.minOrderEur, lang)}</div>
                  </div>
                  <div className="bg-stone-50 rounded-lg p-1.5 border border-stone-200/70">
                    <div className="text-stone-400">{lang === 'el' ? 'Πληρωμή' : 'Terms'}</div>
                    <div className="font-bold text-stone-800 truncate">{v.paymentTerms || '—'}</div>
                  </div>
                </div>

                {/* Linked Ingredients */}
                <div>
                  <div className="text-[10px] font-bold text-stone-400 uppercase mb-1">
                    {lang === 'el' ? 'Συνδεδεμένα Υλικά' : 'Supplied Ingredients'} ({linkedItems.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {linkedItems.slice(0, 6).map((i) => (
                      <span
                        key={i.id}
                        className={`text-[10px] px-2 py-0.5 rounded-md border font-medium ${
                          i.currentStock <= i.minThreshold
                            ? 'bg-red-50 border-red-200 text-red-700 font-bold'
                            : 'bg-stone-50 border-stone-200 text-stone-700'
                        }`}
                      >
                        {loc(lang, i.nameEl, i.nameEn)}
                      </span>
                    ))}
                    {linkedItems.length > 6 && (
                      <span className="text-[10px] text-stone-400 px-1">+{linkedItems.length - 6}</span>
                    )}
                  </div>
                </div>

                {v.notes && <p className="text-[11px] text-stone-500 italic">{v.notes}</p>}
              </div>

              {/* Per-Vendor CSV Purchase Sheet Download */}
              <div className="pt-2.5 border-t border-stone-100 flex items-center gap-2">
                <a
                  href={api.inventoryCsvUrl('all', v.id)}
                  download
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-[11px] font-bold flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'el' ? 'Όλα (CSV)' : 'All CSV'}</span>
                </a>
                <a
                  href={api.inventoryCsvUrl('low', v.id)}
                  download
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-extrabold flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'el' ? 'Χαμηλά (CSV)' : 'Low CSV'}</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Vendor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in"
          >
            <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Truck className="w-4 h-4 text-[#d49b57]" />
                  <span>
                    {editing.id
                      ? lang === 'el' ? 'Επεξεργασία Προμηθευτή' : 'Edit Vendor'
                      : lang === 'el' ? 'Νέος Προμηθευτής' : 'New Vendor'}
                  </span>
                </div>
                <button type="button" onClick={() => setEditing(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Επωνυμία Προμηθευτή' : 'Vendor Name'}</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Υπεύθυνος Επικοινωνίας' : 'Contact Person'}</label>
                <input
                  value={editing.contactName}
                  onChange={(e) => setEditing({ ...editing, contactName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Α.Φ.Μ.</label>
                <input
                  value={editing.afm}
                  onChange={(e) => setEditing({ ...editing, afm: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Τηλέφωνο' : 'Phone'}</label>
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Email</label>
                <input
                  type="email"
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Κατηγορία' : 'Category'}</label>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value as Vendor['category'] })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                >
                  {VENDOR_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{lang === 'el' ? c.el : c.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όροι Πληρωμής' : 'Payment Terms'}</label>
                <input
                  value={editing.paymentTerms}
                  onChange={(e) => setEditing({ ...editing, paymentTerms: e.target.value })}
                  placeholder="30 ημέρες / Μετρητά"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Χρόνος Παράδοσης (Ημ.)' : 'Lead Time (Days)'}</label>
                <input
                  type="number"
                  min="0"
                  value={editing.leadTimeDays}
                  onChange={(e) => setEditing({ ...editing, leadTimeDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Ελάχιστη Παραγγελία (€)' : 'Min Order (€)'}</label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  value={editing.minOrderEur}
                  onChange={(e) => setEditing({ ...editing, minOrderEur: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Σημειώσεις / Ημέρες Παράδοσης' : 'Notes / Delivery Schedule'}</label>
                <textarea
                  rows={2}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <label className="sm:col-span-2 inline-flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#b86f2d] w-4 h-4"
                />
                <span>{lang === 'el' ? 'Ενεργός Προμηθευτής' : 'Active Vendor'}</span>
              </label>
            </div>

            <div className="px-5 sm:px-6 py-4 pb-safe-sm sm:pb-4 border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button type="submit" className="btn-tactile px-6 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold cursor-pointer">
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
