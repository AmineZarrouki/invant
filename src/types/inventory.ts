export type EquipmentCategory =
  | 'gants'
  | 'bandes'
  | 'protege_tibias'
  | 'protege_dents'
  | 'coquilles'
  | 'protections'
  | 'textile'
  | 'tenue_competition'
  | 'pantalon_combat'
  | 'textile_competition'
  | 'short_combat'
  | 'tenue_entrainement'
  | 'autres'
  | (string & {});


export interface ColorStock {
  color: string;
  quantity: number;
}

export interface SizeVariant {
  size?: string; // Taille (e.g. "12 oz", "3,5m", "M", "L", etc. - Optional if no size)
  colors: ColorStock[]; // Quantities for each color of this size
}

export interface Equipment {
  id: string;
  name: string;
  category: EquipmentCategory;
  brand: string;
  model?: string;
  sizes: SizeVariant[]; // For each taille (if there is one), quantity for each color
  stock?: number; // Dynamically computed total units in stock (for UI/display, NOT saved in JSON)
  minStockAlert: number;
  costPrice: number; // Prix d'achat
  sellingPrice: number; // Prix de vente
  barcode?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaleLineItem {
  equipmentId: string;
  equipmentName: string;
  category: EquipmentCategory;
  brand: string;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  costPrice: number;
  profit: number;
}

export interface Sale {
  id: string;
  equipmentId: string;
  equipmentName: string;
  category: EquipmentCategory;
  brand: string;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  costPrice: number;
  profit: number;
  buyerName?: string;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
  date: string; // ISO string
  notes?: string;
  items?: SaleLineItem[];
}

export interface InventoryExpense {
  id: string;
  equipmentId: string;
  equipmentName: string;
  category: EquipmentCategory;
  brand: string;
  size?: string;
  color?: string;
  quantity: number;
  unitCost: number; // Prix d'achat unitaire (NOT sellingPrice)
  totalCost: number; // quantity * unitCost
  expenseType: 'new_item' | 'restock' | 'manual' | (string & {});
  date: string;
  notes?: string;
}

export interface AddExpensePayload {
  equipmentId?: string;
  equipmentName: string;
  category?: string;
  brand?: string;
  size?: string;
  color?: string;
  quantity: number;
  unitCost: number;
  expenseType?: string;
  date?: string;
  notes?: string;
}

export interface CashConfig {
  initialCashBalance: number;
  baselineNetFlow: number;
  calibratedAt?: string;
}

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'restore'
  | 'stock_adjust'
  | 'sale'
  | 'batch_sale'
  | 'pack_sale'
  | 'refund'
  | 'expense_add'
  | 'expense_import'
  | 'expense_delete'
  | 'monthly_adjust'
  | 'cash_calibrate'
  | 'backup_import'
  | 'db_reset';

export type AuditEntityType =
  | 'equipment'
  | 'sale'
  | 'pack'
  | 'expense'
  | 'monthly_income'
  | 'cash_config'
  | 'database';

export interface AuditFieldChange {
  field: string;
  labelFr: string;
  labelAr: string;
  before: string | number | null;
  after: string | number | null;
}

export interface DatabaseAuditLog {
  id: string;
  timestamp: string; // ISO string
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  entityName: string;
  summaryFr: string;
  summaryAr: string;
  changes: AuditFieldChange[];
  affectedKeys: string[];
  provider: string;
  isCloud: boolean;
  status: 'success' | 'error';
  errorMessage?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface DeletionLog {
  id: string;
  equipmentId: string;
  equipmentName: string;
  category: EquipmentCategory;
  brand: string;
  model?: string;
  sizes: SizeVariant[];
  stockAtDeletion: number;
  minStockAlert?: number;
  costPrice: number;
  sellingPrice: number;
  barcode?: string;
  description?: string;
  deletedAt: string; // ISO string
  deletedReason?: string;
}

/**
 * Pure helper to aggregate sales by month (YYYY-MM) and merge with persisted
 * monthly income records (preserving manualIncome, extraCharges, and notes).
 */
export function buildMonthlyIncomeRecords(
  sales: Sale[],
  storedRecords: MonthlyIncomeRecord[] = []
): MonthlyIncomeRecord[] {
  const salesByMonth = new Map<
    string,
    { salesIncome: number; productCharges: number; salesCount: number; unitsSold: number }
  >();

  for (const s of sales || []) {
    if (!s || !s.date) continue;
    const d = new Date(s.date);
    if (Number.isNaN(d.getTime())) continue;
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;

    const saleRevenue = Number(s.totalPrice) || 0;
    const qty = Math.max(0, Number(s.quantity) || 0);
    const unitCost = Number(s.costPrice) || 0;
    const rawCharge =
      s.profit !== undefined && !Number.isNaN(Number(s.profit))
        ? saleRevenue - Number(s.profit)
        : unitCost * qty;
    const saleCharge = Math.max(0, rawCharge);

    const curr = salesByMonth.get(monthKey) || {
      salesIncome: 0,
      productCharges: 0,
      salesCount: 0,
      unitsSold: 0,
    };
    curr.salesIncome += saleRevenue;
    curr.productCharges += saleCharge;
    curr.salesCount += 1;
    curr.unitsSold += qty;
    salesByMonth.set(monthKey, curr);
  }

  const storedMap = new Map<string, MonthlyIncomeRecord>();
  for (const rec of storedRecords || []) {
    if (rec && typeof rec.monthKey === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(rec.monthKey)) {
      storedMap.set(rec.monthKey, rec);
    }
  }

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const allKeys = new Set<string>([
    ...salesByMonth.keys(),
    ...storedMap.keys(),
    currentMonthKey,
  ]);

  const nowIso = now.toISOString();
  const results: MonthlyIncomeRecord[] = [];

  for (const monthKey of allKeys) {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) continue;

    const agg = salesByMonth.get(monthKey) || {
      salesIncome: 0,
      productCharges: 0,
      salesCount: 0,
      unitsSold: 0,
    };
    const existing = storedMap.get(monthKey);

    const salesIncome = Math.round(agg.salesIncome * 100) / 100;
    const manualIncome = Math.round((Number(existing?.manualIncome) || 0) * 100) / 100;
    const totalIncome = Math.round((salesIncome + manualIncome) * 100) / 100;

    const productCharges = Math.round(agg.productCharges * 100) / 100;
    const extraCharges = Math.max(0, Math.round((Number(existing?.extraCharges) || 0) * 100) / 100);
    const totalCharges = Math.round((productCharges + extraCharges) * 100) / 100;

    const netProfit = Math.round((totalIncome - totalCharges) * 100) / 100;
    const profitMarginPercent =
      totalIncome > 0 ? Math.round((netProfit / totalIncome) * 1000) / 10 : 0;
    const chargePercent =
      totalIncome > 0
        ? Math.round((totalCharges / totalIncome) * 1000) / 10
        : totalCharges > 0
        ? 100
        : 0;

    results.push({
      monthKey,
      year,
      month,
      salesIncome,
      manualIncome,
      totalIncome,
      productCharges,
      extraCharges,
      totalCharges,
      netProfit,
      profitMarginPercent,
      chargePercent,
      salesCount: agg.salesCount,
      unitsSold: agg.unitsSold,
      ...(existing?.notes ? { notes: existing.notes } : {}),
      updatedAt: existing?.updatedAt || nowIso,
    });
  }

  results.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  return results;
}

/** Helper function to calculate total stock from sizes */
export function getEquipmentTotalStock(equipment: Equipment): number {
  if (!equipment.sizes || !Array.isArray(equipment.sizes)) {
    return (equipment as any).stock || 0;
  }
  return equipment.sizes.reduce((total, sz) => {
    if (!sz.colors || !Array.isArray(sz.colors)) return total;
    return total + sz.colors.reduce((cTotal, c) => cTotal + (Number(c.quantity) || 0), 0);
  }, 0);
}

export interface MonthlyIncomeRecord {
  monthKey: string; // Format "YYYY-MM", e.g. "2026-11"
  year: number;
  month: number; // 1 to 12
  salesIncome: number; // Sum of sales totalPrice for this month
  manualIncome: number; // Optional manual revenue adjustment for this month
  totalIncome: number; // salesIncome + manualIncome
  productCharges: number; // Cost of goods sold (prix d'achat des articles vendus)
  extraCharges: number; // Optional extra monthly charges (transport, loyer, frais...)
  totalCharges: number; // productCharges + extraCharges
  netProfit: number; // totalIncome - totalCharges
  profitMarginPercent: number; // Percentage of income that is net profit
  chargePercent: number; // Percentage of income absorbed by charges
  salesCount: number;
  unitsSold: number;
  notes?: string;
  updatedAt: string; // ISO string when stored/updated
}

export interface InventoryStats {
  totalItemsCount: number; // total units (sum of stock)
  uniqueProductsCount: number; // number of distinct SKUs/items
  totalInventoryCost: number; // sum(stock * costPrice)
  totalInventoryValue: number; // sum(stock * sellingPrice)
  totalPotentialProfit: number;
  lowStockCount: number; // items with stock <= minStockAlert
  outOfStockCount: number; // items with stock === 0
  
  // Sales insights
  totalSalesRevenue: number;
  totalProfitEarned: number;
  totalUnitsSold: number;
  salesCount: number;
  
  // Deletions count
  deletionsCount: number;
  
  // Rankings & breakdowns
  topSoldItems: Array<{
    equipmentId: string;
    name: string;
    category: EquipmentCategory;
    brand: string;
    unitsSold: number;
    totalRevenue: number;
    profitEarned: number;
  }>;
  categoryDistribution: Array<{
    category: EquipmentCategory;
    label: string;
    unitsInStock: number;
    totalValue: number;
    percentage: number;
  }>;
  brandDistribution: Array<{
    brand: string;
    unitsInStock: number;
    totalValue: number;
  }>;
  recentSales: Sale[];
  lowStockItems: Equipment[];
  monthlyIncomes: MonthlyIncomeRecord[];
  totalInventoryExpenses: number;
  inventoryExpensesCount: number;
  totalUnitsPurchased: number;
  netProfitAfterInvestments: number;
  totalExtraCharges: number;
  totalManualIncome: number;
  initialCashBalance: number;
  cashBaselineNetFlow?: number;
  cashDeltaSinceCalibration?: number;
  cashCalibratedAt?: string;
  cashSalesRevenue: number;
  expectedCashInRegister: number;
}

export interface PackItem {
  equipmentId: string;
  equipmentName: string;
  category: EquipmentCategory;
  brand?: string;
  model?: string;
  size?: string;
  color?: string;
  quantity: number;
  originalPrice: number; // Regular unit selling price
  packPrice: number; // Customized price of this specific element in the pack
  costPrice: number;
}

export interface CartItem {
  cartLineId: string;
  equipment: Equipment;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice: number; // Prix personnalisé de cet article dans le panier (modifiable par l'utilisateur !)
  originalPrice: number; // Prix de vente standard
  costPrice: number;
  maxStock: number;
}

export interface EquipmentPack {
  id: string;
  name: string;
  description?: string;
  items: PackItem[];
  totalOriginalPrice: number; // Sum of (originalPrice * quantity)
  totalPackPrice: number; // Sum of (packPrice * quantity)
  discountAmount: number; // totalOriginalPrice - totalPackPrice
  discountPercentage: number;
  barcode?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Normalizes a size label so undefined, empty string, and "Unique" can be compared consistently
 * when an item only has a single default size bucket, while preserving distinct named sizes.
 */
export function normalizeSizeKey(size?: string): string {
  const trimmed = (size ?? '').trim().toLowerCase();
  return trimmed === 'unique' ? '' : trimmed;
}

/**
 * Finds the exact matching size and color indices on an Equipment item.
 * - Distinguishes `color === ""` (explicitly unspecified color) from `color === undefined` (not specified by caller).
 * - Distinguishes `size === ""` / `"Unique"` from `size === undefined`.
 */
export function resolveEquipmentVariantIndices(
  eq: Equipment,
  requestedSize?: string,
  requestedColor?: string
): { sizeIdx: number; colorIdx: number } | null {
  if (!eq.sizes || eq.sizes.length === 0) return null;

  let sizeIdx = -1;
  if (requestedSize === undefined) {
    sizeIdx = 0;
  } else {
    const reqTrim = requestedSize.trim().toLowerCase();
    // 1. Exact case-insensitive match first (handles explicit "Unique" vs "")
    sizeIdx = eq.sizes.findIndex((s) => (s.size ?? '').trim().toLowerCase() === reqTrim);
    // 2. Equivalent Unique <-> empty match if exact wasn't found
    if (sizeIdx === -1) {
      const reqNorm = normalizeSizeKey(requestedSize);
      sizeIdx = eq.sizes.findIndex((s) => normalizeSizeKey(s.size) === reqNorm);
    }
    // 3. Fallback to first size only if item has a single size bucket
    if (sizeIdx === -1 && eq.sizes.length === 1) {
      sizeIdx = 0;
    }
  }

  if (sizeIdx === -1) return null;
  const targetSize = eq.sizes[sizeIdx];
  if (!targetSize.colors || targetSize.colors.length === 0) return null;

  let colorIdx = -1;
  if (requestedColor === undefined) {
    colorIdx = 0;
  } else {
    const reqColorTrim = requestedColor.trim().toLowerCase();
    colorIdx = targetSize.colors.findIndex(
      (c) => (c.color ?? '').trim().toLowerCase() === reqColorTrim
    );
    if (colorIdx === -1 && targetSize.colors.length === 1 && reqColorTrim === 'standard') {
      colorIdx = 0;
    }
  }

  if (colorIdx === -1) return null;
  return { sizeIdx, colorIdx };
}

/**
 * Finds the first in-stock variant (quantity > 0) of an Equipment item,
 * falling back to sizes[0].colors[0] if completely out of stock.
 */
export function getFirstInStockVariant(eq: Equipment): {
  sizeIdx: number;
  size?: string;
  color: string;
  quantity: number;
} {
  const sizes = eq.sizes || [];
  for (let sIdx = 0; sIdx < sizes.length; sIdx++) {
    const colors = sizes[sIdx].colors || [];
    for (let cIdx = 0; cIdx < colors.length; cIdx++) {
      const qty = Number(colors[cIdx].quantity) || 0;
      if (qty > 0) {
        return {
          sizeIdx: sIdx,
          size: sizes[sIdx].size,
          color: colors[cIdx].color,
          quantity: qty,
        };
      }
    }
  }
  return {
    sizeIdx: 0,
    size: sizes[0]?.size,
    color: sizes[0]?.colors?.[0]?.color ?? '',
    quantity: Number(sizes[0]?.colors?.[0]?.quantity) || 0,
  };
}

/** Helper function to calculate maximum available packs based on constituent items stock */
export function getPackAvailableStock(pack: EquipmentPack, equipmentList: Equipment[]): number {
  if (!pack.items || pack.items.length === 0) return 0;

  // Aggregate needed quantities per bucket so duplicate items in the same pack share available stock
  const bucketNeeded = new Map<string, { available: number; needed: number }>();

  for (const item of pack.items) {
    const eq = equipmentList.find((e) => e.id === item.equipmentId);
    if (!eq) {
      return 0;
    }

    const neededQty = Math.max(1, Number(item.quantity) || 1);
    let bucketKey = eq.id;
    let available = 0;

    if (item.color !== undefined) {
      const resolved = resolveEquipmentVariantIndices(eq, item.size, item.color);
      if (!resolved) return 0;
      const cl = eq.sizes[resolved.sizeIdx].colors[resolved.colorIdx];
      available = Number(cl?.quantity) || 0;
      bucketKey = `${eq.id}::s${resolved.sizeIdx}::c${resolved.colorIdx}`;
    } else if (item.size !== undefined) {
      const reqTrim = item.size.trim().toLowerCase();
      const sIdx = eq.sizes?.findIndex(
        (s) =>
          (s.size ?? '').trim().toLowerCase() === reqTrim ||
          normalizeSizeKey(s.size) === normalizeSizeKey(item.size)
      );
      if (sIdx === undefined || sIdx === -1) return 0;
      const sz = eq.sizes[sIdx];
      available = sz.colors?.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0) || 0;
      bucketKey = `${eq.id}::s${sIdx}`;
    } else {
      available = getEquipmentTotalStock(eq);
      bucketKey = `${eq.id}::all`;
    }

    const prev = bucketNeeded.get(bucketKey);
    if (prev) {
      prev.needed += neededQty;
    } else {
      bucketNeeded.set(bucketKey, { available, needed: neededQty });
    }
  }

  const limits: number[] = [];
  for (const { available, needed } of bucketNeeded.values()) {
    limits.push(Math.floor(available / Math.max(1, needed)));
  }

  return limits.length > 0 ? Math.min(...limits) : 0;
}

