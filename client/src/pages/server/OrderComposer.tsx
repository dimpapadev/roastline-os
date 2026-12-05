import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronUp,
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
  X,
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
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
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

  const remainingStock = useMemo(
    () => computeRemainingStockAfterCart(baseStock, cart, orderType, menuLookup, grpLookup, ingLookup),
    [baseStock, cart, orderType, menuLookup, grpLookup, ingLookup]
  );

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

  const totalItemCount = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);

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
      setMobileCartOpen(false);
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

  const renderCartBody = () => (
    <>
      {/* Cart Lines */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {cartSummary.lines.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-6 text-zinc-400">
            <Coffee className="w-9 h-9 mb-2 opacity-25" />
            <p className="text-xs font-medium">{t(lang, 'cartEmpty')}</p>
          </div>
        ) : (
          cartSummary.lines.map(({ draft, item, breakdown, selectionTags }) => (
            <div
              key={draft.draftId}
              className="rounded-2xl border border-zinc-200/80 bg-[#f9f8f6] p-3 hover:border-[#d49b57]/60 transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold font-mono-num bg-[#141418] text-white px-1.5 py-0.5 rounded-md">
                      {draft.quantity}x
                    </span>
                    <span className="text-sm font-semibold text-zinc-900 truncate">
                      {loc(lang, item.nameEl, item.nameEn)}
                    </span>
                  </div>
                  {selectionTags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {selectionTags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white border border-zinc-200/80 text-zinc-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {draft.notes && (
                    <div className="mt-1.5 text-[11px] font-medium text-[#8f4f1c] bg-[#f9efe5] border border-[#d49b57]/35 rounded-lg px-2 py-0.5 inline-block">
                      “{draft.notes}”
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono-num text-zinc-950">
                    {formatEur(breakdown.totalPrice, lang)}
                  </div>
                  <div className="mt-1.5 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setCustomizingItem({ item, draft })}
                      className="btn-tactile p-1.5 rounded-lg bg-white hover:bg-[#f9efe5] border border-zinc-200 text-zinc-600 hover:text-[#8f4f1c] cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((c) => c.draftId !== draft.draftId))}
                      className="btn-tactile p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-zinc-200 text-zinc-600 hover:text-rose-600 cursor-pointer"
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
      <div className="p-4 pb-safe-sm lg:pb-4 border-t border-zinc-200/80 bg-zinc-50/80 space-y-3">
        {orderType === 'takeaway' && (
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={t(lang, 'customerNamePlaceholder')}
            className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs focus:border-[#b86f2d] focus:outline-none"
          />
        )}
        <input
          type="text"
          value={orderNotes}
          onChange={(e) => setOrderNotes(e.target.value)}
          placeholder={t(lang, 'orderNotesPlaceholder')}
          className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs focus:border-[#b86f2d] focus:outline-none"
        />

        <div className="bg-white rounded-2xl border border-zinc-200/80 p-3 space-y-1 text-xs">
          <div className="flex justify-between text-zinc-500">
            <span>{t(lang, 'netValue')}</span>
            <span className="font-mono-num">{formatEur(cartSummary.netTotal, lang)}</span>
          </div>
          {cartSummary.vat13 > 0 && (
            <div className="flex justify-between text-zinc-500">
              <span>{t(lang, 'vat13')}</span>
              <span className="font-mono-num">{formatEur(cartSummary.vat13, lang)}</span>
            </div>
          )}
          {cartSummary.vat24 > 0 && (
            <div className="flex justify-between text-zinc-500">
              <span>{t(lang, 'vat24')}</span>
              <span className="font-mono-num">{formatEur(cartSummary.vat24, lang)}</span>
            </div>
          )}
          <div className="flex justify-between items-baseline pt-2 border-t border-zinc-100 text-base font-bold text-zinc-950">
            <span>{t(lang, 'totalPayable')}</span>
            <span className="font-mono-num">{formatEur(cartSummary.subtotal, lang)}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={() => handleSubmitOrder(false)}
            className="btn-tactile py-3 px-4 rounded-2xl bg-[#141418] hover:bg-zinc-800 disabled:bg-zinc-300 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{existingOrder ? t(lang, 'addToExistingOrder') : t(lang, 'sendToDepartments')}</span>
          </button>
          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={() => handleSubmitOrder(true)}
            className="btn-tactile py-3 px-4 rounded-2xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] hover:from-[#b87638] hover:to-[#9e5d22] disabled:from-zinc-300 disabled:to-zinc-300 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{t(lang, 'sendAndPay')}</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-[calc(100dvh-3.75rem)] lg:h-[calc(100dvh-4rem)] flex flex-col lg:flex-row lg:overflow-hidden bg-[#f7f6f3]">
      {/* Left / Main: Category Bar + Live Inventory-Aware Menu Grid */}
      <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
        {/* Top Context Header */}
        <div className="bg-white border-b border-zinc-200/80 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="btn-tactile p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    orderType === 'takeaway'
                      ? 'bg-[#f9efe5] text-[#8f4f1c] border border-[#d49b57]/35'
                      : 'bg-sky-50 text-sky-800 border border-sky-200/80'
                  }`}
                >
                  {orderType === 'takeaway' ? (
                    <ShoppingBag className="w-3.5 h-3.5" />
                  ) : (
                    <UtensilsCrossed className="w-3.5 h-3.5" />
                  )}
                  <span>{table ? loc(lang, table.nameEl, table.nameEn) : t(lang, 'takeaway')}</span>
                </span>
                {existingOrder && (
                  <span className="text-xs font-mono-num font-semibold text-zinc-500">
                    +{lang === 'el' ? 'Προσθήκη σε' : 'Adding to'} #{existingOrder.orderNumber}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                {orderType === 'dine_in' ? t(lang, 'vatNoteDineIn') : t(lang, 'vatNoteTakeaway')}
              </div>
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchMenu')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50/80 focus:bg-white focus:border-[#b86f2d] focus:outline-none text-xs font-medium"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="bg-white/90 backdrop-blur border-b border-zinc-200/80 px-3.5 sm:px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`btn-tactile px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[#141418] text-white shadow-xs'
                : 'bg-zinc-100/80 hover:bg-zinc-200/70 text-zinc-700'
            }`}
          >
            {t(lang, 'allCategories')}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`btn-tactile px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#b86f2d] text-white shadow-xs'
                  : 'bg-zinc-100/80 hover:bg-zinc-200/70 text-zinc-700'
              }`}
            >
              {loc(lang, cat.nameEl, cat.nameEn)}
            </button>
          ))}
        </div>

        {/* Menu Product Cards Grid */}
        <div className="flex-1 lg:overflow-y-auto p-3.5 sm:p-4 pb-28 lg:pb-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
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
                  className={`btn-tactile group relative text-left rounded-2xl border p-3 sm:p-3.5 flex flex-col justify-between min-h-[142px] sm:min-h-[148px] ${
                    avail.available
                      ? 'bg-white border-zinc-200/80 hover:border-[#c58242]/60 hover:shadow-card-hover shadow-card cursor-pointer'
                      : 'bg-zinc-100/80 border-zinc-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 max-w-[70%] truncate">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dept?.color || '#b86f2d' }}
                        />
                        <span className="truncate">{dept ? loc(lang, dept.nameEl, dept.nameEn) : ''}</span>
                      </span>
                      <span className="text-[10px] font-mono-num text-zinc-400 font-medium shrink-0">
                        {vatPct}%
                      </span>
                    </div>

                    <h3 className="mt-2 font-bold text-xs sm:text-sm text-zinc-900 leading-snug group-hover:text-[#9c5a20] transition">
                      {loc(lang, item.nameEl, item.nameEn)}
                    </h3>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2 leading-relaxed">
                      {loc(lang, item.descriptionEl, item.descriptionEn)}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-zinc-100 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-bold font-mono-num text-zinc-950">
                        {formatEur(item.basePrice, lang)}
                      </div>
                      {!avail.available ? (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-rose-600 mt-0.5">
                          <PackageX className="w-3 h-3 shrink-0" />
                          <span className="truncate">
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
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-[#b86f2d] mt-0.5">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span className="truncate">{t(lang, 'lowStockLeft', { n: avail.maxMakeableQty })}</span>
                        </div>
                      ) : null}
                    </div>

                    {avail.available && (
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition ${
                          hasModifiers
                            ? 'bg-[#f9efe5] text-[#8f4f1c] group-hover:bg-[#b86f2d] group-hover:text-white'
                            : 'bg-[#141418] text-white group-hover:bg-[#b86f2d]'
                        }`}
                        title={hasModifiers ? 'Customize' : 'Quick Add'}
                      >
                        {hasModifiers ? (
                          <SlidersHorizontal className="w-3.5 h-3.5" />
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

      {/* Desktop Right Rail: Live Order Cart */}
      <aside className="hidden lg:flex w-[390px] xl:w-[420px] bg-white border-l border-zinc-200/80 flex-col shrink-0 shadow-card">
        <div className="px-5 py-3.5 border-b border-zinc-200/80 flex items-center justify-between bg-zinc-50/70">
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4 text-[#b86f2d]" />
            <h2 className="font-bold text-sm text-zinc-900">{t(lang, 'cartTitle')}</h2>
          </div>
          <span className="text-xs font-mono-num font-semibold px-2.5 py-0.5 rounded-full bg-[#f9efe5] text-[#8f4f1c]">
            {totalItemCount} {lang === 'el' ? 'είδη' : 'items'}
          </span>
        </div>
        {renderCartBody()}
      </aside>

      {/* Mobile Floating Cart Pill Bar */}
      <div className="lg:hidden fixed inset-x-3 bottom-3 z-30 pb-safe-sm pointer-events-none">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="pointer-events-auto btn-tactile w-full rounded-2xl bg-[#111115]/95 backdrop-blur-xl text-white border border-white/10 px-4 py-3.5 shadow-float flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e2ae6f] to-[#b06b2c] text-zinc-950 font-mono-num font-bold text-sm flex items-center justify-center shrink-0">
              {totalItemCount}
            </span>
            <div className="text-left min-w-0">
              <div className="text-xs font-semibold text-white truncate">{t(lang, 'cartTitle')}</div>
              <div className="text-[11px] text-zinc-400 truncate">
                {totalItemCount > 0
                  ? lang === 'el'
                    ? 'Πατήστε για αποστολή ή πληρωμή'
                    : 'Tap to review, send or pay'
                  : t(lang, 'cartEmpty')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num text-base font-bold text-[#e2ae6f]">
              {formatEur(cartSummary.subtotal, lang)}
            </span>
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          </div>
        </button>
      </div>

      {/* Mobile Cart Bottom Sheet */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end animate-backdrop-in">
          <div className="fixed inset-0" onClick={() => setMobileCartOpen(false)} />
          <div className="relative z-10 w-full bg-white rounded-t-[28px] max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl animate-modal-in">
            <div className="pt-2.5 pb-1 bg-white flex justify-center">
              <div className="w-10 h-1 rounded-full bg-zinc-300" />
            </div>
            <div className="px-5 py-3 border-b border-zinc-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4 text-[#b86f2d]" />
                <h2 className="font-bold text-sm text-zinc-900">{t(lang, 'cartTitle')}</h2>
                <span className="text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full bg-[#f9efe5] text-[#8f4f1c]">
                  {totalItemCount}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="p-2 rounded-xl bg-zinc-100 text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderCartBody()}
          </div>
        </div>
      )}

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
