import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import type { IngredientCategory, Vendor } from '@roastline/shared';

function mapVendor(r: Record<string, unknown>): Vendor {
  return {
    id: String(r.id),
    name: String(r.name),
    contactName: String(r.contact_name ?? ''),
    phone: String(r.phone ?? ''),
    email: String(r.email ?? ''),
    afm: String(r.afm ?? ''),
    category: (r.category as IngredientCategory | 'general') ?? 'general',
    leadTimeDays: Number(r.lead_time_days) || 1,
    paymentTerms: String(r.payment_terms ?? ''),
    minOrderEur: Number(r.min_order_eur) || 0,
    notes: String(r.notes ?? ''),
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  };
}

export function listVendors(): Vendor[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM vendors ORDER BY active DESC, name ASC').all()
  );
  return rows.map(mapVendor);
}

export function getVendorById(id: string): Vendor | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id);
  return row ? mapVendor(toPlain<Record<string, unknown>>(row)) : null;
}

export function createVendor(input: {
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  afm?: string;
  category?: IngredientCategory | 'general';
  leadTimeDays?: number;
  paymentTerms?: string;
  minOrderEur?: number;
  notes?: string;
  active?: boolean;
}): Vendor {
  const db = getDb();
  const id = `vnd-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO vendors
      (id, name, contact_name, phone, email, afm, category, lead_time_days, payment_terms, min_order_eur, notes, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.name.trim(),
    (input.contactName ?? '').trim(),
    (input.phone ?? '').trim(),
    (input.email ?? '').trim(),
    (input.afm ?? '').trim(),
    input.category ?? 'general',
    Math.max(0, Number(input.leadTimeDays) || 1),
    (input.paymentTerms ?? '30 ημέρες').trim(),
    Math.max(0, Number(input.minOrderEur) || 0),
    (input.notes ?? '').trim(),
    input.active === false ? 0 : 1,
    now
  );
  return getVendorById(id)!;
}

export function updateVendor(
  id: string,
  patch: Partial<{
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
  }>
): Vendor {
  return runInTransaction(() => {
    const db = getDb();
    const existing = getVendorById(id);
    if (!existing) throw new Error('Vendor not found');
    const nextName = patch.name?.trim() || existing.name;

    db.prepare(`
      UPDATE vendors SET
        name = ?, contact_name = ?, phone = ?, email = ?, afm = ?,
        category = ?, lead_time_days = ?, payment_terms = ?, min_order_eur = ?, notes = ?, active = ?
      WHERE id = ?
    `).run(
      nextName,
      patch.contactName !== undefined ? patch.contactName.trim() : existing.contactName,
      patch.phone !== undefined ? patch.phone.trim() : existing.phone,
      patch.email !== undefined ? patch.email.trim() : existing.email,
      patch.afm !== undefined ? patch.afm.trim() : existing.afm,
      patch.category ?? existing.category,
      patch.leadTimeDays !== undefined ? Math.max(0, Number(patch.leadTimeDays) || 0) : existing.leadTimeDays,
      patch.paymentTerms !== undefined ? patch.paymentTerms.trim() : existing.paymentTerms,
      patch.minOrderEur !== undefined ? Math.max(0, Number(patch.minOrderEur) || 0) : existing.minOrderEur,
      patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
      id
    );

    // Keep linked ingredients' display supplier name synchronized
    if (nextName !== existing.name) {
      db.prepare('UPDATE ingredients SET supplier = ? WHERE vendor_id = ?').run(nextName, id);
    }

    return getVendorById(id)!;
  });
}

export function deleteVendor(id: string): void {
  const db = getDb();
  db.prepare('UPDATE ingredients SET vendor_id = NULL WHERE vendor_id = ?').run(id);
  db.prepare('DELETE FROM vendors WHERE id = ?').run(id);
}
