import type {
  DailyAnalytics,
  DailyClosingReport,
  Department,
  DepartmentMessage,
  DocumentType,
  FloorTable,
  Ingredient,
  IntegrationsPublicState,
  InventoryIntelligenceReport,
  InventoryMovement,
  MenuCategory,
  MenuItem,
  ModifierGroup,
  Order,
  OrderType,
  PaymentMethod,
  PaymentSessionInfo,
  SelectedModifierInput,
  ServerCallEvent,
  StaffMember,
  StaffShift,
  StationTicket,
  StoreSettings,
  TicketStatus,
  Vendor,
} from '@roastline/shared';

export interface BootstrapData {
  settings: StoreSettings;
  departments: Department[];
  staff: StaffMember[];
  tables: FloorTable[];
  vendors: Vendor[];
  ingredients: Ingredient[];
  categories: MenuCategory[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  orders: Order[];
  tickets: StationTicket[];
  analytics: DailyAnalytics;
  shifts: StaffShift[];
  intelligence: InventoryIntelligenceReport;
  closings: DailyClosingReport[];
  messages: DepartmentMessage[];
  integrations: IntegrationsPublicState;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.message || body.error || `HTTP ${res.status}`) as Error & {
      code?: string;
      details?: unknown;
      status?: number;
    };
    err.code = body.error;
    err.details = body.details;
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  bootstrap: () => request<BootstrapData>('/api/bootstrap'),
  loginPin: (pin: string) =>
    request<StaffMember>('/api/auth/pin', { method: 'POST', body: JSON.stringify({ pin }) }),
  listStaff: () => request<StaffMember[]>('/api/staff'),
  createStaff: (payload: Partial<StaffMember>) =>
    request<StaffMember>('/api/staff', { method: 'POST', body: JSON.stringify(payload) }),
  updateStaff: (id: string, payload: Partial<StaffMember>) =>
    request<StaffMember>(`/api/staff/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteStaff: (id: string) => request<void>(`/api/staff/${id}`, { method: 'DELETE' }),
  updateSettings: (payload: Partial<StoreSettings>) =>
    request<StoreSettings>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  createDepartment: (payload: { code: string; nameEl: string; nameEn: string; color: string; icon?: string }) =>
    request<Department>('/api/departments', { method: 'POST', body: JSON.stringify(payload) }),
  updateDepartment: (id: string, payload: Partial<Department>) =>
    request<Department>(`/api/departments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteDepartment: (id: string) => request<void>(`/api/departments/${id}`, { method: 'DELETE' }),
  createTable: (payload: { code: string; nameEl: string; nameEn: string; zone: FloorTable['zone']; seats: number; shape?: 'round' | 'rect' }) =>
    request<FloorTable>('/api/tables', { method: 'POST', body: JSON.stringify(payload) }),
  updateTable: (id: string, payload: Partial<FloorTable>) =>
    request<FloorTable>(`/api/tables/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTable: (id: string) => request<void>(`/api/tables/${id}`, { method: 'DELETE' }),
  requestTableCheck: (tableId: string) =>
    request<FloorTable[]>(`/api/tables/${tableId}/request-check`, { method: 'POST' }),

  // Vendors
  listVendors: () => request<Vendor[]>('/api/vendors'),
  createVendor: (payload: Partial<Vendor>) =>
    request<Vendor>('/api/vendors', { method: 'POST', body: JSON.stringify(payload) }),
  updateVendor: (id: string, payload: Partial<Vendor>) =>
    request<Vendor>(`/api/vendors/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteVendor: (id: string) => request<void>(`/api/vendors/${id}`, { method: 'DELETE' }),

  // Inventory
  listInventory: () => request<Ingredient[]>('/api/inventory'),
  createIngredient: (payload: Partial<Ingredient> & { staffId?: string; staffName?: string }) =>
    request<Ingredient>('/api/inventory', { method: 'POST', body: JSON.stringify(payload) }),
  updateIngredient: (id: string, payload: Partial<Ingredient> & { staffId?: string; staffName?: string }) =>
    request<Ingredient>(`/api/inventory/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteIngredient: (id: string) => request<void>(`/api/inventory/${id}`, { method: 'DELETE' }),
  inventoryCsvUrl: (filter: 'all' | 'low', vendorId?: string) =>
    `/api/inventory/export.csv?filter=${filter}${vendorId ? `&vendorId=${encodeURIComponent(vendorId)}` : ''}`,
  adjustStock: (
    id: string,
    payload: { delta: number; reason: string; note?: string; staffId?: string; staffName?: string }
  ) => request<Ingredient>(`/api/inventory/${id}/adjust`, { method: 'POST', body: JSON.stringify(payload) }),
  listMovements: (limit = 100, ingredientId?: string) =>
    request<InventoryMovement[]>(
      `/api/inventory/movements?limit=${limit}${ingredientId ? `&ingredientId=${ingredientId}` : ''}`
    ),

  // Menu
  getMenu: () =>
    request<{ categories: MenuCategory[]; modifierGroups: ModifierGroup[]; menuItems: MenuItem[] }>('/api/menu'),
  saveCategory: (payload: Partial<MenuCategory>) =>
    payload.id
      ? request<MenuCategory>(`/api/menu/categories/${payload.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      : request<MenuCategory>('/api/menu/categories', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCategory: (id: string) => request<void>(`/api/menu/categories/${id}`, { method: 'DELETE' }),
  saveMenuItem: (payload: Partial<MenuItem>) =>
    payload.id
      ? request<MenuItem>(`/api/menu/items/${payload.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      : request<MenuItem>('/api/menu/items', { method: 'POST', body: JSON.stringify(payload) }),
  deleteMenuItem: (id: string) => request<void>(`/api/menu/items/${id}`, { method: 'DELETE' }),
  saveModifierGroup: (payload: Partial<ModifierGroup>) =>
    payload.id
      ? request<ModifierGroup>(`/api/menu/modifier-groups/${payload.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      : request<ModifierGroup>('/api/menu/modifier-groups', { method: 'POST', body: JSON.stringify(payload) }),
  deleteModifierGroup: (id: string) => request<void>(`/api/menu/modifier-groups/${id}`, { method: 'DELETE' }),

  // Orders & KDS
  listOrders: (activeOnly = false) => request<Order[]>(`/api/orders?active=${activeOnly}`),
  createOrder: (payload: {
    existingOrderId?: string | null;
    orderType: OrderType;
    tableId?: string | null;
    serverId?: string | null;
    serverName: string;
    customerName?: string;
    notes?: string;
    items: { menuItemId: string; quantity: number; selections: SelectedModifierInput[]; notes?: string }[];
  }) => request<Order>('/api/orders', { method: 'POST', body: JSON.stringify(payload) }),
  recordPayment: (
    orderId: string,
    payload: {
      method: PaymentMethod;
      amount: number;
      tipAmount?: number;
      tenderedAmount?: number | null;
      documentType?: DocumentType;
      customerVatNumber?: string | null;
      customerCompanyName?: string | null;
      providerName?: string | null;
      cardLast4?: string | null;
      irisReference?: string | null;
      staffId?: string | null;
      staffName: string;
    }
  ) => request<Order>(`/api/orders/${orderId}/payments`, { method: 'POST', body: JSON.stringify(payload) }),
  voidOrder: (
    orderId: string,
    payload: { restoreInventory: boolean; reason?: string; staffId?: string | null; staffName: string }
  ) => request<Order>(`/api/orders/${orderId}/void`, { method: 'POST', body: JSON.stringify(payload) }),

  listTickets: (departmentId = 'ALL', includePickedUp = false) =>
    request<StationTicket[]>(`/api/tickets?departmentId=${departmentId}&includePickedUp=${includePickedUp}`),
  updateTicketStatus: (ticketId: string, status: TicketStatus) =>
    request<{ ticket: StationTicket; order: Order }>(`/api/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  toggleOrderItemCheck: (itemId: string) =>
    request<{ ticket: StationTicket; order: Order }>(`/api/order-items/${itemId}/toggle-check`, {
      method: 'POST',
    }),

  // Analytics & Intelligence
  getDailyAnalytics: () => request<DailyAnalytics>('/api/analytics/daily'),
  getIntelligence: () => request<InventoryIntelligenceReport>('/api/intelligence'),

  // Active Order Editing & Table Transfer
  updateOrderItem: (
    orderId: string,
    itemId: string,
    payload: { quantity?: number; notes?: string; staffId?: string | null; staffName: string }
  ) =>
    request<Order>(`/api/orders/${orderId}/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  transferOrder: (orderId: string, targetTableId: string) =>
    request<Order>(`/api/orders/${orderId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetTableId }),
    }),
  reassignOrderServer: (orderId: string, targetServerId: string) =>
    request<Order>(`/api/orders/${orderId}/reassign-server`, {
      method: 'POST',
      body: JSON.stringify({ targetServerId }),
    }),
  reassignAllServerOrders: (fromServerId: string, toServerId: string) =>
    request<Order[]>('/api/orders/reassign-bulk', {
      method: 'POST',
      body: JSON.stringify({ fromServerId, toServerId }),
    }),

  // Inter-Department Messaging
  listMessages: () => request<DepartmentMessage[]>('/api/messages'),
  sendMessage: (payload: {
    senderId: string;
    senderName: string;
    senderRole: StaffMember['role'];
    senderDeptId?: string | null;
    targetChannel: string;
    body: string;
    priority?: 'normal' | 'urgent';
  }) => request<DepartmentMessage>('/api/messages', { method: 'POST', body: JSON.stringify(payload) }),

  // Kitchen / Barista -> Call Server
  callServer: (payload: {
    departmentId: string;
    ticketId?: string | null;
    orderNumber?: number | null;
    tableLabel?: string | null;
    senderName: string;
    reason: ServerCallEvent['reason'];
    message: string;
  }) =>
    request<ServerCallEvent>('/api/calls/server', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Shifts
  listShifts: () => request<StaffShift[]>('/api/shifts'),
  clockIn: (staffId: string, notes = '') =>
    request<StaffShift>('/api/shifts/clock-in', { method: 'POST', body: JSON.stringify({ staffId, notes }) }),
  toggleBreak: (shiftId: string) =>
    request<StaffShift>(`/api/shifts/${shiftId}/break`, { method: 'POST' }),
  clockOut: (shiftId: string, notes?: string, force = false) =>
    request<StaffShift>(`/api/shifts/${shiftId}/clock-out`, { method: 'POST', body: JSON.stringify({ notes, force }) }),
  createManualShift: (payload: {
    staffId: string;
    clockIn: string;
    clockOut?: string | null;
    breakMinutes?: number;
    hourlyRate?: number;
    notes?: string;
  }) => request<StaffShift>('/api/shifts/manual', { method: 'POST', body: JSON.stringify(payload) }),
  updateShift: (
    id: string,
    payload: Partial<{ clockIn: string; clockOut: string | null; breakMinutes: number; hourlyRate: number; status: StaffShift['status']; notes: string }>
  ) => request<StaffShift>(`/api/shifts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteShift: (id: string) => request<void>(`/api/shifts/${id}`, { method: 'DELETE' }),

  // End-of-Day Store Closings
  listClosings: () => request<DailyClosingReport[]>('/api/closings'),
  closeStoreDay: (payload: {
    cashCounted: number;
    autoClockOutShifts: boolean;
    notes: string;
    staffId?: string | null;
    staffName: string;
  }) =>
    request<DailyClosingReport>('/api/closings', { method: 'POST', body: JSON.stringify(payload) }),

  // Integrations (Viva/EFT-POS, IRIS/DIAS, Apple/Google Pay, AADE myDATA/ΥΠΑΗΕΣ)
  getIntegrations: () => request<IntegrationsPublicState>('/api/integrations'),
  updateIntegration: (moduleId: 'viva' | 'iris' | 'wallets' | 'mydata', payload: Record<string, unknown>) =>
    request<unknown>(`/api/integrations/${moduleId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  testIntegration: (moduleId: 'viva' | 'iris' | 'wallets' | 'mydata') =>
    request<{ result: { ok: boolean; latencyMs: number; message: string }; integrations: IntegrationsPublicState }>(
      `/api/integrations/${moduleId}/test`,
      { method: 'POST' }
    ),

  // Live Payment Sessions & Fiscal QR/XML
  initiateEftPos: (payload: {
    orderId: string;
    amount: number;
    tipAmount?: number;
    documentType?: DocumentType;
    customerVatNumber?: string | null;
    customerCompanyName?: string | null;
    staffId?: string | null;
    staffName: string;
  }) => request<PaymentSessionInfo>('/api/payments/eftpos/initiate', { method: 'POST', body: JSON.stringify(payload) }),

  initiateIris: (payload: {
    orderId: string;
    amount: number;
    tipAmount?: number;
    documentType?: DocumentType;
    customerVatNumber?: string | null;
    customerCompanyName?: string | null;
    staffId?: string | null;
    staffName: string;
  }) => request<PaymentSessionInfo>('/api/payments/iris/initiate', { method: 'POST', body: JSON.stringify(payload) }),

  pollPaymentSession: (sessionId: string) =>
    request<{ session: PaymentSessionInfo; order: Order | null }>(`/api/payments/sessions/${sessionId}`),

  confirmPaymentSession: (sessionId: string, payload?: { authCode?: string; cardLast4?: string }) =>
    request<Order>(`/api/payments/sessions/${sessionId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  getOrderFiscal: (orderId: string) =>
    request<{ order: Order; xml: string }>(`/api/orders/${orderId}/fiscal`),

  retryMyDataTransmit: (orderId: string) =>
    request<Order>(`/api/orders/${orderId}/mydata/transmit`, { method: 'POST' }),
};
