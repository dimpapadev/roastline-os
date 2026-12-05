import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatEur,
  type Ingredient,
  type IngredientCategory,
  type IngredientUnit,
  type InventoryMovement,
  type MovementReason,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

const CATEGORIES: { id: 'ALL' | IngredientCategory; el: string; en: string }[] = [
  { id: 'ALL', el: 'Όλα', en: 'All' },
  { id: 'coffee', el: 'Καφέδες', en: 'Coffee' },
  { id: 'dairy', el: 'Γαλακτοκομικά', en: 'Dairy & Alt' },
  { id: 'sweeteners', el: 'Γλυκαντικά', en: 'Sweeteners' },
  { id: 'syrups', el: 'Σιρόπια & Πάγος', en: 'Syrups & Ice' },
  { id: 'beverages', el: 'Φρούτα & Ποτά', en: 'Fresh & Drinks' },
  { id: 'bakery', el: 'Αρτοποιείο', en: 'Bakery' },
  { id: 'kitchen', el: 'Κουζίνα', en: 'Kitchen' },
  { id: 'packaging', el: 'Συσκευασία', en: 'Packaging' },
];

export function InventoryManager() {
  const { lang, ingredients, vendors, currentStaff, showToast } = useStore();
  const [catFilter, setCatFilter] = useState<'ALL' | IngredientCategory>('ALL');
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [showLedger, setShowLedger] = useState(false);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);

  // Adjust / Restock / Wastage Modal
  const [adjustModal, setAdjustModal] = useState<{
    ingredient: Ingredient;
    mode: 'restock' | 'wastage' | 'adjustment';
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');

  // Full Create / Edit Ingredient Modal
  const [editModal, setEditModal] = useState<{
    id?: string;
    sku: string;
    nameEl: string;
    nameEn: string;
    category: IngredientCategory;
    unit: IngredientUnit;
    currentStock: string;
    minThreshold: string;
    parLevel: string;
    costPerUnit: string;
    vendorId: string;
    supplier: string;
  } | null>(null);

  useEffect(() => {
    if (showLedger) {
      api.listMovements(120).then(setMovements).catch(() => {});
    }
  }, [showLedger, ingredients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ingredients.filter((i) => {
      if (catFilter !== 'ALL' && i.category !== catFilter) return false;
      if (lowOnly && i.currentStock > i.minThreshold) return false;
      if (q) {
        const hay = `${i.nameEl} ${i.nameEn} ${i.sku} ${i.supplier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ingredients, catFilter, lowOnly, search]);

  const totalInventoryValue = useMemo(
    () => ingredients.reduce((sum, i) => sum + i.currentStock * i.costPerUnit, 0),
    [ingredients]
  );

  const openAdjust = (ingredient: Ingredient, mode: 'restock' | 'wastage' | 'adjustment') => {
    setAdjustModal({ ingredient, mode });
    if (mode === 'restock') {
      const suggested = Math.max(1, Math.round(ingredient.parLevel - ingredient.currentStock));
      setAdjustAmount(String(suggested > 0 ? suggested : ingredient.parLevel || 100));
      setAdjustNote(
        lang === 'el'
          ? `Παραλαβή από ${ingredient.supplier || 'προμηθευτή'}`
          : `Restock from ${ingredient.supplier || 'supplier'}`
      );
    } else if (mode === 'wastage') {
      setAdjustAmount(ingredient.unit === 'pcs' ? '1' : '100');
      setAdjustNote('');
    } else {
      setAdjustAmount('0');
      setAdjustNote(lang === 'el' ? 'Απογραφή αποθήκης' : 'Stocktake adjustment');
    }
  };

  const openCreateIngredient = () => {
    setEditModal({
      sku: '',
      nameEl: '',
      nameEn: '',
      category: 'coffee',
      unit: 'g',
      currentStock: '1000',
      minThreshold: '200',
      parLevel: '2000',
      costPerUnit: '0.02',
      vendorId: vendors[0]?.id ?? '',
      supplier: vendors[0]?.name ?? '',
    });
  };

  const openEditIngredient = (item: Ingredient) => {
    setEditModal({
      id: item.id,
      sku: item.sku,
      nameEl: item.nameEl,
      nameEn: item.nameEn,
      category: item.category,
      unit: item.unit,
      currentStock: String(item.currentStock),
      minThreshold: String(item.minThreshold),
      parLevel: String(item.parLevel),
      costPerUnit: String(item.costPerUnit),
      vendorId: item.vendorId ?? '',
      supplier: item.supplier,
    });
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    const raw = parseFloat(adjustAmount.replace(',', '.'));
    if (!Number.isFinite(raw) || raw === 0) return;

    const delta =
      adjustModal.mode === 'restock'
        ? Math.abs(raw)
        : adjustModal.mode === 'wastage'
        ? -Math.abs(raw)
        : raw;

    try {
      await api.adjustStock(adjustModal.ingredient.id, {
        delta,
        reason: adjustModal.mode,
        note: adjustNote.trim(),
        staffId: currentStaff?.id ?? undefined,
        staffName: currentStaff?.name ?? undefined,
      });
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Το απόθεμα ενημερώθηκε' : 'Inventory updated',
        description: `${delta > 0 ? '+' : ''}${delta}${adjustModal.ingredient.unit} ${loc(
          lang,
          adjustModal.ingredient.nameEl,
          adjustModal.ingredient.nameEn
        )}`,
      });
      setAdjustModal(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const submitEditOrCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal || !editModal.sku.trim() || !editModal.nameEl.trim()) return;
    try {
      const payload = {
        sku: editModal.sku,
        nameEl: editModal.nameEl,
        nameEn: editModal.nameEn || editModal.nameEl,
        category: editModal.category,
        unit: editModal.unit,
        currentStock: parseFloat(editModal.currentStock.replace(',', '.')) || 0,
        minThreshold: parseFloat(editModal.minThreshold.replace(',', '.')) || 0,
        parLevel: parseFloat(editModal.parLevel.replace(',', '.')) || 0,
        costPerUnit: parseFloat(editModal.costPerUnit.replace(',', '.')) || 0,
        vendorId: editModal.vendorId || null,
        supplier: editModal.supplier,
        staffId: currentStaff?.id ?? undefined,
        staffName: currentStaff?.name ?? undefined,
      };
      if (editModal.id) {
        await api.updateIngredient(editModal.id, payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Το υλικό ενημερώθηκε!' : 'Ingredient updated!' });
      } else {
        await api.createIngredient(payload);
        showToast({ type: 'success', title: lang === 'el' ? 'Νέο υλικό προστέθηκε!' : 'Ingredient added!' });
      }
      setEditModal(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDeleteIngredient = async (item: Ingredient) => {
    if (
      !window.confirm(
        lang === 'el'
          ? `Οριστική διαγραφή υλικού "${item.nameEl}" από την αποθήκη;`
          : `Permanently delete ingredient "${item.nameEn}"?`
      )
    ) {
      return;
    }
    try {
      await api.deleteIngredient(item.id);
      showToast({ type: 'info', title: lang === 'el' ? 'Το υλικό διαγράφηκε' : 'Ingredient deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const reasonLabel = (r: MovementReason) => {
    const map: Record<MovementReason, [string, string, string]> = {
      order_deduction: ['Παραγγελία', 'Order', 'bg-blue-100 text-blue-800'],
      restock: ['Ανεφοδιασμός', 'Restock', 'bg-emerald-100 text-emerald-800'],
      wastage: ['Φύρα', 'Wastage', 'bg-red-100 text-red-800'],
      adjustment: ['Διόρθωση', 'Adjustment', 'bg-stone-200 text-stone-800'],
      void_restore: ['Επιστροφή Ακύρ.', 'Void Restore', 'bg-amber-100 text-amber-800'],
    };
    const [el, en, cls] = map[r];
    return { label: lang === 'el' ? el : en, cls };
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-3.5 sm:p-4 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'el' ? 'Αναζήτηση υλικού, SKU ή προμηθευτή...' : 'Search ingredient, SKU, vendor...'}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50 text-xs focus:bg-white focus:border-[#b86f2d] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setLowOnly((v) => !v)}
            className={`btn-tactile px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              lowOnly
                ? 'bg-rose-50 border-rose-300 text-rose-700'
                : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Μόνο Χαμηλά' : 'Low Stock Only'}</span>
          </button>

          <div className="px-3 py-2 rounded-xl bg-zinc-100/90 text-xs font-medium text-zinc-700">
            {lang === 'el' ? 'Αξία:' : 'Value:'}{' '}
            <strong className="font-mono-num text-zinc-950">{formatEur(totalInventoryValue, lang)}</strong>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={api.inventoryCsvUrl('all')}
            download
            className="btn-tactile px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'CSV (Όλα)' : 'CSV (All)'}</span>
          </a>
          <a
            href={api.inventoryCsvUrl('low')}
            download
            className="btn-tactile px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'CSV (Χαμηλά)' : 'CSV (Low)'}</span>
          </a>

          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className={`btn-tactile px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              showLedger ? 'bg-[#141418] text-white border-[#141418]' : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{t(lang, 'movementLedger')}</span>
          </button>

          <button
            type="button"
            onClick={openCreateIngredient}
            className="btn-tactile px-4 py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addIngredient')}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      {!showLedger && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`btn-tactile px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                catFilter === c.id
                  ? 'bg-[#141418] text-white'
                  : 'bg-white border border-zinc-200/80 text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              {lang === 'el' ? c.el : c.en}
            </button>
          ))}
        </div>
      )}

      {/* Main Content */}
      {showLedger ? (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">{lang === 'el' ? 'Ώρα' : 'Time'}</th>
                  <th className="px-4 py-3">{lang === 'el' ? 'Υλικό' : 'Ingredient'}</th>
                  <th className="px-4 py-3">{lang === 'el' ? 'Τύπος' : 'Reason'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Μεταβολή' : 'Delta'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Νέο Υπόλοιπο' : 'New Stock'}</th>
                  <th className="px-4 py-3">{lang === 'el' ? 'Σημείωση / Χρήστης' : 'Note / Staff'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {movements.map((m) => {
                  const rl = reasonLabel(m.reason);
                  return (
                    <tr key={m.id} className="hover:bg-stone-50">
                      <td className="px-4 py-2.5 font-mono-num text-stone-500 whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleString('el-GR', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-stone-900">
                        {loc(lang, m.ingredientNameEl ?? '', m.ingredientNameEn ?? '')}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rl.cls}`}>{rl.label}</span>
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono-num font-extrabold ${m.delta > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {m.delta > 0 ? '+' : ''}
                        {m.delta} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-stone-800">
                        {m.newStock} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-stone-600">
                        <span>{m.note || '—'}</span>
                        {m.staffName && <span className="ml-2 text-stone-400">({m.staffName})</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => {
              const pct = Math.min(100, Math.round((item.currentStock / Math.max(1, item.parLevel)) * 100));
              const isOut = item.currentStock <= 0;
              const isLow = !isOut && item.currentStock <= item.minThreshold;
              return (
                <div key={item.id} className="bg-white rounded-2xl border border-zinc-200/80 p-3.5 shadow-card space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-zinc-900 truncate">{loc(lang, item.nameEl, item.nameEn)}</div>
                      <div className="text-[11px] text-zinc-400 font-mono-num truncate">
                        {item.sku} {item.supplier ? `• ${item.supplier}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num">
                      <div className="font-bold text-sm text-zinc-950">
                        {item.currentStock} {item.unit}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        min {item.minThreshold} / par {item.parLevel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isOut ? 'bg-rose-500' : isLow ? 'bg-[#c58242]' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.max(isOut ? 0 : 4, pct)}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full font-mono-num ${
                        isOut ? 'bg-rose-50 text-rose-700' : isLow ? 'bg-[#f9efe5] text-[#8f4f1c]' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {isOut ? '0%' : `${pct}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-zinc-100">
                    <button
                      type="button"
                      onClick={() => openAdjust(item, 'restock')}
                      className="btn-tactile flex-1 py-2 px-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>{t(lang, 'restock')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAdjust(item, 'wastage')}
                      className="btn-tactile p-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/80 cursor-pointer"
                      title={t(lang, 'wastage')}
                    >
                      <ArrowDownCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openAdjust(item, 'adjustment')}
                      className="btn-tactile p-2 rounded-xl bg-zinc-100 text-zinc-700 cursor-pointer"
                      title={t(lang, 'adjust')}
                    >
                      <Sliders className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditIngredient(item)}
                      className="btn-tactile p-2 rounded-xl bg-[#f9efe5] text-[#8f4f1c] cursor-pointer"
                      title={lang === 'el' ? 'Επεξεργασία' : 'Edit'}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteIngredient(item)}
                      className="btn-tactile p-2 rounded-xl bg-zinc-100 text-zinc-500 hover:text-rose-700 cursor-pointer"
                      title={t(lang, 'delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden md:block bg-white rounded-2xl border border-zinc-200/80 overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">{lang === 'el' ? 'Υλικό / Προμηθευτής' : 'Ingredient / Vendor'}</th>
                  <th className="px-4 py-3">{t(lang, 'stockHealth')}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Διαθέσιμο' : 'Current'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Όριο / Στόχος' : 'Min / Par'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Κόστος / Μον.' : 'Unit Cost'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Ενέργειες' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((item) => {
                  const pct = Math.min(100, Math.round((item.currentStock / Math.max(1, item.parLevel)) * 100));
                  const isOut = item.currentStock <= 0;
                  const isLow = !isOut && item.currentStock <= item.minThreshold;
                  return (
                    <tr key={item.id} className="hover:bg-[#faf8f5]">
                      <td className="px-4 py-3">
                        <div className="font-bold text-stone-900">{loc(lang, item.nameEl, item.nameEn)}</div>
                        <div className="text-[10px] text-stone-400 font-mono-num">
                          {item.sku} {item.supplier ? `• ${item.supplier}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 w-44">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isOut ? 'bg-red-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.max(isOut ? 0 : 4, pct)}%` }}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isOut ? 'bg-red-100 text-red-700' : isLow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isOut ? '0%' : `${pct}%`}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-extrabold text-sm text-stone-950">
                        {item.currentStock} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-stone-500">
                        {item.minThreshold} / {item.parLevel} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-stone-700">
                        {item.costPerUnit.toFixed(4)}€/{item.unit}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openAdjust(item, 'restock')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold cursor-pointer"
                            title={t(lang, 'restock')}
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">{t(lang, 'restock')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjust(item, 'wastage')}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 cursor-pointer"
                            title={t(lang, 'wastage')}
                          >
                            <ArrowDownCircle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjust(item, 'adjustment')}
                            className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                            title={t(lang, 'adjust')}
                          >
                            <Sliders className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditIngredient(item)}
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                            title={lang === 'el' ? 'Επεξεργασία Υλικού' : 'Edit Ingredient'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIngredient(item)}
                            className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-700 cursor-pointer"
                            title={t(lang, 'delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      {/* Restock / Wastage / Adjustment Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <form onSubmit={submitAdjust} className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-md overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm truncate">
                  {adjustModal.mode === 'restock' ? t(lang, 'restock') : adjustModal.mode === 'wastage' ? t(lang, 'wastage') : t(lang, 'adjust')}{' '}
                  — {loc(lang, adjustModal.ingredient.nameEl, adjustModal.ingredient.nameEn)}
                </div>
                <button type="button" onClick={() => setAdjustModal(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-stone-50 rounded-xl p-3 flex justify-between text-xs">
                <span className="text-stone-500">{lang === 'el' ? 'Τρέχον Απόθεμα' : 'Current Stock'}</span>
                <strong className="font-mono-num">
                  {adjustModal.ingredient.currentStock} {adjustModal.ingredient.unit}
                </strong>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {t(lang, 'quantity')} ({adjustModal.ingredient.unit}){' '}
                  {adjustModal.mode === 'adjustment' && (lang === 'el' ? '(+ ή -)' : '(+ or -)')}
                </label>
                <input
                  type="number"
                  step="any"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono-num font-bold text-base focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">{lang === 'el' ? 'Σημείωση' : 'Note'}</label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="px-5 py-4 pb-safe-sm sm:pb-4 border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustModal(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button type="submit" className="btn-tactile px-5 py-2.5 sm:py-2 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer">
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Create / Edit Ingredient Modal (with Vendor Selection) */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
          <form onSubmit={submitEditOrCreate} className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Package className="w-4 h-4 text-[#d49b57]" />
                  <span>
                    {editModal.id
                      ? lang === 'el' ? 'Επεξεργασία Υλικού Αποθήκης' : 'Edit Ingredient'
                      : t(lang, 'addIngredient')}
                  </span>
                </div>
                <button type="button" onClick={() => setEditModal(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-stone-600 mb-1">SKU</label>
                <input
                  required
                  value={editModal.sku}
                  onChange={(e) => setEditModal({ ...editModal, sku: e.target.value })}
                  placeholder="SYR-010"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Κατηγορία' : 'Category'}</label>
                <select
                  value={editModal.category}
                  onChange={(e) => setEditModal({ ...editModal, category: e.target.value as IngredientCategory })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                >
                  {CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                    <option key={c.id} value={c.id}>{lang === 'el' ? c.el : c.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Ελληνικά)' : 'Name (Greek)'}</label>
                <input
                  required
                  value={editModal.nameEl}
                  onChange={(e) => setEditModal({ ...editModal, nameEl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Αγγλικά)' : 'Name (English)'}</label>
                <input
                  value={editModal.nameEn}
                  onChange={(e) => setEditModal({ ...editModal, nameEn: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Μονάδα' : 'Unit'}</label>
                <select
                  value={editModal.unit}
                  onChange={(e) => setEditModal({ ...editModal, unit: e.target.value as IngredientUnit })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                >
                  <option value="g">g (γραμμάρια)</option>
                  <option value="ml">ml (χιλιοστόλιτρα)</option>
                  <option value="pcs">pcs (τεμάχια)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Τρέχον Απόθεμα' : 'Current Stock'}</label>
                <input
                  type="number"
                  step="any"
                  value={editModal.currentStock}
                  onChange={(e) => setEditModal({ ...editModal, currentStock: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Ελάχιστο Όριο' : 'Min Threshold'}</label>
                <input
                  type="number"
                  step="any"
                  value={editModal.minThreshold}
                  onChange={(e) => setEditModal({ ...editModal, minThreshold: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Στόχος (Par Level)' : 'Par Level'}</label>
                <input
                  type="number"
                  step="any"
                  value={editModal.parLevel}
                  onChange={(e) => setEditModal({ ...editModal, parLevel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Κόστος / Μονάδα (€)' : 'Cost / Unit (€)'}</label>
                <input
                  type="number"
                  step="0.0001"
                  value={editModal.costPerUnit}
                  onChange={(e) => setEditModal({ ...editModal, costPerUnit: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Προμηθευτής (Vendor)' : 'Vendor'}</label>
                <select
                  value={editModal.vendorId}
                  onChange={(e) => {
                    const v = vendors.find((x) => x.id === e.target.value);
                    setEditModal({ ...editModal, vendorId: e.target.value, supplier: v ? v.name : editModal.supplier });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                >
                  <option value="">{lang === 'el' ? '— Χωρίς συνδεδεμένο προμηθευτή —' : '— No linked vendor —'}</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="px-5 py-4 pb-safe-sm sm:pb-4 border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditModal(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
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
