import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlain, toPlainArray } from '../db/connection.js';
import { roundCurrency, roundQuantity } from '@roastline/shared';
import type { Ingredient, IngredientCategory, IngredientUnit, InventoryMovement, MovementReason } from '@roastline/shared';
import { getVendorById, listVendors } from './vendorService.js';

interface IngredientRow {
  id: string;
  sku: string;
  name_el: string;
  name_en: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  current_stock: number;
  min_threshold: number;
  par_level: number;
  cost_per_unit: number;
  vendor_id: string | null;
  supplier: string;
  updated_at: string;
}

function mapIngredient(row: IngredientRow): Ingredient {
  return {
    id: row.id,
    sku: row.sku,
    nameEl: row.name_el,
    nameEn: row.name_en,
    category: row.category,
    unit: row.unit,
    currentStock: roundQuantity(Number(row.current_stock) || 0),
    minThreshold: Number(row.min_threshold) || 0,
    parLevel: Number(row.par_level) || 0,
    costPerUnit: Number(row.cost_per_unit) || 0,
    vendorId: row.vendor_id ?? null,
    supplier: row.supplier ?? '',
    updatedAt: row.updated_at,
  };
}

export function listIngredients(): Ingredient[] {
  const db = getDb();
  const rows = toPlainArray<IngredientRow>(
    db.prepare('SELECT * FROM ingredients ORDER BY category ASC, name_el ASC').all()
  );
  return rows.map(mapIngredient);
}

export function getIngredientById(id: string): Ingredient | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
  return row ? mapIngredient(toPlain<IngredientRow>(row)) : null;
}

export function createIngredient(input: {
  sku: string;
  nameEl: string;
  nameEn: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  currentStock: number;
  minThreshold: number;
  parLevel: number;
  costPerUnit: number;
  vendorId?: string | null;
  supplier?: string;
  staffId?: string | null;
  staffName?: string | null;
}): Ingredient {
  const db = getDb();
  const id = `ing-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const initialStock = Math.max(0, roundQuantity(Number(input.currentStock) || 0));
  const vendor = input.vendorId ? getVendorById(input.vendorId) : null;
  const supplierName = vendor ? vendor.name : (input.supplier ?? '').trim();

  runInTransaction(() => {
    db.prepare(`
      INSERT INTO ingredients
        (id, sku, name_el, name_en, category, unit, current_stock, min_threshold, par_level, cost_per_unit, vendor_id, supplier, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.sku.trim().toUpperCase(),
      input.nameEl.trim(),
      (input.nameEn || input.nameEl).trim(),
      input.category,
      input.unit,
      initialStock,
      Math.max(0, Number(input.minThreshold) || 0),
      Math.max(0, Number(input.parLevel) || 0),
      Math.max(0, Number(input.costPerUnit) || 0),
      vendor ? vendor.id : null,
      supplierName,
      now
    );

    if (initialStock > 0) {
      db.prepare(`
        INSERT INTO inventory_movements
          (id, ingredient_id, delta, previous_stock, new_stock, reason, reference_id, note, staff_id, staff_name, created_at)
        VALUES (?, ?, ?, 0, ?, 'restock', NULL, 'Αρχικό απόθεμα', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        id,
        initialStock,
        initialStock,
        input.staffId ?? null,
        input.staffName ?? null,
        now
      );
    }
  });

  return getIngredientById(id)!;
}

export function updateIngredientMeta(
  id: string,
  patch: Partial<{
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
    staffId: string | null;
    staffName: string | null;
  }>
): Ingredient {
  return runInTransaction(() => {
    const db = getDb();
    const existing = getIngredientById(id);
    if (!existing) throw new Error('Ingredient not found');
    const now = new Date().toISOString();

    let nextVendorId = existing.vendorId;
    let nextSupplier = existing.supplier;
    if (patch.vendorId !== undefined) {
      if (patch.vendorId) {
        const v = getVendorById(patch.vendorId);
        nextVendorId = v ? v.id : null;
        nextSupplier = v ? v.name : patch.supplier ?? existing.supplier;
      } else {
        nextVendorId = null;
        nextSupplier = patch.supplier !== undefined ? patch.supplier.trim() : '';
      }
    } else if (patch.supplier !== undefined) {
      nextSupplier = patch.supplier.trim();
    }

    const nextStock =
      patch.currentStock !== undefined
        ? Math.max(0, roundQuantity(Number(patch.currentStock) || 0))
        : existing.currentStock;

    db.prepare(`
      UPDATE ingredients SET
        sku = ?,
        name_el = ?,
        name_en = ?,
        category = ?,
        unit = ?,
        current_stock = ?,
        min_threshold = ?,
        par_level = ?,
        cost_per_unit = ?,
        vendor_id = ?,
        supplier = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      patch.sku?.trim().toUpperCase() ?? existing.sku,
      patch.nameEl?.trim() ?? existing.nameEl,
      patch.nameEn?.trim() ?? existing.nameEn,
      patch.category ?? existing.category,
      patch.unit ?? existing.unit,
      nextStock,
      patch.minThreshold !== undefined ? Math.max(0, Number(patch.minThreshold) || 0) : existing.minThreshold,
      patch.parLevel !== undefined ? Math.max(0, Number(patch.parLevel) || 0) : existing.parLevel,
      patch.costPerUnit !== undefined ? Math.max(0, Number(patch.costPerUnit) || 0) : existing.costPerUnit,
      nextVendorId,
      nextSupplier,
      now,
      id
    );

    if (nextStock !== existing.currentStock) {
      db.prepare(`
        INSERT INTO inventory_movements
          (id, ingredient_id, delta, previous_stock, new_stock, reason, reference_id, note, staff_id, staff_name, created_at)
        VALUES (?, ?, ?, ?, ?, 'adjustment', NULL, 'Επεξεργασία αποθέματος από Manager', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        id,
        roundQuantity(nextStock - existing.currentStock),
        existing.currentStock,
        nextStock,
        patch.staffId ?? null,
        patch.staffName ?? null,
        now
      );
    }

    return getIngredientById(id)!;
  });
}

export function deleteIngredient(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM ingredients WHERE id = ?').run(id);
}

function csvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateInventoryCsv(filter: 'all' | 'low' = 'all', vendorId?: string): string {
  const ingredients = listIngredients();
  const vendors = listVendors();
  const vendorById = new Map(vendors.map((v) => [v.id, v]));

  const rows = ingredients.filter((ing) => {
    if (vendorId && ing.vendorId !== vendorId) return false;
    if (filter === 'low') {
      return ing.currentStock <= ing.minThreshold;
    }
    return true;
  });

  const headers = [
    'SKU',
    'Όνομα (EL)',
    'Name (EN)',
    'Κατηγορία',
    'Μονάδα',
    'Τρέχον Απόθεμα',
    'Ελάχιστο Όριο',
    'Στόχος (Par)',
    'Προτεινόμενη Αναπλήρωση',
    'Κόστος/Μονάδα (€)',
    'Αξία Αποθέματος (€)',
    'Εκτιμώμενο Κόστος Αναπλήρωσης (€)',
    'Κατάσταση',
    'Προμηθευτής',
    'Τηλέφωνο Προμηθευτή',
    'Email Προμηθευτή',
    'Α.Φ.Μ. Προμηθευτή',
  ];

  const lines = [headers.map(csvCell).join(',')];

  for (const ing of rows) {
    const v = ing.vendorId ? vendorById.get(ing.vendorId) : null;
    const status =
      ing.currentStock <= 0
        ? 'ΕΞΑΝΤΛΗΘΗΚΕ'
        : ing.currentStock <= ing.minThreshold
        ? 'ΧΑΜΗΛΟ ΑΠΟΘΕΜΑ'
        : 'ΕΠΑΡΚΕΣ';
    const fillQty = Math.max(0, Math.ceil(ing.parLevel - ing.currentStock));
    const stockValue = roundCurrency(ing.currentStock * ing.costPerUnit);
    const fillCost = roundCurrency(fillQty * ing.costPerUnit);

    lines.push(
      [
        ing.sku,
        ing.nameEl,
        ing.nameEn,
        ing.category,
        ing.unit,
        ing.currentStock,
        ing.minThreshold,
        ing.parLevel,
        fillQty,
        ing.costPerUnit.toFixed(4),
        stockValue.toFixed(2),
        fillCost.toFixed(2),
        status,
        v?.name ?? ing.supplier,
        v?.phone ?? '',
        v?.email ?? '',
        v?.afm ?? '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  // UTF-8 BOM so Excel opens Greek letters cleanly
  return '\uFEFF' + lines.join('\r\n');
}

export function adjustIngredientStock(params: {
  ingredientId: string;
  delta: number;
  reason: MovementReason;
  note?: string;
  referenceId?: string | null;
  staffId?: string | null;
  staffName?: string | null;
}): Ingredient {
  return runInTransaction(() => adjustIngredientStockInTx(params));
}

export function adjustIngredientStockInTx(params: {
  ingredientId: string;
  delta: number;
  reason: MovementReason;
  note?: string;
  referenceId?: string | null;
  staffId?: string | null;
  staffName?: string | null;
}): Ingredient {
  const db = getDb();
  const row = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(params.ingredientId);
  if (!row) {
    throw new Error(`Ingredient ${params.ingredientId} not found`);
  }
  const ing = mapIngredient(toPlain<IngredientRow>(row));
  const prev = ing.currentStock;
  const next = Math.max(0, roundQuantity(prev + params.delta));
  const actualDelta = roundQuantity(next - prev);
  const now = new Date().toISOString();

  db.prepare('UPDATE ingredients SET current_stock = ?, updated_at = ? WHERE id = ?').run(
    next,
    now,
    params.ingredientId
  );

  db.prepare(`
    INSERT INTO inventory_movements
      (id, ingredient_id, delta, previous_stock, new_stock, reason, reference_id, note, staff_id, staff_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.ingredientId,
    actualDelta,
    prev,
    next,
    params.reason,
    params.referenceId ?? null,
    params.note ?? '',
    params.staffId ?? null,
    params.staffName ?? null,
    now
  );

  return { ...ing, currentStock: next, updatedAt: now };
}

export function listInventoryMovements(limit = 100, ingredientId?: string): InventoryMovement[] {
  const db = getDb();
  const sql = ingredientId
    ? `
      SELECT m.*, i.name_el as ingredient_name_el, i.name_en as ingredient_name_en, i.unit
      FROM inventory_movements m
      JOIN ingredients i ON i.id = m.ingredient_id
      WHERE m.ingredient_id = ?
      ORDER BY m.created_at DESC
      LIMIT ?
    `
    : `
      SELECT m.*, i.name_el as ingredient_name_el, i.name_en as ingredient_name_en, i.unit
      FROM inventory_movements m
      JOIN ingredients i ON i.id = m.ingredient_id
      ORDER BY m.created_at DESC
      LIMIT ?
    `;

  const rows = toPlainArray<Record<string, unknown>>(
    ingredientId ? db.prepare(sql).all(ingredientId, limit) : db.prepare(sql).all(limit)
  );

  return rows.map((r) => ({
    id: String(r.id),
    ingredientId: String(r.ingredient_id),
    ingredientNameEl: String(r.ingredient_name_el ?? ''),
    ingredientNameEn: String(r.ingredient_name_en ?? ''),
    unit: (r.unit as IngredientUnit) ?? 'g',
    delta: Number(r.delta) || 0,
    previousStock: Number(r.previous_stock) || 0,
    newStock: Number(r.new_stock) || 0,
    reason: r.reason as MovementReason,
    referenceId: r.reference_id ? String(r.reference_id) : null,
    note: String(r.note ?? ''),
    staffId: r.staff_id ? String(r.staff_id) : null,
    staffName: r.staff_name ? String(r.staff_name) : null,
    createdAt: String(r.created_at),
  }));
}
