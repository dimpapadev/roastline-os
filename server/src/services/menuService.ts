import crypto from 'node:crypto';
import { getDb, runInTransaction, toPlainArray } from '../db/connection.js';
import type {
  MenuCategory,
  MenuItem,
  ModifierGroup,
  ModifierGroupRole,
  ModifierOption,
  ModifierOptionIngredient,
  ModifierSelectionType,
  RecipeIngredient,
  VatCategory,
} from '@roastline/shared';

export function listCategories(): MenuCategory[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM menu_categories ORDER BY sort_order ASC, name_el ASC').all()
  );
  return rows.map((r) => ({
    id: String(r.id),
    nameEl: String(r.name_el),
    nameEn: String(r.name_en),
    icon: String(r.icon ?? 'Coffee'),
    sortOrder: Number(r.sort_order) || 0,
    active: Boolean(r.active),
  }));
}

export function saveCategory(input: {
  id?: string;
  nameEl: string;
  nameEn: string;
  icon?: string;
  sortOrder?: number;
  active?: boolean;
}): MenuCategory {
  const db = getDb();
  const id = input.id || `cat-${crypto.randomUUID().slice(0, 8)}`;
  const exists = db.prepare('SELECT id FROM menu_categories WHERE id = ?').get(id);
  if (exists) {
    db.prepare(
      'UPDATE menu_categories SET name_el = ?, name_en = ?, icon = ?, sort_order = ?, active = ? WHERE id = ?'
    ).run(
      input.nameEl.trim(),
      (input.nameEn || input.nameEl).trim(),
      input.icon || 'Coffee',
      Number(input.sortOrder) || 0,
      input.active === false ? 0 : 1,
      id
    );
  } else {
    const maxOrder = (db.prepare('SELECT MAX(sort_order) as m FROM menu_categories').get() as { m: number | null })?.m ?? 0;
    db.prepare(
      'INSERT INTO menu_categories (id, name_el, name_en, icon, sort_order, active) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      input.nameEl.trim(),
      (input.nameEn || input.nameEl).trim(),
      input.icon || 'Coffee',
      input.sortOrder ?? maxOrder + 1,
      input.active === false ? 0 : 1
    );
  }
  return listCategories().find((c) => c.id === id)!;
}

export function deleteCategory(id: string): void {
  const db = getDb();
  const used = db.prepare('SELECT COUNT(*) as c FROM menu_items WHERE category_id = ?').get(id) as { c: number };
  if (used.c > 0) {
    throw new Error('Cannot delete category that still contains products');
  }
  db.prepare('DELETE FROM menu_categories WHERE id = ?').run(id);
}

export function listModifierGroups(): ModifierGroup[] {
  const db = getDb();
  const groups = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM modifier_groups ORDER BY sort_order ASC, name_el ASC').all()
  );
  const options = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM modifier_options ORDER BY sort_order ASC, name_el ASC').all()
  );
  const optIngredients = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM modifier_option_ingredients').all()
  );

  const ingByOpt = new Map<string, ModifierOptionIngredient[]>();
  for (const oi of optIngredients) {
    const optId = String(oi.option_id);
    const list = ingByOpt.get(optId) ?? [];
    list.push({
      ingredientId: String(oi.ingredient_id),
      quantity: Number(oi.quantity) || 0,
      scalesWithSize: Boolean(oi.scales_with_size),
      replacesIngredientId: oi.replaces_ingredient_id ? String(oi.replaces_ingredient_id) : null,
    });
    ingByOpt.set(optId, list);
  }

  const optsByGroup = new Map<string, ModifierOption[]>();
  for (const o of options) {
    const gid = String(o.group_id);
    const list = optsByGroup.get(gid) ?? [];
    list.push({
      id: String(o.id),
      groupId: gid,
      nameEl: String(o.name_el),
      nameEn: String(o.name_en),
      priceDelta: Number(o.price_delta) || 0,
      sizeMultiplier: o.size_multiplier != null ? Number(o.size_multiplier) : null,
      multiplierValue: o.multiplier_value != null ? Number(o.multiplier_value) : null,
      isDefault: Boolean(o.is_default),
      maxQty: Number(o.max_qty) || 1,
      sortOrder: Number(o.sort_order) || 0,
      ingredients: ingByOpt.get(String(o.id)) ?? [],
    });
    optsByGroup.set(gid, list);
  }

  return groups.map((g) => ({
    id: String(g.id),
    nameEl: String(g.name_el),
    nameEn: String(g.name_en),
    selectionType: g.selection_type as ModifierSelectionType,
    role: (g.role as ModifierGroupRole) ?? 'standard',
    required: Boolean(g.required),
    minSelect: Number(g.min_select) || 0,
    maxSelect: Number(g.max_select) || 1,
    sortOrder: Number(g.sort_order) || 0,
    options: optsByGroup.get(String(g.id)) ?? [],
  }));
}

export function listMenuItems(): MenuItem[] {
  const db = getDb();
  const items = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM menu_items ORDER BY sort_order ASC, name_el ASC').all()
  );
  const recipes = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM menu_item_recipes').all()
  );
  const links = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM menu_item_modifier_groups ORDER BY sort_order ASC').all()
  );

  const recByItem = new Map<string, RecipeIngredient[]>();
  for (const r of recipes) {
    const id = String(r.menu_item_id);
    const list = recByItem.get(id) ?? [];
    list.push({
      ingredientId: String(r.ingredient_id),
      quantity: Number(r.quantity) || 0,
      scalesWithSize: Boolean(r.scales_with_size),
      takeawayOnly: Boolean(r.takeaway_only),
    });
    recByItem.set(id, list);
  }

  const mgByItem = new Map<string, string[]>();
  for (const l of links) {
    const id = String(l.menu_item_id);
    const list = mgByItem.get(id) ?? [];
    list.push(String(l.modifier_group_id));
    mgByItem.set(id, list);
  }

  return items.map((i) => ({
    id: String(i.id),
    categoryId: String(i.category_id),
    departmentId: String(i.department_id),
    nameEl: String(i.name_el),
    nameEn: String(i.name_en),
    descriptionEl: String(i.description_el ?? ''),
    descriptionEn: String(i.description_en ?? ''),
    prepNotesEl: String(i.prep_notes_el ?? ''),
    prepNotesEn: String(i.prep_notes_en ?? ''),
    prepTimeMinutes: Number(i.prep_time_minutes) || 3,
    basePrice: Number(i.base_price) || 0,
    vatCategory: (i.vat_category as VatCategory) ?? 'coffee_beverage',
    accentColor: String(i.accent_color ?? '#b45309'),
    active: Boolean(i.active),
    sortOrder: Number(i.sort_order) || 0,
    externalPlu: String(i.external_plu ?? ''),
    recipe: recByItem.get(String(i.id)) ?? [],
    modifierGroupIds: mgByItem.get(String(i.id)) ?? [],
  }));
}

export function updateMenuItemExternalPlu(menuItemId: string, externalPlu: string): MenuItem {
  const db = getDb();
  db.prepare('UPDATE menu_items SET external_plu = ? WHERE id = ?').run(externalPlu.trim(), menuItemId);
  const found = listMenuItems().find((m) => m.id === menuItemId);
  if (!found) throw new Error('Menu item not found');
  return found;
}

export function saveMenuItem(input: {
  id?: string;
  categoryId: string;
  departmentId: string;
  nameEl: string;
  nameEn: string;
  descriptionEl?: string;
  descriptionEn?: string;
  prepNotesEl?: string;
  prepNotesEn?: string;
  prepTimeMinutes?: number;
  basePrice: number;
  vatCategory: VatCategory;
  accentColor?: string;
  active?: boolean;
  sortOrder?: number;
  recipe: RecipeIngredient[];
  modifierGroupIds: string[];
}): MenuItem {
  const db = getDb();
  const id = input.id || `item-${crypto.randomUUID().slice(0, 8)}`;

  runInTransaction(() => {
    const exists = db.prepare('SELECT id FROM menu_items WHERE id = ?').get(id);
    if (exists) {
      db.prepare(`
        UPDATE menu_items SET
          category_id = ?, department_id = ?, name_el = ?, name_en = ?,
          description_el = ?, description_en = ?, prep_notes_el = ?, prep_notes_en = ?, prep_time_minutes = ?,
          base_price = ?, vat_category = ?, accent_color = ?, active = ?, sort_order = ?
        WHERE id = ?
      `).run(
        input.categoryId,
        input.departmentId,
        input.nameEl.trim(),
        (input.nameEn || input.nameEl).trim(),
        input.descriptionEl ?? '',
        input.descriptionEn ?? '',
        input.prepNotesEl ?? '',
        input.prepNotesEn ?? '',
        Math.max(1, Number(input.prepTimeMinutes) || 3),
        Number(input.basePrice) || 0,
        input.vatCategory,
        input.accentColor ?? '#b45309',
        input.active === false ? 0 : 1,
        input.sortOrder ?? 10,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO menu_items
          (id, category_id, department_id, name_el, name_en, description_el, description_en, prep_notes_el, prep_notes_en, prep_time_minutes, base_price, vat_category, accent_color, active, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        input.categoryId,
        input.departmentId,
        input.nameEl.trim(),
        (input.nameEn || input.nameEl).trim(),
        input.descriptionEl ?? '',
        input.descriptionEn ?? '',
        input.prepNotesEl ?? '',
        input.prepNotesEn ?? '',
        Math.max(1, Number(input.prepTimeMinutes) || 3),
        Number(input.basePrice) || 0,
        input.vatCategory,
        input.accentColor ?? '#b45309',
        input.active === false ? 0 : 1,
        input.sortOrder ?? 10
      );
    }

    db.prepare('DELETE FROM menu_item_recipes WHERE menu_item_id = ?').run(id);
    const insRec = db.prepare(
      'INSERT INTO menu_item_recipes (menu_item_id, ingredient_id, quantity, scales_with_size, takeaway_only) VALUES (?, ?, ?, ?, ?)'
    );
    for (const r of input.recipe ?? []) {
      if (!r.ingredientId || r.quantity <= 0) continue;
      insRec.run(id, r.ingredientId, r.quantity, r.scalesWithSize ? 1 : 0, r.takeawayOnly ? 1 : 0);
    }

    db.prepare('DELETE FROM menu_item_modifier_groups WHERE menu_item_id = ?').run(id);
    const insLink = db.prepare(
      'INSERT INTO menu_item_modifier_groups (menu_item_id, modifier_group_id, sort_order) VALUES (?, ?, ?)'
    );
    (input.modifierGroupIds ?? []).forEach((gid, idx) => {
      insLink.run(id, gid, idx + 1);
    });
  });

  return listMenuItems().find((m) => m.id === id)!;
}

export function deleteMenuItem(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
}

export function saveModifierGroup(input: {
  id?: string;
  nameEl: string;
  nameEn: string;
  selectionType: ModifierSelectionType;
  role: ModifierGroupRole;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder?: number;
  options: {
    id?: string;
    nameEl: string;
    nameEn: string;
    priceDelta: number;
    sizeMultiplier?: number | null;
    multiplierValue?: number | null;
    isDefault?: boolean;
    maxQty?: number;
    ingredients: ModifierOptionIngredient[];
  }[];
}): ModifierGroup {
  const db = getDb();
  const id = input.id || `mg-${crypto.randomUUID().slice(0, 8)}`;

  runInTransaction(() => {
    const exists = db.prepare('SELECT id FROM modifier_groups WHERE id = ?').get(id);
    if (exists) {
      db.prepare(`
        UPDATE modifier_groups SET
          name_el = ?, name_en = ?, selection_type = ?, role = ?,
          required = ?, min_select = ?, max_select = ?, sort_order = ?
        WHERE id = ?
      `).run(
        input.nameEl.trim(),
        (input.nameEn || input.nameEl).trim(),
        input.selectionType,
        input.role ?? 'standard',
        input.required ? 1 : 0,
        input.minSelect ?? 0,
        input.maxSelect ?? 1,
        input.sortOrder ?? 10,
        id
      );
      db.prepare('DELETE FROM modifier_options WHERE group_id = ?').run(id);
    } else {
      db.prepare(`
        INSERT INTO modifier_groups
          (id, name_el, name_en, selection_type, role, required, min_select, max_select, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        input.nameEl.trim(),
        (input.nameEn || input.nameEl).trim(),
        input.selectionType,
        input.role ?? 'standard',
        input.required ? 1 : 0,
        input.minSelect ?? 0,
        input.maxSelect ?? 1,
        input.sortOrder ?? 10
      );
    }

    const insOpt = db.prepare(`
      INSERT INTO modifier_options
        (id, group_id, name_el, name_en, price_delta, size_multiplier, multiplier_value, is_default, max_qty, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insOptIng = db.prepare(`
      INSERT INTO modifier_option_ingredients
        (option_id, ingredient_id, quantity, scales_with_size, replaces_ingredient_id)
      VALUES (?, ?, ?, ?, ?)
    `);

    input.options.forEach((opt, idx) => {
      const optId = opt.id || `opt-${crypto.randomUUID().slice(0, 8)}`;
      insOpt.run(
        optId,
        id,
        opt.nameEl.trim(),
        (opt.nameEn || opt.nameEl).trim(),
        Number(opt.priceDelta) || 0,
        opt.sizeMultiplier ?? null,
        opt.multiplierValue ?? null,
        opt.isDefault ? 1 : 0,
        opt.maxQty ?? 1,
        idx + 1
      );
      for (const oi of opt.ingredients ?? []) {
        if (!oi.ingredientId) continue;
        insOptIng.run(
          optId,
          oi.ingredientId,
          Number(oi.quantity) || 0,
          oi.scalesWithSize ? 1 : 0,
          oi.replacesIngredientId ?? null
        );
      }
    });
  });

  return listModifierGroups().find((g) => g.id === id)!;
}

export function deleteModifierGroup(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM modifier_groups WHERE id = ?').run(id);
}
