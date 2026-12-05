import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Flame,
  Moon,
  Package,
  Receipt,
  Settings,
  Truck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { t } from '../../i18n/translations';
import { AnalyticsDashboard } from './AnalyticsDashboard';
import { InventoryManager } from './InventoryManager';
import { VendorsManagerView } from './VendorsManagerView';
import { MenuRecipeBuilder } from './MenuRecipeBuilder';
import { OrdersHistoryView } from './OrdersHistoryView';
import { StoreAdminView } from './StoreAdminView';
import { ShiftsManagementView } from './ShiftsManagementView';
import { IntelligenceReportView } from './IntelligenceReportView';
import { CloseDayView } from './CloseDayView';

type ManagerTab =
  | 'analytics'
  | 'intelligence'
  | 'close_day'
  | 'inventory'
  | 'vendors'
  | 'menu'
  | 'shifts'
  | 'orders'
  | 'admin';

export function ManagerWorkspace() {
  const { lang, ingredients, vendors, shifts, intelligence } = useStore();
  const [tab, setTab] = useState<ManagerTab>('analytics');

  const lowCount = ingredients.filter((i) => i.currentStock <= i.minThreshold).length;
  const activeShiftsCount = shifts.filter((s) => s.status !== 'completed').length;
  const restockCount = intelligence ? intelligence.criticalCount + intelligence.lowCount : lowCount;

  const sections: {
    title: string;
    items: {
      id: ManagerTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeColor?: string;
    }[];
  }[] = [
    {
      title: lang === 'el' ? 'Λειτουργία Ημέρας' : 'Daily Operations',
      items: [
        { id: 'analytics', label: t(lang, 'mgrDashboard'), icon: BarChart3 },
        {
          id: 'intelligence',
          label: lang === 'el' ? 'Αναπλήρωση & Κινητικότητα' : 'Restock & Movers',
          icon: Flame,
          badge: restockCount > 0 ? restockCount : undefined,
          badgeColor: 'bg-amber-500 text-stone-950',
        },
        { id: 'close_day', label: lang === 'el' ? 'Κλείσιμο Ημέρας' : 'Close Store', icon: Moon },
      ],
    },
    {
      title: lang === 'el' ? 'Αποθήκη & Κατάλογος' : 'Stock & Catalog',
      items: [
        {
          id: 'inventory',
          label: t(lang, 'mgrInventory'),
          icon: Package,
          badge: lowCount > 0 ? lowCount : undefined,
          badgeColor: 'bg-rose-500 text-white',
        },
        {
          id: 'vendors',
          label: lang === 'el' ? 'Προμηθευτές' : 'Vendors',
          icon: Truck,
          badge: vendors.length,
          badgeColor: 'bg-stone-200 text-stone-700',
        },
        { id: 'menu', label: t(lang, 'mgrMenuBuilder'), icon: BookOpen },
      ],
    },
    {
      title: lang === 'el' ? 'Ομάδα & Κατάστημα' : 'Team & Store',
      items: [
        {
          id: 'shifts',
          label: lang === 'el' ? 'Βάρδιες & Ώρες' : 'Shifts & Hours',
          icon: Clock,
          badge: activeShiftsCount > 0 ? activeShiftsCount : undefined,
          badgeColor: 'bg-emerald-600 text-white',
        },
        { id: 'orders', label: t(lang, 'mgrOrders'), icon: Receipt },
        { id: 'admin', label: t(lang, 'mgrAdmin'), icon: Settings },
      ],
    },
  ];

  const activeItem = sections.flatMap((s) => s.items).find((i) => i.id === tab);

  return (
    <div className="max-w-[1680px] mx-auto flex flex-col lg:flex-row min-h-[calc(100vh-4rem)]">
      {/* Modern Left Sidebar Rail (becomes clean scrollable strip on small screens) */}
      <aside className="lg:w-64 xl:w-68 shrink-0 bg-white/85 backdrop-blur-md border-b lg:border-b-0 lg:border-r border-stone-200/80 p-3 lg:p-4">
        {/* Desktop grouped sidebar */}
        <div className="hidden lg:block space-y-5 sticky top-20">
          {sections.map((sec) => (
            <div key={sec.title} className="space-y-1">
              <div className="px-3 text-[10px] font-extrabold uppercase tracking-widest text-stone-400">
                {sec.title}
              </div>
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? item.id === 'close_day'
                          ? 'bg-amber-500 text-stone-950 shadow-sm'
                          : 'bg-[#161210] text-white shadow-sm'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? (item.id === 'close_day' ? 'text-stone-950' : 'text-amber-400') : 'text-stone-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none font-mono-num ${
                          active && item.id !== 'close_day' ? 'bg-white/15 text-white' : item.badgeColor
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Mobile/Tablet horizontal pill rail */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto">
          {sections
            .flatMap((s) => s.items)
            .map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    active ? 'bg-[#161210] text-white' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-stone-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 min-w-0 p-4 md:p-6 lg:p-7 space-y-5">
        {/* Subtle Page Title Header */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-extrabold text-stone-950 tracking-tight">{activeItem?.label}</h1>
          <span className="text-xs font-mono-num text-stone-400 hidden sm:inline">
            {new Date().toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </span>
        </div>

        {tab === 'analytics' && <AnalyticsDashboard onNavigateInventory={() => setTab('intelligence')} />}
        {tab === 'intelligence' && <IntelligenceReportView />}
        {tab === 'close_day' && <CloseDayView />}
        {tab === 'inventory' && <InventoryManager />}
        {tab === 'vendors' && <VendorsManagerView />}
        {tab === 'menu' && <MenuRecipeBuilder />}
        {tab === 'shifts' && <ShiftsManagementView />}
        {tab === 'orders' && <OrdersHistoryView />}
        {tab === 'admin' && <StoreAdminView />}
      </div>
    </div>
  );
}
