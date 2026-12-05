import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DailyAnalytics,
  DailyClosingReport,
  Department,
  DepartmentMessage,
  FloorTable,
  Ingredient,
  IntegrationsPublicState,
  InventoryIntelligenceReport,
  Language,
  MenuCategory,
  MenuItem,
  ModifierGroup,
  Order,
  PickupNotificationEvent,
  ServerCallEvent,
  StaffMember,
  StaffShift,
  StationTicket,
  StoreSettings,
  Vendor,
  WsEvent,
} from '@roastline/shared';
import { api } from '../api/client';
import { playNewTicketPing, playPickupChime } from '../utils/sound';

export type WorkspaceView = 'server' | 'kds' | 'manager';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

interface StoreContextValue {
  loading: boolean;
  wsConnected: boolean;
  lang: Language;
  setLang: (lang: Language) => void;
  currentStaff: StaffMember | null;
  activeWorkspace: WorkspaceView;
  loginStaff: (staff: StaffMember) => void;
  logout: () => void;

  settings: StoreSettings | null;
  departments: Department[];
  staffList: StaffMember[];
  tables: FloorTable[];
  vendors: Vendor[];
  ingredients: Ingredient[];
  categories: MenuCategory[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  orders: Order[];
  tickets: StationTicket[];
  analytics: DailyAnalytics | null;
  shifts: StaffShift[];
  intelligence: InventoryIntelligenceReport | null;
  closings: DailyClosingReport[];
  messages: DepartmentMessage[];
  integrations: IntegrationsPublicState | null;
  setIntegrations: React.Dispatch<React.SetStateAction<IntegrationsPublicState | null>>;
  unreadMessagesCount: number;
  clearUnreadMessages: () => void;
  activeStaffShift: StaffShift | null;

  pickupAlerts: PickupNotificationEvent[];
  dismissPickupAlert: (ticketId: string) => void;
  serverCalls: ServerCallEvent[];
  dismissServerCall: (callId: string) => void;
  toasts: ToastMessage[];
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  refreshAll: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;
  refreshTickets: () => Promise<void>;
  snowEnabled: boolean;
  toggleSnow: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function roleToWorkspace(role: StaffMember['role']): WorkspaceView {
  if (role === 'manager') return 'manager';
  if (role === 'barista' || role === 'kitchen') return 'kds';
  return 'server';
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('roastline_lang');
    return saved === 'en' ? 'en' : 'el';
  });

  const [currentStaff, setCurrentStaff] = useState<StaffMember | null>(() => {
    try {
      const raw = sessionStorage.getItem('roastline_staff');
      return raw ? (JSON.parse(raw) as StaffMember) : null;
    } catch {
      return null;
    }
  });

  const activeWorkspace: WorkspaceView = currentStaff ? roleToWorkspace(currentStaff.role) : 'server';

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [tables, setTables] = useState<FloorTable[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<StationTicket[]>([]);
  const [analytics, setAnalytics] = useState<DailyAnalytics | null>(null);
  const [shifts, setShifts] = useState<StaffShift[]>([]);
  const [intelligence, setIntelligence] = useState<InventoryIntelligenceReport | null>(null);
  const [closings, setClosings] = useState<DailyClosingReport[]>([]);
  const [messages, setMessages] = useState<DepartmentMessage[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationsPublicState | null>(null);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const clearUnreadMessages = useCallback(() => setUnreadMessagesCount(0), []);

  const [pickupAlerts, setPickupAlerts] = useState<PickupNotificationEvent[]>([]);
  const [serverCalls, setServerCalls] = useState<ServerCallEvent[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const workspaceRef = useRef(activeWorkspace);
  workspaceRef.current = activeWorkspace;
  const staffRef = useRef(currentStaff);
  staffRef.current = currentStaff;

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem('roastline_lang', next);
    document.documentElement.lang = next;
  }, []);

  const showToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-4), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const dismissPickupAlert = useCallback((ticketId: string) => {
    setPickupAlerts((prev) => prev.filter((p) => p.ticketId !== ticketId));
  }, []);

  const dismissServerCall = useCallback((callId: string) => {
    setServerCalls((prev) => prev.filter((c) => c.id !== callId));
  }, []);

  const loginStaff = useCallback((staff: StaffMember) => {
    setCurrentStaff(staff);
    sessionStorage.setItem('roastline_staff', JSON.stringify(staff));
  }, []);

  const logout = useCallback(() => {
    setCurrentStaff(null);
    sessionStorage.removeItem('roastline_staff');
  }, []);

  const refreshAll = useCallback(async () => {
    const data = await api.bootstrap();
    setSettings(data.settings);
    setDepartments(data.departments);
    setStaffList(data.staff);
    setTables(data.tables);
    setVendors(data.vendors ?? []);
    setIngredients(data.ingredients);
    setCategories(data.categories);
    setModifierGroups(data.modifierGroups);
    setMenuItems(data.menuItems);
    setOrders(data.orders);
    setTickets(data.tickets);
    setAnalytics(data.analytics);
    setShifts(data.shifts);
    setIntelligence(data.intelligence);
    setClosings(data.closings);
    setMessages(data.messages ?? []);
    setIntegrations(data.integrations ?? null);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    const [a, intel] = await Promise.all([api.getDailyAnalytics(), api.getIntelligence()]);
    setAnalytics(a);
    setIntelligence(intel);
  }, []);

  const refreshTickets = useCallback(async () => {
    const t = await api.listTickets('ALL', false);
    setTickets(t);
  }, []);

  const snowEnabled = Boolean(settings?.snowEnabled);

  const toggleSnow = useCallback(async () => {
    const next = !settings?.snowEnabled;
    setSettings((prev) => (prev ? { ...prev, snowEnabled: next } : prev));
    try {
      const updated = await api.updateSettings({ snowEnabled: next });
      setSettings(updated);
    } catch {
      setSettings((prev) => (prev ? { ...prev, snowEnabled: !next } : prev));
    }
  }, [settings?.snowEnabled]);

  const activeStaffShift = useMemo(() => {
    if (!currentStaff) return null;
    return shifts.find((s) => s.staffId === currentStaff.id && s.status !== 'completed') ?? null;
  }, [shifts, currentStaff]);

  useEffect(() => {
    refreshAll()
      .catch((err) => console.error('Bootstrap failed:', err))
      .finally(() => setLoading(false));
  }, [refreshAll]);

  // WebSocket live connection with automatic reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closed = false;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) reconnectTimer = window.setTimeout(connect, 2000);
      };
      ws.onerror = () => ws?.close();

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as WsEvent;
          switch (msg.type) {
            case 'order:created':
              setOrders((prev) => {
                const exists = prev.some((o) => o.id === msg.order.id);
                return exists ? prev.map((o) => (o.id === msg.order.id ? msg.order : o)) : [msg.order, ...prev];
              });
              api.listTickets('ALL', false).then(setTickets).catch(() => {});
              if (workspaceRef.current === 'kds') {
                const myDept = staffRef.current?.departmentId;
                const relevant = !myDept || msg.order.tickets.some((tk) => tk.departmentId === myDept);
                if (relevant) playNewTicketPing();
              }
              break;

            case 'order:updated':
              setOrders((prev) => {
                const exists = prev.some((o) => o.id === msg.order.id);
                return exists ? prev.map((o) => (o.id === msg.order.id ? msg.order : o)) : [msg.order, ...prev];
              });
              api.listTickets('ALL', false).then(setTickets).catch(() => {});
              break;

            case 'ticket:updated':
              setTickets((prev) => {
                if (msg.ticket.status === 'picked_up' || msg.ticket.status === 'voided') {
                  return prev.filter((t) => t.id !== msg.ticket.id);
                }
                const exists = prev.some((t) => t.id === msg.ticket.id);
                return exists ? prev.map((t) => (t.id === msg.ticket.id ? msg.ticket : t)) : [...prev, msg.ticket];
              });
              if (msg.ticket.status === 'picked_up' || msg.ticket.status === 'voided') {
                setPickupAlerts((prev) => prev.filter((p) => p.ticketId !== msg.ticket.id));
              }
              break;

            case 'pickup:ready':
              setPickupAlerts((prev) => [
                msg.notification,
                ...prev.filter((p) => p.ticketId !== msg.notification.ticketId),
              ]);
              if (workspaceRef.current === 'server') {
                playPickupChime();
              }
              break;

            case 'server:call':
              setServerCalls((prev) => [msg.call, ...prev.slice(0, 7)]);
              if (workspaceRef.current === 'server') {
                playPickupChime();
              }
              break;

            case 'chat:message':
              setMessages((prev) => [...prev.slice(-99), msg.message]);
              if (msg.message.senderId !== staffRef.current?.id) {
                setUnreadMessagesCount((n) => n + 1);
                if (msg.message.priority === 'urgent') {
                  playNewTicketPing();
                }
              }
              break;

            case 'shifts:updated':
              setShifts(msg.shifts);
              break;

            case 'store:closed':
              setClosings((prev) => [msg.closing, ...prev.filter((c) => c.id !== msg.closing.id)]);
              break;

            case 'inventory:updated':
              setIngredients(msg.ingredients);
              api.getIntelligence().then(setIntelligence).catch(() => {});
              break;

            case 'vendors:updated':
              setVendors(msg.vendors);
              api.getIntelligence().then(setIntelligence).catch(() => {});
              break;

            case 'tables:updated':
              setTables(msg.tables);
              break;

            case 'settings:updated':
              setSettings(msg.settings);
              break;

            case 'menu:updated':
              api
                .bootstrap()
                .then((d) => {
                  setDepartments(d.departments);
                  setCategories(d.categories);
                  setModifierGroups(d.modifierGroups);
                  setMenuItems(d.menuItems);
                })
                .catch(() => {});
              break;

            case 'analytics:refresh':
              api.getDailyAnalytics().then(setAnalytics).catch(() => {});
              api.getIntelligence().then(setIntelligence).catch(() => {});
              break;
          }
        } catch {
          // ignore
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return (
    <StoreContext.Provider
      value={{
        loading,
        wsConnected,
        lang,
        setLang,
        currentStaff,
        activeWorkspace,
        loginStaff,
        logout,
        settings,
        departments,
        staffList,
        tables,
        vendors,
        ingredients,
        categories,
        modifierGroups,
        menuItems,
        orders,
        tickets,
        analytics,
        shifts,
        intelligence,
        closings,
        messages,
        integrations,
        setIntegrations,
        unreadMessagesCount,
        clearUnreadMessages,
        activeStaffShift,
        pickupAlerts,
        dismissPickupAlert,
        serverCalls,
        dismissServerCall,
        toasts,
        showToast,
        dismissToast,
        refreshAll,
        refreshAnalytics,
        refreshTickets,
        snowEnabled,
        toggleSnow,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
