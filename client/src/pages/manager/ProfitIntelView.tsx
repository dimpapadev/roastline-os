import React, { useEffect, useState } from 'react';
import { AlertTriangle, CloudRain, ShieldCheck, Sparkles, Sun, Thermometer, TrendingUp } from 'lucide-react';
import {
  formatEur,
  type DemandForecastReport,
  type LossPreventionAudit,
  type MenuEngineeringReport,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

export function ProfitIntelView() {
  const { lang, showToast } = useStore();
  const [subTab, setSubTab] = useState<'bcg' | 'forecast' | 'audit'>('bcg');
  const [bcg, setBcg] = useState<MenuEngineeringReport | null>(null);
  const [weather, setWeather] = useState<'live' | 'sunny_hot' | 'mild' | 'rainy_cold'>('live');
  const [forecast, setForecast] = useState<
    (DemandForecastReport & { liveWeatherMeta?: { cityName: string; tempC: number; precipMm: number; bucket: string; source: string } }) | null
  >(null);
  const [audit, setAudit] = useState<LossPreventionAudit | null>(null);

  useEffect(() => {
    api.getMenuEngineering(28).then(setBcg).catch(() => {});
    api.getLossPrevention().then(setAudit).catch(() => {});
  }, []);

  useEffect(() => {
    api.getDemandForecast(weather).then(setForecast).catch(() => {});
  }, [weather]);

  const quadMeta = {
    star: { label: lang === 'el' ? '⭐ Stars (Κορυφαία)' : '⭐ Stars', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    plowhorse: { label: lang === 'el' ? '🐎 Plowhorses (Όγκος)' : '🐎 Plowhorses', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
    puzzle: { label: lang === 'el' ? '🧩 Puzzles (Κέρδος)' : '🧩 Puzzles', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    dog: { label: lang === 'el' ? '⚠️ Dogs (Χαμηλά)' : '⚠️ Dogs', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-card">
        {(
          [
            ['bcg', lang === 'el' ? 'Menu Engineering (BCG Matrix)' : 'Menu Engineering Matrix', Sparkles],
            ['forecast', lang === 'el' ? 'Πρόβλεψη Ζήτησης & Καιρός' : 'Weather Demand Forecast', TrendingUp],
            ['audit', lang === 'el' ? 'Anti-Theft Audit & Owner Digest' : 'Loss Prevention & Digest', ShieldCheck],
          ] as ['bcg' | 'forecast' | 'audit', string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === id ? 'bg-[#141418] text-white' : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* 1. Menu Engineering BCG Matrix */}
      {subTab === 'bcg' && bcg && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {(['star', 'plowhorse', 'puzzle', 'dog'] as const).map((q) => {
              const count = bcg.items.filter((i) => i.quadrant === q).length;
              return (
                <div key={q} className={`rounded-2xl border p-4 ${quadMeta[q].cls}`}>
                  <div className="text-xs font-extrabold">{quadMeta[q].label}</div>
                  <div className="text-2xl font-black font-mono-num mt-1">{count}</div>
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-3xl border border-zinc-200/80 overflow-hidden shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 uppercase text-[10px]">
                  <tr>
                    <th className="text-left px-4 py-3">{lang === 'el' ? 'Προϊόν' : 'Item'}</th>
                    <th className="text-left px-3 py-3">BCG</th>
                    <th className="text-right px-3 py-3">{lang === 'el' ? 'Τιμή' : 'Price'}</th>
                    <th className="text-right px-3 py-3">{lang === 'el' ? 'Κόστος' : 'Cost'}</th>
                    <th className="text-right px-3 py-3">Food Cost %</th>
                    <th className="text-right px-3 py-3">{lang === 'el' ? 'Πωλήσεις' : 'Qty'}</th>
                    <th className="text-left px-4 py-3">{lang === 'el' ? 'Σύσταση' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bcg.items.map((it) => (
                    <tr key={it.menuItemId} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-2.5 font-bold text-zinc-900">{lang === 'el' ? it.nameEl : it.nameEn}</td>
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${quadMeta[it.quadrant].cls}`}>
                          {quadMeta[it.quadrant].label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num">{formatEur(it.unitPrice, lang)}</td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-zinc-500">{formatEur(it.unitCost, lang)}</td>
                      <td className={`px-3 py-2.5 text-right font-mono-num font-bold ${it.foodCostAlert ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {it.foodCostPct}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-bold">{it.quantitySold}</td>
                      <td className="px-4 py-2.5 text-[11px] text-zinc-600 max-w-xs">
                        {lang === 'el' ? it.suggestionEl : it.suggestionEn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. Weather Demand Forecast */}
      {subTab === 'forecast' && forecast && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {lang === 'el' ? `Πρόβλεψη Αύριο (${forecast.dayOfWeek})` : `Tomorrow Forecast (${forecast.dayOfWeek})`}
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                {lang === 'el' ? 'Εκτίμηση:' : 'Projected:'}{' '}
                <strong className="font-mono-num text-zinc-900">{forecast.expectedOrders}</strong>{' '}
                {lang === 'el' ? 'παραγγελίες' : 'orders'} •{' '}
                <strong className="font-mono-num text-emerald-700">{formatEur(forecast.expectedRevenue, lang)}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['live', forecast.liveWeatherMeta ? `Live ${forecast.liveWeatherMeta.cityName} (${forecast.liveWeatherMeta.tempC}°C)` : 'Live Open-Meteo', Sparkles],
                  ['sunny_hot', '33°C ☀️', Sun],
                  ['mild', '22°C 🌤️', Thermometer],
                  ['rainy_cold', '12°C 🌧️', CloudRain],
                ] as ['live' | 'sunny_hot' | 'mild' | 'rainy_cold', string, React.ComponentType<{ className?: string }>][]
              ).map(([w, lbl, Icon]) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWeather(w)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    weather === w ? 'bg-amber-600 text-white' : 'bg-zinc-100 text-zinc-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{lbl}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                {lang === 'el' ? 'Προβλεπόμενες Πωλήσεις Προϊόντων' : 'Predicted Product Demand'}
              </h4>
              {forecast.itemForecasts.slice(0, 8).map((it) => (
                <div key={it.menuItemId} className="flex items-center justify-between gap-2 py-1.5 border-b border-zinc-100 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-zinc-900">{lang === 'el' ? it.nameEl : it.nameEn}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{lang === 'el' ? it.reasonEl : it.reasonEn}</div>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <div className="font-extrabold text-zinc-900">{it.predictedQty}×</div>
                    <div className={`text-[10px] font-bold ${it.deltaPct >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {it.deltaPct >= 0 ? `+${it.deltaPct}%` : `${it.deltaPct}%`}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                {lang === 'el' ? 'Απαιτούμενες Πρώτες Ύλες Αύριο' : 'Tomorrow Ingredient Prep Needs'}
              </h4>
              {forecast.ingredientForecasts.map((ing) => (
                <div key={ing.ingredientId} className="flex items-center justify-between gap-2 py-1.5 border-b border-zinc-100 text-xs">
                  <span className="font-bold text-zinc-800 truncate">{lang === 'el' ? ing.nameEl : ing.nameEn}</span>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num">
                    <span className="text-zinc-500">
                      {lang === 'el' ? 'Χρειάζεται' : 'Need'}: {ing.predictedNeed} {ing.unit}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ing.status === 'critical'
                          ? 'bg-rose-100 text-rose-700'
                          : ing.status === 'reorder_soon'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {ing.shortfall > 0 ? `-${ing.shortfall}${ing.unit}` : 'OK'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Anti-Theft Loss Prevention & Owner Digest */}
      {subTab === 'audit' && audit && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-zinc-900">
                {lang === 'el' ? 'Έλεγχος Απωλειών & Ανωμαλιών (Anti-Theft)' : 'Anti-Theft & Loss Prevention Flags'}
              </h3>
              <span
                className={`px-3 py-1 rounded-full text-xs font-black font-mono-num ${
                  audit.riskScore >= 50
                    ? 'bg-rose-100 text-rose-700'
                    : audit.riskScore >= 25
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                Risk Score: {audit.riskScore}/100
              </span>
            </div>

            {audit.flags.map((f) => (
              <div
                key={f.id}
                className={`rounded-2xl p-3.5 border flex items-start gap-3 ${
                  f.severity === 'high'
                    ? 'bg-rose-50 border-rose-200'
                    : f.severity === 'medium'
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-extrabold">{lang === 'el' ? f.titleEl : f.titleEn}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">{lang === 'el' ? f.detailEl : f.detailEn}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 bg-[#121216] text-white rounded-3xl p-5 shadow-xl space-y-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d99b52]">
                END-OF-NIGHT OWNER DIGEST
              </div>
              <h3 className="text-base font-extrabold mt-0.5">{audit.ownerDigest.businessDate}</h3>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-white/[0.06] rounded-2xl p-3">
                <div className="text-zinc-400 text-[10px]">Revenue</div>
                <div className="text-lg font-black font-mono-num">{formatEur(audit.ownerDigest.revenue, lang)}</div>
              </div>
              <div className="bg-white/[0.06] rounded-2xl p-3">
                <div className="text-zinc-400 text-[10px]">Est. Net Profit</div>
                <div className="text-lg font-black font-mono-num text-emerald-400">
                  {formatEur(audit.ownerDigest.netProfitEstimate, lang)}
                </div>
              </div>
              <div className="bg-white/[0.06] rounded-2xl p-3">
                <div className="text-zinc-400 text-[10px]">COGS % / Labor %</div>
                <div className="text-sm font-bold font-mono-num">
                  {audit.ownerDigest.cogsPct}% / {audit.ownerDigest.laborPct}%
                </div>
              </div>
              <div className="bg-white/[0.06] rounded-2xl p-3">
                <div className="text-zinc-400 text-[10px]">Delivery Share</div>
                <div className="text-sm font-bold font-mono-num text-amber-300">{audit.ownerDigest.deliverySharePct}%</div>
              </div>
            </div>
            <div className="text-xs text-zinc-300 border-t border-white/10 pt-3 space-y-1">
              <div>Top Seller: <strong>{lang === 'el' ? audit.ownerDigest.topSellerEl : audit.ownerDigest.topSellerEn}</strong></div>
              <div>Voids: <strong>{audit.ownerDigest.voidsCount}</strong> • Wastage: <strong>{formatEur(audit.ownerDigest.wastageEur, lang)}</strong> • Shrinkage: <strong>{formatEur(audit.ownerDigest.shrinkageEur, lang)}</strong></div>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await api.sendExternalNotification({
                    subject: `Roastline Owner Digest (${audit.ownerDigest.businessDate})`,
                    message: `Revenue: ${formatEur(audit.ownerDigest.revenue, lang)} | Net Est: ${formatEur(audit.ownerDigest.netProfitEstimate, lang)} | COGS: ${audit.ownerDigest.cogsPct}% | Labor: ${audit.ownerDigest.laborPct}% | Voids: ${audit.ownerDigest.voidsCount}`,
                  });
                  showToast({ type: 'success', title: r.detail });
                } catch (err) {
                  showToast({ type: 'error', title: err instanceof Error ? err.message : 'Send failed' });
                }
              }}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-extrabold text-xs cursor-pointer"
            >
              {lang === 'el' ? 'Αποστολή Owner Digest (SMS / Email / Webhook)' : 'Dispatch Owner Digest Now'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
