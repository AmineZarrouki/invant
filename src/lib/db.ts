import {
  Equipment,
  Sale,
  SaleLineItem,
  InventoryStats,
  EquipmentCategory,
  DeletionLog,
  SizeVariant,
  getEquipmentTotalStock,
  EquipmentPack,
  PackItem,
  MonthlyIncomeRecord,
  InventoryExpense,
  AddExpensePayload,
  CashConfig,
  buildMonthlyIncomeRecords,
  resolveEquipmentVariantIndices,
  normalizeSizeKey,
} from '@/types/inventory';
import { INITIAL_EQUIPMENT, INITIAL_SALES } from './initialData';
import { getStorageAdapter } from './storage';
import { CATEGORY_CONFIG } from './categoryColors';

// Global async transaction mutex to serialize read-modify-write mutations and prevent lost updates
let dbMutationChain: Promise<any> = Promise.resolve();

function withDbLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = dbMutationChain.catch(() => {}).then(fn);
  dbMutationChain = next;
  return next;
}

function roundMoney(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Normalizes an equipment object to ensure sizes and colors are properly structured.
 * Also attaches the dynamic computed `stock` for runtime display.
 */
function normalizeEquipment(item: any): Equipment {
  let sizes: SizeVariant[] = item.sizes;

  if (!sizes || !Array.isArray(sizes) || sizes.length === 0) {
    if (item.size || item.color) {
      sizes = [
        {
          size: item.size || 'Unique',
          colors: [{ color: item.color !== undefined ? item.color : '', quantity: Number(item.stock) || 0 }],
        },
      ];
    } else {
      sizes = [{ colors: [{ color: '', quantity: Number(item.stock) || 0 }] }];
    }
  } else {
    sizes = sizes.map((sz) => ({
      ...(sz.size !== undefined ? { size: sz.size.trim() } : {}),
      colors: (sz.colors || []).map((c: any) => ({
        color: (c.color !== undefined ? c.color : '').trim(),
        quantity: Math.max(0, Number(c.quantity) || 0),
      })),
    }));
  }

  const normalized: Equipment = {
    id: item.id,
    name: item.name,
    category: item.category,
    brand: item.brand !== undefined ? item.brand : '',
    model: item.model || '',
    sizes,
    minStockAlert: Number(item.minStockAlert) || 3,
    costPrice: Number(item.costPrice) || 0,
    sellingPrice: Number(item.sellingPrice) || 0,
    barcode: item.barcode || '',
    description: item.description || '',
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
  };

  // Runtime computed property for convenience
  normalized.stock = getEquipmentTotalStock(normalized);
  return normalized;
}

export async function getEquipment(): Promise<Equipment[]> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('inventory');
    if (!raw || !Array.isArray(raw) || raw.length === 0) {
      await adapter.set('inventory', INITIAL_EQUIPMENT);
      return INITIAL_EQUIPMENT.map(normalizeEquipment);
    }
    return raw.map(normalizeEquipment);
  } catch (err) {
    console.error('Error in getEquipment, falling back to seed:', err);
    return INITIAL_EQUIPMENT.map(normalizeEquipment);
  }
}

/**
 * Saves equipment list via storage adapter.
 * IMPORTANT: The stored JSON stores quantity per color of each size,
 * NOT a top-level total stock for the overall product.
 */
export async function saveEquipmentList(items: Equipment[]): Promise<void> {
  const jsonReady = items.map((item) => {
    const { stock, ...rest } = item;
    return {
      id: rest.id,
      name: rest.name,
      category: rest.category,
      brand: rest.brand,
      model: rest.model || undefined,
      sizes: (rest.sizes || []).map((sz) => ({
        ...(sz.size ? { size: sz.size.trim() } : {}),
        colors: (sz.colors || []).map((c) => ({
          color: c.color.trim(),
          quantity: Math.max(0, Number(c.quantity) || 0),
        })),
      })),
      minStockAlert: rest.minStockAlert,
      costPrice: rest.costPrice,
      sellingPrice: rest.sellingPrice,
      barcode: rest.barcode || undefined,
      description: rest.description || undefined,
      createdAt: rest.createdAt,
      updatedAt: rest.updatedAt,
    };
  });

  const adapter = getStorageAdapter();
  await adapter.set('inventory', jsonReady);
}

export async function getSales(): Promise<Sale[]> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('sales');
    if (!raw || !Array.isArray(raw)) {
      await adapter.set('sales', INITIAL_SALES);
      return INITIAL_SALES;
    }
    return raw;
  } catch (err) {
    console.error('Error in getSales, falling back to seed:', err);
    return INITIAL_SALES;
  }
}

export async function saveSalesList(sales: Sale[]): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('sales', sales);
  await syncMonthlyIncomesWithSales(sales);
}

// -------------------------------------------------------------
// MONTHLY INCOMES PERSISTENCE (STORE EACH MONTH'S INCOME, CHARGES & PROFIT)
// -------------------------------------------------------------

export async function getMonthlyIncomes(preloadedSales?: Sale[]): Promise<MonthlyIncomeRecord[]> {
  try {
    const adapter = getStorageAdapter();
    const [rawStored, sales] = await Promise.all([
      adapter.get('monthly_incomes'),
      preloadedSales ? Promise.resolve(preloadedSales) : getSales(),
    ]);

    const storedList = Array.isArray(rawStored) ? (rawStored as MonthlyIncomeRecord[]) : [];
    const synced = buildMonthlyIncomeRecords(sales, storedList);

    // Persist on first initialization or when new months/sales appear
    if (!Array.isArray(rawStored) || JSON.stringify(rawStored) !== JSON.stringify(synced)) {
      await adapter.set('monthly_incomes', synced);
    }

    return synced;
  } catch (err) {
    console.error('Error in getMonthlyIncomes:', err);
    const fallbackSales = preloadedSales || [];
    return buildMonthlyIncomeRecords(fallbackSales, []);
  }
}

export async function saveMonthlyIncomesList(records: MonthlyIncomeRecord[]): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('monthly_incomes', records);
}

export async function syncMonthlyIncomesWithSales(
  sales: Sale[],
  overrideStored?: MonthlyIncomeRecord[]
): Promise<MonthlyIncomeRecord[]> {
  const adapter = getStorageAdapter();
  let existing: MonthlyIncomeRecord[] = [];
  if (overrideStored !== undefined) {
    existing = overrideStored;
  } else {
    const raw = await adapter.get('monthly_incomes');
    if (Array.isArray(raw)) {
      existing = raw;
    }
  }
  const synced = buildMonthlyIncomeRecords(sales, existing);
  await adapter.set('monthly_incomes', synced);
  return synced;
}

export async function upsertMonthlyIncomeMeta(input: {
  monthKey: string;
  manualIncome?: number;
  extraCharges?: number;
  notes?: string;
}): Promise<{ record: MonthlyIncomeRecord; monthlyIncomes: MonthlyIncomeRecord[] }> {
  const adapter = getStorageAdapter();
  const [rawStored, sales] = await Promise.all([
    adapter.get('monthly_incomes'),
    getSales(),
  ]);

  const storedList: MonthlyIncomeRecord[] = Array.isArray(rawStored) ? rawStored : [];
  const [yearStr, monthStr] = input.monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const nowIso = new Date().toISOString();

  const idx = storedList.findIndex((r) => r.monthKey === input.monthKey);
  if (idx !== -1) {
    storedList[idx] = {
      ...storedList[idx],
      ...(input.manualIncome !== undefined ? { manualIncome: input.manualIncome } : {}),
      ...(input.extraCharges !== undefined ? { extraCharges: input.extraCharges } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: nowIso,
    };
  } else {
    storedList.push({
      monthKey: input.monthKey,
      year,
      month,
      salesIncome: 0,
      manualIncome: input.manualIncome ?? 0,
      totalIncome: input.manualIncome ?? 0,
      productCharges: 0,
      extraCharges: input.extraCharges ?? 0,
      totalCharges: input.extraCharges ?? 0,
      netProfit: (input.manualIncome ?? 0) - (input.extraCharges ?? 0),
      profitMarginPercent: 0,
      chargePercent: 0,
      salesCount: 0,
      unitsSold: 0,
      ...(input.notes ? { notes: input.notes } : {}),
      updatedAt: nowIso,
    });
  }

  const synced = buildMonthlyIncomeRecords(sales, storedList);
  // Stamp updatedAt on the edited month
  const targetIdx = synced.findIndex((r) => r.monthKey === input.monthKey);
  if (targetIdx !== -1) {
    synced[targetIdx] = { ...synced[targetIdx], updatedAt: nowIso };
  }

  await adapter.set('monthly_incomes', synced);
  const record = synced.find((r) => r.monthKey === input.monthKey)!;
  return { record, monthlyIncomes: synced };
}

// -------------------------------------------------------------
// INVENTORY PURCHASE EXPENSES & CASH REGISTER CALIBRATION
// -------------------------------------------------------------

export async function getExpenses(): Promise<InventoryExpense[]> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('expenses');
    if (!raw || !Array.isArray(raw)) {
      return [];
    }
    return raw;
  } catch (err) {
    console.error('Error in getExpenses:', err);
    return [];
  }
}

export async function saveExpensesList(expenses: InventoryExpense[]): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('expenses', expenses);
}

export async function getCashConfig(): Promise<CashConfig> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('cash_config');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return {
        initialCashBalance: roundMoney(Number((raw as any).initialCashBalance) || 0),
        baselineNetFlow: roundMoney(Number((raw as any).baselineNetFlow) || 0),
        ...((raw as any).calibratedAt ? { calibratedAt: String((raw as any).calibratedAt) } : {}),
      };
    }
    return { initialCashBalance: 0, baselineNetFlow: 0 };
  } catch (err) {
    console.error('Error in getCashConfig:', err);
    return { initialCashBalance: 0, baselineNetFlow: 0 };
  }
}

export async function saveCashConfig(cfg: CashConfig): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('cash_config', {
    initialCashBalance: roundMoney(cfg.initialCashBalance),
    baselineNetFlow: roundMoney(cfg.baselineNetFlow),
    ...(cfg.calibratedAt ? { calibratedAt: cfg.calibratedAt } : {}),
  });
}

export function computeCurrentNetCashFlow(
  sales: Sale[],
  storedMonthlyIncomes: MonthlyIncomeRecord[],
  expenses: InventoryExpense[]
): number {
  const monthlyIncomes = buildMonthlyIncomeRecords(sales, storedMonthlyIncomes);
  const totalSalesRevenue = sales.reduce((sum, s) => sum + (Number(s.totalPrice) || 0), 0);
  const totalManualIncome = monthlyIncomes.reduce((sum, m) => sum + (Number(m.manualIncome) || 0), 0);
  const totalInventoryExpenses = expenses.reduce((sum, e) => sum + Math.max(0, Number(e.totalCost) || 0), 0);
  const totalExtraCharges = monthlyIncomes.reduce((sum, m) => sum + Math.max(0, Number(m.extraCharges) || 0), 0);
  return roundMoney(totalSalesRevenue + totalManualIncome - totalInventoryExpenses - totalExtraCharges);
}

export async function calibrateCashBalance(amount: number): Promise<CashConfig> {
  if (!Number.isFinite(amount)) {
    throw new Error('Montant en caisse invalide.');
  }
  return withDbLock(async () => {
    const [sales, expenses] = await Promise.all([getSales(), getExpenses()]);
    const monthlyIncomes = await getMonthlyIncomes(sales);
    const currentNetFlow = computeCurrentNetCashFlow(sales, monthlyIncomes, expenses);
    const cfg: CashConfig = {
      initialCashBalance: roundMoney(amount),
      baselineNetFlow: currentNetFlow,
      calibratedAt: new Date().toISOString(),
    };
    await saveCashConfig(cfg);
    return cfg;
  });
}

export async function addInventoryExpense(
  input: AddExpensePayload
): Promise<{ expense: InventoryExpense; expenses: InventoryExpense[] }> {
  const cleanName = (input.equipmentName || '').trim();
  const quantity = Math.floor(Number(input.quantity) || 0);
  const unitCost = Number(input.unitCost);
  if (!cleanName) {
    throw new Error("Le nom de l'article / dépense est requis.");
  }
  if (quantity <= 0) {
    throw new Error('La quantité doit être supérieure à 0.');
  }
  if (!Number.isFinite(unitCost) || unitCost <= 0) {
    throw new Error("Le prix d'achat unitaire doit être supérieur à 0.");
  }

  return withDbLock(async () => {
    const expenses = await getExpenses();
    const roundedUnit = roundMoney(unitCost);
    const totalCost = roundMoney(roundedUnit * quantity);
    const date =
      input.date && input.date.trim() ? input.date.trim() : new Date().toISOString();

    const exp: InventoryExpense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      equipmentId: input.equipmentId || '',
      equipmentName: cleanName,
      category: (input.category || '').trim() || 'autres',
      brand: (input.brand || '').trim(),
      ...(input.size && input.size.trim() ? { size: input.size.trim() } : {}),
      ...(input.color && input.color.trim() ? { color: input.color.trim() } : {}),
      quantity,
      unitCost: roundedUnit,
      totalCost,
      expenseType: (input.expenseType || '').trim() || 'manual',
      date,
      ...(input.notes && input.notes.trim() ? { notes: input.notes.trim() } : {}),
    };

    expenses.unshift(exp);
    expenses.sort((a, b) => b.date.localeCompare(a.date));
    await saveExpensesList(expenses);
    return { expense: exp, expenses };
  });
}

export async function importExpensesFromInventory(
  items: AddExpensePayload[]
): Promise<{ addedCount: number; expenses: InventoryExpense[] }> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Aucun article sélectionné à importer.');
  }

  return withDbLock(async () => {
    const expenses = await getExpenses();
    let addedCount = 0;

    for (const input of items) {
      const cleanName = (input.equipmentName || '').trim();
      const quantity = Math.floor(Number(input.quantity) || 0);
      const unitCost = Number(input.unitCost);
      if (!cleanName || quantity <= 0 || !Number.isFinite(unitCost) || unitCost <= 0) {
        continue;
      }
      const roundedUnit = roundMoney(unitCost);
      const totalCost = roundMoney(roundedUnit * quantity);
      const date =
        input.date && input.date.trim() ? input.date.trim() : new Date().toISOString();

      expenses.push({
        id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}-${addedCount}`,
        equipmentId: input.equipmentId || '',
        equipmentName: cleanName,
        category: (input.category || '').trim() || 'autres',
        brand: (input.brand || '').trim(),
        ...(input.size && input.size.trim() ? { size: input.size.trim() } : {}),
        ...(input.color && input.color.trim() ? { color: input.color.trim() } : {}),
        quantity,
        unitCost: roundedUnit,
        totalCost,
        expenseType: (input.expenseType || '').trim() || 'new_item',
        date,
        notes:
          input.notes && input.notes.trim()
            ? input.notes.trim()
            : 'Importé depuis le stock existant',
      });
      addedCount += 1;
    }

    if (addedCount === 0) {
      throw new Error("Aucun article valide (quantité > 0 et prix d'achat > 0) à importer.");
    }

    expenses.sort((a, b) => b.date.localeCompare(a.date));
    await saveExpensesList(expenses);
    return { addedCount, expenses };
  });
}

export async function deleteInventoryExpense(
  id: string
): Promise<{ expenses: InventoryExpense[] }> {
  return withDbLock(async () => {
    const expenses = await getExpenses();
    const filtered = expenses.filter((e) => e.id !== id);
    if (filtered.length === expenses.length) {
      throw new Error('Dépense introuvable');
    }
    await saveExpensesList(filtered);
    return { expenses: filtered };
  });
}

export async function computeLiveStats(preloaded?: {
  equipment?: Equipment[];
  sales?: Sale[];
  deletions?: DeletionLog[];
  monthlyIncomes?: MonthlyIncomeRecord[];
  expenses?: InventoryExpense[];
  cashConfig?: CashConfig;
}): Promise<{
  equipment: Equipment[];
  sales: Sale[];
  deletions: DeletionLog[];
  monthlyIncomes: MonthlyIncomeRecord[];
  expenses: InventoryExpense[];
  cashConfig: CashConfig;
  stats: InventoryStats;
}> {
  const [equipment, sales, deletions, expenses, cashConfig] = await Promise.all([
    preloaded?.equipment ? Promise.resolve(preloaded.equipment) : getEquipment(),
    preloaded?.sales ? Promise.resolve(preloaded.sales) : getSales(),
    preloaded?.deletions ? Promise.resolve(preloaded.deletions) : getDeletions(),
    preloaded?.expenses ? Promise.resolve(preloaded.expenses) : getExpenses(),
    preloaded?.cashConfig ? Promise.resolve(preloaded.cashConfig) : getCashConfig(),
  ]);
  const monthlyIncomes = preloaded?.monthlyIncomes
    ? preloaded.monthlyIncomes
    : await getMonthlyIncomes(sales);
  const stats = computeInventoryStats(
    equipment,
    sales,
    deletions,
    monthlyIncomes,
    expenses,
    cashConfig
  );
  return { equipment, sales, deletions, monthlyIncomes, expenses, cashConfig, stats };
}

export async function addEquipment(
  item: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt' | 'stock'>,
  options?: { recordExpense?: boolean }
): Promise<{ item: Equipment; addedExpense: InventoryExpense | null; expenses: InventoryExpense[] }> {
  return withDbLock(async () => {
    const items = await getEquipment();
    const now = new Date().toISOString();

    const newItem: Equipment = {
      ...item,
      id: `eq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      costPrice: roundMoney(item.costPrice),
      sellingPrice: roundMoney(item.sellingPrice),
      sizes: (item.sizes || []).map((sz) => ({
        ...(sz.size ? { size: sz.size.trim() } : {}),
        colors: (sz.colors || []).map((c) => ({
          color: c.color.trim(),
          quantity: Math.max(0, Number(c.quantity) || 0),
        })),
      })),
      createdAt: now,
      updatedAt: now,
    };
    newItem.stock = getEquipmentTotalStock(newItem);

    const shouldRecord = options?.recordExpense !== false;
    const totalQty = newItem.stock;
    let addedExpense: InventoryExpense | null = null;
    const expenses = await getExpenses();

    if (shouldRecord && totalQty > 0 && newItem.costPrice > 0) {
      const singleSize =
        newItem.sizes.length === 1 && newItem.sizes[0].size ? newItem.sizes[0].size : undefined;
      const singleColor =
        newItem.sizes.length === 1 &&
        newItem.sizes[0].colors.length === 1 &&
        newItem.sizes[0].colors[0].color.trim()
          ? newItem.sizes[0].colors[0].color.trim()
          : undefined;
      addedExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        equipmentId: newItem.id,
        equipmentName: newItem.name,
        category: newItem.category,
        brand: newItem.brand,
        ...(singleSize ? { size: singleSize } : {}),
        ...(singleColor ? { color: singleColor } : {}),
        quantity: totalQty,
        unitCost: roundMoney(newItem.costPrice),
        totalCost: roundMoney(newItem.costPrice * totalQty),
        expenseType: 'new_item',
        date: now,
        notes: 'Achat nouveau matériel ajouté au stock',
      };
      expenses.unshift(addedExpense);
    }

    items.unshift(newItem);
    await saveEquipmentList(items);
    if (addedExpense) {
      await saveExpensesList(expenses);
    }
    return { item: newItem, addedExpense, expenses };
  });
}

export async function updateEquipment(
  id: string,
  updates: Partial<Equipment> & { recordExpense?: boolean }
): Promise<{ item: Equipment; addedExpense: InventoryExpense | null; expenses: InventoryExpense[] } | null> {
  return withDbLock(async () => {
    const items = await getEquipment();
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return null;

    const { recordExpense, ...cleanUpdates } = updates;
    const current = items[index];
    const oldStock = getEquipmentTotalStock(current);
    const now = new Date().toISOString();

    const newSizes = cleanUpdates.sizes
      ? cleanUpdates.sizes.map((sz) => ({
          ...(sz.size ? { size: sz.size.trim() } : {}),
          colors: (sz.colors || []).map((c) => ({
            color: c.color.trim(),
            quantity: Math.max(0, Number(c.quantity) || 0),
          })),
        }))
      : current.sizes;

    const updated: Equipment = {
      ...current,
      ...cleanUpdates,
      costPrice:
        cleanUpdates.costPrice !== undefined ? roundMoney(cleanUpdates.costPrice) : current.costPrice,
      sellingPrice:
        cleanUpdates.sellingPrice !== undefined
          ? roundMoney(cleanUpdates.sellingPrice)
          : current.sellingPrice,
      sizes: newSizes,
      updatedAt: now,
    };
    updated.stock = getEquipmentTotalStock(updated);
    const newStock = updated.stock;

    const shouldRecord = recordExpense !== false;
    let addedExpense: InventoryExpense | null = null;
    const expenses = await getExpenses();

    if (shouldRecord && newStock > oldStock && updated.costPrice > 0) {
      const addedQty = newStock - oldStock;
      addedExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        equipmentId: updated.id,
        equipmentName: updated.name,
        category: updated.category,
        brand: updated.brand,
        quantity: addedQty,
        unitCost: roundMoney(updated.costPrice),
        totalCost: roundMoney(updated.costPrice * addedQty),
        expenseType: 'restock',
        date: now,
        notes: `Réapprovisionnement (+${addedQty} pcs via modification)`,
      };
      expenses.unshift(addedExpense);
    }

    items[index] = updated;
    await saveEquipmentList(items);
    if (addedExpense) {
      await saveExpensesList(expenses);
    }
    return { item: updated, addedExpense, expenses };
  });
}

export async function getDeletions(): Promise<DeletionLog[]> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('deletions');
    if (!raw || !Array.isArray(raw)) {
      return [];
    }
    return raw;
  } catch (err) {
    console.error('Error in getDeletions:', err);
    return [];
  }
}

export async function saveDeletionsList(logs: DeletionLog[]): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('deletions', logs);
}

export async function deleteEquipment(id: string, reason?: string): Promise<{ success: boolean; deletedLog?: DeletionLog }> {
  return withDbLock(async () => {
    const items = await getEquipment();
    const eq = items.find((i) => i.id === id);
    if (!eq) return { success: false };

    const totalStock = getEquipmentTotalStock(eq);

    // Create deletion archive log (preserving minStockAlert as well)
    const deletedLog: DeletionLog = {
      id: `del-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      equipmentId: eq.id,
      equipmentName: eq.name,
      category: eq.category,
      brand: eq.brand,
      model: eq.model,
      sizes: JSON.parse(JSON.stringify(eq.sizes || [])),
      stockAtDeletion: totalStock,
      minStockAlert: eq.minStockAlert ?? 3,
      costPrice: eq.costPrice || 0,
      sellingPrice: eq.sellingPrice || 0,
      barcode: eq.barcode,
      description: eq.description,
      deletedAt: new Date().toISOString(),
      deletedReason: reason || 'Suppression manuelle',
    };

    const deletions = await getDeletions();
    deletions.unshift(deletedLog);
    await saveDeletionsList(deletions);

    // Remove from active inventory
    const filtered = items.filter((i) => i.id !== id);
    await saveEquipmentList(filtered);

    return { success: true, deletedLog };
  });
}

export async function restoreDeletedEquipment(deletionId: string): Promise<Equipment | null> {
  return withDbLock(async () => {
    const deletions = await getDeletions();
    const index = deletions.findIndex((d) => d.id === deletionId);
    if (index === -1) return null;

    const [log] = deletions.splice(index, 1);
    await saveDeletionsList(deletions);

    const items = await getEquipment();
    const idAlreadyExists = items.some((i) => i.id === log.equipmentId);
    const safeId = idAlreadyExists
      ? `${log.equipmentId}-restored-${Date.now().toString(36)}`
      : log.equipmentId;

    const restored: Equipment = {
      id: safeId,
      name: log.equipmentName,
      category: log.category,
      brand: log.brand,
      model: log.model,
      sizes: log.sizes || [],
      minStockAlert: log.minStockAlert ?? 3,
      costPrice: log.costPrice,
      sellingPrice: log.sellingPrice,
      barcode: log.barcode,
      description: log.description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    restored.stock = getEquipmentTotalStock(restored);

    items.unshift(restored);
    await saveEquipmentList(items);

    return restored;
  });
}

export async function adjustEquipmentStock(
  id: string,
  delta: number,
  options?: { size?: string; color?: string }
): Promise<{ item: Equipment; addedExpense: InventoryExpense | null; expenses: InventoryExpense[] } | null> {
  return withDbLock(async () => {
    const items = await getEquipment();
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return null;

    const eq = items[index];
    if (!eq.sizes || eq.sizes.length === 0) {
      eq.sizes = [{ colors: [{ color: '', quantity: 0 }] }];
    }

    // Find matching size variant (preserving explicit empty string "" vs undefined)
    let targetSize: SizeVariant | undefined;
    if (options?.size === undefined) {
      // When restocking (+delta) with no variant specified, prefer the first variant or low-stock variant
      targetSize = eq.sizes[0];
    } else {
      const reqSizeTrim = options.size.trim().toLowerCase();
      targetSize =
        eq.sizes.find((s) => (s.size ?? '').trim().toLowerCase() === reqSizeTrim) ||
        eq.sizes.find((s) => normalizeSizeKey(s.size) === normalizeSizeKey(options.size));
      if (!targetSize) {
        targetSize = { size: options.size.trim(), colors: [] };
        eq.sizes.push(targetSize);
      }
    }

    // Find matching color entry (distinguishing explicit "" from undefined)
    let targetColor =
      options?.color === undefined
        ? targetSize.colors[0]
        : targetSize.colors.find(
            (c) => (c.color ?? '').trim().toLowerCase() === options.color!.trim().toLowerCase()
          );

    if (!targetColor) {
      if (options?.color !== undefined) {
        targetColor = { color: options.color.trim(), quantity: 0 };
        targetSize.colors.push(targetColor);
      } else if (targetSize.colors.length > 0) {
        targetColor = targetSize.colors[0];
      } else {
        targetColor = { color: '', quantity: 0 };
        targetSize.colors.push(targetColor);
      }
    }

    targetColor.quantity = Math.max(0, (Number(targetColor.quantity) || 0) + delta);
    eq.stock = getEquipmentTotalStock(eq);
    const now = new Date().toISOString();
    eq.updatedAt = now;

    let addedExpense: InventoryExpense | null = null;
    const expenses = await getExpenses();
    if (delta > 0 && (Number(eq.costPrice) || 0) > 0) {
      const rSize = targetSize.size && targetSize.size.trim() ? targetSize.size.trim() : undefined;
      const rColor = targetColor.color && targetColor.color.trim() ? targetColor.color.trim() : undefined;
      addedExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        equipmentId: eq.id,
        equipmentName: eq.name,
        category: eq.category,
        brand: eq.brand,
        ...(rSize ? { size: rSize } : {}),
        ...(rColor ? { color: rColor } : {}),
        quantity: delta,
        unitCost: roundMoney(eq.costPrice),
        totalCost: roundMoney(eq.costPrice * delta),
        expenseType: 'restock',
        date: now,
        notes: `Réapprovisionnement (+${delta} pcs)`,
      };
      expenses.unshift(addedExpense);
    }

    await saveEquipmentList(items);
    if (addedExpense) {
      await saveExpensesList(expenses);
    }
    return { item: eq, addedExpense, expenses };
  });
}

export async function recordSale(saleInput: {
  equipmentId: string;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice?: number;
  buyerName?: string;
  paymentMethod?: 'cash' | 'card' | 'transfer' | 'autre';
  notes?: string;
}): Promise<{ sale: Sale; updatedEquipment: Equipment }> {
  return withDbLock(async () => {
    const items = await getEquipment();
  const eqIndex = items.findIndex((i) => i.id === saleInput.equipmentId);
  if (eqIndex === -1) {
    throw new Error('Équipement non trouvé');
  }

  const eq = items[eqIndex];
  if (!eq.sizes || eq.sizes.length === 0) {
    throw new Error('Aucun stock disponible pour cet équipement');
  }

  const resolved = resolveEquipmentVariantIndices(eq, saleInput.size, saleInput.color);
  if (!resolved) {
    const requestedDesc = [saleInput.size, saleInput.color].filter(Boolean).join(' - ');
    throw new Error(
      `Variante introuvable pour ${eq.name}${requestedDesc ? ` (${requestedDesc})` : ''}`
    );
  }

  const targetSize = eq.sizes[resolved.sizeIdx];
  const targetColor = targetSize.colors[resolved.colorIdx];

  if (!targetColor || targetColor.quantity < saleInput.quantity) {
    const available = targetColor ? targetColor.quantity : 0;
    const variantDesc = [targetSize.size, targetColor?.color].filter(Boolean).join(' - ');
    throw new Error(
      `Stock insuffisant pour ${eq.name}${variantDesc ? ` (${variantDesc})` : ''} : ${available} restant(s)`
    );
  }

  // Deduct stock for that specific color of that size
  targetColor.quantity -= saleInput.quantity;
  eq.stock = getEquipmentTotalStock(eq);
  eq.updatedAt = new Date().toISOString();
  await saveEquipmentList(items);

  // Record sale
  const sales = await getSales();
  const unitPrice = roundMoney(saleInput.unitPrice !== undefined ? saleInput.unitPrice : eq.sellingPrice);
  const totalPrice = roundMoney(unitPrice * saleInput.quantity);
  const costTotal = roundMoney((eq.costPrice || 0) * saleInput.quantity);
  const profit = roundMoney(totalPrice - costTotal);

  const newSale: Sale = {
    id: `sale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    equipmentId: eq.id,
    equipmentName: eq.name,
    category: eq.category,
    brand: eq.brand,
    size: targetSize.size,
    color: targetColor.color,
    quantity: saleInput.quantity,
    unitPrice,
    totalPrice,
    costPrice: eq.costPrice || 0,
    profit,
    buyerName: saleInput.buyerName || 'Client dojo',
    paymentMethod: saleInput.paymentMethod || 'cash',
    date: new Date().toISOString(),
    notes: saleInput.notes,
  };

  sales.unshift(newSale);
  await saveSalesList(sales);

  return { sale: newSale, updatedEquipment: eq };
  });
}

export async function recordBatchSale(batchInput: {
  items: Array<{
    equipmentId: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPrice?: number;
  }>;
  buyerName?: string;
  paymentMethod?: 'cash' | 'card' | 'transfer' | 'autre';
  notes?: string;
}): Promise<{ sales: Sale[]; updatedEquipment: Equipment[] }> {
  return withDbLock(async () => {
  if (!batchInput.items || batchInput.items.length === 0) {
    throw new Error('Le panier est vide');
  }

  const items = await getEquipment();
  const sales = await getSales();
  const newSales: Sale[] = [];

  // 1. Validation pass: resolve exact variants & accumulate demand per variant key
  const demandByVariant = new Map<string, number>();
  const resolvedTargets: Array<{ eq: Equipment; sizeIdx: number; colorIdx: number; qty: number; unitPrice?: number }> = [];

  for (const itemInput of batchInput.items) {
    const qty = Math.max(1, Number(itemInput.quantity) || 1);
    const eq = items.find((i) => i.id === itemInput.equipmentId);
    if (!eq) {
      throw new Error(`Équipement ID ${itemInput.equipmentId} non trouvé`);
    }
    if (!eq.sizes || eq.sizes.length === 0) {
      throw new Error(`Aucun stock disponible pour ${eq.name}`);
    }

    const resolved = resolveEquipmentVariantIndices(eq, itemInput.size, itemInput.color);
    if (!resolved) {
      const requestedDesc = [itemInput.size, itemInput.color].filter(Boolean).join(' - ');
      throw new Error(
        `Variante introuvable pour ${eq.name}${requestedDesc ? ` (${requestedDesc})` : ''}`
      );
    }

    const targetSize = eq.sizes[resolved.sizeIdx];
    const targetColor = targetSize.colors[resolved.colorIdx];
    const variantKey = `${eq.id}::${resolved.sizeIdx}::${resolved.colorIdx}`;
    const nextDemand = (demandByVariant.get(variantKey) || 0) + qty;
    demandByVariant.set(variantKey, nextDemand);

    const available = Number(targetColor?.quantity) || 0;
    if (available < nextDemand) {
      const variantDesc = [targetSize.size, targetColor?.color].filter(Boolean).join(' - ');
      throw new Error(
        `Stock insuffisant pour ${eq.name}${variantDesc ? ` (${variantDesc})` : ''} : ${available} disponible(s), ${nextDemand} demandé(s)`
      );
    }

    resolvedTargets.push({
      eq,
      sizeIdx: resolved.sizeIdx,
      colorIdx: resolved.colorIdx,
      qty,
      unitPrice: itemInput.unitPrice,
    });
  }

  // 2. Deduction and Sale creation pass (grouped into ONE single Sale transaction)
  const now = new Date().toISOString();
  const buyer = (batchInput.buyerName || '').trim() || 'Client dojo';
  const payment = batchInput.paymentMethod || 'cash';
  const cleanNotes = (batchInput.notes || '').trim() || undefined;

  const lineItems: SaleLineItem[] = [];
  for (const target of resolvedTargets) {
    const { eq, sizeIdx, colorIdx, qty } = target;
    const targetSize = eq.sizes[sizeIdx];
    const targetColor = targetSize.colors[colorIdx];

    targetColor.quantity -= qty;
    eq.stock = getEquipmentTotalStock(eq);
    eq.updatedAt = now;

    const unitPrice = roundMoney(target.unitPrice !== undefined ? target.unitPrice : eq.sellingPrice);
    const totalPrice = roundMoney(unitPrice * qty);
    const costTotal = roundMoney((eq.costPrice || 0) * qty);
    const profit = roundMoney(totalPrice - costTotal);

    lineItems.push({
      equipmentId: eq.id,
      equipmentName: eq.name,
      category: eq.category,
      brand: eq.brand,
      ...(targetSize.size ? { size: targetSize.size } : {}),
      ...(targetColor.color !== undefined ? { color: targetColor.color } : {}),
      quantity: qty,
      unitPrice,
      totalPrice,
      costPrice: eq.costPrice || 0,
      profit,
    });
  }

  let singleSale: Sale;
  if (lineItems.length === 1) {
    const only = lineItems[0];
    singleSale = {
      id: `sale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      equipmentId: only.equipmentId,
      equipmentName: only.equipmentName,
      category: only.category,
      brand: only.brand,
      size: only.size,
      color: only.color,
      quantity: only.quantity,
      unitPrice: only.unitPrice,
      totalPrice: only.totalPrice,
      costPrice: only.costPrice,
      profit: only.profit,
      buyerName: buyer,
      paymentMethod: payment,
      date: now,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
    };
  } else {
    const totalQty = lineItems.reduce((sum, l) => sum + l.quantity, 0);
    const grandTotal = roundMoney(lineItems.reduce((sum, l) => sum + l.totalPrice, 0));
    const grandCost = roundMoney(lineItems.reduce((sum, l) => sum + l.costPrice * l.quantity, 0));
    const grandProfit = roundMoney(lineItems.reduce((sum, l) => sum + l.profit, 0));
    const qtyDiv = Math.max(1, totalQty);

    const firstCat = lineItems[0].category;
    const sharedCategory = lineItems.every((l) => l.category === firstCat) ? firstCat : 'autres';
    const firstBrand = lineItems[0].brand;
    const sharedBrand =
      firstBrand && lineItems.every((l) => l.brand === firstBrand) ? firstBrand : 'Panier groupé';
    const summaryName =
      lineItems.length === 2
        ? `${lineItems[0].equipmentName} + ${lineItems[1].equipmentName}`
        : `${lineItems[0].equipmentName} + ${lineItems.length - 1} autres`;

    singleSale = {
      id: `sale-cart-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      equipmentId: 'panier',
      equipmentName: summaryName,
      category: sharedCategory,
      brand: sharedBrand,
      quantity: totalQty,
      unitPrice: roundMoney(grandTotal / qtyDiv),
      totalPrice: grandTotal,
      costPrice: roundMoney(grandCost / qtyDiv),
      profit: grandProfit,
      buyerName: buyer,
      paymentMethod: payment,
      date: now,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      items: lineItems,
    };
  }

  newSales.push(singleSale);
  sales.unshift(singleSale);

  await saveEquipmentList(items);
  await saveSalesList(sales);

  return {
    sales: newSales,
    updatedEquipment: items,
  };
  });
}

function restoreSaleLineStock(
  items: Equipment[],
  equipmentId: string,
  size: string | undefined,
  color: string | undefined,
  quantity: number
): boolean {
  const eqIndex = items.findIndex((i) => i.id === equipmentId);
  if (eqIndex === -1) return false;
  const eq = items[eqIndex];
  if (!eq.sizes || eq.sizes.length === 0) {
    eq.sizes = [{ size, colors: [{ color: color ?? '', quantity: 0 }] }];
  }

  let targetSize: SizeVariant | undefined;
  if (size === undefined) {
    targetSize = eq.sizes.find((s) => !s.size || s.size.trim() === '') || eq.sizes[0];
  } else {
    const reqSizeTrim = size.trim().toLowerCase();
    targetSize =
      eq.sizes.find((s) => (s.size ?? '').trim().toLowerCase() === reqSizeTrim) ||
      eq.sizes.find((s) => normalizeSizeKey(s.size) === normalizeSizeKey(size));
    if (!targetSize) {
      targetSize = { size, colors: [] };
      eq.sizes.push(targetSize);
    }
  }

  const reqColorTrim = (color ?? '').trim().toLowerCase();
  let targetColor = targetSize.colors.find(
    (c) => (c.color ?? '').trim().toLowerCase() === reqColorTrim
  );
  if (!targetColor) {
    targetColor = { color: color ?? '', quantity: 0 };
    targetSize.colors.push(targetColor);
  }

  targetColor.quantity += quantity;
  eq.stock = getEquipmentTotalStock(eq);
  eq.updatedAt = new Date().toISOString();
  return true;
}

function restoreFullSaleStock(items: Equipment[], sale: Sale): boolean {
  if (Array.isArray(sale.items) && sale.items.length > 0) {
    let anyChanged = false;
    for (const line of sale.items) {
      if (restoreSaleLineStock(items, line.equipmentId, line.size, line.color, line.quantity)) {
        anyChanged = true;
      }
    }
    return anyChanged;
  }
  return restoreSaleLineStock(items, sale.equipmentId, sale.size, sale.color, sale.quantity);
}

export async function refundSale(saleId: string): Promise<{ success: boolean; refundedSale: Sale }> {
  return withDbLock(async () => {
    const sales = await getSales();
    const saleIndex = sales.findIndex((s) => s.id === saleId);
    if (saleIndex === -1) {
      throw new Error('Vente non trouvée');
    }

    const [refundedSale] = sales.splice(saleIndex, 1);
    const items = await getEquipment();
    const changed = restoreFullSaleStock(items, refundedSale);
    if (changed) {
      await saveEquipmentList(items);
    }
    await saveSalesList(sales);

    return { success: true, refundedSale };
  });
}

export async function refundSalesBatch(
  saleIds: string[]
): Promise<{ success: boolean; refundedSales: Sale[] }> {
  if (!Array.isArray(saleIds) || saleIds.length === 0) {
    throw new Error('Aucune vente sélectionnée à annuler');
  }
  return withDbLock(async () => {
    const idSet = new Set(saleIds);
    const sales = await getSales();
    const refundedSales: Sale[] = [];
    const remainingSales: Sale[] = [];

    for (const s of sales) {
      if (idSet.has(s.id)) {
        refundedSales.push(s);
      } else {
        remainingSales.push(s);
      }
    }

    if (refundedSales.length === 0) {
      throw new Error('Vente non trouvée');
    }

    const items = await getEquipment();
    let anyChanged = false;
    for (const rs of refundedSales) {
      if (restoreFullSaleStock(items, rs)) {
        anyChanged = true;
      }
    }
    if (anyChanged) {
      await saveEquipmentList(items);
    }
    await saveSalesList(remainingSales);

    return { success: true, refundedSales };
  });
}

export function computeInventoryStats(
  equipment: Equipment[],
  sales: Sale[],
  deletions: DeletionLog[] = [],
  storedMonthlyIncomes?: MonthlyIncomeRecord[],
  expenses: InventoryExpense[] = [],
  cashConfig: CashConfig = { initialCashBalance: 0, baselineNetFlow: 0 }
): InventoryStats {
  let totalItemsCount = 0;
  let totalInventoryCost = 0;
  let totalInventoryValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  const lowStockItems: Equipment[] = [];

  const categoryMap: Record<string, { unitsInStock: number; totalValue: number; label: string }> = {};

  // Pre-seed default categories
  const defaultKeys = [
    'gants',
    'protege_tibias',
    'bandes',
    'protege_dents',
    'coquilles',
    'protections',
    'textile',
    'tenue_competition',
    'pantalon_combat',
    'textile_competition',
    'short_combat',
    'tenue_entrainement',
    'autres',
  ];
  defaultKeys.forEach((key) => {
    categoryMap[key] = {
      unitsInStock: 0,
      totalValue: 0,
      label: CATEGORY_CONFIG[key]?.label || key,
    };
  });

  const brandMap: Record<string, { unitsInStock: number; totalValue: number }> = {};

  equipment.forEach((item) => {
    const qty = getEquipmentTotalStock(item);
    const cost = Number(item.costPrice) || 0;
    const sell = Number(item.sellingPrice) || 0;

    totalItemsCount += qty;
    totalInventoryCost += qty * cost;
    totalInventoryValue += qty * sell;

    if (qty === 0) {
      outOfStockCount++;
      lowStockItems.push(item);
    } else if (qty <= (item.minStockAlert || 3)) {
      lowStockCount++;
      lowStockItems.push(item);
    }

    const catKey = item.category || 'autres';
    if (!categoryMap[catKey]) {
      categoryMap[catKey] = {
        unitsInStock: 0,
        totalValue: 0,
        label: CATEGORY_CONFIG[catKey]?.label || catKey,
      };
    }
    categoryMap[catKey].unitsInStock += qty;
    categoryMap[catKey].totalValue += qty * sell;

    const brand = item.brand || 'Autre';
    if (!brandMap[brand]) {
      brandMap[brand] = { unitsInStock: 0, totalValue: 0 };
    }
    brandMap[brand].unitsInStock += qty;
    brandMap[brand].totalValue += qty * sell;
  });

  // Sales aggregates
  let totalSalesRevenue = 0;
  let totalProfitEarned = 0;
  let totalUnitsSold = 0;

  const topSoldMap: Record<
    string,
    {
      equipmentId: string;
      name: string;
      category: EquipmentCategory;
      brand: string;
      unitsSold: number;
      totalRevenue: number;
      profitEarned: number;
    }
  > = {};

  sales.forEach((s) => {
    totalSalesRevenue += Number(s.totalPrice) || 0;
    totalProfitEarned += Number(s.profit) || 0;
    totalUnitsSold += Number(s.quantity) || 0;

    if (Array.isArray(s.items) && s.items.length > 0) {
      s.items.forEach((line) => {
        if (!topSoldMap[line.equipmentId]) {
          topSoldMap[line.equipmentId] = {
            equipmentId: line.equipmentId,
            name: line.equipmentName,
            category: line.category,
            brand: line.brand,
            unitsSold: 0,
            totalRevenue: 0,
            profitEarned: 0,
          };
        }
        topSoldMap[line.equipmentId].unitsSold += Number(line.quantity) || 0;
        topSoldMap[line.equipmentId].totalRevenue += Number(line.totalPrice) || 0;
        topSoldMap[line.equipmentId].profitEarned += Number(line.profit) || 0;
      });
      return;
    }

    if (!topSoldMap[s.equipmentId]) {
      topSoldMap[s.equipmentId] = {
        equipmentId: s.equipmentId,
        name: s.equipmentName,
        category: s.category,
        brand: s.brand,
        unitsSold: 0,
        totalRevenue: 0,
        profitEarned: 0,
      };
    }
    topSoldMap[s.equipmentId].unitsSold += Number(s.quantity) || 0;
    topSoldMap[s.equipmentId].totalRevenue += Number(s.totalPrice) || 0;
    topSoldMap[s.equipmentId].profitEarned += Number(s.profit) || 0;
  });

  const topSoldItems = Object.values(topSoldMap)
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 10);

  const categoryDistribution = (Object.keys(categoryMap) as EquipmentCategory[]).map((catKey) => {
    const cat = categoryMap[catKey];
    return {
      category: catKey,
      label: cat.label,
      unitsInStock: cat.unitsInStock,
      totalValue: cat.totalValue,
      percentage: totalItemsCount > 0 ? Math.round((cat.unitsInStock / totalItemsCount) * 100) : 0,
    };
  }).filter((c) => c.unitsInStock > 0);

  const brandDistribution = Object.entries(brandMap)
    .map(([brand, data]) => ({
      brand,
      unitsInStock: data.unitsInStock,
      totalValue: data.totalValue,
    }))
    .sort((a, b) => b.unitsInStock - a.unitsInStock);

  const monthlyIncomes = buildMonthlyIncomeRecords(sales, storedMonthlyIncomes || []);

  const totalInventoryExpenses = roundMoney(
    expenses.reduce((sum, e) => sum + Math.max(0, Number(e.totalCost) || 0), 0)
  );
  const totalUnitsPurchased = expenses.reduce(
    (sum, e) => sum + Math.max(0, Number(e.quantity) || 0),
    0
  );
  const netProfitAfterInvestments = roundMoney(totalProfitEarned - totalInventoryExpenses);
  const totalExtraCharges = roundMoney(
    monthlyIncomes.reduce((sum, m) => sum + Math.max(0, Number(m.extraCharges) || 0), 0)
  );
  const totalManualIncome = roundMoney(
    monthlyIncomes.reduce((sum, m) => sum + (Number(m.manualIncome) || 0), 0)
  );
  const cashSalesRevenue = roundMoney(
    sales
      .filter((s) => s.paymentMethod === 'cash')
      .reduce((sum, s) => sum + (Number(s.totalPrice) || 0), 0)
  );
  const currentNetFlow = roundMoney(
    totalSalesRevenue + totalManualIncome - totalInventoryExpenses - totalExtraCharges
  );
  const initialCashBalance = roundMoney(Number(cashConfig?.initialCashBalance) || 0);
  const cashBaselineNetFlow = roundMoney(Number(cashConfig?.baselineNetFlow) || 0);
  const cashDeltaSinceCalibration = roundMoney(currentNetFlow - cashBaselineNetFlow);
  const expectedCashInRegister = roundMoney(initialCashBalance + cashDeltaSinceCalibration);

  return {
    totalItemsCount,
    uniqueProductsCount: equipment.length,
    totalInventoryCost: roundMoney(totalInventoryCost),
    totalInventoryValue: roundMoney(totalInventoryValue),
    totalPotentialProfit: roundMoney(totalInventoryValue - totalInventoryCost),
    lowStockCount,
    outOfStockCount,
    totalSalesRevenue: roundMoney(totalSalesRevenue),
    totalProfitEarned: roundMoney(totalProfitEarned),
    totalUnitsSold,
    salesCount: sales.length,
    deletionsCount: deletions.length,
    topSoldItems,
    categoryDistribution,
    brandDistribution,
    recentSales: sales.slice(0, 8),
    lowStockItems,
    monthlyIncomes,
    totalInventoryExpenses,
    inventoryExpensesCount: expenses.length,
    totalUnitsPurchased,
    netProfitAfterInvestments,
    totalExtraCharges,
    totalManualIncome,
    initialCashBalance,
    cashBaselineNetFlow,
    cashDeltaSinceCalibration,
    ...(cashConfig?.calibratedAt ? { cashCalibratedAt: cashConfig.calibratedAt } : {}),
    cashSalesRevenue,
    expectedCashInRegister,
  };
}

export async function resetDatabase(): Promise<{
  equipment: Equipment[];
  sales: Sale[];
  deletions: DeletionLog[];
  monthlyIncomes: MonthlyIncomeRecord[];
  expenses: InventoryExpense[];
  cashConfig: CashConfig;
}> {
  const adapter = getStorageAdapter();
  await adapter.set('inventory', INITIAL_EQUIPMENT);
  await adapter.set('sales', INITIAL_SALES);
  await adapter.set('deletions', []);
  await adapter.set('expenses', []);
  const cashConfig: CashConfig = { initialCashBalance: 0, baselineNetFlow: 0 };
  await adapter.set('cash_config', cashConfig);
  const monthlyIncomes = await syncMonthlyIncomesWithSales(INITIAL_SALES, []);
  const eqWithStock = INITIAL_EQUIPMENT.map(normalizeEquipment);
  return {
    equipment: eqWithStock,
    sales: INITIAL_SALES,
    deletions: [],
    monthlyIncomes,
    expenses: [],
    cashConfig,
  };
}

export function getStorageStatus(): { provider: string; isCloud: boolean; isEphemeral: boolean } {
  const adapter = getStorageAdapter();
  return {
    provider: adapter.getProviderName(),
    isCloud: adapter.isCloud(),
    isEphemeral: Boolean(adapter.isEphemeral?.()),
  };
}

// -------------------------------------------------------------
// PACKS MANAGEMENT (GROUPING EQUIPMENTS WITH INDIVIDUAL PRICES)
// -------------------------------------------------------------

export async function getPacks(): Promise<EquipmentPack[]> {
  try {
    const adapter = getStorageAdapter();
    const raw = await adapter.get('packs');
    if (!raw || !Array.isArray(raw)) {
      return [];
    }
    return raw;
  } catch (err) {
    console.error('Error in getPacks:', err);
    return [];
  }
}

export async function savePacksList(packs: EquipmentPack[]): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.set('packs', packs);
}

export async function addPack(
  packData: Omit<EquipmentPack, 'id' | 'createdAt' | 'updatedAt'>
): Promise<EquipmentPack> {
  const packs = await getPacks();
  const now = new Date().toISOString();

  // Compute totals
  const totalOriginalPrice = packData.items.reduce(
    (sum, it) => sum + (Number(it.originalPrice) || 0) * (Number(it.quantity) || 1),
    0
  );
  const totalPackPrice = packData.items.reduce(
    (sum, it) => sum + (Number(it.packPrice) || 0) * (Number(it.quantity) || 1),
    0
  );
  const discountAmount = Math.max(0, totalOriginalPrice - totalPackPrice);
  const discountPercentage =
    totalOriginalPrice > 0 ? Math.round((discountAmount / totalOriginalPrice) * 100) : 0;

  const newPack: EquipmentPack = {
    ...packData,
    id: `pack-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    totalOriginalPrice,
    totalPackPrice,
    discountAmount,
    discountPercentage,
    createdAt: now,
    updatedAt: now,
  };

  packs.unshift(newPack);
  await savePacksList(packs);
  return newPack;
}

export async function updatePack(
  id: string,
  updates: Partial<EquipmentPack>
): Promise<EquipmentPack | null> {
  const packs = await getPacks();
  const index = packs.findIndex((p) => p.id === id);
  if (index === -1) return null;

  const current = packs[index];
  const items = updates.items || current.items;

  const totalOriginalPrice = items.reduce(
    (sum, it) => sum + (Number(it.originalPrice) || 0) * (Number(it.quantity) || 1),
    0
  );
  const totalPackPrice = items.reduce(
    (sum, it) => sum + (Number(it.packPrice) || 0) * (Number(it.quantity) || 1),
    0
  );
  const discountAmount = Math.max(0, totalOriginalPrice - totalPackPrice);
  const discountPercentage =
    totalOriginalPrice > 0 ? Math.round((discountAmount / totalOriginalPrice) * 100) : 0;

  const updated: EquipmentPack = {
    ...current,
    ...updates,
    items,
    totalOriginalPrice,
    totalPackPrice,
    discountAmount,
    discountPercentage,
    updatedAt: new Date().toISOString(),
  };

  packs[index] = updated;
  await savePacksList(packs);
  return updated;
}

export async function deletePack(id: string): Promise<boolean> {
  const packs = await getPacks();
  const filtered = packs.filter((p) => p.id !== id);
  if (filtered.length === packs.length) return false;

  await savePacksList(filtered);
  return true;
}

export async function recordPackSale(
  packId: string,
  options: {
    buyerName?: string;
    paymentMethod?: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
    variantSelections?: Record<string, { size?: string; color?: string }>;
  }
): Promise<{ sales: Sale[]; allSales: Sale[]; pack: EquipmentPack; updatedEquipment: Equipment[] }> {
  return withDbLock(async () => {
    const packs = await getPacks();
    const pack = packs.find((p) => p.id === packId);
    if (!pack) {
      throw new Error('Pack non trouvé');
    }

  const equipmentList = await getEquipment();
  const createdSales: Sale[] = [];
  const now = new Date().toISOString();

  // Validate stock for all items in the pack (with cumulative variant tracking & index/equipmentId selection support)
  const demandByVariant = new Map<string, number>();
  const resolvedPackTargets: Array<{
    packItem: PackItem;
    eq: Equipment;
    sizeIdx: number;
    colorIdx: number;
    requiredQty: number;
  }> = [];

  for (let idx = 0; idx < pack.items.length; idx++) {
    const packItem = pack.items[idx];
    const eq = equipmentList.find((e) => e.id === packItem.equipmentId);
    if (!eq) {
      throw new Error(`Article "${packItem.equipmentName}" non trouvé dans l'inventaire`);
    }

    // Support index-based key ("0", "1", ...) first so duplicate items in a pack don't collide, with equipmentId fallback
    const selectedVariant =
      options.variantSelections?.[String(idx)] ||
      options.variantSelections?.[packItem.equipmentId] ||
      {};
    const targetSizeStr =
      selectedVariant.size !== undefined ? selectedVariant.size : packItem.size;
    const targetColorStr =
      selectedVariant.color !== undefined ? selectedVariant.color : packItem.color;

    // Resolve exact size & color, or pick an in-stock color within the chosen size when color is free
    let resolved = resolveEquipmentVariantIndices(eq, targetSizeStr, targetColorStr);
    if (!resolved && targetColorStr === undefined && eq.sizes?.length) {
      const sIdx =
        targetSizeStr !== undefined
          ? eq.sizes.findIndex(
              (s) =>
                (s.size ?? '').trim().toLowerCase() === targetSizeStr.trim().toLowerCase() ||
                normalizeSizeKey(s.size) === normalizeSizeKey(targetSizeStr)
            )
          : 0;
      const validSIdx = sIdx >= 0 ? sIdx : 0;
      const inStockColorIdx = eq.sizes[validSIdx]?.colors?.findIndex(
        (c) => (Number(c.quantity) || 0) > 0
      );
      resolved = {
        sizeIdx: validSIdx,
        colorIdx: inStockColorIdx !== undefined && inStockColorIdx >= 0 ? inStockColorIdx : 0,
      };
    }

    if (!resolved) {
      throw new Error(
        `Variante introuvable pour "${eq.name}" (${[targetSizeStr, targetColorStr].filter(Boolean).join(' / ') || 'Standard'})`
      );
    }

    const targetSize = eq.sizes[resolved.sizeIdx];
    const targetColor = targetSize?.colors?.[resolved.colorIdx];
    const requiredQty = Math.max(1, Number(packItem.quantity) || 1);
    const variantKey = `${eq.id}::${resolved.sizeIdx}::${resolved.colorIdx}`;
    const nextDemand = (demandByVariant.get(variantKey) || 0) + requiredQty;
    demandByVariant.set(variantKey, nextDemand);

    const available = Number(targetColor?.quantity) || 0;
    if (available < nextDemand) {
      throw new Error(
        `Stock insuffisant pour "${eq.name}" (${targetSize?.size || 'Standard'} / ${targetColor?.color || 'Standard'}) dans le pack : ${available} disponible(s), ${nextDemand} requis`
      );
    }

    resolvedPackTargets.push({
      packItem,
      eq,
      sizeIdx: resolved.sizeIdx,
      colorIdx: resolved.colorIdx,
      requiredQty,
    });
  }

  // Deduct stock and build ONE single grouped Pack Sale
  const packLines: SaleLineItem[] = [];
  for (const { packItem, eq, sizeIdx, colorIdx, requiredQty } of resolvedPackTargets) {
    const targetSize = eq.sizes[sizeIdx];
    const targetColor = targetSize.colors[colorIdx];

    targetColor.quantity -= requiredQty;
    eq.stock = getEquipmentTotalStock(eq);
    eq.updatedAt = now;

    // Record line with the element's custom pack price
    const unitPrice = roundMoney(Number(packItem.packPrice) || 0);
    const totalPrice = roundMoney(unitPrice * requiredQty);
    const unitCost = Number(packItem.costPrice) || Number(eq.costPrice) || 0;
    const costTotal = roundMoney(unitCost * requiredQty);
    const profit = roundMoney(totalPrice - costTotal);

    packLines.push({
      equipmentId: eq.id,
      equipmentName: eq.name,
      category: eq.category,
      brand: eq.brand,
      ...(targetSize?.size ? { size: targetSize.size } : {}),
      ...(targetColor?.color !== undefined ? { color: targetColor.color } : {}),
      quantity: requiredQty,
      unitPrice,
      totalPrice,
      costPrice: unitCost,
      profit,
    });
  }

  const totalQty = packLines.reduce((sum, l) => sum + l.quantity, 0);
  const grandTotal = roundMoney(packLines.reduce((sum, l) => sum + l.totalPrice, 0));
  const grandCost = roundMoney(packLines.reduce((sum, l) => sum + l.costPrice * l.quantity, 0));
  const grandProfit = roundMoney(packLines.reduce((sum, l) => sum + l.profit, 0));
  const qtyDiv = Math.max(1, totalQty);

  const packSale: Sale = {
    id: `sale-pack-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    equipmentId: pack.id,
    equipmentName: `Pack : ${pack.name}`,
    category: 'autres',
    brand: 'Pack',
    quantity: totalQty,
    unitPrice: roundMoney(grandTotal / qtyDiv),
    totalPrice: grandTotal,
    costPrice: roundMoney(grandCost / qtyDiv),
    profit: grandProfit,
    buyerName: (options.buyerName || '').trim() || 'Client dojo',
    paymentMethod: options.paymentMethod || 'cash',
    date: now,
    notes: options.notes ? `[Pack: ${pack.name}] ${options.notes}` : `Vente du pack "${pack.name}"`,
    items: packLines,
  };

  createdSales.push(packSale);

  // Save all modified equipment and single grouped pack sale
  await saveEquipmentList(equipmentList);
  const sales = await getSales();
  sales.unshift(packSale);
  await saveSalesList(sales);

  return { sales: createdSales, allSales: sales, pack, updatedEquipment: equipmentList };
  });
}

