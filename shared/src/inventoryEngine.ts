import { roundCurrency } from './greekTax.js';
import type {
  CartItemDraft,
  Ingredient,
  IngredientUsage,
  MenuItem,
  ModifierGroup,
  ModifierOption,
  OrderType,
  SelectedModifierInput,
} from './types.js';

export interface StockMap {
  [ingredientId: string]: number;
}

export interface ComputedItemBreakdown {
  unitPrice: number;
  unitCost: number;
  totalPrice: number;
  totalCost: number;
  sizeMultiplier: number;
  sweetnessMultiplier: number;
  ingredientsPerUnit: IngredientUsage[];
  totalIngredients: IngredientUsage[];
  missingIngredients: {
    ingredientId: string;
    nameEl: string;
    nameEn: string;
    unit: string;
    required: number;
    available: number;
  }[];
  canFulfill: boolean;
  maxMakeableQty: number;
}

export interface ProductAvailabilitySummary {
  menuItemId: string;
  available: boolean;
  maxMakeableQty: number;
  lowStockWarning: boolean;
  blockingIngredients: {
    ingredientId: string;
    nameEl: string;
    nameEn: string;
  }[];
}

export interface OptionAvailabilityResult {
  optionId: string;
  available: boolean;
  maxSelectableQty: number;
  missingIngredient: {
    ingredientId: string;
    nameEl: string;
    nameEn: string;
    unit: string;
    required: number;
    available: number;
  } | null;
}

export function buildStockMap(ingredients: Ingredient[]): StockMap {
  const map: StockMap = {};
  for (const ing of ingredients) {
    map[ing.id] = Math.max(0, Number(ing.currentStock) || 0);
  }
  return map;
}

export function buildIngredientLookup(ingredients: Ingredient[]): Map<string, Ingredient> {
  const map = new Map<string, Ingredient>();
  for (const ing of ingredients) {
    map.set(ing.id, ing);
  }
  return map;
}

export function buildModifierGroupLookup(groups: ModifierGroup[]): Map<string, ModifierGroup> {
  const map = new Map<string, ModifierGroup>();
  for (const g of groups) {
    map.set(g.id, g);
  }
  return map;
}

/**
 * Returns the default selections for a menu item given its attached modifier groups.
 */
export function getDefaultSelections(
  menuItem: MenuItem,
  groupLookup: Map<string, ModifierGroup>
): SelectedModifierInput[] {
  const selections: SelectedModifierInput[] = [];
  for (const gid of menuItem.modifierGroupIds) {
    const group = groupLookup.get(gid);
    if (!group) continue;

    if (group.selectionType === 'single') {
      const def = group.options.find((o) => o.isDefault) ?? (group.required ? group.options[0] : undefined);
      if (def) {
        selections.push({ groupId: group.id, optionId: def.id, qty: 1 });
      }
    } else if (group.selectionType === 'multiple') {
      for (const opt of group.options) {
        if (opt.isDefault) {
          selections.push({ groupId: group.id, optionId: opt.id, qty: 1 });
        }
      }
    }
  }
  return selections;
}

/**
 * Core deterministic recipe + modifier calculator.
 * Handles:
 *  - Base recipe ingredients (with size scaling & takeaway-only packaging)
 *  - Size modifier scaling (sizeMultiplier)
 *  - Bean/ingredient replacement (e.g., Decaf replacing regular Espresso Beans)
 *  - Sweetness Level × Sugar Type interaction (e.g., Μέτριος (2) × Καστανή Ζάχαρη (5g) = 10g)
 *  - Stepper quantities (e.g., 2x Extra Espresso Shot, 3x Vanilla Syrup Pumps)
 *  - Exact unit cost (COGS) and availability checks against live stock map
 */
export function computeItemRequirements(
  menuItem: MenuItem,
  selections: SelectedModifierInput[],
  quantity: number,
  orderType: OrderType,
  groupLookup: Map<string, ModifierGroup>,
  ingredientLookup: Map<string, Ingredient>,
  availableStock: StockMap
): ComputedItemBreakdown {
  const safeQty = Math.max(1, Math.floor(quantity || 1));

  // Resolve selected options with their groups
  const resolved: { group: ModifierGroup; option: ModifierOption; qty: number }[] = [];
  let sizeMultiplier = 1;
  let sweetnessMultiplier = 1;
  let hasSweetnessGroup = false;

  for (const sel of selections) {
    if (!sel.qty || sel.qty <= 0) continue;
    const group = groupLookup.get(sel.groupId);
    if (!group) continue;
    const option = group.options.find((o) => o.id === sel.optionId);
    if (!option) continue;

    resolved.push({ group, option, qty: sel.qty });

    if (group.role === 'size' && option.sizeMultiplier != null && option.sizeMultiplier > 0) {
      sizeMultiplier = option.sizeMultiplier;
    }
    if (group.role === 'sweetness_level' && option.multiplierValue != null) {
      hasSweetnessGroup = true;
      sweetnessMultiplier = option.multiplierValue;
    }
  }

  // Check for ingredient replacements (e.g., Decaf replacing Espresso Beans)
  const replacements = new Map<string, string>();
  for (const r of resolved) {
    for (const ing of r.option.ingredients) {
      if (ing.replacesIngredientId) {
        replacements.set(ing.replacesIngredientId, ing.ingredientId);
      }
    }
  }

  // Accumulate per-unit ingredient requirements
  const usageMap = new Map<string, number>();
  const addUsage = (ingredientId: string, qty: number) => {
    if (qty <= 0) return;
    usageMap.set(ingredientId, roundQuantity((usageMap.get(ingredientId) ?? 0) + qty));
  };

  // 1. Base recipe ingredients
  for (const rec of menuItem.recipe) {
    if (rec.takeawayOnly && orderType !== 'takeaway') continue;
    const targetId = replacements.get(rec.ingredientId) ?? rec.ingredientId;
    const scaled = rec.scalesWithSize ? rec.quantity * sizeMultiplier : rec.quantity;
    addUsage(targetId, scaled);
  }

  // 2. Modifier option ingredients & price deltas
  let unitPrice = menuItem.basePrice;
  for (const { group, option, qty } of resolved) {
    unitPrice += option.priceDelta * qty;

    for (const optIng of option.ingredients) {
      // If this option solely replaces a base ingredient and has quantity 0, base recipe already swapped it
      if (optIng.replacesIngredientId && optIng.quantity === 0) {
        continue;
      }
      // If it replaces a base ingredient AND also specifies a non-zero quantity, avoid double counting
      if (optIng.replacesIngredientId) {
        const existsInBase = menuItem.recipe.some((r) => r.ingredientId === optIng.replacesIngredientId);
        if (existsInBase) {
          continue;
        }
      }

      let amount = optIng.quantity * qty;
      if (group.role === 'sugar_type' && hasSweetnessGroup) {
        amount = optIng.quantity * sweetnessMultiplier * qty;
      }
      if (optIng.scalesWithSize) {
        amount *= sizeMultiplier;
      }
      addUsage(optIng.ingredientId, amount);
    }
  }

  unitPrice = roundCurrency(Math.max(0, unitPrice));

  const ingredientsPerUnit: IngredientUsage[] = [];
  const totalIngredients: IngredientUsage[] = [];
  let unitCost = 0;

  for (const [ingredientId, perUnitQty] of usageMap.entries()) {
    const cleanPerUnit = roundQuantity(perUnitQty);
    const totalQty = roundQuantity(cleanPerUnit * safeQty);
    ingredientsPerUnit.push({ ingredientId, quantity: cleanPerUnit });
    totalIngredients.push({ ingredientId, quantity: totalQty });

    const meta = ingredientLookup.get(ingredientId);
    if (meta) {
      unitCost += cleanPerUnit * meta.costPerUnit;
    }
  }

  unitCost = roundCurrency(unitCost);

  // Calculate max makeable quantity and missing ingredients
  let maxMakeableQty = 999;
  const missingIngredients: ComputedItemBreakdown['missingIngredients'] = [];

  for (const req of ingredientsPerUnit) {
    const avail = Math.max(0, availableStock[req.ingredientId] ?? 0);
    if (req.quantity > 0) {
      const possible = Math.floor((avail + 1e-9) / req.quantity);
      if (possible < maxMakeableQty) {
        maxMakeableQty = possible;
      }
    }
    const neededForQty = roundQuantity(req.quantity * safeQty);
    if (avail + 1e-9 < neededForQty) {
      const meta = ingredientLookup.get(req.ingredientId);
      missingIngredients.push({
        ingredientId: req.ingredientId,
        nameEl: meta?.nameEl ?? req.ingredientId,
        nameEn: meta?.nameEn ?? req.ingredientId,
        unit: meta?.unit ?? '',
        required: neededForQty,
        available: roundQuantity(avail),
      });
    }
  }

  if (ingredientsPerUnit.length === 0) {
    maxMakeableQty = 999;
  }

  return {
    unitPrice,
    unitCost,
    totalPrice: roundCurrency(unitPrice * safeQty),
    totalCost: roundCurrency(unitCost * safeQty),
    sizeMultiplier,
    sweetnessMultiplier,
    ingredientsPerUnit,
    totalIngredients,
    missingIngredients,
    canFulfill: missingIngredients.length === 0,
    maxMakeableQty,
  };
}

/**
 * Computes remaining stock after subtracting ingredients already committed in the active draft cart.
 */
export function computeRemainingStockAfterCart(
  baseStock: StockMap,
  cart: CartItemDraft[],
  orderType: OrderType,
  menuLookup: Map<string, MenuItem>,
  groupLookup: Map<string, ModifierGroup>,
  ingredientLookup: Map<string, Ingredient>,
  excludeDraftId?: string
): StockMap {
  const remaining: StockMap = { ...baseStock };

  for (const item of cart) {
    if (excludeDraftId && item.draftId === excludeDraftId) continue;
    const menuItem = menuLookup.get(item.menuItemId);
    if (!menuItem) continue;
    const breakdown = computeItemRequirements(
      menuItem,
      item.selections,
      item.quantity,
      orderType,
      groupLookup,
      ingredientLookup,
      remaining
    );
    for (const usage of breakdown.totalIngredients) {
      remaining[usage.ingredientId] = Math.max(
        0,
        roundQuantity((remaining[usage.ingredientId] ?? 0) - usage.quantity)
      );
    }
  }

  return remaining;
}

/**
 * Evaluates whether a product on the menu grid can be made with at least one valid configuration
 * given current available stock (already accounting for cart reservations).
 */
export function evaluateProductAvailability(
  menuItem: MenuItem,
  orderType: OrderType,
  groupLookup: Map<string, ModifierGroup>,
  ingredientLookup: Map<string, Ingredient>,
  availableStock: StockMap
): ProductAvailabilitySummary {
  if (!menuItem.active) {
    return {
      menuItemId: menuItem.id,
      available: false,
      maxMakeableQty: 0,
      lowStockWarning: false,
      blockingIngredients: [],
    };
  }

  // First try default selections
  const defaultSelections = getDefaultSelections(menuItem, groupLookup);
  let best = computeItemRequirements(
    menuItem,
    defaultSelections,
    1,
    orderType,
    groupLookup,
    ingredientLookup,
    availableStock
  );

  // If default fails, check if an alternative required option makes it available
  // (e.g., Whole Milk is out, but Oat Milk is in stock; or Regular Beans out, Decaf available; or Medium out, Small available)
  if (!best.canFulfill) {
    const smartSelections = findBestAvailableSelections(
      menuItem,
      orderType,
      groupLookup,
      ingredientLookup,
      availableStock
    );
    if (smartSelections) {
      best = computeItemRequirements(
        menuItem,
        smartSelections,
        1,
        orderType,
        groupLookup,
        ingredientLookup,
        availableStock
      );
    }
  }

  return {
    menuItemId: menuItem.id,
    available: best.canFulfill && best.maxMakeableQty >= 1,
    maxMakeableQty: best.maxMakeableQty,
    lowStockWarning: best.canFulfill && best.maxMakeableQty > 0 && best.maxMakeableQty <= 3,
    blockingIngredients: best.missingIngredients.map((m) => ({
      ingredientId: m.ingredientId,
      nameEl: m.nameEl,
      nameEn: m.nameEn,
    })),
  };
}

/**
 * Finds a valid, stock-available set of selections for a menu item by picking the first
 * satisfiable option for each required single-select group (preferring default, then lowest-usage/available).
 */
export function findBestAvailableSelections(
  menuItem: MenuItem,
  orderType: OrderType,
  groupLookup: Map<string, ModifierGroup>,
  ingredientLookup: Map<string, Ingredient>,
  availableStock: StockMap
): SelectedModifierInput[] | null {
  const selections = getDefaultSelections(menuItem, groupLookup);

  // Iteratively try swapping any single-select group whose default causes a shortage
  for (const gid of menuItem.modifierGroupIds) {
    const group = groupLookup.get(gid);
    if (!group || group.selectionType !== 'single') continue;

    // Sort options: default first, then smallest sizeMultiplier or fewest missing ingredients
    const candidates = [...group.options].sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      return (a.sizeMultiplier ?? 1) - (b.sizeMultiplier ?? 1);
    });

    const currentIdx = selections.findIndex((s) => s.groupId === gid);
    let bestOpt: ModifierOption | null = null;
    let fewestMissing = Number.POSITIVE_INFINITY;

    for (const opt of candidates) {
      const trial = selections.filter((s) => s.groupId !== gid);
      trial.push({ groupId: gid, optionId: opt.id, qty: 1 });
      const res = computeItemRequirements(
        menuItem,
        trial,
        1,
        orderType,
        groupLookup,
        ingredientLookup,
        availableStock
      );
      if (res.canFulfill) {
        bestOpt = opt;
        fewestMissing = 0;
        break;
      }
      if (res.missingIngredients.length < fewestMissing) {
        fewestMissing = res.missingIngredients.length;
        bestOpt = opt;
      }
    }

    if (bestOpt) {
      if (currentIdx >= 0) {
        selections[currentIdx] = { groupId: gid, optionId: bestOpt.id, qty: 1 };
      } else {
        selections.push({ groupId: gid, optionId: bestOpt.id, qty: 1 });
      }
    }
  }

  const finalCheck = computeItemRequirements(
    menuItem,
    selections,
    1,
    orderType,
    groupLookup,
    ingredientLookup,
    availableStock
  );
  return finalCheck.canFulfill ? selections : null;
}

/**
 * Evaluates whether each option inside a ModifierGroup can be selected given the current
 * selections on the item, item quantity, and remaining stock.
 */
export function evaluateOptionAvailability(
  menuItem: MenuItem,
  group: ModifierGroup,
  option: ModifierOption,
  currentSelections: SelectedModifierInput[],
  itemQuantity: number,
  orderType: OrderType,
  groupLookup: Map<string, ModifierGroup>,
  ingredientLookup: Map<string, Ingredient>,
  availableStock: StockMap
): OptionAvailabilityResult {
  const safeItemQty = Math.max(1, itemQuantity);

  if (group.selectionType === 'single') {
    const trial = currentSelections.filter((s) => s.groupId !== group.id);
    trial.push({ groupId: group.id, optionId: option.id, qty: 1 });
    const res = computeItemRequirements(
      menuItem,
      trial,
      safeItemQty,
      orderType,
      groupLookup,
      ingredientLookup,
      availableStock
    );
    return {
      optionId: option.id,
      available: res.canFulfill,
      maxSelectableQty: res.canFulfill ? 1 : 0,
      missingIngredient: res.missingIngredients[0] ?? null,
    };
  }

  if (group.selectionType === 'multiple') {
    const existing = currentSelections.find((s) => s.groupId === group.id && s.optionId === option.id);
    const trial = existing
      ? currentSelections
      : [...currentSelections, { groupId: group.id, optionId: option.id, qty: 1 }];
    const res = computeItemRequirements(
      menuItem,
      trial,
      safeItemQty,
      orderType,
      groupLookup,
      ingredientLookup,
      availableStock
    );
    return {
      optionId: option.id,
      available: res.canFulfill,
      maxSelectableQty: res.canFulfill ? 1 : 0,
      missingIngredient: res.missingIngredients[0] ?? null,
    };
  }

  // Stepper: test up to option.maxQty to see the max selectable count
  const withoutThis = currentSelections.filter(
    (s) => !(s.groupId === group.id && s.optionId === option.id)
  );
  let maxSelectableQty = 0;
  let firstMissing: OptionAvailabilityResult['missingIngredient'] = null;

  for (let q = 1; q <= Math.max(1, option.maxQty); q++) {
    const trial = [...withoutThis, { groupId: group.id, optionId: option.id, qty: q }];
    const res = computeItemRequirements(
      menuItem,
      trial,
      safeItemQty,
      orderType,
      groupLookup,
      ingredientLookup,
      availableStock
    );
    if (res.canFulfill) {
      maxSelectableQty = q;
    } else {
      if (!firstMissing) firstMissing = res.missingIngredients[0] ?? null;
      break;
    }
  }

  return {
    optionId: option.id,
    available: maxSelectableQty >= 1,
    maxSelectableQty,
    missingIngredient: maxSelectableQty === 0 ? firstMissing : null,
  };
}

export function roundQuantity(qty: number): number {
  return Math.round((qty + Number.EPSILON) * 1000) / 1000;
}
