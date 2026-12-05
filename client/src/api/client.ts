import type {
  B2BCustomer,
  ComboRule,
  DailyAnalytics,
  DailyClosingReport,
  DeliveryChannelConfig,
  DeliveryPlatform,
  DemandForecastReport,
  Department,
  DepartmentMessage,
  DocumentType,
  FloorTable,
  GuestServiceRequest,
  Ingredient,
  IntegrationsPublicState,
  InventoryIntelligenceReport,
  InventoryMovement,
  LossPreventionAudit,
  LoyaltyMember,
  MenuCategory,
  MenuEngineeringReport,
  MenuItem,
  ModifierGroup,
  OperationalIntegrationsPublicState,
  Order,
  OrderType,
  PaymentMethod,
  PaymentSessionInfo,
  PickupBoardState,
  PurchaseOrder,
  SelectedModifierInput,
  ServerCallEvent,
  ShiftScheduleEntry,
  StaffMember,
  StaffShift,
  StationTicket,
  StocktakeSession,
  StoreSettings,
  TableReservation,
  TicketStatus,
  TipPoolDistribution,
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
    discountAmount?: number;
    comboApplied?: string | null;
    loyaltyMemberId?: string | null;
    holdKitchenCourse?: boolean;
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
      customerDoy?: string | null;
      customerAddress?: string | null;
      customerKad?: string | null;
      paidItemIds?: string[];
      splitLabel?: string | null;
      loyaltyMemberId?: string | null;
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

  // Table Merge, Visual Layout & Course Hold/Fire
  mergeTables: (sourceTableId: string, targetTableId: string) =>
    request<{ targetOrder: Order; tables: FloorTable[] }>('/api/tables/merge', {
      method: 'POST',
      body: JSON.stringify({ sourceTableId, targetTableId }),
    }),
  saveFloorLayout: (
    tables: { id: string; posX: number; posY: number; width?: number; height?: number; shape?: 'round' | 'rect'; zone?: string }[]
  ) => request<FloorTable[]>('/api/tables/layout', { method: 'PUT', body: JSON.stringify({ tables }) }),
  setTicketCourseHold: (ticketId: string, hold: boolean) =>
    request<StationTicket>(`/api/tickets/${ticketId}/course-hold`, { method: 'PATCH', body: JSON.stringify({ hold }) }),

  // Reservations & Waitlist
  listReservations: () => request<TableReservation[]>('/api/reservations'),
  createReservation: (payload: Partial<TableReservation>) =>
    request<TableReservation>('/api/reservations', { method: 'POST', body: JSON.stringify(payload) }),
  updateReservation: (id: string, payload: { status: TableReservation['status']; tableId?: string | null }) =>
    request<TableReservation>(`/api/reservations/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteReservation: (id: string) => request<void>(`/api/reservations/${id}`, { method: 'DELETE' }),

  // Guest QR Table Experience & Live Pickup Display
  getPublicTable: (token: string) =>
    request<{
      store: { storeName: string; storeSubtitle: string; phone: string; irisMerchantId: string };
      table: FloorTable;
      categories: MenuCategory[];
      modifierGroups: ModifierGroup[];
      menuItems: (MenuItem & { inStock: boolean })[];
      activeOrder: Order | null;
      activeCombos: ComboRule[];
    }>(`/api/public/table/${encodeURIComponent(token)}`),
  submitGuestQrOrder: (
    token: string,
    payload: { guestName?: string; notes?: string; items: { menuItemId: string; quantity: number; selections: SelectedModifierInput[]; notes?: string }[] }
  ) => request<Order>(`/api/public/table/${encodeURIComponent(token)}/orders`, { method: 'POST', body: JSON.stringify(payload) }),
  sendGuestServiceRequest: (token: string, payload: { type: GuestServiceRequest['type']; note?: string }) =>
    request<GuestServiceRequest>(`/api/public/table/${encodeURIComponent(token)}/request`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  payGuestQrTable: (
    token: string,
    payload: { method: PaymentMethod; amount: number; tipAmount?: number; paidItemIds?: string[]; splitLabel?: string }
  ) => request<Order>(`/api/public/table/${encodeURIComponent(token)}/pay`, { method: 'POST', body: JSON.stringify(payload) }),
  listGuestRequests: () => request<GuestServiceRequest[]>('/api/guest-requests'),
  ackGuestRequest: (id: string) => request<GuestServiceRequest>(`/api/guest-requests/${id}/ack`, { method: 'POST' }),
  getPickupBoard: () => request<PickupBoardState>('/api/public/pickup-board'),

  // Greek B2B ΑΦΜ Lookup & Directory
  lookupAfm: (afm: string) =>
    request<{
      afm: string;
      validChecksum: boolean;
      source: 'directory' | 'gsis_demo' | 'generated';
      companyName: string;
      doy: string;
      address: string;
      professionKad: string;
      email: string;
    }>(`/api/b2b/lookup/${encodeURIComponent(afm)}`),
  listB2BCustomers: () => request<B2BCustomer[]>('/api/b2b/customers'),
  saveB2BCustomer: (payload: Partial<B2BCustomer> & { afm: string; companyName: string }) =>
    request<B2BCustomer>('/api/b2b/customers', { method: 'POST', body: JSON.stringify(payload) }),
  deleteB2BCustomer: (id: string) => request<void>(`/api/b2b/customers/${id}`, { method: 'DELETE' }),

  // Delivery Aggregator Hub (efood / Wolt / Box / Direct / Deliverect / Otter)
  getDeliveryHub: () =>
    request<{
      channels: DeliveryChannelConfig[];
      auto86: {
        outOfStockIngredients: { id: string; nameEl: string; nameEn: string }[];
        autoDisabledMenuItems: { id: string; externalPlu: string; nameEl: string; nameEn: string; missingEl: string[] }[];
      };
    }>('/api/delivery/channels'),
  updateDeliveryChannel: (
    platform: DeliveryPlatform,
    payload: Partial<DeliveryChannelConfig> & { apiKey?: string; webhookSecret?: string }
  ) => request<DeliveryChannelConfig>(`/api/delivery/channels/${platform}`, { method: 'PUT', body: JSON.stringify(payload) }),
  testDeliveryChannel: (platform: DeliveryPlatform) =>
    request<{ ok: boolean; latencyMs: number; message: string; channel: DeliveryChannelConfig }>(
      `/api/delivery/channels/${platform}/test`,
      { method: 'POST' }
    ),
  pushDeliveryAuto86: (platform: DeliveryPlatform) =>
    request<{ ok: boolean; mode: string; pushedCount: number; message: string }>(
      `/api/delivery/channels/${platform}/push-86`,
      { method: 'POST' }
    ),
  updateMenuItemPlu: (menuItemId: string, externalPlu: string) =>
    request<MenuItem>(`/api/menu/items/${menuItemId}/plu`, {
      method: 'PATCH',
      body: JSON.stringify({ externalPlu }),
    }),
  simulateDeliveryOrder: (platform: DeliveryPlatform, payload?: { customerName?: string; notes?: string }) =>
    request<Order>(`/api/webhooks/delivery/${platform}`, { method: 'POST', body: JSON.stringify(payload ?? {}) }),

  // Loyalty & Combos
  listLoyalty: (q?: string) => request<LoyaltyMember[]>(`/api/loyalty${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  upsertLoyalty: (payload: { phone: string; name: string; email?: string }) =>
    request<LoyaltyMember>('/api/loyalty', { method: 'POST', body: JSON.stringify(payload) }),
  redeemLoyalty: (id: string) => request<LoyaltyMember>(`/api/loyalty/${id}/redeem`, { method: 'POST' }),
  listCombos: () => request<ComboRule[]>('/api/combos'),
  saveCombo: (payload: Partial<ComboRule>) =>
    request<ComboRule>('/api/combos', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCombo: (id: string) => request<void>(`/api/combos/${id}`, { method: 'DELETE' }),

  // Purchase Orders, Invoice OCR & Stocktake
  listPurchaseOrders: () => request<PurchaseOrder[]>('/api/purchase-orders'),
  autoDraftPurchaseOrders: () => request<PurchaseOrder[]>('/api/purchase-orders/auto-draft', { method: 'POST' }),
  sendPurchaseOrder: (id: string) => request<PurchaseOrder>(`/api/purchase-orders/${id}/send`, { method: 'POST' }),
  receivePurchaseOrder: (
    id: string,
    payload: { invoiceNumber?: string; staffId?: string | null; staffName: string; lines?: { itemId: string; receivedQty: number; unitCost?: number }[] }
  ) => request<PurchaseOrder>(`/api/purchase-orders/${id}/receive`, { method: 'POST', body: JSON.stringify(payload) }),
  parseInvoiceOcr: (text: string) =>
    request<{
      matchedLines: { ingredientId: string; nameEl: string; unit: string; qty: number; totalEur: number; unitCost: number }[];
      unmatchedLines: string[];
    }>('/api/purchase-orders/ocr-parse', { method: 'POST', body: JSON.stringify({ text }) }),
  parseInvoiceImage: (base64Data: string, mimeType: string) =>
    request<{
      mode: 'demo' | 'production';
      vendorName: string;
      invoiceNumber: string;
      matchedLines: { ingredientId: string; nameEl: string; unit: string; qty: number; totalEur: number; unitCost: number }[];
      unmatchedLines: string[];
    }>('/api/purchase-orders/ocr-image', { method: 'POST', body: JSON.stringify({ base64Data, mimeType }) }),
  listStocktakes: () => request<StocktakeSession[]>('/api/stocktakes'),
  createStocktake: (payload: {
    title?: string;
    staffId?: string | null;
    staffName: string;
    counts: { ingredientId: string; countedQty: number }[];
    applyAdjustments: boolean;
  }) => request<StocktakeSession>('/api/stocktakes', { method: 'POST', body: JSON.stringify(payload) }),

  // Profit Intelligence (Menu Engineering BCG, Demand Forecast, Loss Prevention Audit)
  getMenuEngineering: (target = 28) => request<MenuEngineeringReport>(`/api/intelligence/menu-engineering?target=${target}`),
  getDemandForecast: (weather: 'live' | 'sunny_hot' | 'mild' | 'rainy_cold') =>
    request<
      DemandForecastReport & {
        liveWeatherMeta?: { cityName: string; tempC: number; precipMm: number; bucket: string; source: string };
      }
    >(`/api/intelligence/forecast?weather=${weather}`),
  getLossPrevention: () => request<LossPreventionAudit>('/api/intelligence/loss-prevention'),

  // ERGANI II Weekly Rota & Tip Pool
  listRota: (from?: string) => request<ShiftScheduleEntry[]>(`/api/rota${from ? `?from=${from}` : ''}`),
  createRota: (payload: { staffId: string; workDate: string; startTime: string; endTime: string; notes?: string; declareErgani?: boolean }) =>
    request<ShiftScheduleEntry>('/api/rota', { method: 'POST', body: JSON.stringify(payload) }),
  declareErgani: (id: string) => request<ShiftScheduleEntry>(`/api/rota/${id}/ergani-declare`, { method: 'POST' }),
  deleteRota: (id: string) => request<void>(`/api/rota/${id}`, { method: 'DELETE' }),
  previewTips: (method: 'hours' | 'equal' | 'role_weighted', total?: number) =>
    request<{ totalTips: number; method: 'hours' | 'equal' | 'role_weighted'; entries: TipPoolDistribution['entries'] }>(
      `/api/tips/preview?method=${method}${total !== undefined ? `&total=${total}` : ''}`
    ),
  listTipHistory: () => request<TipPoolDistribution[]>('/api/tips/history'),
  distributeTips: (payload: { method: 'hours' | 'equal' | 'role_weighted'; totalTips?: number; createdBy: string }) =>
    request<TipPoolDistribution>('/api/tips/distribute', { method: 'POST', body: JSON.stringify(payload) }),

  // ESC/POS 80mm Thermal Print Payload & Live LAN TCP Printer
  getEscPosReceipt: (orderId: string) =>
    request<{ orderNumber: number; widthChars: number; escPosText: string; escPosBase64: string }>(`/api/orders/${orderId}/escpos`),
  printOrderThermal: (orderId: string, target: 'receipt' | 'barista' | 'kitchen' = 'receipt', openDrawer = false) =>
    request<{ printed: boolean; mode: 'demo' | 'production'; host: string; port: number; escPosText: string; message: string }>(
      `/api/orders/${orderId}/print`,
      { method: 'POST', body: JSON.stringify({ target, openDrawer }) }
    ),

  // Operational & Compliance Integrations (GSIS SOAP, ERGANI II, LAN Printers, Vision OCR, Weather, Notifications)
  getOpsIntegrations: () => request<OperationalIntegrationsPublicState>('/api/integrations/ops'),
  updateOpsIntegration: (
    moduleId: 'gsis' | 'ergani' | 'printer' | 'ocr' | 'weather' | 'notifications',
    payload: Record<string, unknown>
  ) =>
    request<OperationalIntegrationsPublicState>(`/api/integrations/ops/${moduleId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  testOpsIntegration: (moduleId: 'gsis' | 'ergani' | 'printer' | 'ocr' | 'weather' | 'notifications') =>
    request<{ ok: boolean; latencyMs: number; message: string; state: OperationalIntegrationsPublicState }>(
      `/api/integrations/ops/${moduleId}/test`,
      { method: 'POST' }
    ),
  sendExternalNotification: (payload: { recipient?: string; subject: string; message: string }) =>
    request<{ ok: boolean; mode: 'demo' | 'production'; detail: string }>('/api/notifications/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
