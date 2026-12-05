import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIngredientLookup,
  buildModifierGroupLookup,
  buildStockMap,
  computeItemRequirements,
  computeRemainingStockAfterCart,
  evaluateOptionAvailability,
  evaluateProductAvailability,
} from './inventoryEngine.js';
import { getGreekVatRate, splitGrossAmount } from './greekTax.js';
import type { Ingredient, MenuItem, ModifierGroup } from './types.js';

const ingredients: Ingredient[] = [
  {
    id: 'beans',
    sku: 'COF-01',
    nameEl: 'Κόκκοι Espresso',
    nameEn: 'Espresso Beans',
    category: 'coffee',
    unit: 'g',
    currentStock: 50,
    minThreshold: 20,
    parLevel: 500,
    costPerUnit: 0.03,
    vendorId: null,
    supplier: 'Roasters GR',
    updatedAt: '',
  },
  {
    id: 'decaf',
    sku: 'COF-02',
    nameEl: 'Κόκκοι Decaf',
    nameEn: 'Decaf Beans',
    category: 'coffee',
    unit: 'g',
    currentStock: 100,
    minThreshold: 20,
    parLevel: 200,
    costPerUnit: 0.035,
    vendorId: null,
    supplier: 'Roasters GR',
    updatedAt: '',
  },
  {
    id: 'oat',
    sku: 'DRY-02',
    nameEl: 'Γάλα Βρώμης',
    nameEn: 'Oat Milk',
    category: 'dairy',
    unit: 'ml',
    currentStock: 250,
    minThreshold: 200,
    parLevel: 2000,
    costPerUnit: 0.003,
    vendorId: null,
    supplier: 'Barista Milk',
    updatedAt: '',
  },
  {
    id: 'whole',
    sku: 'DRY-01',
    nameEl: 'Πλήρες Γάλα',
    nameEn: 'Whole Milk',
    category: 'dairy',
    unit: 'ml',
    currentStock: 1000,
    minThreshold: 200,
    parLevel: 2000,
    costPerUnit: 0.0018,
    vendorId: null,
    supplier: 'Olympos',
    updatedAt: '',
  },
  {
    id: 'brown-sugar',
    sku: 'SWT-02',
    nameEl: 'Καστανή Ζάχαρη',
    nameEn: 'Brown Sugar',
    category: 'sweeteners',
    unit: 'g',
    currentStock: 15,
    minThreshold: 50,
    parLevel: 500,
    costPerUnit: 0.004,
    vendorId: null,
    supplier: 'Greek Sugar',
    updatedAt: '',
  },
  {
    id: 'cup',
    sku: 'PKG-01',
    nameEl: 'Ποτήρι Takeaway',
    nameEn: 'Takeaway Cup',
    category: 'packaging',
    unit: 'pcs',
    currentStock: 10,
    minThreshold: 5,
    parLevel: 100,
    costPerUnit: 0.12,
    vendorId: null,
    supplier: 'PackGR',
    updatedAt: '',
  },
];

const groups: ModifierGroup[] = [
  {
    id: 'grp-size',
    nameEl: 'Μέγεθος',
    nameEn: 'Size',
    selectionType: 'single',
    role: 'size',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 1,
    options: [
      { id: 'sz-m', groupId: 'grp-size', nameEl: 'Κανονικό', nameEn: 'Regular', priceDelta: 0, sizeMultiplier: 1, multiplierValue: null, isDefault: true, maxQty: 1, sortOrder: 1, ingredients: [] },
      { id: 'sz-l', groupId: 'grp-size', nameEl: 'Μεγάλο', nameEn: 'Large', priceDelta: 0.6, sizeMultiplier: 1.5, multiplierValue: null, isDefault: false, maxQty: 1, sortOrder: 2, ingredients: [] },
    ],
  },
  {
    id: 'grp-milk',
    nameEl: 'Γάλα',
    nameEn: 'Milk',
    selectionType: 'single',
    role: 'milk',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 2,
    options: [
      { id: 'mlk-whole', groupId: 'grp-milk', nameEl: 'Πλήρες', nameEn: 'Whole', priceDelta: 0, sizeMultiplier: null, multiplierValue: null, isDefault: true, maxQty: 1, sortOrder: 1, ingredients: [{ ingredientId: 'whole', quantity: 200, scalesWithSize: true }] },
      { id: 'mlk-oat', groupId: 'grp-milk', nameEl: 'Βρώμης', nameEn: 'Oat', priceDelta: 0.7, sizeMultiplier: null, multiplierValue: null, isDefault: false, maxQty: 1, sortOrder: 2, ingredients: [{ ingredientId: 'oat', quantity: 200, scalesWithSize: true }] },
    ],
  },
  {
    id: 'grp-sweet',
    nameEl: 'Γλυκύτητα',
    nameEn: 'Sweetness',
    selectionType: 'single',
    role: 'sweetness_level',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 3,
    options: [
      { id: 'sw-0', groupId: 'grp-sweet', nameEl: 'Σκέτος', nameEn: 'No Sugar', priceDelta: 0, sizeMultiplier: null, multiplierValue: 0, isDefault: true, maxQty: 1, sortOrder: 1, ingredients: [] },
      { id: 'sw-2', groupId: 'grp-sweet', nameEl: 'Μέτριος', nameEn: 'Medium', priceDelta: 0, sizeMultiplier: null, multiplierValue: 2, isDefault: false, maxQty: 1, sortOrder: 2, ingredients: [] },
      { id: 'sw-4', groupId: 'grp-sweet', nameEl: 'Γλυκός', nameEn: 'Sweet', priceDelta: 0, sizeMultiplier: null, multiplierValue: 4, isDefault: false, maxQty: 1, sortOrder: 3, ingredients: [] },
    ],
  },
  {
    id: 'grp-sugar',
    nameEl: 'Είδος Ζάχαρης',
    nameEn: 'Sugar Type',
    selectionType: 'single',
    role: 'sugar_type',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 4,
    options: [
      { id: 'sg-brown', groupId: 'grp-sugar', nameEl: 'Καστανή', nameEn: 'Brown', priceDelta: 0, sizeMultiplier: null, multiplierValue: null, isDefault: true, maxQty: 1, sortOrder: 1, ingredients: [{ ingredientId: 'brown-sugar', quantity: 5, scalesWithSize: false }] },
    ],
  },
  {
    id: 'grp-bean',
    nameEl: 'Καφές',
    nameEn: 'Bean',
    selectionType: 'single',
    role: 'bean',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    sortOrder: 5,
    options: [
      { id: 'bn-reg', groupId: 'grp-bean', nameEl: 'Κλασικός', nameEn: 'House Blend', priceDelta: 0, sizeMultiplier: null, multiplierValue: null, isDefault: true, maxQty: 1, sortOrder: 1, ingredients: [] },
      { id: 'bn-decaf', groupId: 'grp-bean', nameEl: 'Decaf', nameEn: 'Decaf', priceDelta: 0.2, sizeMultiplier: null, multiplierValue: null, isDefault: false, maxQty: 1, sortOrder: 2, ingredients: [{ ingredientId: 'decaf', quantity: 0, scalesWithSize: true, replacesIngredientId: 'beans' }] },
    ],
  },
];

const latte: MenuItem = {
  id: 'latte',
  categoryId: 'cat-coffee',
  departmentId: 'dept-barista',
  nameEl: 'Freddo Cappuccino',
  nameEn: 'Freddo Cappuccino',
  descriptionEl: '',
  descriptionEn: '',
  prepNotesEl: '',
  prepNotesEn: '',
  prepTimeMinutes: 3,
  basePrice: 3.8,
  vatCategory: 'coffee_beverage',
  accentColor: '#b45309',
  active: true,
  sortOrder: 1,
  recipe: [
    { ingredientId: 'beans', quantity: 18, scalesWithSize: true },
    { ingredientId: 'cup', quantity: 1, scalesWithSize: false, takeawayOnly: true },
  ],
  modifierGroupIds: ['grp-size', 'grp-milk', 'grp-sweet', 'grp-sugar', 'grp-bean'],
};

const ingLookup = buildIngredientLookup(ingredients);
const grpLookup = buildModifierGroupLookup(groups);
const menuLookup = new Map([[latte.id, latte]]);

test('size multiplier scales milk and disables Large Oat when only 250ml Oat Milk remains', () => {
  const stock = buildStockMap(ingredients);
  // Regular Oat needs 200ml <= 250ml -> available
  const regularOat = computeItemRequirements(
    latte,
    [
      { groupId: 'grp-size', optionId: 'sz-m', qty: 1 },
      { groupId: 'grp-milk', optionId: 'mlk-oat', qty: 1 },
      { groupId: 'grp-sweet', optionId: 'sw-0', qty: 1 },
      { groupId: 'grp-sugar', optionId: 'sg-brown', qty: 1 },
    ],
    1,
    'dine_in',
    grpLookup,
    ingLookup,
    stock
  );
  assert.equal(regularOat.canFulfill, true);
  assert.equal(regularOat.unitPrice, 4.5);

  // Large Oat needs 200 * 1.5 = 300ml > 250ml -> disabled!
  const largeOatOption = evaluateOptionAvailability(
    latte,
    groups[1],
    groups[1].options[1],
    [{ groupId: 'grp-size', optionId: 'sz-l', qty: 1 }],
    1,
    'dine_in',
    grpLookup,
    ingLookup,
    stock
  );
  assert.equal(largeOatOption.available, false);
  assert.equal(largeOatOption.missingIngredient?.ingredientId, 'oat');
});

test('sweetness level multiplies sugar type grams and respects stock', () => {
  const stock = buildStockMap(ingredients); // brown-sugar has 15g
  // Medium (2 * 5g = 10g) -> available
  const med = computeItemRequirements(
    latte,
    [
      { groupId: 'grp-sweet', optionId: 'sw-2', qty: 1 },
      { groupId: 'grp-sugar', optionId: 'sg-brown', qty: 1 },
    ],
    1,
    'dine_in',
    grpLookup,
    ingLookup,
    stock
  );
  assert.equal(med.canFulfill, true);
  const sugarUsage = med.ingredientsPerUnit.find((u) => u.ingredientId === 'brown-sugar');
  assert.equal(sugarUsage?.quantity, 10);

  // Sweet (4 * 5g = 20g > 15g) -> cannot fulfill!
  const sweet = computeItemRequirements(
    latte,
    [
      { groupId: 'grp-sweet', optionId: 'sw-4', qty: 1 },
      { groupId: 'grp-sugar', optionId: 'sg-brown', qty: 1 },
    ],
    1,
    'dine_in',
    grpLookup,
    ingLookup,
    stock
  );
  assert.equal(sweet.canFulfill, false);
});

test('decaf replaces espresso beans so product stays available when regular beans are depleted', () => {
  const stock = { ...buildStockMap(ingredients), beans: 0 };
  const avail = evaluateProductAvailability(latte, 'dine_in', grpLookup, ingLookup, stock);
  assert.equal(avail.available, true);
});

test('cart reservation reduces remaining stock for subsequent items and takeaway deducts cup', () => {
  const stock = buildStockMap(ingredients); // 50g beans
  const remaining = computeRemainingStockAfterCart(
    stock,
    [
      {
        draftId: 'd1',
        menuItemId: 'latte',
        quantity: 2,
        selections: [{ groupId: 'grp-size', optionId: 'sz-m', qty: 1 }],
        notes: '',
      },
    ],
    'takeaway',
    menuLookup,
    grpLookup,
    ingLookup
  );
  assert.equal(remaining.beans, 14); // 50 - 36
  assert.equal(remaining.cup, 8); // 10 - 2
});

test('Greek VAT calculates 24% dine-in coffee and 13% takeaway coffee & food', () => {
  assert.equal(getGreekVatRate('coffee_beverage', 'dine_in'), 0.24);
  assert.equal(getGreekVatRate('coffee_beverage', 'takeaway'), 0.13);
  assert.equal(getGreekVatRate('food_bakery', 'dine_in'), 0.13);
  const split = splitGrossAmount(4.96, 0.24);
  assert.equal(split.netAmount, 4.0);
  assert.equal(split.vatAmount, 0.96);
});
