import React, { useMemo, useState } from 'react';
import { Ban, CreditCard, Receipt, Search, X } from 'lucide-react';
import { formatEur, type Order } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc, paymentMethodLabel, t } from '../../i18n/translations';
import { GreekPaymentModal } from '../server/GreekPaymentModal';

export function OrdersHistoryView() {
  const { lang, orders, currentStaff, showToast } = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'paid' | 'open' | 'voided'>('ALL');
  const [modalOrder, setModalOrder] = useState<{ order: Order; receiptOnly: boolean } | null>(null);
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [restoreStock, setRestoreStock] = useState(true);
  const [voidReason, setVoidReason] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'paid' && o.paymentStatus !== 'paid') return false;
      if (statusFilter === 'open' && (o.paymentStatus === 'paid' || o.status === 'voided')) return false;
      if (statusFilter === 'voided' && o.status !== 'voided') return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.tableLabel} ${o.serverName} ${o.mydataMark ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    try {
      await api.voidOrder(voidTarget.id, {
        restoreInventory: restoreStock,
        reason: voidReason.trim(),
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Manager',
      });
      showToast({
        type: 'warning',
        title: lang === 'el' ? `Η παραγγελία #${voidTarget.orderNumber} ακυρώθηκε` : `Order #${voidTarget.orderNumber} voided`,
      });
      setVoidTarget(null);
      setVoidReason('');
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'el' ? 'Αναζήτηση #παραγγελίας, τραπεζιού, ΜΑΡΚ...' : 'Search #order, table, MARK...'}
            className="pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs w-64 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(['ALL', 'open', 'paid', 'voided'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                statusFilter === st ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {st === 'ALL'
                ? t(lang, 'allCategories')
                : st === 'open'
                ? lang === 'el' ? 'Ανοιχτές' : 'Open'
                : st === 'paid'
                ? t(lang, 'paid')
                : lang === 'el' ? 'Ακυρωμένες' : 'Voided'}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3"># / {lang === 'el' ? 'Ώρα' : 'Time'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Τραπέζι / Τύπος' : 'Table / Type'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Είδη' : 'Items'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Πληρωμή / myDATA' : 'Payment / myDATA'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Σύνολο / ΦΠΑ' : 'Total / VAT'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Ενέργειες' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((ord) => (
                <tr key={ord.id} className={`hover:bg-[#faf8f5] ${ord.status === 'voided' ? 'opacity-55' : ''}`}>
                  <td className="px-4 py-3">
                    <div className="font-mono-num font-extrabold text-stone-950">#{ord.orderNumber}</div>
                    <div className="text-[10px] text-stone-400 font-mono-num">
                      {new Date(ord.createdAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-stone-900">{ord.tableLabel}</div>
                    <div className="text-[10px] text-stone-500">{ord.serverName}</div>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="truncate text-stone-700 font-medium">
                      {ord.items.map((i) => `${i.quantity}x ${loc(lang, i.nameEl, i.nameEn)}`).join(', ')}
                    </div>
                    <div className="text-[10px] text-emerald-700 font-mono-num">
                      COGS: {formatEur(ord.totalCost, lang)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {ord.status === 'voided' ? (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                        {lang === 'el' ? 'Ακυρωμένη' : 'Voided'}
                      </span>
                    ) : (
                      <div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ord.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ord.paymentStatus === 'partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {ord.payments.length > 0
                            ? ord.payments.map((p) => paymentMethodLabel(lang, p.method)).join(' + ')
                            : t(lang, 'unpaid')}
                        </span>
                        {ord.mydataMark && (
                          <div className="text-[10px] text-stone-400 font-mono-num mt-0.5">
                            ΜΑΡΚ: {ord.mydataMark}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    <div className="font-extrabold text-sm text-stone-950">{formatEur(ord.grandTotal, lang)}</div>
                    <div className="text-[10px] text-stone-400">
                      ΦΠΑ: {formatEur(ord.vatTotal, lang)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {ord.status !== 'voided' && ord.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => setModalOrder({ order: ord, receiptOnly: false })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 text-white font-bold cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{t(lang, 'payNow')}</span>
                        </button>
                      )}
                      {ord.paymentStatus === 'paid' && (
                        <button
                          type="button"
                          onClick={() => setModalOrder({ order: ord, receiptOnly: true })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{t(lang, 'viewReceipt')}</span>
                        </button>
                      )}
                      {ord.status !== 'voided' && (
                        <button
                          type="button"
                          onClick={() => setVoidTarget(ord)}
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                          title={t(lang, 'voidOrder')}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void Order Confirmation Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-stone-200 w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-red-700 text-white flex items-center justify-between">
              <div className="font-extrabold text-sm">
                {t(lang, 'voidOrder')} #{voidTarget.orderNumber}
              </div>
              <button onClick={() => setVoidTarget(null)} className="p-1 rounded-lg bg-red-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-600">
                {lang === 'el'
                  ? `Θέλετε σίγουρα να ακυρώσετε την παραγγελία #${voidTarget.orderNumber} (${formatEur(voidTarget.grandTotal, lang)});`
                  : `Are you sure you want to void order #${voidTarget.orderNumber} (${formatEur(voidTarget.grandTotal, lang)})?`}
              </p>
              <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreStock}
                  onChange={(e) => setRestoreStock(e.target.checked)}
                  className="accent-amber-600 w-4 h-4"
                />
                <span>{t(lang, 'restoreStockOnVoid')}</span>
              </label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder={lang === 'el' ? 'Αιτία ακύρωσης...' : 'Void reason...'}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-300"
              />
            </div>
            <div className="px-5 py-4 border-t border-stone-200 flex justify-end gap-2">
              <button onClick={() => setVoidTarget(null)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button onClick={handleConfirmVoid} className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer">
                {t(lang, 'voidOrder')}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOrder && (
        <GreekPaymentModal
          order={modalOrder.order}
          initialReceiptOnly={modalOrder.receiptOnly}
          onClose={() => setModalOrder(null)}
        />
      )}
    </div>
  );
}
