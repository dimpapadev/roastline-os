import crypto from 'node:crypto';
import { Router } from 'express';
import {
  createDepartment,
  createFloorTable,
  createStaffMember,
  deleteDepartment,
  deleteFloorTable,
  deleteStaffMember,
  getStoreSettings,
  listDepartments,
  listStaff,
  loginWithPin,
  updateDepartment,
  updateFloorTable,
  updateStaffMember,
  updateStoreSettings,
} from '../services/adminService.js';
import { getDailyAnalytics } from '../services/analyticsService.js';
import {
  adjustIngredientStock,
  createIngredient,
  deleteIngredient,
  generateInventoryCsv,
  listIngredients,
  listInventoryMovements,
  updateIngredientMeta,
} from '../services/inventoryService.js';
import {
  deleteCategory,
  deleteMenuItem,
  deleteModifierGroup,
  listCategories,
  listMenuItems,
  listModifierGroups,
  saveCategory,
  saveMenuItem,
  saveModifierGroup,
  updateMenuItemExternalPlu,
} from '../services/menuService.js';
import {
  closeStoreForDay,
  getInventoryIntelligence,
  listDailyClosings,
} from '../services/operationsService.js';
import {
  createOrAppendOrder,
  getOrderById,
  InsufficientStockError,
  listOrders,
  listStationTickets,
  listTables,
  reassignAllServerOrders,
  reassignOrderServer,
  recordOrderPayment,
  setTableCheckRequested,
  toggleOrderItemChecked,
  transferOrderTable,
  updateActiveOrderItem,
  updateTicketStatus,
  voidOrder,
} from '../services/orderService.js';
import {
  clockInStaff,
  clockOutShift,
  createManualShift,
  deleteShift,
  listShifts,
  OpenOrdersBlockingClockOutError,
  toggleShiftBreak,
  updateShift,
} from '../services/shiftService.js';
import {
  getPublicIntegrations,
  updateIrisConfig,
  updateMyDataConfig,
  updateVivaConfig,
  updateWalletConfig,
} from '../services/integrationsService.js';
import {
  buildMyDataInvoicesXml,
  enrichOrderQr,
  initiateEftPosSession,
  initiateIrisSession,
  pollPaymentSession,
  settlePaymentSession,
  testIrisConnection,
  testMyDataConnection,
  testVivaConnection,
  testWalletConnection,
  transmitOrderToMyData,
} from '../services/paymentProviders.js';
import { createMessage, listMessages } from '../services/messageService.js';
import {
  createVendor,
  deleteVendor,
  listVendors,
  updateVendor,
} from '../services/vendorService.js';
import {
  awardLoyaltyForOrder,
  createShiftSchedule,
  deleteB2BCustomer,
  deleteComboRule,
  deleteShiftSchedule,
  listB2BCustomers,
  listComboRules,
  listLoyaltyMembers,
  listShiftSchedules,
  listTipPoolDistributions,
  previewTipPool,
  redeemLoyaltyFreeCoffee,
  saveB2BCustomer,
  saveComboRule,
  saveTipPoolDistribution,
  upsertLoyaltyMember,
} from '../services/greekMarketService.js';
import {
  getAuto86SyncStatus,
  ingestDeliveryWebhookOrder,
  listDeliveryChannelsPublic,
  notifyDeliveryOrderReadyIfApplicable,
  pushAuto86ToPlatform,
  testDeliveryChannelConnection,
  updateDeliveryChannelConfig,
  verifyDeliveryWebhookSignature,
} from '../services/deliveryIntegrationService.js';
import {
  dispatchExternalNotification,
  fetchLiveTomorrowWeather,
  getOperationalIntegrationsPublic,
  lookupGreekAfmLive,
  parseSupplierInvoiceImageLive,
  printOrderToThermalPrinter,
  submitErganiDeclarationLive,
  testOperationalIntegration,
  updateOperationalIntegration,
  type OpsModuleId,
} from '../services/externalProvidersService.js';
import {
  autoDraftPurchaseOrdersFromLowStock,
  createStocktakeSession,
  generateEscPosReceiptPayload,
  getDemandForecast,
  getLossPreventionAudit,
  getMenuEngineeringReport,
  listPurchaseOrders,
  listStocktakeSessions,
  markPurchaseOrderSent,
  parseSupplierInvoiceOcrText,
  receivePurchaseOrder,
} from '../services/supplyChainIntelService.js';
import {
  acknowledgeGuestServiceRequest,
  createGuestQrOrder,
  createGuestServiceRequest,
  createReservation,
  deleteReservation,
  getPickupBoardState,
  getPublicTableExperience,
  listGuestServiceRequests,
  listReservations,
  mergeTableOrders,
  saveFloorLayoutBatch,
  setTicketCourseHold,
  settleGuestQrPayment,
  updateReservationStatus,
} from '../services/guestAndFloorService.js';
import { realtimeHub } from '../ws/hub.js';
import type { DeliveryPlatform, ServerCallEvent, TicketStatus } from '@roastline/shared';

export const apiRouter = Router();

// Bootstrap entire state in one fast call
apiRouter.get('/bootstrap', (_req, res) => {
  res.json({
    settings: getStoreSettings(),
    departments: listDepartments(),
    staff: listStaff(),
    tables: listTables(),
    vendors: listVendors(),
    ingredients: listIngredients(),
    categories: listCategories(),
    modifierGroups: listModifierGroups(),
    menuItems: listMenuItems(),
    orders: listOrders({ limit: 80 }),
    tickets: listStationTickets('ALL', false),
    analytics: getDailyAnalytics(),
    shifts: listShifts(),
    intelligence: getInventoryIntelligence(),
    closings: listDailyClosings(),
    messages: listMessages(80),
    integrations: getPublicIntegrations(),
  });
});

// Auth (PIN login + staff list for quick switcher)
apiRouter.get('/staff', (_req, res) => {
  res.json(listStaff());
});

apiRouter.post('/auth/pin', (req, res) => {
  const { pin } = req.body ?? {};
  if (!pin) {
    res.status(400).json({ error: 'PIN is required' });
    return;
  }
  const staff = loginWithPin(String(pin));
  if (!staff) {
    res.status(401).json({ error: 'Invalid PIN' });
    return;
  }
  res.json(staff);
});

apiRouter.post('/staff', (req, res) => {
  try {
    const member = createStaffMember(req.body);
    res.status(201).json(member);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create staff' });
  }
});

// Store Settings
apiRouter.get('/settings', (_req, res) => {
  res.json(getStoreSettings());
});

apiRouter.patch('/settings', (req, res) => {
  const updated = updateStoreSettings(req.body ?? {});
  realtimeHub.broadcast({ type: 'settings:updated', settings: updated });
  res.json(updated);
});

// Departments
apiRouter.get('/departments', (_req, res) => {
  res.json(listDepartments());
});

apiRouter.post('/departments', (req, res) => {
  try {
    const dept = createDepartment(req.body);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(201).json(dept);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create department' });
  }
});

// Tables
apiRouter.get('/tables', (_req, res) => {
  res.json(listTables());
});

apiRouter.post('/tables', (req, res) => {
  try {
    const table = createFloorTable(req.body);
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    res.status(201).json(table);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create table' });
  }
});

apiRouter.post('/tables/:id/request-check', (req, res) => {
  const tables = setTableCheckRequested(req.params.id);
  realtimeHub.broadcast({ type: 'tables:updated', tables });
  res.json(tables);
});

// Inventory
apiRouter.get('/inventory', (_req, res) => {
  res.json(listIngredients());
});

apiRouter.post('/inventory', (req, res) => {
  try {
    const created = createIngredient(req.body);
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create ingredient' });
  }
});

apiRouter.patch('/inventory/:id', (req, res) => {
  try {
    const updated = updateIngredientMeta(req.params.id, req.body);
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ingredient' });
  }
});

apiRouter.post('/inventory/:id/adjust', (req, res) => {
  try {
    const { delta, reason, note, staffId, staffName } = req.body ?? {};
    const updated = adjustIngredientStock({
      ingredientId: req.params.id,
      delta: Number(delta) || 0,
      reason: reason || 'adjustment',
      note: note ?? '',
      staffId: staffId ?? null,
      staffName: staffName ?? null,
    });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to adjust stock' });
  }
});

apiRouter.get('/inventory/movements', (req, res) => {
  const limit = Number(req.query.limit) || 100;
  const ingredientId = req.query.ingredientId ? String(req.query.ingredientId) : undefined;
  res.json(listInventoryMovements(limit, ingredientId));
});

// Menu, Recipes & Modifier Groups
apiRouter.get('/menu', (_req, res) => {
  res.json({
    categories: listCategories(),
    modifierGroups: listModifierGroups(),
    menuItems: listMenuItems(),
  });
});

apiRouter.post('/menu/items', (req, res) => {
  try {
    const saved = saveMenuItem(req.body);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save menu item' });
  }
});

apiRouter.put('/menu/items/:id', (req, res) => {
  try {
    const saved = saveMenuItem({ ...req.body, id: req.params.id });
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update menu item' });
  }
});

apiRouter.delete('/menu/items/:id', (req, res) => {
  try {
    deleteMenuItem(req.params.id);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete menu item' });
  }
});

apiRouter.post('/menu/modifier-groups', (req, res) => {
  try {
    const saved = saveModifierGroup(req.body);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save modifier group' });
  }
});

apiRouter.put('/menu/modifier-groups/:id', (req, res) => {
  try {
    const saved = saveModifierGroup({ ...req.body, id: req.params.id });
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update modifier group' });
  }
});

// Orders
apiRouter.get('/orders', (req, res) => {
  const activeOnly = req.query.active === 'true';
  const limit = Number(req.query.limit) || 100;
  res.json(listOrders({ activeOnly, limit }));
});

apiRouter.get('/orders/:id', (req, res) => {
  const order = getOrderById(req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  res.json(order);
});

apiRouter.post('/orders', (req, res) => {
  try {
    const order = createOrAppendOrder(req.body);
    realtimeHub.broadcast({ type: 'order:created', order });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.status(201).json(order);
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      res.status(409).json({
        error: 'INSUFFICIENT_STOCK',
        message: err.message,
        details: err.details,
      });
      return;
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create order' });
  }
});

apiRouter.post('/orders/:id/payments', async (req, res) => {
  try {
    let order = recordOrderPayment({ ...req.body, orderId: req.params.id });
    if (order.paymentStatus === 'paid') {
      order = await transmitOrderToMyData(order.id);
      if (order.loyaltyMemberId) {
        try {
          const coffeeCount = order.items.reduce((a, i) => a + i.quantity, 0);
          awardLoyaltyForOrder(order.loyaltyMemberId, order.grandTotal, Math.max(1, coffeeCount));
        } catch {
          // non-blocking loyalty credit
        }
      }
      if (order.documentType === 'invoice' && order.customerVatNumber && order.customerCompanyName) {
        try {
          saveB2BCustomer({
            afm: order.customerVatNumber,
            companyName: order.customerCompanyName,
            doy: order.customerDoy ?? '',
            address: order.customerAddress ?? '',
            professionKad: order.customerKad ?? '',
          });
        } catch {
          // non-blocking directory save
        }
      }
    }
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment failed' });
  }
});

apiRouter.post('/orders/:id/void', (req, res) => {
  try {
    const { restoreInventory, reason, staffId, staffName } = req.body ?? {};
    const order = voidOrder({
      orderId: req.params.id,
      restoreInventory: Boolean(restoreInventory),
      reason,
      staffId,
      staffName: staffName || 'Manager',
    });
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to void order' });
  }
});

// Station Tickets (KDS)
apiRouter.get('/tickets', (req, res) => {
  const departmentId = req.query.departmentId ? String(req.query.departmentId) : 'ALL';
  const includePickedUp = req.query.includePickedUp === 'true';
  res.json(listStationTickets(departmentId, includePickedUp));
});

apiRouter.patch('/tickets/:id/status', (req, res) => {
  try {
    const status = String(req.body?.status) as TicketStatus;
    const { ticket, order, pickupNotification } = updateTicketStatus(req.params.id, status);
    realtimeHub.broadcast({ type: 'ticket:updated', ticket });
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    if (pickupNotification) {
      realtimeHub.broadcast({ type: 'pickup:ready', notification: pickupNotification });
      notifyDeliveryOrderReadyIfApplicable(order.id).catch(() => {});
    }
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json({ ticket, order });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ticket' });
  }
});

apiRouter.post('/order-items/:id/toggle-check', (req, res) => {
  try {
    const { ticket, order } = toggleOrderItemChecked(req.params.id);
    realtimeHub.broadcast({ type: 'ticket:updated', ticket });
    realtimeHub.broadcast({ type: 'order:updated', order });
    res.json({ ticket, order });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to toggle item' });
  }
});

// Analytics
apiRouter.get('/analytics/daily', (_req, res) => {
  res.json(getDailyAnalytics());
});

// Active table order edits & table transfer
apiRouter.patch('/orders/:id/items/:itemId', (req, res) => {
  try {
    const order = updateActiveOrderItem({
      orderId: req.params.id,
      itemId: req.params.itemId,
      quantity: req.body?.quantity,
      notes: req.body?.notes,
      staffId: req.body?.staffId ?? null,
      staffName: req.body?.staffName || 'Server',
    });
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update order item' });
  }
});

apiRouter.post('/orders/:id/transfer', (req, res) => {
  try {
    const order = transferOrderTable(req.params.id, String(req.body?.targetTableId));
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to transfer table' });
  }
});

// Kitchen / Barista -> Call Server live alert
apiRouter.post('/calls/server', (req, res) => {
  const { departmentId, ticketId, orderNumber, tableLabel, senderName, reason, message } = req.body ?? {};
  const depts = listDepartments();
  const dept = depts.find((d) => d.id === departmentId) ?? depts[0];
  const call: ServerCallEvent = {
    id: `call-${crypto.randomUUID().slice(0, 8)}`,
    departmentId: dept?.id ?? 'dept-kitchen',
    departmentNameEl: dept?.nameEl ?? 'Κουζίνα',
    departmentNameEn: dept?.nameEn ?? 'Kitchen',
    departmentColor: dept?.color ?? '#dc2626',
    ticketId: ticketId ?? null,
    orderNumber: orderNumber ?? null,
    tableLabel: tableLabel ?? null,
    senderName: senderName || 'Κουζίνα',
    reason: reason || 'pickup',
    message: message || 'Κλήση σερβιτόρου στο πάσο!',
    timestamp: new Date().toISOString(),
  };
  realtimeHub.broadcast({ type: 'server:call', call });
  res.status(201).json(call);
});

// Employee Shift Management
apiRouter.get('/shifts', (_req, res) => {
  res.json(listShifts());
});

apiRouter.post('/shifts/clock-in', (req, res) => {
  try {
    const shift = clockInStaff(String(req.body?.staffId), req.body?.notes ?? '');
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.status(201).json(shift);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Clock-in failed' });
  }
});

apiRouter.post('/shifts/:id/break', (req, res) => {
  try {
    const shift = toggleShiftBreak(req.params.id);
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.json(shift);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Break toggle failed' });
  }
});

apiRouter.post('/shifts/:id/clock-out', (req, res) => {
  try {
    const shift = clockOutShift(req.params.id, req.body?.notes, Boolean(req.body?.force));
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.json(shift);
  } catch (err) {
    if (err instanceof OpenOrdersBlockingClockOutError) {
      res.status(409).json({
        error: 'OPEN_ORDERS_PENDING',
        message: err.message,
        openOrders: err.openOrders,
      });
      return;
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Clock-out failed' });
  }
});

// Reassign active order(s) to another server (Shift Handover)
apiRouter.post('/orders/:id/reassign-server', (req, res) => {
  try {
    const order = reassignOrderServer(req.params.id, String(req.body?.targetServerId));
    realtimeHub.broadcast({ type: 'order:updated', order });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reassign order' });
  }
});

apiRouter.post('/orders/reassign-bulk', (req, res) => {
  try {
    const updated = reassignAllServerOrders(String(req.body?.fromServerId), String(req.body?.toServerId));
    for (const order of updated) {
      realtimeHub.broadcast({ type: 'order:updated', order });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to hand over orders' });
  }
});

// Inter-Department Team Messaging
apiRouter.get('/messages', (req, res) => {
  res.json(listMessages(Number(req.query.limit) || 80));
});

apiRouter.post('/messages', (req, res) => {
  try {
    const msg = createMessage(req.body);
    realtimeHub.broadcast({ type: 'chat:message', message: msg });
    res.status(201).json(msg);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send message' });
  }
});

// Smart Restock & High-Moving Products Intelligence
apiRouter.get('/intelligence', (_req, res) => {
  res.json(getInventoryIntelligence());
});

// End-of-Day Store Closing & Daily KPI Archive
apiRouter.get('/closings', (_req, res) => {
  res.json(listDailyClosings());
});

apiRouter.post('/closings', (req, res) => {
  try {
    const closing = closeStoreForDay({
      cashCounted: Number(req.body?.cashCounted) || 0,
      autoClockOutShifts: Boolean(req.body?.autoClockOutShifts),
      notes: req.body?.notes ?? '',
      staffId: req.body?.staffId ?? null,
      staffName: req.body?.staffName || 'Manager',
    });
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    realtimeHub.broadcast({ type: 'store:closed', closing });
    res.status(201).json(closing);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to close store' });
  }
});

// Vendors full CRUD
apiRouter.get('/vendors', (_req, res) => {
  res.json(listVendors());
});

apiRouter.post('/vendors', (req, res) => {
  try {
    const created = createVendor(req.body);
    realtimeHub.broadcast({ type: 'vendors:updated', vendors: listVendors() });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create vendor' });
  }
});

apiRouter.patch('/vendors/:id', (req, res) => {
  try {
    const updated = updateVendor(req.params.id, req.body);
    realtimeHub.broadcast({ type: 'vendors:updated', vendors: listVendors() });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update vendor' });
  }
});

apiRouter.delete('/vendors/:id', (req, res) => {
  try {
    deleteVendor(req.params.id);
    realtimeHub.broadcast({ type: 'vendors:updated', vendors: listVendors() });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete vendor' });
  }
});

// Inventory delete & CSV export (all or low-stock only, optionally by vendor)
apiRouter.delete('/inventory/:id', (req, res) => {
  try {
    deleteIngredient(req.params.id);
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete ingredient' });
  }
});

apiRouter.get('/inventory/export.csv', (req, res) => {
  const filter = req.query.filter === 'low' ? 'low' : 'all';
  const vendorId = req.query.vendorId ? String(req.query.vendorId) : undefined;
  const csv = generateInventoryCsv(filter, vendorId);
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `roastline-inventory-${filter}-${dateStr}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

// Categories & Modifier Group delete
apiRouter.post('/menu/categories', (req, res) => {
  try {
    const saved = saveCategory(req.body);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save category' });
  }
});

apiRouter.put('/menu/categories/:id', (req, res) => {
  try {
    const saved = saveCategory({ ...req.body, id: req.params.id });
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update category' });
  }
});

apiRouter.delete('/menu/categories/:id', (req, res) => {
  try {
    deleteCategory(req.params.id);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete category' });
  }
});

apiRouter.delete('/menu/modifier-groups/:id', (req, res) => {
  try {
    deleteModifierGroup(req.params.id);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete modifier group' });
  }
});

// Departments, Tables & Staff full update/delete
apiRouter.patch('/departments/:id', (req, res) => {
  try {
    const updated = updateDepartment(req.params.id, req.body);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update department' });
  }
});

apiRouter.delete('/departments/:id', (req, res) => {
  try {
    deleteDepartment(req.params.id);
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete department' });
  }
});

apiRouter.patch('/tables/:id', (req, res) => {
  try {
    const updated = updateFloorTable(req.params.id, req.body);
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update table' });
  }
});

apiRouter.delete('/tables/:id', (req, res) => {
  try {
    deleteFloorTable(req.params.id);
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete table' });
  }
});

apiRouter.patch('/staff/:id', (req, res) => {
  try {
    const updated = updateStaffMember(req.params.id, req.body);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update staff' });
  }
});

apiRouter.delete('/staff/:id', (req, res) => {
  try {
    deleteStaffMember(req.params.id);
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete staff' });
  }
});

// Shifts manual create / edit / delete
apiRouter.post('/shifts/manual', (req, res) => {
  try {
    const created = createManualShift(req.body);
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create shift' });
  }
});

apiRouter.patch('/shifts/:id', (req, res) => {
  try {
    const updated = updateShift(req.params.id, req.body);
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update shift' });
  }
});

apiRouter.delete('/shifts/:id', (req, res) => {
  try {
    deleteShift(req.params.id);
    realtimeHub.broadcast({ type: 'shifts:updated', shifts: listShifts() });
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete shift' });
  }
});

// ---------------------------------------------------------------------------
// Payment Providers (Viva, Cardlink/Nexi/epay/NBG, IRIS/DIAS, Apple/Google Pay) & AADE myDATA
// ---------------------------------------------------------------------------

apiRouter.get('/integrations', (_req, res) => {
  res.json(getPublicIntegrations());
});

apiRouter.patch('/integrations/viva', (req, res) => {
  try {
    res.json(updateVivaConfig(req.body ?? {}));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save EFT-POS config' });
  }
});

apiRouter.patch('/integrations/iris', (req, res) => {
  try {
    res.json(updateIrisConfig(req.body ?? {}));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save IRIS config' });
  }
});

apiRouter.patch('/integrations/wallets', (req, res) => {
  try {
    res.json(updateWalletConfig(req.body ?? {}));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save Wallet config' });
  }
});

apiRouter.patch('/integrations/mydata', (req, res) => {
  try {
    res.json(updateMyDataConfig(req.body ?? {}));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save myDATA config' });
  }
});

apiRouter.post('/integrations/:module/test', async (req, res) => {
  const mod = req.params.module;
  try {
    if (mod === 'viva') {
      res.json({ result: await testVivaConnection(), integrations: getPublicIntegrations() });
      return;
    }
    if (mod === 'iris') {
      res.json({ result: await testIrisConnection(), integrations: getPublicIntegrations() });
      return;
    }
    if (mod === 'wallets') {
      res.json({ result: await testWalletConnection(), integrations: getPublicIntegrations() });
      return;
    }
    if (mod === 'mydata') {
      res.json({ result: await testMyDataConnection(), integrations: getPublicIntegrations() });
      return;
    }
    res.status(404).json({ error: 'Unknown integration module' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Test failed' });
  }
});

// Real Provider Payment Sessions (EFT-POS & IRIS scannable QR)
apiRouter.post('/payments/eftpos/initiate', async (req, res) => {
  try {
    const session = await initiateEftPosSession(req.body);
    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to initiate EFT-POS sale' });
  }
});

apiRouter.post('/payments/iris/initiate', async (req, res) => {
  try {
    const session = await initiateIrisSession(req.body);
    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to initiate IRIS QR' });
  }
});

apiRouter.get('/payments/sessions/:sessionId', async (req, res) => {
  try {
    const data = await pollPaymentSession(req.params.sessionId);
    if (data.order) {
      realtimeHub.broadcast({ type: 'order:updated', order: data.order });
      realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
      realtimeHub.broadcast({ type: 'analytics:refresh' });
    }
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Session poll failed' });
  }
});

apiRouter.post('/payments/sessions/:sessionId/confirm', async (req, res) => {
  try {
    const order = await settlePaymentSession(req.params.sessionId, req.body?.authCode, req.body?.cardLast4);
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to confirm session' });
  }
});

// Real AADE myDATA QR + XML Preview + Manual Retry Transmission
apiRouter.get('/orders/:id/fiscal', async (req, res) => {
  const order = getOrderById(req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  const enriched = await enrichOrderQr(order);
  const xml = buildMyDataInvoicesXml(enriched, getStoreSettings());
  res.json({ order: enriched, xml });
});

apiRouter.post('/orders/:id/mydata/transmit', async (req, res) => {
  try {
    const order = await transmitOrderToMyData(req.params.id);
    realtimeHub.broadcast({ type: 'order:updated', order });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'myDATA transmission failed' });
  }
});

// Webhook endpoints for Viva.com & DIAS / Greek Banks
apiRouter.get('/webhooks/viva', (_req, res) => {
  res.json({ Key: process.env.VIVA_WEBHOOK_VERIFICATION_KEY || 'roastline-viva-webhook-ready' });
});

apiRouter.post('/webhooks/viva', async (req, res) => {
  try {
    const sessionId = req.body?.EventData?.MerchantTrns || req.body?.sessionId;
    if (sessionId) {
      const order = await settlePaymentSession(String(sessionId), req.body?.EventData?.TransactionId);
      realtimeHub.broadcast({ type: 'order:updated', order });
      realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
      realtimeHub.broadcast({ type: 'analytics:refresh' });
    }
    res.json({ received: true });
  } catch {
    res.json({ received: true });
  }
});

apiRouter.post('/webhooks/iris', async (req, res) => {
  try {
    const sessionId = req.body?.sessionId;
    if (sessionId) {
      const order = await settlePaymentSession(String(sessionId), req.body?.reference);
      realtimeHub.broadcast({ type: 'order:updated', order });
      realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
      realtimeHub.broadcast({ type: 'analytics:refresh' });
    }
    res.json({ received: true });
  } catch {
    res.json({ received: true });
  }
});

// =============================================================================
// EXPANDED PLATFORM ENDPOINTS (Guest QR, Pickup, Split/Merge, B2B, Delivery,
// Loyalty/Combos, PO/Stocktake/OCR, Menu Engineering, Forecast, Audit, Rota/Tips)
// =============================================================================

// 1. Table Merge, Floor Layout & Course Hold/Fire
apiRouter.post('/tables/merge', (req, res) => {
  try {
    const { sourceTableId, targetTableId } = req.body ?? {};
    const result = mergeTableOrders(String(sourceTableId), String(targetTableId));
    realtimeHub.broadcast({ type: 'order:updated', order: result.targetOrder });
    realtimeHub.broadcast({ type: 'tables:updated', tables: result.tables });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to merge tables' });
  }
});

apiRouter.put('/tables/layout', (req, res) => {
  try {
    const tables = saveFloorLayoutBatch(req.body?.tables ?? []);
    realtimeHub.broadcast({ type: 'tables:updated', tables });
    res.json(tables);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save floor layout' });
  }
});

apiRouter.patch('/tickets/:id/course-hold', (req, res) => {
  try {
    const ticket = setTicketCourseHold(req.params.id, Boolean(req.body?.hold));
    realtimeHub.broadcast({ type: 'ticket:updated', ticket });
    res.json(ticket);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update course hold' });
  }
});

// 2. Reservations & Waitlist
apiRouter.get('/reservations', (_req, res) => res.json(listReservations()));
apiRouter.post('/reservations', (req, res) => {
  try {
    const item = createReservation(req.body);
    realtimeHub.broadcast({ type: 'reservations:updated' });
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create reservation' });
  }
});
apiRouter.patch('/reservations/:id', (req, res) => {
  try {
    const item = updateReservationStatus(req.params.id, req.body?.status, req.body?.tableId);
    realtimeHub.broadcast({ type: 'reservations:updated' });
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update reservation' });
  }
});
apiRouter.delete('/reservations/:id', (req, res) => {
  deleteReservation(req.params.id);
  realtimeHub.broadcast({ type: 'reservations:updated' });
  res.status(204).end();
});

// 3. Public Guest QR Table Experience & Live Pickup Display
apiRouter.get('/public/table/:token', (req, res) => {
  try {
    res.json(getPublicTableExperience(req.params.token));
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Table not found' });
  }
});

apiRouter.post('/public/table/:token/orders', (req, res) => {
  try {
    const order = createGuestQrOrder({
      token: req.params.token,
      guestName: req.body?.guestName,
      notes: req.body?.notes,
      items: req.body?.items ?? [],
    });
    realtimeHub.broadcast({ type: 'order:created', order });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.status(201).json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Guest order failed' });
  }
});

apiRouter.post('/public/table/:token/request', (req, res) => {
  try {
    const request = createGuestServiceRequest({
      token: req.params.token,
      type: req.body?.type ?? 'waiter',
      note: req.body?.note,
    });
    realtimeHub.broadcast({ type: 'guest:request', request });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    res.status(201).json(request);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Service request failed' });
  }
});

apiRouter.post('/public/table/:token/pay', async (req, res) => {
  try {
    let order = settleGuestQrPayment({
      token: req.params.token,
      method: req.body?.method ?? 'iris',
      amount: Number(req.body?.amount) || 0,
      tipAmount: Number(req.body?.tipAmount) || 0,
      paidItemIds: req.body?.paidItemIds ?? [],
      splitLabel: req.body?.splitLabel ?? 'QR Pay-at-Table',
    });
    if (order.paymentStatus === 'paid') {
      order = await transmitOrderToMyData(order.id);
    }
    realtimeHub.broadcast({ type: 'order:updated', order });
    realtimeHub.broadcast({ type: 'tables:updated', tables: listTables() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Guest payment failed' });
  }
});

apiRouter.get('/guest-requests', (req, res) => {
  res.json(listGuestServiceRequests(req.query.all === 'true'));
});

apiRouter.post('/guest-requests/:id/ack', (req, res) => {
  try {
    const r = acknowledgeGuestServiceRequest(req.params.id);
    realtimeHub.broadcast({ type: 'guest:request', request: r });
    res.json(r);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ack failed' });
  }
});

apiRouter.get('/public/pickup-board', (_req, res) => {
  res.json(getPickupBoardState());
});

// 4. Greek B2B ΑΦΜ Lookup (Real GSIS RgWsPublic2 SOAP + Local Directory)
apiRouter.get('/b2b/lookup/:afm', async (req, res) => {
  try {
    res.json(await lookupGreekAfmLive(req.params.afm));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'ΑΦΜ lookup failed' });
  }
});
apiRouter.get('/b2b/customers', (_req, res) => res.json(listB2BCustomers()));
apiRouter.post('/b2b/customers', (req, res) => {
  try {
    res.status(201).json(saveB2BCustomer(req.body));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save B2B customer' });
  }
});
apiRouter.delete('/b2b/customers/:id', (req, res) => {
  deleteB2BCustomer(req.params.id);
  res.status(204).end();
});

// 5. Production Delivery Aggregator Hub (efood / Wolt / Box / Direct / Deliverect / Otter)
apiRouter.get('/delivery/channels', (_req, res) => {
  res.json({ channels: listDeliveryChannelsPublic(), auto86: getAuto86SyncStatus() });
});
apiRouter.put('/delivery/channels/:platform', (req, res) => {
  try {
    const ch = updateDeliveryChannelConfig(req.params.platform as DeliveryPlatform, req.body ?? {});
    realtimeHub.broadcast({ type: 'delivery:updated' });
    res.json(ch);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update channel' });
  }
});
apiRouter.post('/delivery/channels/:platform/test', async (req, res) => {
  try {
    const result = await testDeliveryChannelConnection(req.params.platform as DeliveryPlatform);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Connection test failed' });
  }
});
apiRouter.post('/delivery/channels/:platform/push-86', async (req, res) => {
  try {
    const result = await pushAuto86ToPlatform(req.params.platform as DeliveryPlatform);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Push Auto-86 failed' });
  }
});
apiRouter.patch('/menu/items/:id/plu', (req, res) => {
  try {
    const item = updateMenuItemExternalPlu(req.params.id, String(req.body?.externalPlu ?? ''));
    realtimeHub.broadcast({ type: 'menu:updated' });
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update External PLU' });
  }
});
apiRouter.post('/webhooks/delivery/:platform', async (req, res) => {
  try {
    const platform = req.params.platform as DeliveryPlatform;
    const rawBody = (req as typeof req & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const sigCheck = verifyDeliveryWebhookSignature(platform, rawBody, req.headers);
    if (!sigCheck.valid) {
      res.status(401).json({ error: sigCheck.reason || 'Invalid webhook signature' });
      return;
    }
    const { order, externalAcceptStatus } = await ingestDeliveryWebhookOrder(platform, (req.body ?? {}) as Record<string, unknown>);
    realtimeHub.broadcast({ type: 'order:created', order });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'delivery:updated' });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.status(201).json({ ...order, externalAcceptStatus });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Delivery ingestion failed' });
  }
});

// 6. Loyalty Members & Happy Hour / Combos
apiRouter.get('/loyalty', (req, res) => res.json(listLoyaltyMembers(req.query.q ? String(req.query.q) : undefined)));
apiRouter.post('/loyalty', (req, res) => {
  try {
    res.status(201).json(upsertLoyaltyMember(req.body));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Loyalty save failed' });
  }
});
apiRouter.post('/loyalty/:id/award', (req, res) => {
  try {
    res.json(awardLoyaltyForOrder(req.params.id, Number(req.body?.amountEur) || 4, Number(req.body?.stamps) || 1));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Award failed' });
  }
});
apiRouter.post('/loyalty/:id/redeem', (req, res) => {
  try {
    res.json(redeemLoyaltyFreeCoffee(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Redeem failed' });
  }
});

apiRouter.get('/combos', (_req, res) => res.json(listComboRules()));
apiRouter.post('/combos', (req, res) => {
  try {
    res.status(201).json(saveComboRule(req.body));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Combo save failed' });
  }
});
apiRouter.delete('/combos/:id', (req, res) => {
  deleteComboRule(req.params.id);
  res.status(204).end();
});

// 7. Purchase Orders, Goods-In & Invoice OCR + Physical Stocktake
apiRouter.get('/purchase-orders', (_req, res) => res.json(listPurchaseOrders()));
apiRouter.post('/purchase-orders/auto-draft', (_req, res) => {
  try {
    const created = autoDraftPurchaseOrdersFromLowStock();
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Auto-draft PO failed' });
  }
});
apiRouter.post('/purchase-orders/:id/send', (req, res) => {
  try {
    res.json(markPurchaseOrderSent(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to mark PO sent' });
  }
});
apiRouter.post('/purchase-orders/:id/receive', (req, res) => {
  try {
    const po = receivePurchaseOrder({
      poId: req.params.id,
      invoiceNumber: req.body?.invoiceNumber,
      staffId: req.body?.staffId ?? null,
      staffName: req.body?.staffName || 'Manager',
      lines: req.body?.lines,
    });
    realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    realtimeHub.broadcast({ type: 'analytics:refresh' });
    res.json(po);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to receive PO' });
  }
});
apiRouter.post('/purchase-orders/ocr-parse', (req, res) => {
  res.json(parseSupplierInvoiceOcrText(String(req.body?.text ?? '')));
});
apiRouter.post('/purchase-orders/ocr-image', async (req, res) => {
  try {
    const result = await parseSupplierInvoiceImageLive({
      base64Data: String(req.body?.base64Data ?? ''),
      mimeType: String(req.body?.mimeType ?? 'image/jpeg'),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Vision OCR failed' });
  }
});

apiRouter.get('/stocktakes', (_req, res) => res.json(listStocktakeSessions()));
apiRouter.post('/stocktakes', (req, res) => {
  try {
    const session = createStocktakeSession({
      title: req.body?.title,
      staffId: req.body?.staffId ?? null,
      staffName: req.body?.staffName || 'Manager',
      counts: req.body?.counts ?? [],
      applyAdjustments: Boolean(req.body?.applyAdjustments),
    });
    if (req.body?.applyAdjustments) {
      realtimeHub.broadcast({ type: 'inventory:updated', ingredients: listIngredients() });
    }
    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stocktake failed' });
  }
});

// 8. Menu Engineering BCG Matrix, Weather Demand Forecast & Loss Prevention Audit
apiRouter.get('/intelligence/menu-engineering', (req, res) => {
  const target = req.query.target ? Number(req.query.target) : 28;
  res.json(getMenuEngineeringReport(target));
});
apiRouter.get('/intelligence/forecast', async (req, res) => {
  const weatherParam = String(req.query.weather || 'live');
  if (weatherParam === 'live') {
    const live = await fetchLiveTomorrowWeather();
    const report = getDemandForecast(live.bucket);
    res.json({ ...report, tempC: live.tempC, liveWeatherMeta: live });
    return;
  }
  const weather = (weatherParam as 'sunny_hot' | 'mild' | 'rainy_cold') || 'sunny_hot';
  res.json(getDemandForecast(weather));
});
apiRouter.get('/intelligence/loss-prevention', (_req, res) => {
  res.json(getLossPreventionAudit());
});

// 9. ERGANI II Weekly Rota & Tip Pool Engine
apiRouter.get('/rota', (req, res) => res.json(listShiftSchedules(req.query.from ? String(req.query.from) : undefined)));
apiRouter.post('/rota', (req, res) => {
  try {
    res.status(201).json(createShiftSchedule(req.body));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rota creation failed' });
  }
});
apiRouter.post('/rota/:id/ergani-declare', async (req, res) => {
  try {
    const entry = listShiftSchedules().find((s) => s.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Schedule entry not found' });
      return;
    }
    const result = await submitErganiDeclarationLive({
      kind: 'schedule',
      staffName: entry.staffName,
      workDate: entry.workDate,
      startTime: entry.startTime,
      endTime: entry.endTime,
    });
    const { getDb } = await import('../db/connection.js');
    getDb()
      .prepare("UPDATE shift_schedules SET ergani_status = 'declared', ergani_protocol = ? WHERE id = ?")
      .run(result.protocol, entry.id);
    res.json({ ...listShiftSchedules().find((s) => s.id === entry.id)!, erganiMessage: result.message });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'ERGANI declaration failed' });
  }
});
apiRouter.delete('/rota/:id', (req, res) => {
  deleteShiftSchedule(req.params.id);
  res.status(204).end();
});

apiRouter.get('/tips/preview', (req, res) => {
  const method = (req.query.method as 'hours' | 'equal' | 'role_weighted') || 'role_weighted';
  const custom = req.query.total !== undefined && req.query.total !== '' ? Number(req.query.total) : undefined;
  res.json(previewTipPool(method, custom));
});
apiRouter.get('/tips/history', (_req, res) => res.json(listTipPoolDistributions()));
apiRouter.post('/tips/distribute', (req, res) => {
  try {
    res.status(201).json(
      saveTipPoolDistribution({
        method: req.body?.method || 'role_weighted',
        totalTips: req.body?.totalTips !== undefined ? Number(req.body.totalTips) : undefined,
        createdBy: req.body?.createdBy || 'Manager',
      })
    );
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Tip distribution failed' });
  }
});

// 10. ESC/POS 80mm Thermal Receipt Payload & Live LAN TCP (:9100) Printer
apiRouter.get('/orders/:id/escpos', (req, res) => {
  try {
    res.json(generateEscPosReceiptPayload(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Order not found' });
  }
});

apiRouter.post('/orders/:id/print', async (req, res) => {
  try {
    const target = (req.body?.target as 'receipt' | 'barista' | 'kitchen') || 'receipt';
    const openDrawer = Boolean(req.body?.openDrawer);
    const result = await printOrderToThermalPrinter(req.params.id, target, openDrawer);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Thermal print failed' });
  }
});

// 11. Operational & Compliance Integrations (GSIS SOAP, ERGANI II, Printers, Vision OCR, Weather, Notifications)
apiRouter.get('/integrations/ops', (_req, res) => {
  res.json(getOperationalIntegrationsPublic());
});

apiRouter.patch('/integrations/ops/:moduleId', (req, res) => {
  try {
    const mod = req.params.moduleId as OpsModuleId;
    if (!['gsis', 'ergani', 'printer', 'ocr', 'weather', 'notifications'].includes(mod)) {
      res.status(404).json({ error: 'Unknown operational integration module' });
      return;
    }
    res.json(updateOperationalIntegration(mod, req.body ?? {}));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save integration config' });
  }
});

apiRouter.post('/integrations/ops/:moduleId/test', async (req, res) => {
  try {
    const mod = req.params.moduleId as OpsModuleId;
    if (!['gsis', 'ergani', 'printer', 'ocr', 'weather', 'notifications'].includes(mod)) {
      res.status(404).json({ error: 'Unknown operational integration module' });
      return;
    }
    res.json(await testOperationalIntegration(mod));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Integration test failed' });
  }
});

apiRouter.post('/notifications/send', async (req, res) => {
  try {
    const r = await dispatchExternalNotification({
      recipient: req.body?.recipient,
      subject: String(req.body?.subject || 'Roastline OS Alert'),
      message: String(req.body?.message || ''),
    });
    res.json(r);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Notification dispatch failed' });
  }
});
