import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Minus,
  Package,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  computeItemRequirements,
  evaluateOptionAvailability,
  findBestAvailableSelections,
  formatEur,
  getDefaultSelections,
  type CartItemDraft,
  type MenuItem,
  type OrderType,
  type SelectedModifierInput,
  type StockMap,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { loc, t } from '../../i18n/translations';

interface Props {
  menuItem: MenuItem;
  orderType: OrderType;
  availableStock: StockMap;
  initialDraft?: CartItemDraft | null;
  onClose: () => void;
  onConfirm: (draft: Omit<CartItemDraft, 'draftId'>, existingDraftId?: string) => void;
}

export function ProductCustomizerModal({
  menuItem,
  orderType,
  availableStock,
  initialDraft,
  onClose,
  onConfirm,
}: Props) {
  const { lang, modifierGroups, ingredients } = useStore();

  const groupLookup = useMemo(() => buildModifierGroupLookup(modifierGroups), [modifierGroups]);
  const ingredientLookup = useMemo(() => buildIngredientLookup(ingredients), [ingredients]);

  const attachedGroups = useMemo(
    () => menuItem.modifierGroupIds.map((id) => groupLookup.get(id)).filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [menuItem.modifierGroupIds, groupLookup]
  );

  const [quantity, setQuantity] = useState<number>(initialDraft?.quantity ?? 1);
  const [notes, setNotes] = useState<string>(initialDraft?.notes ?? '');
  const [selections, setSelections] = useState<SelectedModifierInput[]>(() => {
    if (initialDraft?.selections) return initialDraft.selections;
    return (
      findBestAvailableSelections(menuItem, orderType, groupLookup, ingredientLookup, availableStock) ??
      getDefaultSelections(menuItem, groupLookup)
    );
  });

  const breakdown = useMemo(
    () =>
      computeItemRequirements(
        menuItem,
        selections,
        quantity,
        orderType,
        groupLookup,
        ingredientLookup,
        availableStock
      ),
    [menuItem, selections, quantity, orderType, groupLookup, ingredientLookup, availableStock]
  );

  const isSweetnessZero = useMemo(() => {
    for (const sel of selections) {
      const g = groupLookup.get(sel.groupId);
      if (g?.role === 'sweetness_level') {
        const opt = g.options.find((o) => o.id === sel.optionId);
        if (opt?.multiplierValue === 0) return true;
      }
    }
    return false;
  }, [selections, groupLookup]);

  const handleSingleSelect = (groupId: string, optionId: string) => {
    setSelections((prev) => [...prev.filter((s) => s.groupId !== groupId), { groupId, optionId, qty: 1 }]);
  };

  const handleMultiToggle = (groupId: string, optionId: string, maxSelect: number) => {
    setSelections((prev) => {
      const exists = prev.some((s) => s.groupId === groupId && s.optionId === optionId);
      if (exists) {
        return prev.filter((s) => !(s.groupId === groupId && s.optionId === optionId));
      }
      const currentInGroup = prev.filter((s) => s.groupId === groupId).length;
      if (maxSelect > 0 && currentInGroup >= maxSelect) return prev;
      return [...prev, { groupId, optionId, qty: 1 }];
    });
  };

  const handleStepperChange = (groupId: string, optionId: string, nextQty: number) => {
    setSelections((prev) => {
      const filtered = prev.filter((s) => !(s.groupId === groupId && s.optionId === optionId));
      if (nextQty <= 0) return filtered;
      return [...filtered, { groupId, optionId, qty: nextQty }];
    });
  };

  const getSelectedQty = (groupId: string, optionId: string): number => {
    return selections.find((s) => s.groupId === groupId && s.optionId === optionId)?.qty ?? 0;
  };

  const handleSubmit = () => {
    if (!breakdown.canFulfill) return;
    // Strip sugar_type selection if sweetness is Σκέτος (0) to keep tickets super clean
    const cleanSelections = selections.filter((s) => {
      const g = groupLookup.get(s.groupId);
      if (g?.role === 'sugar_type' && isSweetnessZero) return false;
      return s.qty > 0;
    });
    onConfirm(
      {
        menuItemId: menuItem.id,
        quantity,
        selections: cleanSelections,
        notes: notes.trim(),
      },
      initialDraft?.draftId
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
      <div className="bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-zinc-200/80 w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
          <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-3" />
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: menuItem.accentColor }}
                />
                <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                  {loc(lang, menuItem.nameEl, menuItem.nameEn)}
                </h2>
              </div>
              {(menuItem.descriptionEl || menuItem.descriptionEn) && (
                <p className="text-xs text-zinc-400 mt-1">
                  {loc(lang, menuItem.descriptionEl, menuItem.descriptionEn)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-zinc-300 cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modifier Groups */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 md:p-6 space-y-4 sm:space-y-5 bg-[#f7f6f3]">
          {attachedGroups.map((group) => {
            // Hide Sugar Type when Σκέτος (0 sugar) is selected
            if (group.role === 'sugar_type' && isSweetnessZero) {
              return null;
            }

            return (
              <div key={group.id} className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-bold text-stone-900">
                    {loc(lang, group.nameEl, group.nameEn)}
                  </h3>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      group.required
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {group.required ? t(lang, 'required') : t(lang, 'optional')}
                  </span>
                </div>

                {group.selectionType === 'single' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {group.options.map((opt) => {
                      const selected = getSelectedQty(group.id, opt.id) > 0;
                      const avail = evaluateOptionAvailability(
                        menuItem,
                        group,
                        opt,
                        selections,
                        quantity,
                        orderType,
                        groupLookup,
                        ingredientLookup,
                        availableStock
                      );
                      const disabled = !avail.available && !selected;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleSingleSelect(group.id, opt.id)}
                          className={`text-left px-3 py-2.5 rounded-xl border-2 transition flex flex-col justify-between ${
                            selected
                              ? 'border-amber-500 bg-amber-50 text-stone-900 shadow-xs'
                              : disabled
                              ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed opacity-70'
                              : 'border-stone-200 bg-white hover:border-amber-300 text-stone-800 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-xs font-bold leading-snug">
                              {loc(lang, opt.nameEl, opt.nameEn)}
                            </span>
                            {selected && <Check className="w-4 h-4 text-amber-600 shrink-0" />}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-1">
                            {opt.priceDelta > 0 ? (
                              <span className="text-[11px] font-mono-num font-semibold text-amber-700">
                                +{formatEur(opt.priceDelta, lang)}
                              </span>
                            ) : (
                              <span className="text-[11px] text-stone-400">—</span>
                            )}
                            {disabled && avail.missingIngredient && (
                              <span className="text-[10px] font-semibold text-red-600 truncate">
                                {avail.missingIngredient.available}
                                {avail.missingIngredient.unit}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {group.selectionType === 'multiple' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {group.options.map((opt) => {
                      const selected = getSelectedQty(group.id, opt.id) > 0;
                      const avail = evaluateOptionAvailability(
                        menuItem,
                        group,
                        opt,
                        selections,
                        quantity,
                        orderType,
                        groupLookup,
                        ingredientLookup,
                        availableStock
                      );
                      const disabled = !avail.available && !selected;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleMultiToggle(group.id, opt.id, group.maxSelect)}
                          className={`text-left px-3 py-2.5 rounded-xl border-2 transition flex flex-col justify-between ${
                            selected
                              ? 'border-emerald-500 bg-emerald-50 text-stone-900'
                              : disabled
                              ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed opacity-70'
                              : 'border-stone-200 bg-white hover:border-stone-300 text-stone-800 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-xs font-bold leading-snug">
                              {loc(lang, opt.nameEl, opt.nameEn)}
                            </span>
                            {selected && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-1">
                            {opt.priceDelta > 0 ? (
                              <span className="text-[11px] font-mono-num font-semibold text-emerald-700">
                                +{formatEur(opt.priceDelta, lang)}
                              </span>
                            ) : (
                              <span className="text-[11px] text-stone-400">{lang === 'el' ? 'Δωρεάν' : 'Free'}</span>
                            )}
                            {disabled && (
                              <span className="text-[10px] font-semibold text-red-600">
                                {t(lang, 'outOfStock')}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {group.selectionType === 'stepper' && (
                  <div className="space-y-2">
                    {group.options.map((opt) => {
                      const currentQty = getSelectedQty(group.id, opt.id);
                      const avail = evaluateOptionAvailability(
                        menuItem,
                        group,
                        opt,
                        selections,
                        quantity,
                        orderType,
                        groupLookup,
                        ingredientLookup,
                        availableStock
                      );
                      const maxAllowed = Math.max(currentQty, avail.maxSelectableQty);

                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                            currentQty > 0
                              ? 'border-amber-400 bg-amber-50/70'
                              : 'border-stone-200 bg-stone-50/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-stone-900">
                              {loc(lang, opt.nameEl, opt.nameEn)}
                            </div>
                            <div className="text-[11px] text-stone-500 flex items-center gap-2">
                              <span className="font-mono-num text-amber-700 font-semibold">
                                +{formatEur(opt.priceDelta, lang)} / {lang === 'el' ? 'δόση' : 'unit'}
                              </span>
                              {avail.maxSelectableQty === 0 && currentQty === 0 && (
                                <span className="text-red-600 font-semibold">{t(lang, 'outOfStock')}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={currentQty <= 0}
                              onClick={() => handleStepperChange(group.id, opt.id, currentQty - 1)}
                              className="w-8 h-8 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-sm font-extrabold font-mono-num">
                              {currentQty}
                            </span>
                            <button
                              type="button"
                              disabled={currentQty >= maxAllowed}
                              onClick={() => handleStepperChange(group.id, opt.id, currentQty + 1)}
                              className="w-8 h-8 rounded-lg border border-amber-400 bg-amber-500 hover:bg-amber-600 disabled:bg-stone-200 disabled:border-stone-200 disabled:text-stone-400 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Special Notes */}
          <div className="bg-white rounded-2xl border border-stone-200/90 p-4">
            <label className="block text-xs font-bold text-stone-700 mb-2">
              {lang === 'el' ? 'Ειδικές Οδηγίες (Κουζίνα / Barista)' : 'Special Instructions (KDS)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t(lang, 'itemNotesPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm"
            />
          </div>

          {/* Live Ingredient Consumption Preview */}
          <div className="bg-stone-900 text-stone-200 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
                <Package className="w-4 h-4" />
                <span>{t(lang, 'recipeIngredientsUsed')}</span>
              </div>
              <span className="text-[11px] font-mono-num text-stone-400">
                max: {breakdown.maxMakeableQty > 99 ? '99+' : breakdown.maxMakeableQty}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {breakdown.totalIngredients.map((u) => {
                const ing = ingredientLookup.get(u.ingredientId);
                const avail = availableStock[u.ingredientId] ?? 0;
                const short = avail + 1e-9 < u.quantity;
                return (
                  <span
                    key={u.ingredientId}
                    className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg font-medium border ${
                      short
                        ? 'bg-red-500/20 border-red-500/40 text-red-300'
                        : 'bg-stone-800 border-stone-700 text-stone-200'
                    }`}
                  >
                    <span>{ing ? loc(lang, ing.nameEl, ing.nameEn) : u.ingredientId}</span>
                    <strong className="font-mono-num text-amber-300">
                      {u.quantity}
                      {ing?.unit}
                    </strong>
                    <span className="text-stone-400 font-mono-num text-[10px]">
                      /{Math.floor(avail)}
                      {ing?.unit}
                    </span>
                  </span>
                );
              })}
            </div>

            {!breakdown.canFulfill && (
              <div className="mt-3 flex items-center gap-2 text-xs text-red-300 bg-red-500/15 border border-red-500/30 rounded-xl px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {t(lang, 'missing')}:{' '}
                  {breakdown.missingIngredients
                    .map((m) => `${loc(lang, m.nameEl, m.nameEn)} (${m.available}/${m.required}${m.unit})`)
                    .join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200/80 flex items-center justify-between gap-3">
          {/* Item Qty Stepper */}
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs font-semibold text-zinc-500 uppercase">{t(lang, 'quantity')}</span>
            <div className="flex items-center gap-1.5 bg-zinc-100 p-1 rounded-xl">
              <button
                type="button"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="btn-tactile w-8 h-8 rounded-lg bg-white shadow-2xs hover:bg-zinc-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-7 text-center font-bold font-mono-num text-sm">{quantity}</span>
              <button
                type="button"
                disabled={quantity >= breakdown.maxMakeableQty}
                onClick={() => setQuantity((q) => Math.min(breakdown.maxMakeableQty, q + 1))}
                className="btn-tactile w-8 h-8 rounded-lg bg-white shadow-2xs hover:bg-zinc-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={!breakdown.canFulfill}
            onClick={handleSubmit}
            className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-2xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] hover:from-[#b87638] hover:to-[#9e5d22] disabled:from-zinc-300 disabled:to-zinc-300 disabled:text-zinc-500 text-white font-semibold text-xs sm:text-sm shadow-sm cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">{initialDraft ? t(lang, 'updateCart') : t(lang, 'addToCart')}</span>
            <span className="font-mono-num bg-black/15 px-2 py-0.5 rounded-lg shrink-0">
              {formatEur(breakdown.totalPrice, lang)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
