import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Coffee,
  CreditCard,
  Edit3,
  PackageX,
  Plus,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  buildStockMap,
  computeItemRequirements,
  computeRemainingStockAfterCart,
  evaluateProductAvailability,
  findBestAvailableSelections,
  formatEur,
  getGreekVatRate,
  roundCurrency,
  splitGrossAmount,
  type CartItemDraft,
  type FloorTable,
  type MenuItem,
  type Order,
  type OrderType,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, t } from '../../i18n/translations';
import { ProductCustomizerModal } from './ProductCustomizerModal';

interface Props {
  orderType: OrderType;
  table: FloorTable | null;
  existingOrder: Order | null;
  onBack: () => void;
  onOrderSubmitted: (order: Order, openPayment: boolean) => void;
}

export function OrderComposer({ orderType, table, existingOrder, onBack, onOrderSubmitted }: Props) {
  const { lang, categories, menuItems, modifierGroups, ingredients, departments, currentStaff, showToast } =
    useStore();

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItemDraft[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [customizingItem, setCustomizingItem] = useState<{
    item: MenuItem;
    draft?: CartItemDraft | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ingLookup = useMemo(() => buildIngredientLookup(ingredients), [ingredients]);
  const grpLookup = useMemo(() => buildModifierGroupLookup(modifierGroups), [modifierGroups]);
  const menuLookup = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const deptLookup = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const baseStock = useMemo(() => buildStockMap(ingredients), [ingredients]);

  // Cart-aware remaining stock (updates instantly as items are added!)
  const remainingStock = useMemo(
    () => computeRemainingStockAfterCart(baseStock, cart, orderType, menuLookup, grpLookup, ingLookup),
    [baseStock, cart, orderType, menuLookup, grpLookup, ingLookup]
  );

  // Stock available when editing a specific draft item (excludes that draft's own reservation)
  const stockForModal = useMemo(() => {
    if (!customizingItem?.draft) return remainingStock;
    return computeRemainingStockAfterCart(
      baseStock,
      cart,
      orderType,
      menuLookup,
      grpLookup,
      ingLookup,
      customizingItem.draft.draftId
    );
  }, [customizingItem, remainingStock, baseStock, cart, orderType, menuLookup, grpLookup, ingLookup]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (!item.active) return false;
      if (selectedCategory !== 'ALL' && item.categoryId !== selectedCategory) return false;
      if (q) {
        const hay = `${item.nameEl} ${item.nameEn} ${item.descriptionEl} ${item.descriptionEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, selectedCategory, search]);

  const handleProductClick = (item: MenuItem) => {
    const avail = evaluateProductAvailability(item, orderType, grpLookup, ingLookup, remainingStock);
    if (!avail.available) return;

    // If product has modifier groups, open deep customizer; otherwise quick-add to cart!
    if (item.modifierGroupIds.length > 0) {
      setCustomizingItem({ item, draft: null });
      return;
    }

    const defaultSel =
      findBestAvailableSelections(item, orderType, grpLookup, ingLookup, remainingStock) ?? [];
    setCart((prev) => {
      const existing = prev.find(
        (c) => c.menuItemId === item.id && c.selections.length === 0 && c.notes === ''
      );
      if (existing) {
        return prev.map((c) =>
          c.draftId === existing.draftId ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          menuItemId: item.id,
          quantity: 1,
          selections: defaultSel,
          notes: '',
        },
      ];
    });
  };

  const handleConfirmCustomItem = (draftData: Omit<CartItemDraft, 'draftId'>, existingDraftId?: string) => {
    if (existingDraftId) {
      setCart((prev) =>
        prev.map((c) => (c.draftId === existingDraftId ? { ...draftData, draftId: existingDraftId } : c))
      );
    } else {
      setCart((prev) => [
        ...prev,
        {
          ...draftData,
          draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        },
      ]);
    }
    setCustomizingItem(null);
  };

  // Compute cart lines + live Greek VAT 13%/24% totals
  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let netTotal = 0;
    let vat13 = 0;
    let vat24 = 0;

    const lines = cart
      .map((draft) => {
        const item = menuLookup.get(draft.menuItemId);
        if (!item) return null;
        const breakdown = computeItemRequirements(
          item,
          draft.selections,
          draft.quantity,
          orderType,
          grpLookup,
          ingLookup,
          baseStock
        );
        const vatRate = getGreekVatRate(item.vatCategory, orderType);
        const { netAmount, vatAmount } = splitGrossAmount(breakdown.totalPrice, vatRate);
        subtotal = roundCurrency(subtotal + breakdown.totalPrice);
        netTotal = roundCurrency(netTotal + netAmount);
        if (Math.abs(vatRate - 0.24) < 0.01) vat24 = roundCurrency(vat24 + vatAmount);
        else vat13 = roundCurrency(vat13 + vatAmount);

        const selectionTags = draft.selections
          .map((sel) => {
            const g = grpLookup.get(sel.groupId);
            const o = g?.options.find((opt) => opt.id === sel.optionId);
            if (!o) return null;
            return `${sel.qty > 1 ? `${sel.qty}x ` : ''}${loc(lang, o.nameEl, o.nameEn)}`;
          })
          .filter((x): x is string => Boolean(x));

        return {
          draft,
          item,
          breakdown,
          vatRate,
          selectionTags,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return { lines, subtotal, netTotal, vat13, vat24 };
  }, [cart, menuLookup, orderType, grpLookup, ingLookup, baseStock, lang]);

  const handleSubmitOrder = async (openPayment: boolean) => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const order = await api.createOrder({
        existingOrderId: existingOrder?.id ?? null,
        orderType,
        tableId: table?.id ?? null,
        serverId: currentStaff?.id ?? null,
        serverName: currentStaff?.name ?? 'Staff',
        customerName: customerName.trim(),
        notes: orderNotes.trim(),
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          quantity: c.quantity,
          selections: c.selections,
          notes: c.notes,
        })),
      });
      setCart([]);
      showToast({
        type: 'success',
        title:
          lang === 'el'
            ? `Παραγγελία #${order.orderNumber} εστάλη στα τμήματα!`
            : `Order #${order.orderNumber} sent to departments!`,
        description: `${order.tableLabel} • ${formatEur(order.grandTotal, lang)}`,
      });
      onOrderSubmitted(order, openPayment);
    } catch (err) {
      showToast({
        type: 'error',
        title: lang === 'el' ? 'Αδυναμία αποστολής (έλλειψη αποθέματος)' : 'Cannot submit order (stock shortage)',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-[calc(100vh-3.75rem)] flex flex-col lg:flex-row overflow-hidden bg-[#faf8f5]">
      {/* Left / Main: Category Bar + Live Inventory-Aware Menu Grid */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Context Header */}
        <div className="bg-white border-b border-stone-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                    orderType === 'takeaway'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-blue-100 text-blue-900'
                  }`}
                >
                  {orderType === 'takeaway' ? (
                    <ShoppingBag className="w-3.5 h-3.5" />
                  ) : (
                    <UtensilsCrossed className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {table
                      ? loc(lang, table.nameEl, table.nameEn)
                      : t(lang, 'takeaway')}
                  </span>
                </span>
                {existingOrder && (
                  <span className="text-xs font-mono-num font-bold text-stone-500">
                    +{lang === 'el' ? 'Προσθήκη σε' : 'Adding to'} #{existingOrder.orderNumber}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                {orderType === 'dine_in' ? t(lang, 'vatNoteDineIn') : t(lang, 'vatNoteTakeaway')}
              </div>
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchMenu')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:border-amber-500 focus:outline-none text-xs font-medium"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="bg-white/80 border-b border-stone-200 px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
            }`}
          >
            {t(lang, 'allCategories')}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-stone-950 shadow-xs'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
              }`}
            >
              {loc(lang, cat.nameEl, cat.nameEn)}
            </button>
          ))}
        </div>

        {/* Menu Product Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredItems.map((item) => {
              const avail = evaluateProductAvailability(
                item,
                orderType,
                grpLookup,
                ingLookup,
                remainingStock
              );
              const dept = deptLookup.get(item.departmentId);
              const vatPct = Math.round(getGreekVatRate(item.vatCategory, orderType) * 100);
              const hasModifiers = item.modifierGroupIds.length > 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!avail.available}
                  onClick={() => handleProductClick(item)}
                  className={`group relative text-left rounded-2xl border p-3.5 transition-all flex flex-col justify-between min-h-[146px] ${
                    avail.available
                      ? 'bg-white border-stone-200 hover:border-amber-400 hover:shadow-md active:scale-[0.98] cursor-pointer'
                      : 'bg-stone-100 border-stone-200 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: dept?.color || '#b45309' }}
                      >
                        {dept ? loc(lang, dept.nameEl, dept.nameEn) : ''}
                      </span>
                      <span className="text-[10px] font-mono-num text-stone-400 font-semibold">
                        ΦΠΑ {vatPct}%
                      </span>
                    </div>

                    <h3 className="mt-2 font-extrabold text-sm text-stone-900 leading-snug group-hover:text-amber-700 transition">
                      {loc(lang, item.nameEl, item.nameEn)}
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-1 line-clamp-2 leading-relaxed">
                      {loc(lang, item.descriptionEl, item.descriptionEn)}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-stone-100 flex items-end justify-between gap-2">
                    <div>
                      <div className="text-base font-extrabold font-mono-num text-stone-950">
                        {formatEur(item.basePrice, lang)}
                      </div>
                      {!avail.available ? (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-red-600 mt-0.5">
                          <PackageX className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[130px]">
                            {avail.blockingIngredients[0]
                              ? `${t(lang, 'missing')}: ${loc(
                                  lang,
                                  avail.blockingIngredients[0].nameEl,
                                  avail.blockingIngredients[0].nameEn
                                )}`
                              : t(lang, 'outOfStock')}
                          </span>
                        </div>
                      ) : avail.lowStockWarning ? (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-amber-600 mt-0.5">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{t(lang, 'lowStockLeft', { n: avail.maxMakeableQty })}</span>
                        </div>
                      ) : null}
                    </div>

                    {avail.available && (
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition ${
                          hasModifiers
                            ? 'bg-amber-100 text-amber-800 group-hover:bg-amber-500 group-hover:text-stone-950'
                            : 'bg-stone-900 text-white group-hover:bg-amber-500 group-hover:text-stone-950'
                        }`}
                        title={hasModifiers ? 'Customize' : 'Quick Add'}
                      >
                        {hasModifiers ? (
                          <SlidersHorizontal className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Rail: Live Order Cart */}
      <aside className="w-full lg:w-[390px] xl:w-[420px] bg-white border-t lg:border-t-0 lg:border-l border-stone-200 flex flex-col shrink-0 shadow-xl">
        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4 text-amber-600" />
            <h2 className="font-extrabold text-sm text-stone-900">{t(lang, 'cartTitle')}</h2>
          </div>
          <span className="text-xs font-mono-num font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
            {cart.reduce((sum, c) => sum + c.quantity, 0)} {lang === 'el' ? 'είδη' : 'items'}
          </span>
        </div>

        {/* Cart Lines */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {cartSummary.lines.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 text-stone-400">
              <Coffee className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-xs font-medium">{t(lang, 'cartEmpty')}</p>
            </div>
          ) : (
            cartSummary.lines.map(({ draft, item, breakdown, selectionTags }) => (
              <div
                key={draft.draftId}
                className="rounded-2xl border border-stone-200 bg-[#faf8f5] p-3 hover:border-amber-300 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold font-mono-num bg-stone-900 text-white px-1.5 py-0.5 rounded-md">
                        {draft.quantity}x
                      </span>
                      <span className="text-sm font-bold text-stone-900 truncate">
                        {loc(lang, item.nameEl, item.nameEn)}
                      </span>
                    </div>
                    {selectionTags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {selectionTags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {draft.notes && (
                      <div className="mt-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-0.5 inline-block">
                        “{draft.notes}”
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold font-mono-num text-stone-900">
                      {formatEur(breakdown.totalPrice, lang)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setCustomizingItem({ item, draft })}
                        className="p-1.5 rounded-lg bg-white hover:bg-amber-50 border border-stone-200 text-stone-600 hover:text-amber-700 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((c) => c.draftId !== draft.draftId))}
                        className="p-1.5 rounded-lg bg-white hover:bg-red-50 border border-stone-200 text-stone-600 hover:text-red-600 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Order Metadata & Totals */}
        <div className="p-4 border-t border-stone-200 bg-stone-50 space-y-3">
          {orderType === 'takeaway' && (
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={t(lang, 'customerNamePlaceholder')}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:border-amber-500 focus:outline-none"
            />
          )}
          <input
            type="text"
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder={t(lang, 'orderNotesPlaceholder')}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:border-amber-500 focus:outline-none"
          />

          <div className="bg-white rounded-2xl border border-stone-200 p-3 space-y-1 text-xs">
            <div className="flex justify-between text-stone-500">
              <span>{t(lang, 'netValue')}</span>
              <span className="font-mono-num">{formatEur(cartSummary.netTotal, lang)}</span>
            </div>
            {cartSummary.vat13 > 0 && (
              <div className="flex justify-between text-stone-500">
                <span>{t(lang, 'vat13')}</span>
                <span className="font-mono-num">{formatEur(cartSummary.vat13, lang)}</span>
              </div>
            )}
            {cartSummary.vat24 > 0 && (
              <div className="flex justify-between text-stone-500">
                <span>{t(lang, 'vat24')}</span>
                <span className="font-mono-num">{formatEur(cartSummary.vat24, lang)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-stone-100 text-base font-extrabold text-stone-950">
              <span>{t(lang, 'totalPayable')}</span>
              <span className="font-mono-num">{formatEur(cartSummary.subtotal, lang)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={() => handleSubmitOrder(false)}
              className="py-3 px-4 rounded-2xl bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{existingOrder ? t(lang, 'addToExistingOrder') : t(lang, 'sendToDepartments')}</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={() => handleSubmitOrder(true)}
              className="py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:bg-stone-300 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-md shadow-amber-500/20"
            >
              <CreditCard className="w-4 h-4" />
              <span>{t(lang, 'sendAndPay')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Deep Customizer Modal */}
      {customizingItem && (
        <ProductCustomizerModal
          menuItem={customizingItem.item}
          orderType={orderType}
          availableStock={stockForModal}
          initialDraft={customizingItem.draft}
          onClose={() => setCustomizingItem(null)}
          onConfirm={handleConfirmCustomItem}
        />
      )}
    </div>
  );
}
