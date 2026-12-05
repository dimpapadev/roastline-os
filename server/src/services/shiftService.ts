import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import { roundCurrency } from '@roastline/shared';
import type { ShiftStatus, StaffRole, StaffShift } from '@roastline/shared';

function hydrateShift(r: Record<string, unknown>): StaffShift {
  const clockInMs = new Date(String(r.clock_in)).getTime();
  const endMs = r.clock_out ? new Date(String(r.clock_out)).getTime() : Date.now();
  const storedBreakMins = Number(r.break_minutes) || 0;
  let activeBreakMins = 0;
  if (r.status === 'on_break' && r.break_started_at) {
    activeBreakMins = Math.max(0, Math.round((Date.now() - new Date(String(r.break_started_at)).getTime()) / 60000));
  }
  const totalBreakMins = storedBreakMins + activeBreakMins;
  const elapsedMins = Math.max(0, Math.round((endMs - clockInMs) / 60000));
  const workedMinutes = Math.max(0, elapsedMins - totalBreakMins);
  const hourlyRate = Number(r.hourly_rate) || 7.5;
  const laborCost = roundCurrency((workedMinutes / 60) * hourlyRate);

  return {
    id: String(r.id),
    staffId: String(r.staff_id),
    staffName: String(r.staff_name),
    role: r.role as StaffRole,
    departmentId: r.department_id ? String(r.department_id) : null,
    hourlyRate,
    clockIn: String(r.clock_in),
    clockOut: r.clock_out ? String(r.clock_out) : null,
    breakStartedAt: r.break_started_at ? String(r.break_started_at) : null,
    breakMinutes: totalBreakMins,
    workedMinutes,
    laborCost,
    status: r.status as ShiftStatus,
    notes: String(r.notes ?? ''),
  };
}

export function listShifts(): StaffShift[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM staff_shifts ORDER BY clock_in DESC LIMIT 120').all()
  );
  return rows.map(hydrateShift);
}

export function clockInStaff(staffId: string, notes = ''): StaffShift {
  return runInTransaction(() => {
    const db = getDb();
    const staffRow = db.prepare('SELECT * FROM staff WHERE id = ?').get(staffId) as
      | Record<string, unknown>
      | undefined;
    if (!staffRow) throw new Error('Staff member not found');

    const active = db
      .prepare("SELECT * FROM staff_shifts WHERE staff_id = ? AND status IN ('active', 'on_break')")
      .get(staffId);
    if (active) {
      return hydrateShift(toPlain<Record<string, unknown>>(active));
    }

    const id = `shift-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO staff_shifts
        (id, staff_id, staff_name, role, department_id, hourly_rate, clock_in, clock_out, break_started_at, break_minutes, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, 'active', ?)
    `).run(
      id,
      staffId,
      String(staffRow.name),
      String(staffRow.role),
      staffRow.department_id ? String(staffRow.department_id) : null,
      Number(staffRow.hourly_rate) || 7.5,
      now,
      notes.trim()
    );

    const inserted = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(id);
    return hydrateShift(toPlain<Record<string, unknown>>(inserted));
  });
}

export function toggleShiftBreak(shiftId: string): StaffShift {
  return runInTransaction(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(shiftId) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw new Error('Shift not found');
    if (row.status === 'completed') throw new Error('Shift is already completed');

    const now = new Date().toISOString();
    if (row.status === 'active') {
      db.prepare("UPDATE staff_shifts SET status = 'on_break', break_started_at = ? WHERE id = ?").run(now, shiftId);
    } else {
      const started = row.break_started_at ? new Date(String(row.break_started_at)).getTime() : Date.now();
      const addedMins = Math.max(1, Math.round((Date.now() - started) / 60000));
      const nextTotal = (Number(row.break_minutes) || 0) + addedMins;
      db.prepare("UPDATE staff_shifts SET status = 'active', break_started_at = NULL, break_minutes = ? WHERE id = ?").run(
        nextTotal,
        shiftId
      );
    }

    const updated = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(shiftId);
    return hydrateShift(toPlain<Record<string, unknown>>(updated));
  });
}

export class OpenOrdersBlockingClockOutError extends Error {
  openOrders: { id: string; orderNumber: number; tableLabel: string; remainingAmount: number }[];
  constructor(openOrders: { id: string; orderNumber: number; tableLabel: string; remainingAmount: number }[]) {
    super('Cannot clock out while assigned to open/unpaid orders');
    this.name = 'OpenOrdersBlockingClockOutError';
    this.openOrders = openOrders;
  }
}

export function clockOutShift(shiftId: string, notes?: string, force = false): StaffShift {
  return runInTransaction(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(shiftId) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw new Error('Shift not found');
    if (row.status === 'completed') return hydrateShift(toPlain<Record<string, unknown>>(row));

    // Guard: servers cannot clock out while they still have open/unpaid orders!
    if (!force && String(row.role) === 'server') {
      const openRows = toPlainArray<Record<string, unknown>>(
        db
          .prepare(
            "SELECT id, order_number, table_label, grand_total, paid_amount FROM orders WHERE server_id = ? AND status != 'voided' AND payment_status != 'paid'"
          )
          .all(String(row.staff_id))
      );
      if (openRows.length > 0) {
        throw new OpenOrdersBlockingClockOutError(
          openRows.map((o) => ({
            id: String(o.id),
            orderNumber: Number(o.order_number),
            tableLabel: String(o.table_label),
            remainingAmount: roundCurrency((Number(o.grand_total) || 0) - (Number(o.paid_amount) || 0)),
          }))
        );
      }
    }

    const now = new Date().toISOString();
    let breakMins = Number(row.break_minutes) || 0;
    if (row.status === 'on_break' && row.break_started_at) {
      breakMins += Math.max(0, Math.round((Date.now() - new Date(String(row.break_started_at)).getTime()) / 60000));
    }

    db.prepare(`
      UPDATE staff_shifts
      SET status = 'completed', clock_out = ?, break_started_at = NULL, break_minutes = ?, notes = COALESCE(?, notes)
      WHERE id = ?
    `).run(now, breakMins, notes !== undefined ? notes.trim() : null, shiftId);

    const updated = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(shiftId);
    return hydrateShift(toPlain<Record<string, unknown>>(updated));
  });
}

export function clockOutAllActiveShifts(): StaffShift[] {
  const active = listShifts().filter((s) => s.status !== 'completed');
  for (const s of active) {
    clockOutShift(s.id, undefined, true);
  }
  return listShifts();
}

export function createManualShift(input: {
  staffId: string;
  clockIn: string;
  clockOut?: string | null;
  breakMinutes?: number;
  hourlyRate?: number;
  notes?: string;
}): StaffShift {
  const db = getDb();
  const staffRow = db.prepare('SELECT * FROM staff WHERE id = ?').get(input.staffId) as
    | Record<string, unknown>
    | undefined;
  if (!staffRow) throw new Error('Staff member not found');

  const id = `shift-${crypto.randomUUID().slice(0, 10)}`;
  const clockOut = input.clockOut || null;
  const status: ShiftStatus = clockOut ? 'completed' : 'active';
  db.prepare(`
    INSERT INTO staff_shifts
      (id, staff_id, staff_name, role, department_id, hourly_rate, clock_in, clock_out, break_started_at, break_minutes, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
  `).run(
    id,
    input.staffId,
    String(staffRow.name),
    String(staffRow.role),
    staffRow.department_id ? String(staffRow.department_id) : null,
    input.hourlyRate !== undefined ? Math.max(0, Number(input.hourlyRate) || 0) : Number(staffRow.hourly_rate) || 7.5,
    input.clockIn,
    clockOut,
    Math.max(0, Number(input.breakMinutes) || 0),
    status,
    (input.notes ?? '').trim()
  );

  const inserted = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(id);
  return hydrateShift(toPlain<Record<string, unknown>>(inserted));
}

export function updateShift(
  id: string,
  patch: Partial<{
    clockIn: string;
    clockOut: string | null;
    breakMinutes: number;
    hourlyRate: number;
    status: ShiftStatus;
    notes: string;
  }>
): StaffShift {
  const db = getDb();
  const row = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Shift not found');

  const nextClockOut = patch.clockOut !== undefined ? patch.clockOut : (row.clock_out ? String(row.clock_out) : null);
  const nextStatus: ShiftStatus =
    patch.status ?? (nextClockOut ? 'completed' : (row.status as ShiftStatus) === 'completed' ? 'active' : (row.status as ShiftStatus));

  db.prepare(`
    UPDATE staff_shifts SET
      clock_in = ?, clock_out = ?, break_minutes = ?, hourly_rate = ?, status = ?, notes = ?, break_started_at = ?
    WHERE id = ?
  `).run(
    patch.clockIn ?? String(row.clock_in),
    nextClockOut,
    patch.breakMinutes !== undefined ? Math.max(0, Number(patch.breakMinutes) || 0) : Number(row.break_minutes) || 0,
    patch.hourlyRate !== undefined ? Math.max(0, Number(patch.hourlyRate) || 0) : Number(row.hourly_rate) || 7.5,
    nextStatus,
    patch.notes !== undefined ? patch.notes.trim() : String(row.notes ?? ''),
    nextStatus === 'on_break' ? (row.break_started_at ? String(row.break_started_at) : new Date().toISOString()) : null,
    id
  );

  const updated = db.prepare('SELECT * FROM staff_shifts WHERE id = ?').get(id);
  return hydrateShift(toPlain<Record<string, unknown>>(updated));
}

export function deleteShift(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM staff_shifts WHERE id = ?').run(id);
}
