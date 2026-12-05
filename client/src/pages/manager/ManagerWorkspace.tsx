import React, { useState } from 'react';
import {
  BarChart3,
  Bike,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Clock,
  Flame,
  Gift,
  Moon,
  Package,
  Plug,
  Receipt,
  Settings,
  Snowflake,
  Sparkles,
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
import { IntegrationsSetupView } from './IntegrationsSetupView';
import { DeliveryHubView } from './DeliveryHubView';
import { SupplyChainView } from './SupplyChainView';
import { ProfitIntelView } from './ProfitIntelView';
import { GrowthCrmView } from './GrowthCrmView';
import { RotaTipsFloorView } from './RotaTipsFloorView';

type ManagerTab =
  | 'analytics'
  | 'intelligence'
  | 'profit_intel'
  | 'delivery_hub'
  | 'close_day'
  | 'inventory'
  | 'supply_chain'
  | 'vendors'
  | 'menu'
  | 'growth_crm'
  | 'shifts'
  | 'rota_floor'
  | 'orders'
  | 'integrations'
  | 'admin';

export function ManagerWorkspace() {
  const { lang, ingredients, vendors, shifts, intelligence, snowEnabled, toggleSnow, showToast } = useStore();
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
          badgeColor: 'bg-[#f9efe5] text-[#8f4f1c]',
        },
        {
          id: 'profit_intel',
          label: lang === 'el' ? 'BCG, Πρόβλεψη & Audit' : 'BCG, Forecast & Audit',
          icon: Sparkles,
        },
        {
          id: 'delivery_hub',
          label: lang === 'el' ? 'Delivery Hub (efood/Wolt)' : 'Delivery Hub',
          icon: Bike,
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
          id: 'supply_chain',
          label: lang === 'el' ? 'POs, OCR & Απογραφή' : 'POs, OCR & Stocktake',
          icon: ClipboardCheck,
        },
        {
          id: 'vendors',
          label: lang === 'el' ? 'Προμηθευτές' : 'Vendors',
          icon: Truck,
          badge: vendors.length,
          badgeColor: 'bg-zinc-200/80 text-zinc-700',
        },
        { id: 'menu', label: t(lang, 'mgrMenuBuilder'), icon: BookOpen },
        {
          id: 'growth_crm',
          label: lang === 'el' ? 'Loyalty, Combos & B2B' : 'Loyalty, Combos & B2B',
          icon: Gift,
        },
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
        {
          id: 'rota_floor',
          label: lang === 'el' ? 'ΕΡΓΑΝΗ, Tips & Κάτοψη QR' : 'ERGANI, Tips & Floor QR',
          icon: Calendar,
        },
        { id: 'orders', label: t(lang, 'mgrOrders'), icon: Receipt },
        {
          id: 'integrations',
          label: lang === 'el' ? 'Πληρωμές & myDATA' : 'Payments & myDATA',
          icon: Plug,
        },
        { id: 'admin', label: t(lang, 'mgrAdmin'), icon: Settings },
      ],
    },
  ];

  const activeItem = sections.flatMap((s) => s.items).find((i) => i.id === tab);

  const handleSnowToggle = async () => {
    await toggleSnow();
    showToast({
      type: 'info',
      title: !snowEnabled
        ? lang === 'el'
          ? 'Ενεργοποιήθηκε το εφέ χιονιού'
          : 'Falling snow enabled'
        : lang === 'el'
        ? 'Απενεργοποιήθηκε το εφέ χιονιού'
        : 'Falling snow disabled',
    });
  };

  return (
    <div className="max-w-[1680px] mx-auto flex flex-col lg:flex-row min-h-[calc(100dvh-4rem)]">
      {/* Architectural Left Sidebar Rail (becomes sleek sticky pill strip on mobile/tablet) */}
      <aside className="lg:w-64 xl:w-68 shrink-0 bg-white/88 backdrop-blur-xl border-b lg:border-b-0 lg:border-r border-zinc-200/80 px-3 py-2.5 lg:p-4 sticky top-15 sm:top-16 lg:static z-30">
        {/* Desktop grouped sidebar */}
        <div className="hidden lg:flex lg:flex-col lg:justify-between sticky top-20 min-h-[calc(100vh-7rem)] gap-6">
          <div className="space-y-5">
            {sections.map((sec) => (
              <div key={sec.title} className="space-y-1">
                <div className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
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
                      className={`btn-tactile w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        active
                          ? item.id === 'close_day'
                            ? 'bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white shadow-sm'
                            : 'bg-[#141418] text-white shadow-sm'
                          : 'text-zinc-600 hover:bg-zinc-100/90 hover:text-zinc-950'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? (item.id === 'close_day' ? 'text-white' : 'text-[#d49b57]') : 'text-zinc-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {item.badge !== undefined && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none font-mono-num ${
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

          {/* Minimalist Seasonal Snow Control Card in Sidebar */}
          <div className="rounded-2xl border border-zinc-200/80 bg-[#f9f8f6] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${
                    snowEnabled ? 'bg-sky-500/15 text-sky-600' : 'bg-zinc-200/70 text-zinc-500'
                  }`}
                >
                  <Snowflake className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-zinc-900 truncate">
                    {lang === 'el' ? 'Εφέ Χιονιού' : 'Falling Snow'}
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate">
                    {lang === 'el' ? 'Εποχιακή ατμόσφαιρα' : 'Seasonal ambience'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={snowEnabled}
                onClick={handleSnowToggle}
                className={`relative w-10 h-5.5 rounded-full transition-colors duration-200 cursor-pointer shrink-0 ${
                  snowEnabled ? 'bg-[#141418]' : 'bg-zinc-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow transition-transform duration-200 ${
                    snowEnabled ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile/Tablet horizontal snap pill rail */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar snap-x">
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
                  className={`btn-tactile snap-start flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    active ? 'bg-[#141418] text-white shadow-xs' : 'bg-zinc-100/90 text-zinc-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d49b57]' : 'text-zinc-500'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono-num font-bold leading-none ${
                        active ? 'bg-white/15 text-white' : item.badgeColor
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 min-w-0 px-3.5 py-4 sm:p-5 md:p-6 lg:p-7 space-y-5">
        {/* Subtle Page Title Header */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg sm:text-xl font-bold text-zinc-950 tracking-tight truncate">{activeItem?.label}</h1>
          <span className="text-xs font-mono-num text-zinc-400 hidden sm:inline shrink-0">
            {new Date().toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </span>
        </div>

        <div key={tab} className="animate-view-in">
          {tab === 'analytics' && <AnalyticsDashboard onNavigateInventory={() => setTab('intelligence')} />}
          {tab === 'intelligence' && <IntelligenceReportView />}
          {tab === 'profit_intel' && <ProfitIntelView />}
          {tab === 'delivery_hub' && <DeliveryHubView />}
          {tab === 'close_day' && <CloseDayView />}
          {tab === 'inventory' && <InventoryManager />}
          {tab === 'supply_chain' && <SupplyChainView />}
          {tab === 'vendors' && <VendorsManagerView />}
          {tab === 'menu' && <MenuRecipeBuilder />}
          {tab === 'growth_crm' && <GrowthCrmView />}
          {tab === 'shifts' && <ShiftsManagementView />}
          {tab === 'rota_floor' && <RotaTipsFloorView />}
          {tab === 'orders' && <OrdersHistoryView />}
          {tab === 'integrations' && <IntegrationsSetupView />}
          {tab === 'admin' && <StoreAdminView />}
        </div>
      </div>
    </div>
  );
}
