import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

interface Props {
  onClose: () => void;
}

export function QuickWastageModal({ onClose }: Props) {
  const { lang, ingredients, currentStaff, showToast } = useStore();
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id ?? '');
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selected = ingredients.find((i) => i.id === ingredientId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(qty.replace(',', '.'));
    if (!selected || !Number.isFinite(amount) || amount <= 0 || submitting) return;
    setSubmitting(true);
    try {
      await api.adjustStock(selected.id, {
        delta: -Math.abs(amount),
        reason: 'wastage',
        note: note.trim() || (lang === 'el' ? 'Καταγραφή φύρας από KDS' : 'Logged wastage from KDS'),
        staffId: currentStaff?.id ?? undefined,
        staffName: currentStaff?.name ?? undefined,
      });
      showToast({
        type: 'warning',
        title: lang === 'el' ? 'Η φύρα καταχωρήθηκε στην αποθήκη' : 'Wastage deducted from inventory',
        description: `-${amount}${selected.unit} ${loc(lang, selected.nameEl, selected.nameEn)}`,
      });
      onClose();
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-backdrop-in">
      <form
        onSubmit={handleSubmit}
        className="bg-[#15151b] text-zinc-100 border border-white/10 rounded-t-[28px] sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-modal-in"
      >
        <div className="px-5 pt-3 sm:py-4 pb-4 border-b border-white/[0.08]">
          <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#d49b57] font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              <span>{t(lang, 'reportWastage')}</span>
            </div>
            <button type="button" onClick={onClose} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-400 mb-1.5">
              {lang === 'el' ? 'Υλικό Αποθήκης' : 'Ingredient'}
            </label>
            <select
              value={ingredientId}
              onChange={(e) => setIngredientId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-700 text-sm text-white focus:border-amber-500 focus:outline-none"
            >
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {loc(lang, i.nameEl, i.nameEn)} ({i.currentStock}
                  {i.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-400 mb-1.5">
              {t(lang, 'quantity')} ({selected?.unit ?? ''})
            </label>
            <input
              type="number"
              step="any"
              min="0.1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-700 text-sm font-mono-num font-bold text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-400 mb-1.5">
              {lang === 'el' ? 'Αιτία / Σημείωση' : 'Reason / Note'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={lang === 'el' ? 'π.χ. Χυμένο γάλα, λάθος εκχύλιση...' : 'e.g. Spilled milk, dropped pastry...'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-700 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="px-5 py-4 pb-safe-sm sm:pb-4 border-t border-white/[0.08] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold cursor-pointer"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-tactile inline-flex items-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'wastage')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
