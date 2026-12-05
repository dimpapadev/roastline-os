import React from 'react';
import {
  AlertTriangle,
  Award,
  Clock,
  Euro,
  Package,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatEur } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { loc, paymentMethodLabel, t } from '../../i18n/translations';

interface Props {
  onNavigateInventory: () => void;
}

export function AnalyticsDashboard({ onNavigateInventory }: Props) {
  const { lang, analytics, ingredients, settings } = useStore();

  if (!analytics) {
    return <div className="p-8 text-sm text-stone-500">Loading analytics...</div>;
  }

  const lowStockItems = ingredients
    .filter((i) => i.currentStock <= i.minThreshold)
    .sort((a, b) => a.currentStock / Math.max(1, a.minThreshold) - b.currentStock / Math.max(1, b.minThreshold));

  const kpis = [
    {
      label: t(lang, 'kpiRevenue'),
      value: formatEur(analytics.totalRevenue, lang),
      sub: `${t(lang, 'netValue')}: ${formatEur(analytics.netRevenue, lang)} • ΦΠΑ: ${formatEur(analytics.totalVat, lang)}`,
      icon: Euro,
      accent: 'bg-[#f9efe5] text-[#9c5a20] border border-[#d49b57]/30',
    },
    {
      label: t(lang, 'kpiGrossProfit'),
      value: formatEur(analytics.grossProfit, lang),
      sub: `${analytics.grossMarginPct.toFixed(1)}% ${t(lang, 'estimatedMargin')} • COGS ${formatEur(analytics.totalCogs, lang)}`,
      icon: TrendingUp,
      accent: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    },
    {
      label: t(lang, 'kpiOrders'),
      value: String(analytics.totalOrders),
      sub: `${t(lang, 'dineIn')}: ${analytics.dineInOrders} • ${t(lang, 'takeaway')}: ${analytics.takeawayOrders}`,
      icon: ShoppingBag,
      accent: 'bg-sky-50 text-sky-700 border border-sky-200/80',
    },
    {
      label: t(lang, 'kpiAvgTicket'),
      value: formatEur(analytics.averageTicketValue, lang),
      sub: `${t(lang, 'tip')}: ${formatEur(analytics.totalTips, lang)} • ${lang === 'el' ? 'Εξοφλημένες' : 'Paid'}: ${analytics.paidOrders}`,
      icon: Receipt,
      accent: 'bg-zinc-100 text-zinc-900 border border-zinc-200/80',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-card hover:-translate-y-0.5 hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  {k.label}
                </span>
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${k.accent}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold font-mono-num text-zinc-950">{k.value}</div>
              <div className="mt-1.5 text-[11px] font-medium text-zinc-500 leading-snug">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Main Charts & Z-Report Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        {/* Hourly Sales Chart */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-zinc-900">{t(lang, 'hourlySalesTitle')}</h3>
            <span className="text-xs font-mono-num text-zinc-400">{analytics.date}</span>
          </div>
          <div className="h-56 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.hourlySeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="amberGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#b86f2d" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#b86f2d" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}€`} />
                <Tooltip
                  formatter={(value: number) => [formatEur(value, lang), lang === 'el' ? 'Τζίρος' : 'Revenue']}
                  contentStyle={{ borderRadius: 14, borderColor: '#e4e4e7', fontSize: 12, boxShadow: '0 8px 24px -8px rgba(0,0,0,0.12)' }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#b86f2d"
                  strokeWidth={2.5}
                  fill="url(#amberGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Greek Z-Report & Payment Methods */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-extrabold text-stone-900">{t(lang, 'zReportTitle')}</h3>
              <span className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-600">
                Α.Φ.Μ. {settings?.afm}
              </span>
            </div>

            <div className="space-y-2">
              {analytics.paymentBreakdown.map((pb) => (
                <div
                  key={pb.method}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#faf8f5] border border-stone-200/80 text-xs"
                >
                  <div>
                    <div className="font-bold text-stone-900">{paymentMethodLabel(lang, pb.method)}</div>
                    <div className="text-[10px] text-stone-500">
                      {pb.count} {lang === 'el' ? 'συναλλαγές' : 'txns'}
                      {pb.tips > 0 ? ` • Tip ${formatEur(pb.tips, lang)}` : ''}
                    </div>
                  </div>
                  <div className="font-mono-num font-extrabold text-sm text-stone-950">
                    {formatEur(pb.amount, lang)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-stone-200 grid grid-cols-3 gap-2 text-center">
            <div className="bg-stone-50 rounded-xl p-2.5 border border-stone-200/70">
              <div className="text-[10px] font-bold text-stone-500">{t(lang, 'vat13')}</div>
              <div className="font-mono-num font-extrabold text-sm text-stone-900 mt-0.5">
                {formatEur(analytics.vat13Total, lang)}
              </div>
            </div>
            <div className="bg-stone-50 rounded-xl p-2.5 border border-stone-200/70">
              <div className="text-[10px] font-bold text-stone-500">{t(lang, 'vat24')}</div>
              <div className="font-mono-num font-extrabold text-sm text-stone-900 mt-0.5">
                {formatEur(analytics.vat24Total, lang)}
              </div>
            </div>
            <div className="bg-red-50 rounded-xl p-2.5 border border-red-200/70">
              <div className="text-[10px] font-bold text-red-700">{t(lang, 'kpiWastage')}</div>
              <div className="font-mono-num font-extrabold text-sm text-red-800 mt-0.5">
                {formatEur(analytics.wastageCostToday, lang)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 3-col: Top Products, Department SLAs + Servers, Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Selling Products */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs">
          <div className="flex items-center gap-2 mb-3.5">
            <Award className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-extrabold text-stone-900">{t(lang, 'topProductsTitle')}</h3>
          </div>
          <div className="divide-y divide-stone-100">
            {analytics.topProducts.map((p, idx) => (
              <div key={p.menuItemId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-stone-100 font-mono-num font-bold text-stone-600 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 truncate">{loc(lang, p.nameEl, p.nameEn)}</div>
                    <div className="text-[10px] text-emerald-700 font-medium">
                      {lang === 'el' ? 'Καθαρό κέρδος' : 'Net profit'}: {formatEur(p.profit, lang)}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-num">
                  <div className="font-extrabold text-stone-950">{formatEur(p.revenue, lang)}</div>
                  <div className="text-[10px] text-stone-500">{p.quantity}x</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Department SLA + Server Stats */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs">
            <div className="flex items-center gap-2 mb-3.5">
              <Clock className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-extrabold text-stone-900">{t(lang, 'departmentSlaTitle')}</h3>
            </div>
            <div className="space-y-2.5">
              {analytics.departmentStats.map((d) => {
                const mins = Math.floor(d.avgPrepSeconds / 60);
                const secs = d.avgPrepSeconds % 60;
                return (
                  <div key={d.departmentId} className="p-3 rounded-xl bg-[#faf8f5] border border-stone-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                      <div>
                        <div className="text-xs font-bold text-stone-900">{loc(lang, d.nameEl, d.nameEn)}</div>
                        <div className="text-[10px] text-stone-500">
                          {lang === 'el' ? 'Ενεργές' : 'Active'}: {d.activeTickets} • {lang === 'el' ? 'Ολοκλ.' : 'Done'}: {d.completedTickets}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-800">
                      {mins}m {String(secs).padStart(2, '0')}s
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs">
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-stone-900">{t(lang, 'serverPerformanceTitle')}</h3>
            </div>
            <div className="space-y-2">
              {analytics.serverStats.map((s) => (
                <div key={s.serverId} className="flex items-center justify-between text-xs py-1.5 border-b border-stone-100 last:border-0">
                  <div>
                    <div className="font-bold text-stone-900">{s.serverName}</div>
                    <div className="text-[10px] text-stone-500">
                      {s.ordersCount} {lang === 'el' ? 'παραγγελίες' : 'orders'}
                      {s.totalTips > 0 ? ` • Tips ${formatEur(s.totalTips, lang)}` : ''}
                    </div>
                  </div>
                  <div className="font-mono-num font-extrabold text-stone-950">{formatEur(s.totalSales, lang)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Low Stock Alert Feed */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <h3 className="text-sm font-extrabold text-stone-900">{t(lang, 'kpiLowStock')}</h3>
              </div>
              <span className="text-xs font-mono-num font-extrabold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                {lowStockItems.length}
              </span>
            </div>

            {lowStockItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-emerald-700 font-semibold bg-emerald-50 rounded-xl">
                {lang === 'el' ? 'Όλα τα υλικά έχουν επαρκές απόθεμα!' : 'All ingredients are well-stocked!'}
              </div>
            ) : (
              <div className="space-y-2">
                {lowStockItems.slice(0, 7).map((item) => {
                  const isOut = item.currentStock <= 0;
                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        isOut ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <div className="font-bold text-stone-900 truncate">{loc(lang, item.nameEl, item.nameEn)}</div>
                      <div className="flex justify-between items-center mt-1 font-mono-num text-[11px]">
                        <span className={isOut ? 'text-red-700 font-extrabold' : 'text-amber-800 font-bold'}>
                          {item.currentStock} {item.unit}
                        </span>
                        <span className="text-stone-500">min {item.minThreshold}{item.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onNavigateInventory}
            className="mt-4 w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
            <span>{t(lang, 'mgrInventory')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
