import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Download,
  Flame,
  Gem,
  Package,
  Printer,
  Star,
  Truck,
} from 'lucide-react';
import { formatEur, type RestockRecommendation } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { loc } from '../../i18n/translations';

export function IntelligenceReportView() {
  const { lang, intelligence, currentStaff, showToast } = useStore();
  const [groupBySupplier, setGroupBySupplier] = useState(false);
  const [fillingId, setFillingId] = useState<string | null>(null);

  if (!intelligence) {
    return <div className="p-8 text-xs text-stone-500">Loading intelligence report...</div>;
  }

  const handleQuickFill = async (rec: RestockRecommendation) => {
    setFillingId(rec.ingredientId);
    try {
      await api.adjustStock(rec.ingredientId, {
        delta: rec.suggestedFillQty,
        reason: 'restock',
        note:
          lang === 'el'
            ? `Αναπλήρωση έως Par Level (${rec.supplier})`
            : `Quick restock to Par Level (${rec.supplier})`,
        staffId: currentStaff?.id ?? undefined,
        staffName: currentStaff?.name ?? undefined,
      });
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Η αναπλήρωση καταχωρήθηκε!' : 'Restock completed!',
        description: `+${rec.suggestedFillQty}${rec.unit} ${loc(lang, rec.nameEl, rec.nameEn)}`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Error' });
    } finally {
      setFillingId(null);
    }
  };

  const urgencyBadge = (u: RestockRecommendation['urgency']) => {
    if (u === 'critical') {
      return {
        label: lang === 'el' ? 'ΚΡΙΣΙΜΟ' : 'CRITICAL',
        cls: 'bg-red-600 text-white',
      };
    }
    if (u === 'low') {
      return {
        label: lang === 'el' ? 'ΑΜΕΣΗ ΑΝΑΠΛΗΡΩΣΗ' : 'LOW STOCK',
        cls: 'bg-amber-500 text-stone-950',
      };
    }
    return {
      label: lang === 'el' ? 'ΠΡΟΤΕΙΝΟΜΕΝΟ ΓΕΜΙΣΜΑ' : 'TOP-UP TO PAR',
      cls: 'bg-blue-100 text-blue-800',
    };
  };

  const moverBadge = (cls: string) => {
    switch (cls) {
      case 'star':
        return {
          icon: Star,
          label: lang === 'el' ? 'Star (Κορυφαίο)' : 'Star Seller',
          style: 'bg-amber-100 text-amber-900 border-amber-300',
        };
      case 'high_mover':
        return {
          icon: Flame,
          label: lang === 'el' ? 'Υψηλή Κινητικότητα' : 'High Mover',
          style: 'bg-orange-100 text-orange-900 border-orange-300',
        };
      case 'high_margin':
        return {
          icon: Gem,
          label: lang === 'el' ? 'Υψηλό Κέρδος' : 'High Margin',
          style: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        };
      default:
        return {
          icon: Package,
          label: lang === 'el' ? 'Σταθερό' : 'Steady',
          style: 'bg-stone-100 text-stone-700 border-stone-200',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: WHAT TO FILL / SMART RESTOCK REPORT */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
        <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4 bg-[#faf8f5]">
          <div>
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-black text-stone-950">
                {lang === 'el'
                  ? 'Αναφορά Αναπλήρωσης Αποθήκης ("Τι πρέπει να γεμίσετε")'
                  : 'Smart Restock Report ("What to Fill")'}
              </h2>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              {lang === 'el'
                ? 'Υπολογισμός βάσει τρέχοντος αποθέματος, ορίων ασφαλείας, στόχου Par και ημερήσιας κατανάλωσης'
                : 'Calculated from live stock levels, safety thresholds, par targets, and today’s burn rate'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3.5 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold">
              {lang === 'el' ? 'Εκτιμώμενο Κόστος:' : 'Est. Restock Cost:'}{' '}
              <span className="font-mono-num text-amber-400 ml-1">
                {formatEur(intelligence.totalRestockCost, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setGroupBySupplier((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                groupBySupplier
                  ? 'bg-amber-500 border-amber-500 text-stone-950'
                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {groupBySupplier
                ? lang === 'el' ? 'Προβολή Λίστας' : 'List View'
                : lang === 'el' ? 'Ομαδοποίηση ανά Προμηθευτή' : 'Group by Supplier'}
            </button>
            <a
              href={api.inventoryCsvUrl('low')}
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-extrabold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'CSV (Χαμηλά)' : 'Low Stock CSV'}</span>
            </a>
            <a
              href={api.inventoryCsvUrl('all')}
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'CSV (Όλη η Αποθήκη)' : 'Full Stock CSV'}</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Εκτύπωση Λίστας' : 'Print Order Sheet'}</span>
            </button>
          </div>
        </div>

        {intelligence.restockList.length === 0 ? (
          <div className="p-10 text-center text-sm font-bold text-emerald-700">
            {lang === 'el'
              ? 'Όλα τα υλικά είναι πλήρως ανεφοδιασμένα! Καμία άμεση παραγγελία δεν απαιτείται.'
              : 'All ingredients are fully stocked! No restock needed right now.'}
          </div>
        ) : groupBySupplier ? (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
            {intelligence.supplierGroups.map((sg) => (
              <div key={sg.supplier} className="rounded-2xl border border-stone-200 bg-[#faf8f5] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
                  <div>
                    <h4 className="font-extrabold text-sm text-stone-950">{sg.supplier}</h4>
                    <span className="text-[11px] text-stone-500">
                      {sg.itemCount} {lang === 'el' ? 'είδη προς αναπλήρωση' : 'items to fill'}
                    </span>
                  </div>
                  <span className="font-mono-num font-black text-sm text-stone-950">
                    {formatEur(sg.estimatedCost, lang)}
                  </span>
                </div>

                <div className="space-y-2">
                  {sg.items.map((rec) => {
                    const ub = urgencyBadge(rec.urgency);
                    return (
                      <div
                        key={rec.ingredientId}
                        className="bg-white rounded-xl border border-stone-200 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${ub.cls}`}>{ub.label}</span>
                            <span className="font-bold text-stone-900 truncate">
                              {loc(lang, rec.nameEl, rec.nameEn)}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 font-mono-num mt-0.5">
                            {lang === 'el' ? 'Τώρα:' : 'Now:'} {rec.currentStock}
                            {rec.unit} • Par: {rec.parLevel}
                            {rec.unit}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={fillingId === rec.ingredientId}
                          onClick={() => handleQuickFill(rec)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          <span>
                            +{rec.suggestedFillQty}
                            {rec.unit}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Mobile Restock Cards (< md) */}
            <div className="md:hidden divide-y divide-zinc-100">
              {intelligence.restockList.map((rec) => {
                const ub = urgencyBadge(rec.urgency);
                return (
                  <div key={rec.ingredientId} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full mb-1 ${ub.cls}`}>{ub.label}</span>
                        <div className="font-bold text-zinc-900">{loc(lang, rec.nameEl, rec.nameEn)}</div>
                        <div className="text-[10px] text-zinc-500">{rec.sku} • {rec.supplier}</div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="font-bold text-zinc-950">{formatEur(rec.estimatedCost, lang)}</div>
                        <div className="text-[11px] font-bold text-emerald-700">+{rec.suggestedFillQty} {rec.unit}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono-num text-[11px] text-zinc-500">
                        {lang === 'el' ? 'Τώρα:' : 'Now:'}{' '}
                        <strong className={rec.urgency === 'critical' ? 'text-rose-600' : 'text-zinc-900'}>
                          {rec.currentStock}
                        </strong>{' '}
                        / {rec.parLevel} {rec.unit}
                      </span>
                      <button
                        type="button"
                        disabled={fillingId === rec.ingredientId}
                        onClick={() => handleQuickFill(rec)}
                        className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'el' ? 'Γέμισμα' : 'Fill Now'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Restock Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-[10px] uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">{lang === 'el' ? 'Προτεραιότητα' : 'Urgency'}</th>
                  <th className="px-4 py-3">{lang === 'el' ? 'Υλικό & Προμηθευτής' : 'Ingredient & Supplier'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Τρέχον / Par' : 'Current / Par'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Κατανάλωση Σήμερα' : 'Used Today'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Ποσότητα Γεμίσματος' : 'Fill Qty'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Κόστος' : 'Est. Cost'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'el' ? 'Ενέργεια' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {intelligence.restockList.map((rec) => {
                  const ub = urgencyBadge(rec.urgency);
                  return (
                    <tr key={rec.ingredientId} className="hover:bg-[#faf8f5]">
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${ub.cls}`}>{ub.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-stone-900">{loc(lang, rec.nameEl, rec.nameEn)}</div>
                        <div className="text-[10px] text-stone-500">
                          {rec.sku} • {rec.supplier}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        <span className={rec.urgency === 'critical' ? 'text-red-600 font-black' : 'font-bold text-stone-900'}>
                          {rec.currentStock}
                        </span>{' '}
                        / {rec.parLevel} {rec.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-stone-600">
                        {rec.usedToday > 0 ? `-${rec.usedToday}${rec.unit}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-black text-emerald-700">
                        +{rec.suggestedFillQty} {rec.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-stone-900">
                        {formatEur(rec.estimatedCost, lang)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={fillingId === rec.ingredientId}
                          onClick={() => handleQuickFill(rec)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'el' ? 'Γέμισμα' : 'Fill Now'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* SECTION 2: HIGH-MOVING PRODUCTS & MENU ENGINEERING */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
        <div className="p-5 border-b border-stone-200 bg-[#faf8f5]">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-orange-600" />
            <h2 className="text-base font-black text-stone-950">
              {lang === 'el'
                ? 'Προϊόντα Υψηλής Κινητικότητας & Κερδοφορίας (High-Moving Products)'
                : 'High-Moving Products & Menu Profitability'}
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            {lang === 'el'
              ? 'Κατάταξη βάσει όγκου πωλήσεων, μεριδίου τζίρου, περιθωρίου κέρδους και προειδοποιήσεων κινδύνου αποθέματος'
              : 'Ranked by unit velocity, revenue share, net profit margin, and live stock-out risk warnings'}
          </p>
        </div>

        {/* Mobile High-Movers Cards (< md) */}
        <div className="md:hidden divide-y divide-zinc-100">
          {intelligence.highMovers.map((p, idx) => {
            const mb = moverBadge(p.classification);
            const MbIcon = mb.icon;
            return (
              <div key={p.menuItemId} className="p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-zinc-400">#{idx + 1}</span>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.departmentColor }} />
                      <span className="font-bold text-zinc-900 truncate">{loc(lang, p.nameEl, p.nameEn)}</span>
                    </div>
                    <span className={`mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${mb.style}`}>
                      <MbIcon className="w-3 h-3" />
                      <span>{mb.label}</span>
                    </span>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="font-bold text-zinc-950">{formatEur(p.revenue, lang)}</div>
                    <div className="text-[10px] text-zinc-500">{p.quantitySold}x • {p.marginPct.toFixed(0)}%</div>
                  </div>
                </div>
                {p.atStockRisk && (
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>{(lang === 'el' ? p.lowIngredientNamesEl : p.lowIngredientNamesEn).join(', ')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop High-Movers Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-[10px] uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Προϊόν & Τμήμα' : 'Product & Station'}</th>
                <th className="px-4 py-3">{lang === 'el' ? 'Κατηγοριοποίηση' : 'Classification'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Τεμάχια' : 'Qty Sold'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Τζίρος (% Μερίδιο)' : 'Revenue (Share)'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Καθαρό Κέρδος' : 'Net Profit'}</th>
                <th className="px-4 py-3 text-right">{lang === 'el' ? 'Περιθώριο' : 'Margin %'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {intelligence.highMovers.map((p, idx) => {
                const mb = moverBadge(p.classification);
                const MbIcon = mb.icon;
                return (
                  <tr key={p.menuItemId} className="hover:bg-[#faf8f5]">
                    <td className="px-4 py-3 font-mono-num font-bold text-stone-400">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.departmentColor }} />
                        <span className="font-extrabold text-stone-900">{loc(lang, p.nameEl, p.nameEn)}</span>
                      </div>
                      {p.atStockRisk && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" />
                          <span>
                            {lang === 'el' ? 'Κίνδυνος εξάντλησης:' : 'Stock risk:'}{' '}
                            {(lang === 'el' ? p.lowIngredientNamesEl : p.lowIngredientNamesEn).join(', ')}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${mb.style}`}>
                        <MbIcon className="w-3 h-3" />
                        <span>{mb.label}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-black text-sm text-stone-950">
                      {p.quantitySold}x
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">
                      <div className="font-extrabold text-stone-900">{formatEur(p.revenue, lang)}</div>
                      <div className="text-[10px] text-stone-400">{p.revenueSharePct.toFixed(1)}%</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-extrabold text-emerald-700">
                      {formatEur(p.netProfit, lang)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-stone-800">
                      {p.marginPct.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
