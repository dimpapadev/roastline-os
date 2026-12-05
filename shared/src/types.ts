export type Language = 'el' | 'en';

export type StaffRole = 'server' | 'barista' | 'kitchen' | 'manager';

export type IngredientUnit = 'g' | 'ml' | 'pcs';

export type IngredientCategory =
  | 'coffee'
  | 'dairy'
  | 'sweeteners'
  | 'syrups'
  | 'bakery'
  | 'kitchen'
  | 'beverages'
  | 'packaging';

export type MovementReason =
  | 'order_deduction'
  | 'restock'
  | 'wastage'
  | 'adjustment'
  | 'void_restore';

export type TableZone = 'MAIN_HALL' | 'PATIO' | 'BAR';

export type TableStatus = 'available' | 'occupied' | 'ready_pickup' | 'check_requested';

export type OrderType = 'dine_in' | 'takeaway';

export type OrderChannel = 'dine_in' | 'takeaway' | 'qr_table' | 'efood' | 'wolt' | 'box' | 'direct_web';

export type DeliveryPlatform = 'efood' | 'wolt' | 'box' | 'direct_web';

export type VatCategory = 'coffee_beverage' | 'food_bakery';

export type ModifierSelectionType = 'single' | 'multiple' | 'stepper';

export type ModifierGroupRole =
  | 'standard'
  | 'size'
  | 'sweetness_level'
  | 'sugar_type'
  | 'milk'
  | 'bean';

export type OrderStatus = 'open' | 'in_progress' | 'ready' | 'served' | 'paid' | 'voided';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export type TicketStatus = 'queued' | 'preparing' | 'ready' | 'picked_up' | 'voided';

export type PaymentMethod = 'cash' | 'eft_pos' | 'iris' | 'apple_google_pay';

export type DocumentType = 'receipt' | 'invoice';

export type IntegrationMode = 'demo' | 'sandbox' | 'production';

export type EftPosProviderType =
  | 'viva_cloud_terminal'
  | 'cardlink_worldline'
  | 'nexi_greece'
  | 'epay_euronet'
  | 'eurobank_worldline'
  | 'nbg_pay';

export type IrisProviderType =
  | 'viva_iris'
  | 'dias_direct'
  | 'eurobank_iris'
  | 'alpha_iris'
  | 'piraeus_iris'
  | 'nbg_iris'
  | 'static_qr_manual';

export type WalletProviderType =
  | 'viva_nfc'
  | 'pos_nfc_passthrough'
  | 'stripe_terminal'
  | 'apple_pay_direct'
  | 'google_pay_direct';

export type MyDataProviderType =
  | 'aade_mydata_direct'
  | 'ypahes_epsilon'
  | 'ypahes_softone'
  | 'ypahes_prosvasis'
  | 'ypahes_simply'
  | 'ypahes_generic'
  | 'fhm_local_bridge';

export interface VivaIntegrationPublicConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: EftPosProviderType;
  merchantId: string;
  clientId: string;
  hasClientSecret: boolean;
  clientSecretPreview: string;
  terminalId: string;
  cashRegisterId: string;
  sourceCode: string;
  apiBaseUrl: string;
  aadeInterconnectionEnabled: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface WalletIntegrationPublicConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: WalletProviderType;
  applePayEnabled: boolean;
  googlePayEnabled: boolean;
  appleMerchantId: string;
  googleMerchantId: string;
  gatewayApiUrl: string;
  hasGatewayApiKey: boolean;
  gatewayApiKeyPreview: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface IrisIntegrationPublicConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: IrisProviderType;
  merchantId: string;
  merchantAfm: string;
  iban: string;
  apiBaseUrl: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface MyDataIntegrationPublicConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: MyDataProviderType;
  aadeUserId: string;
  hasSubscriptionKey: boolean;
  subscriptionKeyPreview: string;
  ypahesApiUrl: string;
  hasYpahesApiKey: boolean;
  ypahesApiKeyPreview: string;
  branchCode: number;
  receiptSeries: string;
  invoiceSeries: string;
  autoTransmitOnPay: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface IntegrationsPublicState {
  viva: VivaIntegrationPublicConfig;
  iris: IrisIntegrationPublicConfig;
  wallets: WalletIntegrationPublicConfig;
  mydata: MyDataIntegrationPublicConfig;
}

export interface PaymentSessionInfo {
  sessionId: string;
  orderId: string;
  method: PaymentMethod;
  mode: IntegrationMode;
  provider: string;
  amount: number;
  tipAmount: number;
  status: 'connecting' | 'awaiting_customer' | 'approved' | 'declined' | 'expired';
  qrPayload?: string | null;
  qrSvgDataUrl?: string | null;
  externalRef?: string | null;
  authCode?: string | null;
  cardLast4?: string | null;
  message?: string | null;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  storeSubtitle: string;
  afm: string;
  doy: string;
  address: string;
  phone: string;
  eftPosProvider: string;
  irisMerchantId: string;
  snowEnabled?: boolean;
}

export interface Department {
  id: string;
  code: string;
  nameEl: string;
  nameEn: string;
  color: string;
  icon: string;
  sortOrder: number;
  active: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  departmentId: string | null;
  pin: string;
  active: boolean;
  avatarColor: string;
  hourlyRate: number;
}

export type ShiftStatus = 'active' | 'on_break' | 'completed';

export interface StaffShift {
  id: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
  departmentId: string | null;
  hourlyRate: number;
  clockIn: string;
  clockOut: string | null;
  breakStartedAt: string | null;
  breakMinutes: number;
  workedMinutes: number;
  laborCost: number;
  status: ShiftStatus;
  notes: string;
}

export interface DepartmentMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: StaffRole;
  senderDeptId: string | null;
  targetChannel: string; // 'ALL' | 'SERVER' | 'MANAGER' | departmentId
  body: string;
  priority: 'normal' | 'urgent';
  createdAt: string;
}

export interface ServerCallEvent {
  id: string;
  departmentId: string;
  departmentNameEl: string;
  departmentNameEn: string;
  departmentColor: string;
  ticketId: string | null;
  orderNumber: number | null;
  tableLabel: string | null;
  senderName: string;
  reason: 'pickup' | 'question' | 'urgent' | 'assistance';
  message: string;
  timestamp: string;
}

export interface RestockRecommendation {
  ingredientId: string;
  sku: string;
  nameEl: string;
  nameEn: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  supplier: string;
  currentStock: number;
  minThreshold: number;
  parLevel: number;
  usedToday: number;
  suggestedFillQty: number;
  estimatedCost: number;
  urgency: 'critical' | 'low' | 'watch';
  percentOfPar: number;
}

export interface HighMovingProductReport {
  menuItemId: string;
  nameEl: string;
  nameEn: string;
  departmentNameEl: string;
  departmentNameEn: string;
  departmentColor: string;
  quantitySold: number;
  revenue: number;
  revenueSharePct: number;
  totalCost: number;
  netProfit: number;
  marginPct: number;
  classification: 'star' | 'high_mover' | 'high_margin' | 'steady';
  atStockRisk: boolean;
  lowIngredientNamesEl: string[];
  lowIngredientNamesEn: string[];
}

export interface InventoryIntelligenceReport {
  generatedAt: string;
  totalRestockCost: number;
  criticalCount: number;
  lowCount: number;
  restockList: RestockRecommendation[];
  supplierGroups: {
    supplier: string;
    itemCount: number;
    estimatedCost: number;
    items: RestockRecommendation[];
  }[];
  highMovers: HighMovingProductReport[];
}

export interface DailyClosingReport {
  id: string;
  businessDate: string;
  closedByStaffId: string | null;
  closedByStaffName: string;
  closedAt: string;
  totalRevenue: number;
  netRevenue: number;
  vat13Total: number;
  vat24Total: number;
  totalVat: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  laborCost: number;
  laborPct: number;
  wastageCost: number;
  netOperatingProfit: number;
  totalOrders: number;
  paidOrders: number;
  voidedOrders: number;
  averageTicketValue: number;
  tipsTotal: number;
  cashExpected: number;
  cashCounted: number;
  cashVariance: number;
  eftPosTotal: number;
  irisTotal: number;
  walletTotal: number;
  totalStaffHours: number;
  shiftsCount: number;
  notes: string;
  topProducts: HighMovingProductReport[];
  restockItems: RestockRecommendation[];
}

export interface FloorTable {
  id: string;
  code: string;
  nameEl: string;
  nameEn: string;
  zone: TableZone;
  seats: number;
  posX: number;
  posY: number;
  width: number;
  height: number;
  shape: 'round' | 'rect';
  status: TableStatus;
  activeOrderId: string | null;
  qrToken?: string;
}

export interface Vendor {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  afm: string;
  category: IngredientCategory | 'general';
  leadTimeDays: number;
  paymentTerms: string;
  minOrderEur: number;
  notes: string;
  active: boolean;
  createdAt: string;
}

export interface Ingredient {
  id: string;
  sku: string;
  nameEl: string;
  nameEn: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  currentStock: number;
  minThreshold: number;
  parLevel: number;
  costPerUnit: number;
  vendorId: string | null;
  supplier: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  ingredientId: string;
  ingredientNameEl?: string;
  ingredientNameEn?: string;
  unit?: IngredientUnit;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: MovementReason;
  referenceId: string | null;
  note: string;
  staffId: string | null;
  staffName: string | null;
  createdAt: string;
}

export interface MenuCategory {
  id: string;
  nameEl: string;
  nameEn: string;
  icon: string;
  sortOrder: number;
  active: boolean;
}

export interface RecipeIngredient {
  ingredientId: string;
  quantity: number;
  scalesWithSize: boolean;
  takeawayOnly?: boolean;
}

export interface ModifierOptionIngredient {
  ingredientId: string;
  quantity: number;
  scalesWithSize: boolean;
  replacesIngredientId?: string | null;
}

export interface ModifierOption {
  id: string;
  groupId: string;
  nameEl: string;
  nameEn: string;
  priceDelta: number;
  sizeMultiplier: number | null;
  multiplierValue: number | null;
  isDefault: boolean;
  maxQty: number;
  sortOrder: number;
  ingredients: ModifierOptionIngredient[];
}

export interface ModifierGroup {
  id: string;
  nameEl: string;
  nameEn: string;
  selectionType: ModifierSelectionType;
  role: ModifierGroupRole;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  departmentId: string;
  nameEl: string;
  nameEn: string;
  descriptionEl: string;
  descriptionEn: string;
  prepNotesEl: string;
  prepNotesEn: string;
  prepTimeMinutes: number;
  basePrice: number;
  vatCategory: VatCategory;
  accentColor: string;
  active: boolean;
  sortOrder: number;
  externalPlu?: string;
  recipe: RecipeIngredient[];
  modifierGroupIds: string[];
}

export interface SelectedModifierInput {
  groupId: string;
  optionId: string;
  qty: number;
}

export interface OrderItemSelection {
  groupId: string;
  groupNameEl: string;
  groupNameEn: string;
  optionId: string;
  optionNameEl: string;
  optionNameEn: string;
  qty: number;
  unitPriceDelta: number;
}

export interface IngredientUsage {
  ingredientId: string;
  quantity: number;
}

export interface CartItemDraft {
  draftId: string;
  menuItemId: string;
  quantity: number;
  selections: SelectedModifierInput[];
  notes: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  ticketId: string | null;
  menuItemId: string;
  departmentId: string;
  nameEl: string;
  nameEn: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  totalPrice: number;
  totalCost: number;
  vatRate: number;
  netAmount: number;
  vatAmount: number;
  selections: OrderItemSelection[];
  notes: string;
  checkedDone: boolean;
  ingredientDeductions: IngredientUsage[];
}

export interface StationTicket {
  id: string;
  orderId: string;
  orderNumber: number;
  departmentId: string;
  departmentCode: string;
  departmentNameEl: string;
  departmentNameEn: string;
  departmentColor: string;
  tableId: string | null;
  tableLabel: string;
  orderType: OrderType;
  serverId: string | null;
  serverName: string;
  status: TicketStatus;
  items: OrderItem[];
  createdAt: string;
  startedAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  courseHold?: boolean;
  courseLabel?: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amount: number;
  tipAmount: number;
  tenderedAmount: number | null;
  changeAmount: number | null;
  providerName: string | null;
  terminalId: string | null;
  authCode: string | null;
  cardLast4: string | null;
  irisReference: string | null;
  paidItemIds?: string[];
  splitLabel?: string | null;
  staffId: string | null;
  staffName: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: number;
  orderType: OrderType;
  tableId: string | null;
  tableLabel: string;
  serverId: string | null;
  serverName: string;
  customerName: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  documentType: DocumentType;
  customerVatNumber: string | null;
  customerCompanyName: string | null;
  mydataMark: string | null;
  mydataUid: string | null;
  mydataQrUrl: string | null;
  mydataQrDataUrl: string | null;
  mydataStatus: 'none' | 'demo' | 'transmitted' | 'failed';
  mydataError: string | null;
  subtotal: number;
  netTotal: number;
  vat13Net: number;
  vat13Amount: number;
  vat24Net: number;
  vat24Amount: number;
  vatTotal: number;
  tipTotal: number;
  grandTotal: number;
  totalCost: number;
  paidAmount: number;
  remainingAmount: number;
  notes: string;
  items: OrderItem[];
  tickets: StationTicket[];
  payments: PaymentRecord[];
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  channel?: OrderChannel;
  commissionRate?: number;
  commissionAmount?: number;
  discountAmount?: number;
  comboApplied?: string | null;
  loyaltyMemberId?: string | null;
  customerDoy?: string | null;
  customerAddress?: string | null;
  customerKad?: string | null;
}

export interface DailyAnalytics {
  date: string;
  totalRevenue: number;
  netRevenue: number;
  vat13Total: number;
  vat24Total: number;
  totalVat: number;
  totalTips: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  totalOrders: number;
  paidOrders: number;
  openOrders: number;
  voidedOrders: number;
  averageTicketValue: number;
  dineInOrders: number;
  takeawayOrders: number;
  paymentBreakdown: {
    method: PaymentMethod;
    amount: number;
    count: number;
    tips: number;
  }[];
  hourlySeries: {
    hour: string;
    revenue: number;
    orders: number;
  }[];
  topProducts: {
    menuItemId: string;
    nameEl: string;
    nameEn: string;
    quantity: number;
    revenue: number;
    profit: number;
  }[];
  departmentStats: {
    departmentId: string;
    nameEl: string;
    nameEn: string;
    color: string;
    activeTickets: number;
    completedTickets: number;
    avgPrepSeconds: number;
  }[];
  serverStats: {
    serverId: string;
    serverName: string;
    ordersCount: number;
    totalSales: number;
    totalTips: number;
  }[];
  wastageCostToday: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface PickupNotificationEvent {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  departmentId: string;
  departmentNameEl: string;
  departmentNameEn: string;
  departmentColor: string;
  tableId: string | null;
  tableLabel: string;
  serverId: string | null;
  serverName: string;
  itemCount: number;
  timestamp: string;
}

export type WsEvent =
  | { type: 'connected'; timestamp: string }
  | { type: 'order:created'; order: Order }
  | { type: 'order:updated'; order: Order }
  | { type: 'ticket:updated'; ticket: StationTicket }
  | { type: 'pickup:ready'; notification: PickupNotificationEvent }
  | { type: 'server:call'; call: ServerCallEvent }
  | { type: 'chat:message'; message: DepartmentMessage }
  | { type: 'shifts:updated'; shifts: StaffShift[] }
  | { type: 'store:closed'; closing: DailyClosingReport }
  | { type: 'inventory:updated'; ingredients: Ingredient[] }
  | { type: 'vendors:updated'; vendors: Vendor[] }
  | { type: 'tables:updated'; tables: FloorTable[] }
  | { type: 'settings:updated'; settings: StoreSettings }
  | { type: 'menu:updated' }
  | { type: 'analytics:refresh' }
  | { type: 'guest:request'; request: GuestServiceRequest }
  | { type: 'reservations:updated' }
  | { type: 'delivery:updated' };

// === EXPANDED PLATFORM TYPES (Guest QR, B2B, Delivery, Loyalty, Supply Chain, Intelligence, Rota & Tips) ===

export interface B2BCustomer {
  id: string;
  afm: string;
  companyName: string;
  doy: string;
  address: string;
  professionKad: string;
  email: string;
  phone: string;
  createdAt: string;
}

export interface LoyaltyMember {
  id: string;
  phone: string;
  name: string;
  email: string;
  stamps: number;
  stampsPerReward: number;
  points: number;
  freeCoffeesAvailable: number;
  totalSpent: number;
  visitsCount: number;
  tier: 'bronze' | 'silver' | 'gold' | 'vip';
  createdAt: string;
  lastVisitAt: string | null;
}

export interface ComboRule {
  id: string;
  nameEl: string;
  nameEn: string;
  descriptionEl: string;
  descriptionEn: string;
  active: boolean;
  startHour: number;
  endHour: number;
  daysOfWeek: number[]; // 0=Sun..6=Sat
  discountType: 'percent' | 'fixed_eur';
  discountValue: number;
  minItems: number;
  categoryIds: string[];
}

export type DeliveryConnectionType = 'direct_partner_api' | 'deliverect' | 'otter' | 'custom_webhook';

export interface DeliveryChannelConfig {
  platform: DeliveryPlatform;
  name: string;
  enabled: boolean;
  mode: IntegrationMode;
  connectionType: DeliveryConnectionType;
  apiBaseUrl: string;
  commissionPct: number;
  autoAccept: boolean;
  autoPush86: boolean;
  storeExternalId: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  hasWebhookSecret: boolean;
  webhookSecretPreview: string;
  webhookUrl: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
  ordersToday: number;
  grossToday: number;
  commissionToday: number;
  netToday: number;
}

export interface GsisIntegrationPublicConfig {
  enabled: boolean;
  mode: 'demo' | 'production';
  endpointUrl: string;
  taxisUsername: string;
  hasTaxisPassword: boolean;
  taxisPasswordPreview: string;
  callerAfm: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface ErganiIntegrationPublicConfig {
  enabled: boolean;
  mode: IntegrationMode;
  apiBaseUrl: string;
  employerAfm: string;
  branchNumber: string;
  username: string;
  hasPassword: boolean;
  passwordPreview: string;
  autoSubmitClockEvents: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface PrinterIntegrationPublicConfig {
  enabled: boolean;
  mode: 'demo' | 'production';
  receiptPrinterHost: string;
  receiptPrinterPort: number;
  baristaPrinterHost: string;
  baristaPrinterPort: number;
  kitchenPrinterHost: string;
  kitchenPrinterPort: number;
  autoPrintReceipt: boolean;
  autoPrintKitchenChit: boolean;
  openDrawerOnCash: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface OcrIntegrationPublicConfig {
  enabled: boolean;
  mode: 'demo' | 'production';
  provider: 'gemini_vision' | 'custom_ocr_webhook';
  model: string;
  customEndpointUrl: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface WeatherIntegrationPublicConfig {
  enabled: boolean;
  mode: 'demo' | 'production';
  cityName: string;
  latitude: number;
  longitude: number;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface NotificationsIntegrationPublicConfig {
  enabled: boolean;
  mode: 'demo' | 'production';
  provider: 'webhook' | 'twilio_sms' | 'viber_business' | 'sendgrid_email';
  apiUrl: string;
  senderId: string;
  ownerNotifyTarget: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface OperationalIntegrationsPublicState {
  gsis: GsisIntegrationPublicConfig;
  ergani: ErganiIntegrationPublicConfig;
  printer: PrinterIntegrationPublicConfig;
  ocr: OcrIntegrationPublicConfig;
  weather: WeatherIntegrationPublicConfig;
  notifications: NotificationsIntegrationPublicConfig;
}

export interface PurchaseOrderItem {
  id: string;
  ingredientId: string;
  ingredientNameEl: string;
  ingredientNameEn: string;
  unit: IngredientUnit;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string;
  status: 'draft' | 'sent' | 'received' | 'cancelled';
  expectedDate: string | null;
  invoiceNumber: string;
  notes: string;
  totalEstimated: number;
  totalReceived: number;
  items: PurchaseOrderItem[];
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
}

export interface StocktakeItem {
  ingredientId: string;
  nameEl: string;
  nameEn: string;
  unit: IngredientUnit;
  theoreticalQty: number;
  countedQty: number;
  varianceQty: number;
  costPerUnit: number;
  varianceCostEur: number;
}

export interface StocktakeSession {
  id: string;
  title: string;
  status: 'open' | 'completed';
  staffName: string;
  totalVarianceCost: number;
  items: StocktakeItem[];
  createdAt: string;
  completedAt: string | null;
}

export interface MenuEngineeringItem {
  menuItemId: string;
  nameEl: string;
  nameEn: string;
  categoryNameEl: string;
  categoryNameEn: string;
  departmentColor: string;
  unitPrice: number;
  unitCost: number;
  foodCostPct: number;
  marginEur: number;
  quantitySold: number;
  totalRevenue: number;
  totalProfit: number;
  quadrant: 'star' | 'plowhorse' | 'puzzle' | 'dog';
  foodCostAlert: boolean;
  suggestionEl: string;
  suggestionEn: string;
}

export interface MenuEngineeringReport {
  generatedAt: string;
  avgMarginEur: number;
  avgPopularityQty: number;
  targetFoodCostPct: number;
  highFoodCostAlertsCount: number;
  items: MenuEngineeringItem[];
}

export interface DemandForecastReport {
  generatedAt: string;
  dayOfWeek: string;
  weather: 'sunny_hot' | 'mild' | 'rainy_cold';
  tempC: number;
  expectedOrders: number;
  expectedRevenue: number;
  itemForecasts: {
    menuItemId: string;
    nameEl: string;
    nameEn: string;
    predictedQty: number;
    deltaPct: number;
    reasonEl: string;
    reasonEn: string;
  }[];
  ingredientForecasts: {
    ingredientId: string;
    nameEl: string;
    nameEn: string;
    unit: IngredientUnit;
    currentStock: number;
    predictedNeed: number;
    shortfall: number;
    status: 'ok' | 'reorder_soon' | 'critical';
  }[];
}

export interface LossPreventionFlag {
  id: string;
  severity: 'high' | 'medium' | 'info';
  category: 'voids' | 'shrinkage' | 'wastage' | 'margin' | 'overtime';
  titleEl: string;
  titleEn: string;
  detailEl: string;
  detailEn: string;
  staffName?: string;
  amountEur?: number;
}

export interface LossPreventionAudit {
  generatedAt: string;
  riskScore: number; // 0..100
  flags: LossPreventionFlag[];
  voidStatsByStaff: { staffName: string; voidCount: number; voidTotalEur: number }[];
  shrinkageTotalEur: number;
  wastageTotalEur: number;
  ownerDigest: {
    businessDate: string;
    revenue: number;
    netProfitEstimate: number;
    cogsPct: number;
    laborPct: number;
    voidsCount: number;
    wastageEur: number;
    shrinkageEur: number;
    avgTicket: number;
    deliverySharePct: number;
    topSellerEl: string;
    topSellerEn: string;
  };
}

export interface TableReservation {
  id: string;
  guestName: string;
  guestPhone: string;
  partySize: number;
  tableId: string | null;
  tableLabel: string;
  reservedAt: string;
  durationMinutes: number;
  status: 'confirmed' | 'seated' | 'waitlist' | 'completed' | 'cancelled' | 'no_show';
  notes: string;
  createdAt: string;
}

export interface GuestServiceRequest {
  id: string;
  tableId: string;
  tableLabel: string;
  type: 'waiter' | 'water' | 'ice' | 'bill' | 'napkins';
  note: string;
  status: 'open' | 'acknowledged';
  createdAt: string;
}

export interface ShiftScheduleEntry {
  id: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
  departmentId: string | null;
  workDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  plannedHours: number;
  plannedCostEur: number;
  erganiStatus: 'pending' | 'declared' | 'checked_in' | 'completed';
  erganiProtocol: string | null;
  notes: string;
}

export interface TipPoolDistribution {
  id: string;
  businessDate: string;
  totalTips: number;
  method: 'hours' | 'equal' | 'role_weighted';
  entries: {
    staffId: string;
    staffName: string;
    role: StaffRole;
    hoursWorked: number;
    weight: number;
    sharePct: number;
    amountEur: number;
  }[];
  createdBy: string;
  createdAt: string;
}

export interface PickupBoardState {
  storeName: string;
  storeSubtitle: string;
  preparing: {
    orderId: string;
    orderNumber: number;
    tableLabel: string;
    channel: OrderChannel;
    itemsCount: number;
    elapsedMinutes: number;
  }[];
  ready: {
    orderId: string;
    orderNumber: number;
    tableLabel: string;
    channel: OrderChannel;
    itemsCount: number;
    readyAt: string;
  }[];
  updatedAt: string;
}
