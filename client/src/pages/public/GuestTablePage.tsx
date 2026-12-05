import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Coffee,
  CreditCard,
  Droplets,
  Flame,
  Loader2,
  Minus,
  Plus,
  QrCode,
  Receipt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Split,
  UtensilsCrossed,
} from 'lucide-react';
import { formatEur, roundCurrency, type ComboRule, type FloorTable, type MenuCategory, type MenuItem, type Order, type PaymentMethod } from '@roastline/shared';
import { api } from '../../api/client';

interface Props {
  tableToken: string;
}

export function GuestTablePage({ tableToken }: Props) {
  const [lang, setLang] = useState<'el' | 'en'>('el');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState<{ storeName: string; storeSubtitle: string; phone: string; irisMerchantId: string } | null>(null);
  const [table, setTable] = useState<FloorTable | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<(MenuItem & { inStock: boolean })[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [combos, setCombos] = useState<ComboRule[]>([]);

  const [tab, setTab] = useState<'menu' | 'bill'>('menu');
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [cart, setCart] = useState<{ menuItem: MenuItem; qty: number }[]>([]);
  const [guestName, setGuestName] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Pay-at-table state
  const [splitMode, setSplitMode] = useState<'full' | 'equal' | 'items'>('full');
  const [splitWays, setSplitWays] = useState(2);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [tipAmount, setTipAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('iris');

  const loadData = useCallback(async () => {
    try {
      const data = await api.getPublicTable(tableToken);
      setStore(data.store);
      setTable(data.table);
      setCategories(data.categories);
      setMenuItems(data.menuItems);
      setActiveOrder(data.activeOrder);
      setCombos(data.activeCombos);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Table not found');
    } finally {
      setLoading(false);
    }
  }, [tableToken]);

  useEffect(() => {
    loadData();
    const timer = window.setInterval(loadData, 10000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  const notify = (msg: string) => {
    setBanner(msg);
    window.setTimeout(() => setBanner(null), 4000);
  };

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItem.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { menuItem: item, qty: 1 }];
    });
  };

  const updateCartQty = (menuItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItem.id === menuItemId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartTotal = useMemo(() => roundCurrency(cart.reduce((s, c) => s + c.menuItem.basePrice * c.qty, 0)), [cart]);

  const handleSubmitOrder = async () => {
    if (cart.length === 0 || busy) return;
    setBusy(true);
    try {
      const ord = await api.submitGuestQrOrder(tableToken, {
        guestName: guestName.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        items: cart.map((c) => ({ menuItemId: c.menuItem.id, quantity: c.qty, selections: [] })),
      });
      setActiveOrder(ord);
      setCart([]);
      setOrderNotes('');
      setTab('bill');
      notify(lang === 'el' ? `Η παραγγελία #${ord.orderNumber} στάλθηκε στο μπαρ/κουζίνα!` : `Order #${ord.orderNumber} sent straight to kitchen!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setBusy(false);
    }
  };

  const handleServiceCall = async (type: 'waiter' | 'water' | 'ice' | 'bill') => {
    try {
      await api.sendGuestServiceRequest(tableToken, { type });
      const labels = {
        waiter: lang === 'el' ? 'Ειδοποιήσαμε τον σερβιτόρο σας!' : 'Your server has been notified!',
        water: lang === 'el' ? 'Ζητήθηκε δροσερό νερό για το τραπέζι!' : 'Fresh water requested!',
        ice: lang === 'el' ? 'Ζητήθηκε έξτρα πάγος!' : 'Extra ice requested!',
        bill: lang === 'el' ? 'Ζητήθηκε ο λογαριασμός!' : 'Bill requested!',
      };
      notify(labels[type]);
    } catch {
      // ignore
    }
  };

  const payAmount = useMemo(() => {
    if (!activeOrder || activeOrder.remainingAmount <= 0) return 0;
    if (splitMode === 'full') return activeOrder.remainingAmount;
    if (splitMode === 'equal') return roundCurrency(activeOrder.remainingAmount / Math.max(2, splitWays));
    const sum = activeOrder.items
      .filter((i) => selectedItemIds.includes(i.id))
      .reduce((a, b) => a + b.totalPrice, 0);
    return roundCurrency(Math.min(activeOrder.remainingAmount, sum));
  }, [activeOrder, splitMode, splitWays, selectedItemIds]);

  const handlePayAtTable = async () => {
    if (!activeOrder || payAmount <= 0 || busy) return;
    setBusy(true);
    try {
      const updated = await api.payGuestQrTable(tableToken, {
        method: payMethod,
        amount: payAmount,
        tipAmount,
        paidItemIds: splitMode === 'items' ? selectedItemIds : [],
        splitLabel: splitMode === 'equal' ? `QR Split 1/${splitWays}` : splitMode === 'items' ? 'QR Split Items' : 'QR Full Pay',
      });
      setActiveOrder(updated);
      setSelectedItemIds([]);
      setTipAmount(0);
      notify(
        updated.paymentStatus === 'paid'
          ? lang === 'el'
            ? 'Ευχαριστούμε! Ο λογαριασμός εξοφλήθηκε πλήρως.'
            : 'Thank you! Bill settled in full.'
          : lang === 'el'
          ? `Η πληρωμή σας (${formatEur(payAmount, lang)}) ολοκληρώθηκε!`
          : `Your share (${formatEur(payAmount, lang)}) is paid!`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Payment error');
    } finally {
      setBusy(false);
    }
  };

  const filteredItems = useMemo(
    () => (selectedCat === 'ALL' ? menuItems : menuItems.filter((m) => m.categoryId === selectedCat)),
    [menuItems, selectedCat]
  );

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0e0c0a] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#d49b57]" />
        <div className="text-xs uppercase tracking-widest text-zinc-400">Roastline QR Table</div>
      </div>
    );
  }

  if (error || !table || !store) {
    return (
      <div className="min-h-dvh bg-[#0e0c0a] text-white flex flex-col items-center justify-center p-6 text-center gap-3">
        <QrCode className="w-10 h-10 text-amber-400" />
        <h1 className="text-lg font-bold">{lang === 'el' ? 'Μη έγκυρο QR Τραπεζιού' : 'Invalid Table QR'}</h1>
        <p className="text-xs text-zinc-400 max-w-xs">{error}</p>
        <a href="/" className="mt-2 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">
          {lang === 'el' ? 'Επιστροφή στην εφαρμογή' : 'Back to App'}
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#f7f5f2] text-zinc-900 pb-28">
      {/* Top Hero Header */}
      <header className="bg-[#12100e] text-white px-4 pt-5 pb-4 sticky top-0 z-30 shadow-lg">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#d99b52] to-[#9b5820] flex items-center justify-center text-zinc-950 shrink-0">
              <Coffee className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold truncate">{store.storeName}</h1>
              <div className="text-xs text-[#e0ad6e] font-semibold flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>{lang === 'el' ? table.nameEl : table.nameEn}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang((l) => (l === 'el' ? 'en' : 'el'))}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
          >
            {lang === 'el' ? 'EN' : 'EL'}
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="max-w-xl mx-auto mt-3.5 grid grid-cols-2 gap-1.5 bg-white/10 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'menu' ? 'bg-white text-zinc-950' : 'text-zinc-300'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Live Μενού & Παραγγελία' : 'Live Menu & Order'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bill')}
            className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'bill' ? 'bg-white text-zinc-950' : 'text-zinc-300'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>
              {lang === 'el' ? 'Λογαριασμός & Πληρωμή' : 'Bill & Pay'}
              {activeOrder && activeOrder.remainingAmount > 0 ? ` (${formatEur(activeOrder.remainingAmount, lang)})` : ''}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        {banner && (
          <div className="bg-emerald-600 text-white rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 shadow-md">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        {/* Quick 1-Tap Table Service Buttons */}
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ['waiter', lang === 'el' ? 'Σερβιτόρος' : 'Waiter', BellRing],
              ['water', lang === 'el' ? 'Νερό' : 'Water', Droplets],
              ['ice', lang === 'el' ? 'Πάγος' : 'Ice', Sparkles],
              ['bill', lang === 'el' ? 'Λογ/σμός' : 'Bill', Receipt],
            ] as ['waiter' | 'water' | 'ice' | 'bill', string, React.ComponentType<{ className?: string }>][]
          ).map(([type, label, Icon]) => (
            <button
              key={type}
              type="button"
              onClick={() => handleServiceCall(type)}
              className="bg-white border border-zinc-200 hover:border-amber-400 rounded-2xl py-2.5 px-2 flex flex-col items-center gap-1 shadow-2xs cursor-pointer"
            >
              <Icon className="w-4 h-4 text-[#b8712a]" />
              <span className="text-[11px] font-bold text-zinc-800">{label}</span>
            </button>
          ))}
        </div>

        {/* Active Combo Promo Banner */}
        {combos.length > 0 && tab === 'menu' && (
          <div className="bg-gradient-to-r from-[#231914] to-[#3a2618] text-white rounded-2xl p-3.5 flex items-center gap-3">
            <Flame className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-300">
                {lang === 'el' ? combos[0].nameEl : combos[0].nameEn}
              </div>
              <div className="text-[11px] text-zinc-300">
                {lang === 'el' ? combos[0].descriptionEl : combos[0].descriptionEn}
              </div>
            </div>
          </div>
        )}

        {tab === 'menu' ? (
          <>
            {/* Category Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCat('ALL')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  selectedCat === 'ALL' ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200 text-zinc-700'
                }`}
              >
                {lang === 'el' ? 'Όλα' : 'All'}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    selectedCat === cat.id ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200 text-zinc-700'
                  }`}
                >
                  {lang === 'el' ? cat.nameEl : cat.nameEn}
                </button>
              ))}
            </div>

            {/* Menu Items List (Live Stock Aware!) */}
            <div className="space-y-2.5">
              {filteredItems.map((item) => {
                const inCart = cart.find((c) => c.menuItem.id === item.id);
                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                      item.inStock ? 'border-zinc-200' : 'border-zinc-200 opacity-55'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.accentColor }} />
                        <h3 className="text-sm font-extrabold text-zinc-900 truncate">
                          {lang === 'el' ? item.nameEl : item.nameEn}
                        </h3>
                        {!item.inStock && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                            {lang === 'el' ? 'Εξαντλήθηκε' : 'Sold Out'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-2">
                        {lang === 'el' ? item.descriptionEl : item.descriptionEn}
                      </p>
                      <div className="mt-1.5 text-sm font-black font-mono-num text-[#9c5a1c]">
                        {formatEur(item.basePrice, lang)}
                      </div>
                    </div>

                    {item.inStock && (
                      <div className="shrink-0">
                        {inCart ? (
                          <div className="flex items-center gap-1.5 bg-zinc-100 rounded-xl p-1">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, -1)}
                              className="w-7 h-7 rounded-lg bg-white flex items-center justify-center shadow-2xs cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-5 text-center text-xs font-extrabold font-mono-num">{inCart.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, 1)}
                              className="w-7 h-7 rounded-lg bg-zinc-900 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(item)}
                            className="w-9 h-9 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Pay-at-Table & Split Bill Tab */
          <div className="space-y-4">
            {!activeOrder || activeOrder.items.length === 0 ? (
              <div className="bg-white rounded-3xl border border-zinc-200 p-8 text-center space-y-2">
                <Receipt className="w-10 h-10 text-zinc-300 mx-auto" />
                <div className="text-sm font-bold text-zinc-800">
                  {lang === 'el' ? 'Δεν υπάρχει ανοιχτός λογαριασμός' : 'No open bill on this table yet'}
                </div>
                <p className="text-xs text-zinc-500">
                  {lang === 'el' ? 'Προσθέστε προϊόντα από το Live Μενού.' : 'Add items from the Live Menu to get started.'}
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-3xl border border-zinc-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-extrabold text-zinc-900">
                      {lang === 'el' ? `Παραγγελία #${activeOrder.orderNumber}` : `Order #${activeOrder.orderNumber}`}
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                      {lang === 'el' ? 'Υπόλοιπο' : 'Due'}: {formatEur(activeOrder.remainingAmount, lang)}
                    </span>
                  </div>

                  {/* Split Mode */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['full', lang === 'el' ? 'Όλο' : 'Full'],
                        ['equal', lang === 'el' ? 'Δια N' : 'Split ÷N'],
                        ['items', lang === 'el' ? 'Ανά Είδος' : 'By Item'],
                      ] as ['full' | 'equal' | 'items', string][]
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSplitMode(m)}
                        className={`py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                          splitMode === m ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                        }`}
                      >
                        {m !== 'full' && <Split className="w-3 h-3" />}
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {splitMode === 'equal' && (
                    <div className="flex items-center gap-2">
                      {[2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setSplitWays(n)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold font-mono-num cursor-pointer ${
                            splitWays === n ? 'bg-amber-600 text-white' : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          ÷{n}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Order Items */}
                  <div className="divide-y divide-zinc-100">
                    {activeOrder.items.map((item) => {
                      const checked = selectedItemIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (splitMode !== 'items') return;
                            setSelectedItemIds((prev) =>
                              prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                            );
                          }}
                          className={`py-2.5 flex items-center justify-between gap-2 ${
                            splitMode === 'items' ? 'cursor-pointer' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {splitMode === 'items' && (
                              <input type="checkbox" checked={checked} readOnly className="w-4 h-4 accent-amber-600" />
                            )}
                            <span className="text-xs font-bold text-zinc-900 truncate">
                              {item.quantity}× {lang === 'el' ? item.nameEl : item.nameEn}
                            </span>
                          </div>
                          <span className="text-xs font-bold font-mono-num text-zinc-700">
                            {formatEur(item.totalPrice, lang)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Method & Tip */}
                {activeOrder.remainingAmount > 0 && (
                  <div className="bg-white rounded-3xl border border-zinc-200 p-4 space-y-4">
                    <div>
                      <div className="text-xs font-bold text-zinc-700 mb-2">
                        {lang === 'el' ? 'Τρόπος Πληρωμής από το Κινητό' : 'Pay Directly From Your Phone'}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPayMethod('iris')}
                          className={`p-3 rounded-2xl border-2 text-left cursor-pointer ${
                            payMethod === 'iris' ? 'border-amber-500 bg-amber-50' : 'border-zinc-200'
                          }`}
                        >
                          <QrCode className="w-5 h-5 text-amber-600 mb-1" />
                          <div className="text-xs font-extrabold">IRIS Payments GR</div>
                          <div className="text-[10px] text-zinc-500">Άμεση τραπεζική πληρωμή</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayMethod('apple_google_pay')}
                          className={`p-3 rounded-2xl border-2 text-left cursor-pointer ${
                            payMethod === 'apple_google_pay' ? 'border-amber-500 bg-amber-50' : 'border-zinc-200'
                          }`}
                        >
                          <Smartphone className="w-5 h-5 text-zinc-900 mb-1" />
                          <div className="text-xs font-extrabold">Apple / Google Pay</div>
                          <div className="text-[10px] text-zinc-500">1-Tap Wallet</div>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-zinc-600 mr-1">{lang === 'el' ? 'Tip:' : 'Tip:'}</span>
                      {[0, 0.5, 1, 2].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setTipAmount(v)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono-num cursor-pointer ${
                            tipAmount === v ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {v === 0 ? '0€' : `+${v.toFixed(2)}€`}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={payAmount <= 0 || busy}
                      onClick={handlePayAtTable}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#c58242] to-[#a96324] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                      <span>
                        {lang === 'el' ? 'Πληρωμή Τώρα' : 'Pay Now'} • {formatEur(roundCurrency(payAmount + tipAmount), lang)}
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Floating Cart Bar */}
      {tab === 'menu' && cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-lg border-t border-zinc-200 p-3 z-40">
          <div className="max-w-xl mx-auto space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={lang === 'el' ? 'Όνομα (προαιρετικό)' : 'Your name (optional)'}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs"
              />
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder={lang === 'el' ? 'Σχόλιο (π.χ. μέτριος καστανή)' : 'Notes (e.g. medium brown sugar)'}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleSubmitOrder}
              className="w-full py-3 rounded-2xl bg-[#141418] text-white font-extrabold text-sm flex items-center justify-between px-5 cursor-pointer shadow-lg"
            >
              <span>
                {cart.reduce((s, c) => s + c.qty, 0)} {lang === 'el' ? 'είδη • Αποστολή Παραγγελίας' : 'items • Send Order'}
              </span>
              <span className="font-mono-num text-[#e5ae6e]">{formatEur(cartTotal, lang)}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
