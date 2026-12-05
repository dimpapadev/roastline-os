import React, { useMemo, useState } from 'react';
import {
  Coffee,
  Edit3,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatEur,
  roundCurrency,
  type MenuItem,
  type ModifierGroup,
  type ModifierGroupRole,
  type ModifierSelectionType,
  type RecipeIngredient,
  type VatCategory,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';

export function MenuRecipeBuilder() {
  const { lang, menuItems, categories, departments, modifierGroups, ingredients, showToast } = useStore();
  const [subTab, setSubTab] = useState<'products' | 'modifiers' | 'categories'>('products');
  const [catForm, setCatForm] = useState<{ id?: string; nameEl: string; nameEn: string; sortOrder: string }>({
    nameEl: '',
    nameEn: '',
    sortOrder: '10',
  });

  // Product Editor state
  const [editingItem, setEditingItem] = useState<{
    id?: string;
    categoryId: string;
    departmentId: string;
    nameEl: string;
    nameEn: string;
    descriptionEl: string;
    descriptionEn: string;
    prepNotesEl: string;
    prepNotesEn: string;
    prepTimeMinutes: string;
    basePrice: string;
    vatCategory: VatCategory;
    accentColor: string;
    active: boolean;
    recipe: RecipeIngredient[];
    modifierGroupIds: string[];
  } | null>(null);

  // Modifier Group Editor state
  const [editingGroup, setEditingGroup] = useState<{
    id?: string;
    nameEl: string;
    nameEn: string;
    selectionType: ModifierSelectionType;
    role: ModifierGroupRole;
    required: boolean;
    minSelect: number;
    maxSelect: number;
    options: {
      id?: string;
      nameEl: string;
      nameEn: string;
      priceDelta: number;
      sizeMultiplier: number | null;
      multiplierValue: number | null;
      isDefault: boolean;
      maxQty: number;
      ingredients: { ingredientId: string; quantity: number; scalesWithSize: boolean }[];
    }[];
  } | null>(null);

  const ingMap = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const computeBaseRecipeCost = (recipe: RecipeIngredient[]) =>
    roundCurrency(
      recipe.reduce((sum, r) => {
        if (r.takeawayOnly) return sum;
        const ing = ingMap.get(r.ingredientId);
        return sum + (ing ? ing.costPerUnit * r.quantity : 0);
      }, 0)
    );

  const openNewProduct = () => {
    setEditingItem({
      categoryId: categories[0]?.id ?? '',
      departmentId: departments[0]?.id ?? '',
      nameEl: '',
      nameEn: '',
      descriptionEl: '',
      descriptionEn: '',
      prepNotesEl: '',
      prepNotesEn: '',
      prepTimeMinutes: '3',
      basePrice: '3.80',
      vatCategory: 'coffee_beverage',
      accentColor: '#b45309',
      active: true,
      recipe: ingredients[0] ? [{ ingredientId: ingredients[0].id, quantity: 18, scalesWithSize: true, takeawayOnly: false }] : [],
      modifierGroupIds: [],
    });
  };

  const openEditProduct = (item: MenuItem) => {
    setEditingItem({
      id: item.id,
      categoryId: item.categoryId,
      departmentId: item.departmentId,
      nameEl: item.nameEl,
      nameEn: item.nameEn,
      descriptionEl: item.descriptionEl,
      descriptionEn: item.descriptionEn,
      prepNotesEl: item.prepNotesEl ?? '',
      prepNotesEn: item.prepNotesEn ?? '',
      prepTimeMinutes: String(item.prepTimeMinutes ?? 3),
      basePrice: String(item.basePrice),
      vatCategory: item.vatCategory,
      accentColor: item.accentColor,
      active: item.active,
      recipe: item.recipe.map((r) => ({ ...r })),
      modifierGroupIds: [...item.modifierGroupIds],
    });
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.nameEl.trim()) return;
    try {
      await api.saveMenuItem({
        id: editingItem.id,
        categoryId: editingItem.categoryId,
        departmentId: editingItem.departmentId,
        nameEl: editingItem.nameEl,
        nameEn: editingItem.nameEn || editingItem.nameEl,
        descriptionEl: editingItem.descriptionEl,
        descriptionEn: editingItem.descriptionEn,
        prepNotesEl: editingItem.prepNotesEl,
        prepNotesEn: editingItem.prepNotesEn,
        prepTimeMinutes: parseInt(editingItem.prepTimeMinutes, 10) || 3,
        basePrice: parseFloat(editingItem.basePrice.replace(',', '.')) || 0,
        vatCategory: editingItem.vatCategory,
        accentColor: editingItem.accentColor,
        active: editingItem.active,
        recipe: editingItem.recipe,
        modifierGroupIds: editingItem.modifierGroupIds,
      });
      showToast({ type: 'success', title: lang === 'el' ? 'Το προϊόν αποθηκεύτηκε!' : 'Product saved!' });
      setEditingItem(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await api.deleteMenuItem(id);
      showToast({ type: 'info', title: lang === 'el' ? 'Το προϊόν διαγράφηκε' : 'Product deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const openNewGroup = () => {
    setEditingGroup({
      nameEl: '',
      nameEn: '',
      selectionType: 'multiple',
      role: 'standard',
      required: false,
      minSelect: 0,
      maxSelect: 3,
      options: [
        {
          nameEl: '',
          nameEn: '',
          priceDelta: 0.5,
          sizeMultiplier: null,
          multiplierValue: null,
          isDefault: false,
          maxQty: 1,
          ingredients: ingredients[0] ? [{ ingredientId: ingredients[0].id, quantity: 10, scalesWithSize: false }] : [],
        },
      ],
    });
  };

  const openEditGroup = (g: ModifierGroup) => {
    setEditingGroup({
      id: g.id,
      nameEl: g.nameEl,
      nameEn: g.nameEn,
      selectionType: g.selectionType,
      role: g.role,
      required: g.required,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      options: g.options.map((o) => ({
        id: o.id,
        nameEl: o.nameEl,
        nameEn: o.nameEn,
        priceDelta: o.priceDelta,
        sizeMultiplier: o.sizeMultiplier,
        multiplierValue: o.multiplierValue,
        isDefault: o.isDefault,
        maxQty: o.maxQty,
        ingredients: o.ingredients.map((oi) => ({
          ingredientId: oi.ingredientId,
          quantity: oi.quantity,
          scalesWithSize: oi.scalesWithSize,
        })),
      })),
    });
  };

  const saveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup || !editingGroup.nameEl.trim()) return;
    try {
      await api.saveModifierGroup({
        ...editingGroup,
        options: editingGroup.options.filter((o) => o.nameEl.trim() !== '') as unknown as ModifierGroup['options'],
      });
      showToast({ type: 'success', title: lang === 'el' ? 'Η ομάδα επιλογών αποθηκεύτηκε!' : 'Modifier group saved!' });
      setEditingGroup(null);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDeleteGroup = async (id: string) => {
    if (!window.confirm(lang === 'el' ? 'Διαγραφή ομάδας επιλογών;' : 'Delete modifier group?')) return;
    try {
      await api.deleteModifierGroup(id);
      showToast({ type: 'info', title: lang === 'el' ? 'Η ομάδα επιλογών διαγράφηκε' : 'Modifier group deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.nameEl.trim()) return;
    try {
      await api.saveCategory({
        id: catForm.id,
        nameEl: catForm.nameEl,
        nameEn: catForm.nameEn || catForm.nameEl,
        sortOrder: parseInt(catForm.sortOrder, 10) || 10,
      });
      showToast({ type: 'success', title: lang === 'el' ? 'Η κατηγορία αποθηκεύτηκε!' : 'Category saved!' });
      setCatForm({ nameEl: '', nameEn: '', sortOrder: '10' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await api.deleteCategory(id);
      showToast({ type: 'info', title: lang === 'el' ? 'Η κατηγορία διαγράφηκε' : 'Category deleted' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-stone-200 p-3.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer ${
              subTab === 'products' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Coffee className="w-4 h-4" />
            <span>
              {lang === 'el' ? 'Προϊόντα & Συνταγές' : 'Products & Recipes'} ({menuItems.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('modifiers')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer ${
              subTab === 'modifiers' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>
              {lang === 'el' ? 'Ομάδες Επιλογών (Modifiers)' : 'Modifier Groups'} ({modifierGroups.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer ${
              subTab === 'categories' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <span>
              {lang === 'el' ? 'Κατηγορίες Μενού' : 'Menu Categories'} ({categories.length})
            </span>
          </button>
        </div>

        {subTab !== 'categories' && (
          <button
            type="button"
            onClick={subTab === 'products' ? openNewProduct : openNewGroup}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{subTab === 'products' ? t(lang, 'newProduct') : t(lang, 'newModifierGroup')}</span>
          </button>
        )}
      </div>

      {/* Products List */}
      {subTab === 'products' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {menuItems.map((item) => {
            const dept = deptMap.get(item.departmentId);
            const cat = catMap.get(item.categoryId);
            const cost = computeBaseRecipeCost(item.recipe);
            const netEstimate = item.basePrice / (item.vatCategory === 'food_bakery' ? 1.13 : 1.24);
            const marginPct = netEstimate > 0 ? Math.round(((netEstimate - cost) / netEstimate) * 100) : 0;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: dept?.color || '#d97706' }}
                        >
                          {dept ? loc(lang, dept.nameEl, dept.nameEn) : ''}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                          {cat ? loc(lang, cat.nameEl, cat.nameEn) : ''}
                        </span>
                      </div>
                      <h4 className="mt-2 font-extrabold text-sm text-stone-900">
                        {loc(lang, item.nameEl, item.nameEn)}
                      </h4>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-base font-black text-stone-950">{formatEur(item.basePrice, lang)}</div>
                      <div className="text-[10px] text-emerald-700 font-bold">
                        {t(lang, 'recipeCost')}: {formatEur(cost, lang)} ({marginPct}%)
                      </div>
                    </div>
                  </div>

                  {/* Base Recipe Pills */}
                  <div className="mt-3 flex flex-wrap gap-1">
                    {item.recipe.map((r, idx) => {
                      const ing = ingMap.get(r.ingredientId);
                      return (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-[#faf8f5] border border-stone-200 text-stone-700 font-medium"
                        >
                          {ing ? loc(lang, ing.nameEl, ing.nameEn) : r.ingredientId}:{' '}
                          <strong className="font-mono-num">
                            {r.quantity}
                            {ing?.unit}
                          </strong>
                          {r.takeawayOnly ? ' (Takeaway)' : ''}
                        </span>
                      );
                    })}
                  </div>

                  {item.modifierGroupIds.length > 0 && (
                    <div className="mt-2 text-[10px] text-stone-500">
                      <strong className="text-stone-700">{item.modifierGroupIds.length}</strong>{' '}
                      {lang === 'el' ? 'ομάδες επιλογών συνδεδεμένες' : 'modifier groups linked'}
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-stone-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEditProduct(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-amber-100 text-stone-800 text-xs font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Συνταγή & Επιλογές' : 'Edit Recipe'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(item.id)}
                    className="p-1.5 rounded-xl bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modifier Groups Grid */}
      {subTab === 'modifiers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {modifierGroups.map((g) => (
            <div key={g.id} className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-sm text-stone-900">{loc(lang, g.nameEl, g.nameEn)}</h4>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 uppercase">
                      {g.selectionType}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">
                      {g.role}
                    </span>
                    {g.required && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                        {t(lang, 'required')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditGroup(g)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-amber-100 text-stone-800 text-xs font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Επεξεργασία' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(g.id)}
                    className="p-1.5 rounded-xl bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {g.options.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#faf8f5] border border-stone-200/70 text-xs"
                  >
                    <div className="font-semibold text-stone-900">
                      {loc(lang, opt.nameEl, opt.nameEn)}
                      {opt.priceDelta > 0 && (
                        <span className="ml-1.5 font-mono-num text-amber-700">+{formatEur(opt.priceDelta, lang)}</span>
                      )}
                      {opt.sizeMultiplier != null && (
                        <span className="ml-1.5 font-mono-num text-blue-700">({opt.sizeMultiplier}x)</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {opt.ingredients.map((oi, i) => {
                        const ing = ingMap.get(oi.ingredientId);
                        return (
                          <span key={i} className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-600">
                            {ing ? loc(lang, ing.nameEl, ing.nameEn) : oi.ingredientId}{' '}
                            {oi.replacesIngredientId ? '⇄' : `${oi.quantity}${ing?.unit}`}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Categories Full CRUD */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 overflow-hidden shadow-card">
            {categories.map((cat) => (
              <div key={cat.id} className="px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-stone-900">{cat.nameEl}</div>
                  <div className="text-[11px] text-stone-500">
                    {cat.nameEn} • {lang === 'el' ? 'Σειρά:' : 'Order:'} {cat.sortOrder}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatForm({ id: cat.id, nameEl: cat.nameEl, nameEn: cat.nameEn, sortOrder: String(cat.sortOrder) })}
                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleSaveCategory} className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit shadow-card">
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-sm text-stone-900">
                {catForm.id ? (lang === 'el' ? 'Επεξεργασία Κατηγορίας' : 'Edit Category') : lang === 'el' ? 'Νέα Κατηγορία Μενού' : 'New Menu Category'}
              </h4>
              {catForm.id && (
                <button type="button" onClick={() => setCatForm({ nameEl: '', nameEn: '', sortOrder: '10' })} className="text-stone-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div>
              <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Ελληνικά)' : 'Name (EL)'}</label>
              <input required value={catForm.nameEl} onChange={(e) => setCatForm({ ...catForm, nameEl: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Αγγλικά)' : 'Name (EN)'}</label>
              <input value={catForm.nameEn} onChange={(e) => setCatForm({ ...catForm, nameEn: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Σειρά Εμφάνισης' : 'Sort Order'}</label>
              <input type="number" value={catForm.sortOrder} onChange={(e) => setCatForm({ ...catForm, sortOrder: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-extrabold cursor-pointer">
              {t(lang, 'save')}
            </button>
          </form>
        </div>
      )}

      {/* Product & Recipe Editor Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
          <form
            onSubmit={saveProduct}
            className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in"
          >
            <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">
                  {editingItem.id ? t(lang, 'editProduct') : t(lang, 'newProduct')}
                </h3>
                <button type="button" onClick={() => setEditingItem(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs bg-[#f7f6f3]">
              <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Ελληνικά)' : 'Name (Greek)'}</label>
                  <input
                    required
                    value={editingItem.nameEl}
                    onChange={(e) => setEditingItem({ ...editingItem, nameEl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα (Αγγλικά)' : 'Name (English)'}</label>
                  <input
                    value={editingItem.nameEn}
                    onChange={(e) => setEditingItem({ ...editingItem, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Κατηγορία Μενού' : 'Category'}</label>
                  <select
                    value={editingItem.categoryId}
                    onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{loc(lang, c.nameEl, c.nameEn)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Τμήμα Προετοιμασίας (KDS)' : 'Target Station'}</label>
                  <select
                    value={editingItem.departmentId}
                    onChange={(e) => setEditingItem({ ...editingItem, departmentId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{loc(lang, d.nameEl, d.nameEn)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Βασική Τιμή (€ με ΦΠΑ)' : 'Base Price (€)'}</label>
                  <input
                    type="number"
                    step="0.10"
                    value={editingItem.basePrice}
                    onChange={(e) => setEditingItem({ ...editingItem, basePrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Κατηγορία ΦΠΑ (Ελλάδα)' : 'Greek VAT Tier'}</label>
                  <select
                    value={editingItem.vatCategory}
                    onChange={(e) => setEditingItem({ ...editingItem, vatCategory: e.target.value as VatCategory })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    <option value="coffee_beverage">{lang === 'el' ? 'Καφές / Ρόφημα (24% Σάλα / 13% Πακέτο)' : 'Coffee/Drink (24% Dine-in / 13% Takeaway)'}</option>
                    <option value="food_bakery">{lang === 'el' ? 'Φαγητό / Αρτοποιείο (13%)' : 'Food / Bakery (13%)'}</option>
                  </select>
                </div>
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100">
                  <div className="sm:col-span-9">
                    <label className="block font-bold text-stone-600 mb-1">
                      {lang === 'el' ? 'Οδηγίες Παρασκευής για Κουζίνα / Barista (KDS)' : 'Preparation Steps for Kitchen / Barista (KDS)'}
                    </label>
                    <textarea
                      rows={3}
                      value={editingItem.prepNotesEl}
                      onChange={(e) => setEditingItem({ ...editingItem, prepNotesEl: e.target.value, prepNotesEn: e.target.value })}
                      placeholder={lang === 'el' ? '1. Βήμα εκχύλισης / ψησίματος...\n2. Στήσιμο & γαρνιτούρα...' : '1. Prep step...\n2. Plating & garnish...'}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-stone-600 mb-1">
                      {lang === 'el' ? 'Χρόνος (λεπτά)' : 'Prep Time (min)'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={editingItem.prepTimeMinutes}
                      onChange={(e) => setEditingItem({ ...editingItem, prepTimeMinutes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Base Recipe Ingredients Builder */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-stone-900">
                      {lang === 'el' ? 'Βασική Συνταγή (Υλικά Αποθήκης)' : 'Base Recipe Ingredients'}
                    </h4>
                    <div className="text-[11px] text-emerald-700 font-mono-num font-bold">
                      {t(lang, 'recipeCost')}: {formatEur(computeBaseRecipeCost(editingItem.recipe), lang)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        ...editingItem,
                        recipe: [
                          ...editingItem.recipe,
                          { ingredientId: ingredients[0]?.id ?? '', quantity: 10, scalesWithSize: false, takeawayOnly: false },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Προσθήκη Υλικού' : 'Add Ingredient'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {editingItem.recipe.map((rec, idx) => {
                    const ing = ingMap.get(rec.ingredientId);
                    return (
                      <div key={idx} className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-[#faf8f5] border border-stone-200">
                        <select
                          value={rec.ingredientId}
                          onChange={(e) => {
                            const next = [...editingItem.recipe];
                            next[idx] = { ...rec, ingredientId: e.target.value };
                            setEditingItem({ ...editingItem, recipe: next });
                          }}
                          className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                        >
                          {ingredients.map((i) => (
                            <option key={i.id} value={i.id}>
                              {loc(lang, i.nameEl, i.nameEn)} ({i.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          value={rec.quantity}
                          onChange={(e) => {
                            const next = [...editingItem.recipe];
                            next[idx] = { ...rec, quantity: parseFloat(e.target.value) || 0 };
                            setEditingItem({ ...editingItem, recipe: next });
                          }}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-mono-num font-bold"
                        />
                        <span className="text-stone-500 font-mono-num w-7">{ing?.unit}</span>
                        <label className="inline-flex items-center gap-1 text-[11px]">
                          <input
                            type="checkbox"
                            checked={rec.scalesWithSize}
                            onChange={(e) => {
                              const next = [...editingItem.recipe];
                              next[idx] = { ...rec, scalesWithSize: e.target.checked };
                              setEditingItem({ ...editingItem, recipe: next });
                            }}
                          />
                          <span>{lang === 'el' ? 'Κλιμάκωση' : 'Scales'}</span>
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px]">
                          <input
                            type="checkbox"
                            checked={Boolean(rec.takeawayOnly)}
                            onChange={(e) => {
                              const next = [...editingItem.recipe];
                              next[idx] = { ...rec, takeawayOnly: e.target.checked };
                              setEditingItem({ ...editingItem, recipe: next });
                            }}
                          />
                          <span>Takeaway</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingItem({
                              ...editingItem,
                              recipe: editingItem.recipe.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1.5 rounded-lg bg-white hover:bg-red-50 text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Linked Modifier Groups */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
                <h4 className="font-extrabold text-stone-900">
                  {lang === 'el' ? 'Επιλογές Προσαρμογής (Modifier Groups)' : 'Attached Modifier Groups'}
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {modifierGroups.map((g) => {
                    const checked = editingItem.modifierGroupIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer ${
                          checked ? 'border-amber-500 bg-amber-50 font-bold' : 'border-stone-200 bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditingItem({
                              ...editingItem,
                              modifierGroupIds: checked
                                ? editingItem.modifierGroupIds.filter((id) => id !== g.id)
                                : [...editingItem.modifierGroupIds, g.id],
                            })
                          }
                          className="accent-amber-500"
                        />
                        <span className="truncate">{loc(lang, g.nameEl, g.nameEn)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingItem(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button type="submit" className="btn-tactile px-6 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-semibold cursor-pointer">
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modifier Group Editor Modal */}
      {editingGroup && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 md:p-6 animate-backdrop-in">
          <form
            onSubmit={saveGroup}
            className="bg-white rounded-t-[28px] sm:rounded-3xl border border-zinc-200/80 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in"
          >
            <div className="px-5 sm:px-6 pt-3 sm:py-4 pb-4 bg-[#0f0f13] text-white">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">
                  {editingGroup.id ? t(lang, 'editModifierGroup') : t(lang, 'newModifierGroup')}
                </h3>
                <button type="button" onClick={() => setEditingGroup(null)} className="btn-tactile p-1.5 rounded-lg bg-white/[0.08] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs bg-[#f7f6f3]">
              <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα Ομάδας (EL)' : 'Group Name (EL)'}</label>
                  <input
                    required
                    value={editingGroup.nameEl}
                    onChange={(e) => setEditingGroup({ ...editingGroup, nameEl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Όνομα Ομάδας (EN)' : 'Group Name (EN)'}</label>
                  <input
                    value={editingGroup.nameEn}
                    onChange={(e) => setEditingGroup({ ...editingGroup, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Τύπος Επιλογής' : 'Selection Type'}</label>
                  <select
                    value={editingGroup.selectionType}
                    onChange={(e) => setEditingGroup({ ...editingGroup, selectionType: e.target.value as ModifierSelectionType })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    <option value="single">Single (1 επιλογή)</option>
                    <option value="multiple">Multiple (Πολλαπλές)</option>
                    <option value="stepper">Stepper (Ποσότητα 0..N)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Ρόλος' : 'Role'}</label>
                  <select
                    value={editingGroup.role}
                    onChange={(e) => setEditingGroup({ ...editingGroup, role: e.target.value as ModifierGroupRole })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300"
                  >
                    <option value="standard">Standard</option>
                    <option value="size">Size (Κλιμάκωση)</option>
                    <option value="milk">Milk / Foam</option>
                    <option value="sweetness_level">Sweetness Level</option>
                    <option value="sugar_type">Sugar Type</option>
                    <option value="bean">Coffee Bean</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={editingGroup.required}
                      onChange={(e) => setEditingGroup({ ...editingGroup, required: e.target.checked })}
                    />
                    <span>{t(lang, 'required')}</span>
                  </label>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-stone-900">{lang === 'el' ? 'Επιλογές & Κατανάλωση Υλικών' : 'Options & Linked Ingredients'}</h4>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingGroup({
                        ...editingGroup,
                        options: [
                          ...editingGroup.options,
                          {
                            nameEl: '',
                            nameEn: '',
                            priceDelta: 0,
                            sizeMultiplier: null,
                            multiplierValue: null,
                            isDefault: false,
                            maxQty: editingGroup.selectionType === 'stepper' ? 4 : 1,
                            ingredients: [],
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Νέα Επιλογή' : 'Add Option'}</span>
                  </button>
                </div>

                {editingGroup.options.map((opt, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#f9f8f6] border border-zinc-200 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        placeholder="Όνομα (EL)"
                        value={opt.nameEl}
                        onChange={(e) => {
                          const opts = [...editingGroup.options];
                          opts[idx] = { ...opt, nameEl: e.target.value };
                          setEditingGroup({ ...editingGroup, options: opts });
                        }}
                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white"
                      />
                      <input
                        placeholder="Name (EN)"
                        value={opt.nameEn}
                        onChange={(e) => {
                          const opts = [...editingGroup.options];
                          opts[idx] = { ...opt, nameEn: e.target.value };
                          setEditingGroup({ ...editingGroup, options: opts });
                        }}
                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white"
                      />
                      <input
                        type="number"
                        step="0.10"
                        placeholder="+€"
                        value={opt.priceDelta}
                        onChange={(e) => {
                          const opts = [...editingGroup.options];
                          opts[idx] = { ...opt, priceDelta: parseFloat(e.target.value) || 0 };
                          setEditingGroup({ ...editingGroup, options: opts });
                        }}
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white font-mono-num"
                      />
                      <div className="sm:col-span-2 flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const opts = [...editingGroup.options];
                            opts[idx] = {
                              ...opt,
                              ingredients: [
                                ...opt.ingredients,
                                { ingredientId: ingredients[0]?.id ?? '', quantity: 15, scalesWithSize: false },
                              ],
                            };
                            setEditingGroup({ ...editingGroup, options: opts });
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold cursor-pointer"
                          title="Link ingredient"
                        >
                          +Υλικό
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingGroup({
                              ...editingGroup,
                              options: editingGroup.options.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1.5 rounded-lg bg-white hover:bg-red-50 text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {opt.ingredients.map((oi, oiIdx) => (
                      <div key={oiIdx} className="flex items-center gap-2 pl-4">
                        <select
                          value={oi.ingredientId}
                          onChange={(e) => {
                            const opts = [...editingGroup.options];
                            const ings = [...opt.ingredients];
                            ings[oiIdx] = { ...oi, ingredientId: e.target.value };
                            opts[idx] = { ...opt, ingredients: ings };
                            setEditingGroup({ ...editingGroup, options: opts });
                          }}
                          className="flex-1 px-2 py-1 rounded-lg border border-stone-300 bg-white"
                        >
                          {ingredients.map((i) => (
                            <option key={i.id} value={i.id}>
                              {loc(lang, i.nameEl, i.nameEn)} ({i.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          value={oi.quantity}
                          onChange={(e) => {
                            const opts = [...editingGroup.options];
                            const ings = [...opt.ingredients];
                            ings[oiIdx] = { ...oi, quantity: parseFloat(e.target.value) || 0 };
                            opts[idx] = { ...opt, ingredients: ings };
                            setEditingGroup({ ...editingGroup, options: opts });
                          }}
                          className="w-20 px-2 py-1 rounded-lg border border-stone-300 bg-white font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const opts = [...editingGroup.options];
                            opts[idx] = { ...opt, ingredients: opt.ingredients.filter((_, k) => k !== oiIdx) };
                            setEditingGroup({ ...editingGroup, options: opts });
                          }}
                          className="p-1 text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 pb-safe-sm sm:pb-4 bg-white border-t border-zinc-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingGroup(null)} className="btn-tactile px-4 py-2.5 sm:py-2 rounded-xl bg-zinc-100 text-xs font-semibold cursor-pointer">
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
