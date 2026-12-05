import crypto from 'node:crypto';
import { getDb, toPlain, toPlainArray } from '../db/connection.js';
import type { Department, FloorTable, StaffMember, StaffRole, StoreSettings, TableZone } from '@roastline/shared';

export function getStoreSettings(): StoreSettings {
  const db = getDb();
  const row = toPlain<Record<string, unknown>>(db.prepare('SELECT * FROM store_settings WHERE id = 1').get());
  return {
    storeName: String(row.store_name),
    storeSubtitle: String(row.store_subtitle),
    afm: String(row.afm),
    doy: String(row.doy),
    address: String(row.address),
    phone: String(row.phone),
    eftPosProvider: String(row.eft_pos_provider),
    irisMerchantId: String(row.iris_merchant_id),
    snowEnabled: Boolean(row.snow_enabled),
  };
}

export function updateStoreSettings(patch: Partial<StoreSettings>): StoreSettings {
  const db = getDb();
  const current = getStoreSettings();
  const nextSnow = patch.snowEnabled !== undefined ? (patch.snowEnabled ? 1 : 0) : current.snowEnabled ? 1 : 0;
  db.prepare(`
    UPDATE store_settings SET
      store_name = ?, store_subtitle = ?, afm = ?, doy = ?,
      address = ?, phone = ?, eft_pos_provider = ?, iris_merchant_id = ?, snow_enabled = ?
    WHERE id = 1
  `).run(
    patch.storeName ?? current.storeName,
    patch.storeSubtitle ?? current.storeSubtitle,
    patch.afm ?? current.afm,
    patch.doy ?? current.doy,
    patch.address ?? current.address,
    patch.phone ?? current.phone,
    patch.eftPosProvider ?? current.eftPosProvider,
    patch.irisMerchantId ?? current.irisMerchantId,
    nextSnow
  );
  return getStoreSettings();
}

export function listDepartments(): Department[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM departments ORDER BY sort_order ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    color: String(r.color),
    icon: String(r.icon),
    sortOrder: Number(r.sort_order) || 0,
    active: Boolean(r.active),
  }));
}

export function createDepartment(input: {
  code: string;
  nameEl: string;
  nameEn: string;
  color: string;
  icon?: string;
}): Department {
  const db = getDb();
  const id = `dept-${crypto.randomUUID().slice(0, 8)}`;
  const maxOrder = (db.prepare('SELECT MAX(sort_order) as m FROM departments').get() as { m: number | null })?.m ?? 0;
  db.prepare(
    'INSERT INTO departments (id, code, name_el, name_en, color, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
  ).run(id, input.code.trim().toUpperCase(), input.nameEl.trim(), (input.nameEn || input.nameEl).trim(), input.color || '#0284c7', input.icon || 'Utensils', maxOrder + 1);
  return listDepartments().find((d) => d.id === id)!;
}

export function updateDepartment(
  id: string,
  patch: Partial<{ code: string; nameEl: string; nameEn: string; color: string; icon: string; active: boolean }>
): Department {
  const db = getDb();
  const existing = listDepartments().find((d) => d.id === id);
  if (!existing) throw new Error('Department not found');
  db.prepare(
    'UPDATE departments SET code = ?, name_el = ?, name_en = ?, color = ?, icon = ?, active = ? WHERE id = ?'
  ).run(
    patch.code?.trim().toUpperCase() ?? existing.code,
    patch.nameEl?.trim() ?? existing.nameEl,
    patch.nameEn?.trim() ?? existing.nameEn,
    patch.color ?? existing.color,
    patch.icon ?? existing.icon,
    patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
    id
  );
  return listDepartments().find((d) => d.id === id)!;
}

export function deleteDepartment(id: string): void {
  const db = getDb();
  const used = db.prepare('SELECT COUNT(*) as c FROM menu_items WHERE department_id = ?').get(id) as { c: number };
  if (used.c > 0) {
    throw new Error('Cannot delete department while menu items are assigned to it');
  }
  db.prepare('DELETE FROM departments WHERE id = ?').run(id);
}

export function listStaff(): StaffMember[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM staff ORDER BY role ASC, name ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    role: r.role as StaffRole,
    departmentId: r.department_id ? String(r.department_id) : null,
    pin: String(r.pin),
    active: Boolean(r.active),
    avatarColor: String(r.avatar_color),
    hourlyRate: Number(r.hourly_rate) || 7.5,
  }));
}

export function loginWithPin(pin: string): StaffMember | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM staff WHERE pin = ? AND active = 1').get(pin.trim());
  if (!row) return null;
  const r = toPlain<Record<string, unknown>>(row);
  return {
    id: String(r.id),
    name: String(r.name),
    role: r.role as StaffRole,
    departmentId: r.department_id ? String(r.department_id) : null,
    pin: String(r.pin),
    active: Boolean(r.active),
    avatarColor: String(r.avatar_color),
    hourlyRate: Number(r.hourly_rate) || 7.5,
  };
}

export function createStaffMember(input: {
  name: string;
  role: StaffRole;
  departmentId?: string | null;
  pin: string;
  avatarColor?: string;
  hourlyRate?: number;
}): StaffMember {
  const db = getDb();
  const id = `staff-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    'INSERT INTO staff (id, name, role, department_id, pin, active, avatar_color, hourly_rate) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(
    id,
    input.name.trim(),
    input.role,
    input.departmentId ?? null,
    input.pin.trim(),
    input.avatarColor ?? '#2563eb',
    Math.max(1, Number(input.hourlyRate) || 7.5)
  );
  return listStaff().find((s) => s.id === id)!;
}

export function updateStaffMember(
  id: string,
  patch: Partial<{
    name: string;
    role: StaffRole;
    departmentId: string | null;
    pin: string;
    hourlyRate: number;
    avatarColor: string;
    active: boolean;
  }>
): StaffMember {
  const db = getDb();
  const existing = listStaff().find((s) => s.id === id);
  if (!existing) throw new Error('Staff member not found');
  db.prepare(
    'UPDATE staff SET name = ?, role = ?, department_id = ?, pin = ?, hourly_rate = ?, avatar_color = ?, active = ? WHERE id = ?'
  ).run(
    patch.name?.trim() ?? existing.name,
    patch.role ?? existing.role,
    patch.departmentId !== undefined ? patch.departmentId || null : existing.departmentId,
    patch.pin?.trim() ?? existing.pin,
    patch.hourlyRate !== undefined ? Math.max(0, Number(patch.hourlyRate) || 0) : existing.hourlyRate,
    patch.avatarColor ?? existing.avatarColor,
    patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
    id
  );
  return listStaff().find((s) => s.id === id)!;
}

export function deleteStaffMember(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM staff WHERE id = ?').run(id);
}

export function createFloorTable(input: {
  code: string;
  nameEl: string;
  nameEn: string;
  zone: TableZone;
  seats: number;
  shape?: 'round' | 'rect';
}): FloorTable {
  const db = getDb();
  const id = `tbl-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO floor_tables
      (id, code, name_el, name_en, zone, seats, pos_x, pos_y, width, height, shape, status, active_order_id)
    VALUES (?, ?, ?, ?, ?, ?, 40, 40, 130, 95, ?, 'available', NULL)
  `).run(id, input.code.trim().toUpperCase(), input.nameEl.trim(), (input.nameEn || input.nameEl).trim(), input.zone, Math.max(1, Number(input.seats) || 2), input.shape ?? 'rect');
  const r = toPlain<Record<string, unknown>>(db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(id));
  return {
    id: String(r.id),
    code: String(r.code),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    zone: r.zone as TableZone,
    seats: Number(r.seats),
    posX: Number(r.pos_x),
    posY: Number(r.pos_y),
    width: Number(r.width),
    height: Number(r.height),
    shape: r.shape as 'round' | 'rect',
    status: r.status as FloorTable['status'],
    activeOrderId: null,
  };
}

export function updateFloorTable(
  id: string,
  patch: Partial<{ code: string; nameEl: string; nameEn: string; zone: TableZone; seats: number; shape: 'round' | 'rect' }>
): FloorTable {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) throw new Error('Table not found');
  db.prepare(
    'UPDATE floor_tables SET code = ?, name_el = ?, name_en = ?, zone = ?, seats = ?, shape = ? WHERE id = ?'
  ).run(
    patch.code?.trim().toUpperCase() ?? String(existing.code),
    patch.nameEl?.trim() ?? String(existing.name_el),
    patch.nameEn?.trim() ?? String(existing.name_en),
    patch.zone ?? String(existing.zone),
    patch.seats !== undefined ? Math.max(1, Number(patch.seats) || 2) : Number(existing.seats),
    patch.shape ?? String(existing.shape),
    id
  );
  const r = toPlain<Record<string, unknown>>(db.prepare('SELECT * FROM floor_tables WHERE id = ?').get(id));
  return {
    id: String(r.id),
    code: String(r.code),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    zone: r.zone as TableZone,
    seats: Number(r.seats),
    posX: Number(r.pos_x),
    posY: Number(r.pos_y),
    width: Number(r.width),
    height: Number(r.height),
    shape: r.shape as 'round' | 'rect',
    status: r.status as FloorTable['status'],
    activeOrderId: r.active_order_id ? String(r.active_order_id) : null,
  };
}

export function deleteFloorTable(id: string): void {
  const db = getDb();
  const existing = db.prepare('SELECT active_order_id FROM floor_tables WHERE id = ?').get(id) as
    | { active_order_id: string | null }
    | undefined;
  if (existing?.active_order_id) {
    throw new Error('Cannot delete a table with an active open order');
  }
  db.prepare('DELETE FROM floor_tables WHERE id = ?').run(id);
}
