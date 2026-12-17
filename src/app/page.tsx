'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/Navbar';
import DashboardView from '@/components/DashboardView';
import InventoryView from '@/components/InventoryView';
import PosView from '@/components/PosView';
import SalesHistoryView from '@/components/SalesHistoryView';
import SettingsView from '@/components/SettingsView';
import EquipmentModal from '@/components/EquipmentModal';
import QuickSaleModal from '@/components/QuickSaleModal';
import DeleteConfirmModal from '@/components/DeleteConfirmModal';
import EasyHelpModal from '@/components/EasyHelpModal';
import PinLockScreen from '@/components/PinLockScreen';
import PackModal from '@/components/PackModal';
import PackSaleModal from '@/components/PackSaleModal';
import CartDrawer from '@/components/CartDrawer';
import Toast, { ToastMessage } from '@/components/Toast';
import {
  Equipment,
  Sale,
  InventoryStats,
  DeletionLog,
  EquipmentPack,
  CartItem,
  MonthlyIncomeRecord,
  InventoryExpense,
  AddExpensePayload,
  DatabaseAuditLog,
  buildMonthlyIncomeRecords,
  resolveEquipmentVariantIndices,
  getFirstInStockVariant,
  normalizeSizeKey,
} from '@/types/inventory';
import { CurrencyCode, formatCurrency } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';

const CACHE_KEYS = {
  INVENTORY: 'kickboxing_inventory_cache',
  SALES: 'kickboxing_sales_cache',
  DELETIONS: 'kickboxing_deletions_cache',
  PACKS: 'kickboxing_packs_cache',
  CART: 'kickboxing_cart_cache',
  MONTHLY_INCOMES: 'kickboxing_monthly_incomes_cache',
  EXPENSES: 'kickboxing_expenses_cache',
  AUDIT_LOGS: 'kickboxing_audit_logs_cache',
};

function saveLocalCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

function loadLocalCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function markUserEdits(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('kickboxing_has_user_edits', 'true');
    localStorage.setItem('kickboxing_last_edit_time', String(Date.now()));
  } catch {}
}

export default function Home() {
  const { tr } = useLanguage();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventory' | 'pos' | 'sales' | 'settings'>('dashboard');
  const [currency, setCurrency] = useState<CurrencyCode>('MAD');
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [deletions, setDeletions] = useState<DeletionLog[]>([]);
  const [packs, setPacks] = useState<EquipmentPack[]>([]);
  const [monthlyIncomes, setMonthlyIncomes] = useState<MonthlyIncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<InventoryExpense[]>([]);
  const [auditLogs, setAuditLogs] = useState<DatabaseAuditLog[]>([]);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Cloud & Storage Engine State
  const [storageStatus, setStorageStatus] = useState<{ provider: string; isCloud: boolean }>({
    provider: 'Détection...',
    isCloud: false,
  });

  // Subtab for sales/expenses/audit/deletions history
  const [historySubTab, setHistorySubTab] = useState<'sales' | 'expenses' | 'audit' | 'deletions'>('sales');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Equipment | null>(null);
  const [saleItem, setSaleItem] = useState<Equipment | null>(null);
  const [itemToDelete, setItemToDelete] = useState<Equipment | null>(null);

  // Pack Modals state
  const [isPackModalOpen, setIsPackModalOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<EquipmentPack | null>(null);
  const [preSelectedPackItems, setPreSelectedPackItems] = useState<Equipment[]>([]);
  const [sellingPack, setSellingPack] = useState<EquipmentPack | null>(null);

  // Panier / Multi-Item Cart state (User Request: group items to sell in 1 step with custom element prices)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCartHydrated, setIsCartHydrated] = useState<boolean>(false);

  // 1. Hydrate cart from localStorage immediately on mount
  useEffect(() => {
    try {
      const cachedCart = loadLocalCache<CartItem[]>(CACHE_KEYS.CART);
      if (cachedCart && Array.isArray(cachedCart) && cachedCart.length > 0) {
        setCart(cachedCart);
      }
    } catch (err) {
      console.error('Failed to load cart cache:', err);
    } finally {
      setIsCartHydrated(true);
    }
  }, []);

  // 2. Persist cart to localStorage whenever it changes (guarded so initial [] never wipes cache)
  useEffect(() => {
    if (!isCartHydrated) return;
    saveLocalCache(CACHE_KEYS.CART, cart);
  }, [cart, isCartHydrated]);

  // 3. Multi-tab synchronization (storage event)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === CACHE_KEYS.CART) {
        try {
          const updated = e.newValue ? JSON.parse(e.newValue) : [];
          if (Array.isArray(updated)) {
            setCart(updated);
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // 4. Validate cart stock against refreshed inventory to prevent out-of-stock discrepancies
  useEffect(() => {
    if (!isCartHydrated || equipment.length === 0 || cart.length === 0) return;
    setCart((prev) => {
      let modified = false;
      const updated = prev.map((cItem) => {
        const liveEquip = equipment.find((e) => e.id === cItem.equipment.id);
        if (!liveEquip) return cItem;

        let liveMaxStock = liveEquip.stock ?? 0;
        const resolved = resolveEquipmentVariantIndices(liveEquip, cItem.size, cItem.color);
        if (resolved) {
          liveMaxStock = Number(liveEquip.sizes[resolved.sizeIdx]?.colors[resolved.colorIdx]?.quantity) || 0;
        }

        const validQuantity = Math.max(1, Math.min(cItem.quantity, liveMaxStock > 0 ? liveMaxStock : 1));
        if (validQuantity !== cItem.quantity || liveMaxStock !== cItem.maxStock) {
          modified = true;
          return {
            ...cItem,
            quantity: validQuantity,
            maxStock: liveMaxStock,
            equipment: liveEquip,
          };
        }
        return cItem;
      });
      return modified ? updated : prev;
    });
  }, [equipment, isCartHydrated, cart.length]);

  // Security PIN Lock & 10-minute Inactivity Tracking
  const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [lockReason, setLockReason] = useState<'initial' | 'inactivity' | 'manual'>('initial');
  const [authChecked, setAuthChecked] = useState(false);

  // Check initial session from sessionStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const token = sessionStorage.getItem('kickbox_auth_token');
      const lastActive = Number(sessionStorage.getItem('kickbox_last_active') || 0);
      const now = Date.now();

      if (token && lastActive && now - lastActive < INACTIVITY_TIMEOUT_MS) {
        setIsUnlocked(true);
        sessionStorage.setItem('kickbox_last_active', String(now));
      } else {
        setIsUnlocked(false);
        if (token && lastActive && now - lastActive >= INACTIVITY_TIMEOUT_MS) {
          setLockReason('inactivity');
        }
      }
    }
    setAuthChecked(true);
  }, [INACTIVITY_TIMEOUT_MS]);

  // Continuous Inactivity Tracking (resets on user interactions, locks after 10 min)
  useEffect(() => {
    if (!isUnlocked) return;

    const updateActivity = () => {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('kickbox_last_active', String(Date.now()));
      }
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, updateActivity, { passive: true }));

    const interval = setInterval(() => {
      if (typeof window !== 'undefined') {
        const lastActive = Number(sessionStorage.getItem('kickbox_last_active') || Date.now());
        if (Date.now() - lastActive >= INACTIVITY_TIMEOUT_MS) {
          sessionStorage.removeItem('kickbox_auth_token');
          setLockReason('inactivity');
          setIsUnlocked(false);
        }
      }
    }, 4000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, updateActivity));
      clearInterval(interval);
    };
  }, [isUnlocked, INACTIVITY_TIMEOUT_MS]);

  const handleManualLock = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('kickbox_auth_token');
    }
    setLockReason('manual');
    setIsUnlocked(false);
  };

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshAuditLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/audit-logs');
      const data = await res.json();
      if (data.success && Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
        saveLocalCache(CACHE_KEYS.AUDIT_LOGS, data.auditLogs);
      }
    } catch {
      // silent fallback
    }
  }, []);

  const handleClearAuditLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/audit-logs', { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setAuditLogs([]);
      saveLocalCache(CACHE_KEYS.AUDIT_LOGS, []);
      addToast('info', tr('Journal des transactions vidé.', 'تم مسح سجل المعاملات.'));
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors du nettoyage du journal', 'خطأ أثناء مسح السجل'));
    }
  }, [addToast, tr]);

  // Fetch initial data (loads cached data immediately, then syncs with API)
  const fetchData = useCallback(async () => {
    // 1. Immediately hydrate from cache so user sees their data with 0 latency
    const cachedInv = loadLocalCache<Equipment[]>(CACHE_KEYS.INVENTORY);
    const cachedSales = loadLocalCache<Sale[]>(CACHE_KEYS.SALES);
    const cachedDel = loadLocalCache<DeletionLog[]>(CACHE_KEYS.DELETIONS);
    const cachedPacks = loadLocalCache<EquipmentPack[]>(CACHE_KEYS.PACKS);
    const cachedCart = loadLocalCache<CartItem[]>(CACHE_KEYS.CART);
    const cachedMonthly = loadLocalCache<MonthlyIncomeRecord[]>(CACHE_KEYS.MONTHLY_INCOMES);
    const cachedExpenses = loadLocalCache<InventoryExpense[]>(CACHE_KEYS.EXPENSES);
    const cachedAudit = loadLocalCache<DatabaseAuditLog[]>(CACHE_KEYS.AUDIT_LOGS);
    const hasLocalEdits = typeof window !== 'undefined' && localStorage.getItem('kickboxing_has_user_edits') === 'true';

    if (cachedInv && cachedInv.length > 0) {
      setEquipment(cachedInv);
    }
    if (cachedSales) setSales(cachedSales);
    if (cachedDel) setDeletions(cachedDel);
    if (cachedPacks) setPacks(cachedPacks);
    if (cachedCart && Array.isArray(cachedCart)) setCart(cachedCart);
    if (cachedMonthly && Array.isArray(cachedMonthly)) setMonthlyIncomes(cachedMonthly);
    if (cachedExpenses && Array.isArray(cachedExpenses)) setExpenses(cachedExpenses);
    if (cachedAudit && Array.isArray(cachedAudit)) setAuditLogs(cachedAudit);

    try {
      const invRes = await fetch('/api/inventory');
      const invData = await invRes.json();

      if (invData.success) {
        const isCloudActive = Boolean(invData.isCloud);
        const isEphemeralServer = Boolean(invData.isEphemeral);
        setStorageStatus({
          provider: invData.provider || (isCloudActive ? 'Upstash Redis Cloud' : 'Local / Serverless'),
          isCloud: isCloudActive,
        });

        // Only restore from browser cache if running on an ephemeral /tmp serverless instance that cold-started empty
        const serverLooksColdReset =
          isEphemeralServer &&
          !isCloudActive &&
          hasLocalEdits &&
          cachedInv &&
          cachedInv.length > 0 &&
          (!Array.isArray(invData.sales) || invData.sales.length === 0) &&
          Array.isArray(cachedSales) &&
          cachedSales.length > 0;

        if (serverLooksColdReset) {
          setEquipment(cachedInv);
          try {
            const backupRes = await fetch('/api/backup', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                equipment: cachedInv,
                sales: cachedSales || [],
                packs: cachedPacks || [],
                deletions: cachedDel || [],
                monthlyIncomes: cachedMonthly || undefined,
                expenses: cachedExpenses || [],
              }),
            });
            const backupData = await backupRes.json();
            if (backupData.success && backupData.stats) {
              setStats(backupData.stats);
            } else {
              setStats(invData.stats);
            }
          } catch {
            setStats(invData.stats);
          }
        } else {
          // Local disk (data/) and Upstash Cloud are both persistent: server is source of truth & ALWAYS set stats!
          setEquipment(invData.equipment);
          setStats(invData.stats);
          saveLocalCache(CACHE_KEYS.INVENTORY, invData.equipment);

          if (Array.isArray(invData.sales)) {
            setSales(invData.sales);
            saveLocalCache(CACHE_KEYS.SALES, invData.sales);
          }
          if (Array.isArray(invData.deletions)) {
            setDeletions(invData.deletions);
            saveLocalCache(CACHE_KEYS.DELETIONS, invData.deletions);
          }
          if (Array.isArray(invData.packs)) {
            setPacks(invData.packs);
            saveLocalCache(CACHE_KEYS.PACKS, invData.packs);
          }
          if (Array.isArray(invData.monthlyIncomes)) {
            setMonthlyIncomes(invData.monthlyIncomes);
            saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, invData.monthlyIncomes);
          }
          if (Array.isArray(invData.expenses)) {
            setExpenses(invData.expenses);
            saveLocalCache(CACHE_KEYS.EXPENSES, invData.expenses);
          }
          if (Array.isArray(invData.auditLogs)) {
            setAuditLogs(invData.auditLogs);
            saveLocalCache(CACHE_KEYS.AUDIT_LOGS, invData.auditLogs);
          }
        }
      }
    } catch (err) {
      console.error('Fetch error:', err);
      if (!cachedInv || cachedInv.length === 0) {
        addToast('error', tr('Erreur de connexion. Mode local actif.', 'خطأ في الاتصال. الوضع المحلي نشط.'));
      }
    } finally {
      setLoading(false);
    }
  }, [addToast, tr]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Automatically keep local monthlyIncomes cache synchronized whenever sales change
  useEffect(() => {
    if (loading) return;
    setMonthlyIncomes((prev) => {
      const synced = buildMonthlyIncomeRecords(sales, prev);
      saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, synced);
      return JSON.stringify(prev) === JSON.stringify(synced) ? prev : synced;
    });
  }, [sales, loading]);

  const handleSaveMonthlyAdjustment = useCallback(
    async (payload: {
      monthKey: string;
      manualIncome: number;
      extraCharges: number;
      notes?: string;
    }) => {
      try {
        const res = await fetch('/api/monthly-income', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (Array.isArray(data.monthlyIncomes)) {
          setMonthlyIncomes(data.monthlyIncomes);
          saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
        }
        if (data.stats) {
          setStats(data.stats);
        }
        markUserEdits();
        refreshAuditLogs();
        addToast(
          'success',
          tr(
            `📊 Bilan du mois (${payload.monthKey}) enregistré avec succès`,
            `📊 تم حفظ الحصيلة الشهرية (${payload.monthKey}) بنجاح`
          )
        );
      } catch (err: any) {
        addToast(
          'error',
          err.message || tr('Erreur lors de la sauvegarde du bilan mensuel', 'خطأ أثناء حفظ الحصيلة الشهرية')
        );
        throw err;
      }
    },
    [addToast, refreshAuditLogs, tr]
  );

  // Inventory Purchase Expenses & La Caisse Handlers
  const handleAddExpense = useCallback(
    async (payload: AddExpensePayload) => {
      try {
        const res = await fetch('/api/expenses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (Array.isArray(data.expenses)) {
          setExpenses(data.expenses);
          saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
        }
        if (data.stats) setStats(data.stats);
        markUserEdits();
        refreshAuditLogs();
        addToast(
          'success',
          tr(
            `💸 Dépense enregistrée : ${payload.quantity}× ${payload.equipmentName} (${formatCurrency(
              payload.quantity * payload.unitCost,
              currency
            )})`,
            `💸 تم تسجيل المصروف: ${payload.quantity}× ${payload.equipmentName} (${formatCurrency(
              payload.quantity * payload.unitCost,
              currency
            )})`
          )
        );
      } catch (err: any) {
        addToast(
          'error',
          err.message || tr("Erreur lors de l'ajout de la dépense", 'خطأ أثناء إضافة المصروف')
        );
        throw err;
      }
    },
    [currency, addToast, refreshAuditLogs, tr]
  );

  const handleImportExpensesFromInventory = useCallback(
    async (items: AddExpensePayload[]) => {
      try {
        const res = await fetch('/api/expenses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (Array.isArray(data.expenses)) {
          setExpenses(data.expenses);
          saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
        }
        if (data.stats) setStats(data.stats);
        markUserEdits();
        refreshAuditLogs();
        addToast(
          'success',
          tr(
            `✅ ${items.length} achat(s) importé(s) dans le graphique des dépenses !`,
            `✅ تم استيراد ${items.length} مشتريات إلى سجل المصاريف!`
          )
        );
      } catch (err: any) {
        addToast(
          'error',
          err.message || tr("Erreur lors de l'import des dépenses", 'خطأ أثناء استيراد المصاريف')
        );
        throw err;
      }
    },
    [addToast, refreshAuditLogs, tr]
  );

  const handleDeleteExpense = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (Array.isArray(data.expenses)) {
          setExpenses(data.expenses);
          saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
        }
        if (data.stats) setStats(data.stats);
        markUserEdits();
        refreshAuditLogs();
        addToast(
          'info',
          tr('🗑️ Dépense supprimée et caisse recalculée', '🗑️ تم حذف المصروف وإعادة حساب الصندوق')
        );
      } catch (err: any) {
        addToast(
          'error',
          err.message || tr('Erreur lors de la suppression de la dépense', 'خطأ أثناء حذف المصروف')
        );
        throw err;
      }
    },
    [addToast, refreshAuditLogs, tr]
  );

  const handleSetInitialCashBalance = useCallback(
    async (amount: number) => {
      try {
        const res = await fetch('/api/cash-config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (data.stats) setStats(data.stats);
        markUserEdits();
        refreshAuditLogs();
        addToast(
          'success',
          tr(
            `💰 Caisse calibrée à ${formatCurrency(data.initialCashBalance, currency)} — suivi dynamique activé`,
            `💰 تمت معايرة الصندوق عند ${formatCurrency(data.initialCashBalance, currency)} — التتبع التلقائي مفعّل`
          )
        );
      } catch (err: any) {
        addToast(
          'error',
          err.message || tr('Erreur lors de la mise à jour de la caisse', 'خطأ أثناء تحديث الصندوق')
        );
        throw err;
      }
    },
    [currency, addToast, refreshAuditLogs, tr]
  );

  // Load / Save preferred currency
  useEffect(() => {
    const savedCurrency = localStorage.getItem('kickboxing_currency') as CurrencyCode;
    if (savedCurrency) {
      setCurrency(savedCurrency);
    }
  }, []);

  const handleSetCurrency = (c: CurrencyCode) => {
    setCurrency(c);
    localStorage.setItem('kickboxing_currency', c);
  };

  // CRUD Handlers
  const handleSaveEquipment = async (
    itemData: Partial<Equipment> & { recordExpense?: boolean }
  ) => {
    try {
      if (editingItem) {
        // Edit PUT
        const res = await fetch(`/api/inventory/${editingItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(itemData),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        setEquipment((prev) => {
          const updated = prev.map((i) => (i.id === editingItem.id ? data.item : i));
          saveLocalCache(CACHE_KEYS.INVENTORY, updated);
          return updated;
        });
        if (Array.isArray(data.expenses)) {
          setExpenses(data.expenses);
          saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
        }
        markUserEdits();
        refreshAuditLogs();
        setStats(data.stats);
        if (data.addedExpense) {
          addToast(
            'success',
            tr(
              `✏️ "${data.item.name}" mis à jour · Dépense achat enregistrée : −${formatCurrency(
                data.addedExpense.totalCost,
                currency
              )}`,
              `✏️ تم تحديث "${data.item.name}" · تم تسجيل مصروف شراء: −${formatCurrency(
                data.addedExpense.totalCost,
                currency
              )}`
            )
          );
        } else {
          addToast(
            'success',
            tr(
              `✏️ "${data.item.name}" mis à jour avec succès`,
              `✏️ تم تحديث "${data.item.name}" بنجاح`
            )
          );
        }
      } else {
        // Add POST
        const res = await fetch('/api/inventory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(itemData),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        setEquipment((prev) => {
          const updated = [data.item, ...prev];
          saveLocalCache(CACHE_KEYS.INVENTORY, updated);
          return updated;
        });
        if (Array.isArray(data.expenses)) {
          setExpenses(data.expenses);
          saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
        }
        markUserEdits();
        refreshAuditLogs();
        setStats(data.stats);
        if (data.addedExpense) {
          addToast(
            'success',
            tr(
              `✅ "${data.item.name}" ajouté · Dépense achat : −${formatCurrency(
                data.addedExpense.totalCost,
                currency
              )}`,
              `✅ تمت إضافة "${data.item.name}" · مصروف الشراء: −${formatCurrency(
                data.addedExpense.totalCost,
                currency
              )}`
            )
          );
        } else {
          addToast(
            'success',
            tr(
              `✅ Nouvel équipement "${data.item.name}" ajouté avec succès`,
              `✅ تمت إضافة المعدة الجديدة "${data.item.name}" بنجاح`
            )
          );
        }
      }
      setEditingItem(null);
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de l’enregistrement', 'خطأ أثناء الحفظ'));
      throw err;
    }
  };

  const handleConfirmDelete = async (id: string, name: string, reason: string) => {
    try {
      const res = await fetch(`/api/inventory/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      const updated = equipment.filter((i) => i.id !== id);
      setEquipment(updated);
      saveLocalCache(CACHE_KEYS.INVENTORY, updated);
      markUserEdits();
      refreshAuditLogs();
      if (data.deletedLog) {
        const updatedDel = [data.deletedLog, ...deletions];
        setDeletions(updatedDel);
        saveLocalCache(CACHE_KEYS.DELETIONS, updatedDel);
      }
      setStats(data.stats);
      addToast(
        'info',
        tr(
          `🗑️ "${name}" supprimé et archivé dans le journal des suppressions`,
          `🗑️ تم حذف "${name}" ونقله إلى سلة المحذوفات`
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la suppression', 'خطأ أثناء الحذف'));
      throw err;
    }
  };

  const handleRestoreDeletedItem = async (deletionId: string) => {
    try {
      const res = await fetch(`/api/deletions/${deletionId}/restore`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      const updated = [data.item, ...equipment];
      setEquipment(updated);
      saveLocalCache(CACHE_KEYS.INVENTORY, updated);
      markUserEdits();
      refreshAuditLogs();
      const updatedDel = deletions.filter((d) => d.id !== deletionId);
      setDeletions(updatedDel);
      saveLocalCache(CACHE_KEYS.DELETIONS, updatedDel);
      setStats(data.stats);
      addToast(
        'success',
        tr(
          `🔄 "${data.item.name}" restauré avec succès dans l'inventaire actif !`,
          `🔄 تمت استعادة "${data.item.name}" إلى المخزون النشط بنجاح!`
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la restauration', 'خطأ أثناء الاستعادة'));
      throw err;
    }
  };

  const handleDuplicateEquipment = async (item: Equipment) => {
    try {
      const duplicatePayload = {
        name: `${item.name} (Copie)`,
        category: item.category,
        brand: item.brand,
        model: item.model,
        sizes: JSON.parse(JSON.stringify(item.sizes || [])),
        minStockAlert: item.minStockAlert,
        costPrice: item.costPrice,
        sellingPrice: item.sellingPrice,
        description: item.description,
        recordExpense: false,
      };

      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(duplicatePayload),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      const updated = [data.item, ...equipment];
      setEquipment(updated);
      saveLocalCache(CACHE_KEYS.INVENTORY, updated);
      markUserEdits();
      refreshAuditLogs();
      setStats(data.stats);
      addToast('success', tr(`Copie créée: "${data.item.name}"`, `تم إنشاء نسخة: "${data.item.name}"`));
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la duplication', 'خطأ أثناء التكرار'));
    }
  };

  const handleAdjustStock = async (
    id: string,
    delta: number,
    variant?: { size?: string; color?: string }
  ) => {
    try {
      const res = await fetch(`/api/inventory/${id}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta, size: variant?.size, color: variant?.color }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      const updated = equipment.map((i) => (i.id === id ? data.item : i));
      setEquipment(updated);
      saveLocalCache(CACHE_KEYS.INVENTORY, updated);
      if (Array.isArray(data.expenses)) {
        setExpenses(data.expenses);
        saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
      }
      markUserEdits();
      refreshAuditLogs();
      setStats(data.stats);
      const sign = delta > 0 ? `+${delta}` : `${delta}`;
      const detail = variant?.color ? ` (${[variant.size, variant.color].filter(Boolean).join(' - ')})` : '';
      if (data.addedExpense) {
        addToast(
          'info',
          tr(
            `Stock ajusté (${sign} pcs)${detail} · Dépense achat : −${formatCurrency(
              data.addedExpense.totalCost,
              currency
            )}`,
            `تم تعديل المخزون (${sign} قطعة)${detail} · مصروف شراء: −${formatCurrency(
              data.addedExpense.totalCost,
              currency
            )}`
          )
        );
      } else {
        addToast(
          'info',
          tr(
            `Stock ajusté (${sign} pcs)${detail} pour ${data.item.name}`,
            `تم تعديل المخزون (${sign} قطعة)${detail} لـ ${data.item.name}`
          )
        );
      }
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur d’ajustement de stock', 'خطأ أثناء تعديل المخزون'));
    }
  };

  const handleRecordSale = async (saleData: {
    equipmentId: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPrice: number;
    buyerName: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
  }) => {
    try {
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      setSales((prev) => {
        const updatedSales = [data.sale, ...prev];
        saveLocalCache(CACHE_KEYS.SALES, updatedSales);
        return updatedSales;
      });
      setEquipment((prev) => {
        const updatedEq = prev.map((i) =>
          i.id === data.updatedEquipment.id ? data.updatedEquipment : i
        );
        saveLocalCache(CACHE_KEYS.INVENTORY, updatedEq);
        return updatedEq;
      });
      if (Array.isArray(data.monthlyIncomes)) {
        setMonthlyIncomes(data.monthlyIncomes);
        saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
      }
      markUserEdits();
      refreshAuditLogs();
      setStats(data.stats);
      addToast(
        'success',
        tr(
          `Vente enregistrée : ${data.sale.quantity}x ${data.sale.equipmentName}`,
          `تم تسجيل البيع: ${data.sale.quantity}× ${data.sale.equipmentName}`
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la vente', 'خطأ أثناء تسجيل البيع'));
      throw err;
    }
  };

  const handleRefundSale = async (saleId: string) => {
    try {
      const res = await fetch(`/api/sales/${saleId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      if (Array.isArray(data.equipment)) {
        setEquipment(data.equipment);
        saveLocalCache(CACHE_KEYS.INVENTORY, data.equipment);
      }
      if (Array.isArray(data.sales)) {
        setSales(data.sales);
        saveLocalCache(CACHE_KEYS.SALES, data.sales);
      }
      if (Array.isArray(data.monthlyIncomes)) {
        setMonthlyIncomes(data.monthlyIncomes);
        saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
      }
      if (data.stats) {
        setStats(data.stats);
      } else {
        await fetchData();
      }
      markUserEdits();
      refreshAuditLogs();
      addToast('info', tr('Vente annulée. Le stock a été réintégré.', 'تم إلغاء البيع وإعادة المخزون.'));
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors du remboursement', 'خطأ أثناء الإلغاء'));
      throw err;
    }
  };

  const handleRefundSalesBatch = async (saleIds: string[]) => {
    try {
      const res = await fetch('/api/sales', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleIds }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      if (Array.isArray(data.equipment)) {
        setEquipment(data.equipment);
        saveLocalCache(CACHE_KEYS.INVENTORY, data.equipment);
      }
      if (Array.isArray(data.sales)) {
        setSales(data.sales);
        saveLocalCache(CACHE_KEYS.SALES, data.sales);
      }
      if (Array.isArray(data.monthlyIncomes)) {
        setMonthlyIncomes(data.monthlyIncomes);
        saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
      }
      if (data.stats) {
        setStats(data.stats);
      }
      markUserEdits();
      refreshAuditLogs();
      addToast(
        'info',
        tr(
          'Vente groupée annulée. Tout le stock a été réintégré.',
          'تم إلغاء عملية البيع المجمّعة وإعادة كامل المخزون.'
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors du remboursement', 'خطأ أثناء الإلغاء'));
      throw err;
    }
  };

  const handleResetDatabase = async () => {
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      setEquipment(data.equipment);
      setSales(data.sales);
      setDeletions(data.deletions || []);
      const nextMonthly = Array.isArray(data.monthlyIncomes) ? data.monthlyIncomes : [];
      setMonthlyIncomes(nextMonthly);
      const nextExpenses = Array.isArray(data.expenses) ? data.expenses : [];
      setExpenses(nextExpenses);
      setStats(data.stats);
      saveLocalCache(CACHE_KEYS.INVENTORY, data.equipment);
      saveLocalCache(CACHE_KEYS.SALES, data.sales);
      saveLocalCache(CACHE_KEYS.DELETIONS, data.deletions || []);
      saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, nextMonthly);
      saveLocalCache(CACHE_KEYS.EXPENSES, nextExpenses);
      if (Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
        saveLocalCache(CACHE_KEYS.AUDIT_LOGS, data.auditLogs);
      }
      addToast(
        'success',
        tr(
          'Base de données réinitialisée au stock officiel kickboxing !',
          'تمت إعادة ضبط قاعدة البيانات إلى القيم الافتراضية!'
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur de réinitialisation', 'خطأ أثناء إعادة الضبط'));
      throw err;
    }
  };

  const handleImportDatabase = async (importedData: {
    equipment: Equipment[];
    sales: Sale[];
    packs?: EquipmentPack[];
    deletions?: DeletionLog[];
    monthlyIncomes?: MonthlyIncomeRecord[];
    expenses?: InventoryExpense[];
  }) => {
    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(importedData),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      setEquipment(data.equipment);
      setSales(data.sales);
      if (Array.isArray(data.packs)) {
        setPacks(data.packs);
        saveLocalCache(CACHE_KEYS.PACKS, data.packs);
      }
      if (Array.isArray(data.deletions)) {
        setDeletions(data.deletions);
        saveLocalCache(CACHE_KEYS.DELETIONS, data.deletions);
      }
      if (Array.isArray(data.monthlyIncomes)) {
        setMonthlyIncomes(data.monthlyIncomes);
        saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
      }
      if (Array.isArray(data.expenses)) {
        setExpenses(data.expenses);
        saveLocalCache(CACHE_KEYS.EXPENSES, data.expenses);
      }
      if (Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
        saveLocalCache(CACHE_KEYS.AUDIT_LOGS, data.auditLogs);
      }
      setStats(data.stats);
      saveLocalCache(CACHE_KEYS.INVENTORY, data.equipment);
      saveLocalCache(CACHE_KEYS.SALES, data.sales);
      addToast('success', tr('Import JSON complété avec succès !', 'تم استيراد نسخة JSON بنجاح!'));
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de l’importation', 'خطأ أثناء الاستيراد'));
      throw err;
    }
  };

  // Pack Handlers
  const handleSavePack = async (packData: Partial<EquipmentPack>) => {
    try {
      if (editingPack) {
        // Edit PUT
        const res = await fetch(`/api/packs/${editingPack.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(packData),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        const updated = packs.map((p) => (p.id === editingPack.id ? data.pack : p));
        setPacks(updated);
        saveLocalCache(CACHE_KEYS.PACKS, updated);
        markUserEdits();
        refreshAuditLogs();
        addToast('success', tr(`✏️ Pack "${data.pack.name}" mis à jour avec succès`, `✏️ تم تحديث الحزمة "${data.pack.name}" بنجاح`));
      } else {
        // Add POST
        const res = await fetch('/api/packs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(packData),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        const updated = [data.pack, ...packs];
        setPacks(updated);
        saveLocalCache(CACHE_KEYS.PACKS, updated);
        markUserEdits();
        refreshAuditLogs();
        addToast('success', tr(`📦 Pack "${data.pack.name}" créé avec succès`, `📦 تم إنشاء الحزمة "${data.pack.name}" بنجاح`));
      }
      setEditingPack(null);
      setPreSelectedPackItems([]);
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la sauvegarde du pack', 'خطأ أثناء حفظ الحزمة'));
      throw err;
    }
  };

  const handleDeletePack = async (pack: EquipmentPack) => {
    const confirmed = window.confirm(
      tr(
        `Êtes-vous sûr de vouloir supprimer le pack "${pack.name}" ?\n(Les équipements qui le composent restent intacts dans votre inventaire)`,
        `هل أنت متأكد من حذف الحزمة "${pack.name}"؟\n(المعدات المكونة لها ستبقى سليمة في المخزون)`
      )
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/packs/${pack.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      const updated = packs.filter((p) => p.id !== pack.id);
      setPacks(updated);
      saveLocalCache(CACHE_KEYS.PACKS, updated);
      markUserEdits();
      refreshAuditLogs();
      addToast('info', tr(`🗑️ Pack "${pack.name}" supprimé`, `🗑️ تم حذف الحزمة "${pack.name}"`));
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la suppression du pack', 'خطأ أثناء حذف الحزمة'));
    }
  };

  const handleSellPack = async (saleData: {
    packId: string;
    buyerName?: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
    variantSelections?: Record<string, { size?: string; color?: string }>;
  }) => {
    try {
      const res = await fetch(`/api/packs/${saleData.packId}/sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      if (Array.isArray(data.updatedEquipment)) {
        setEquipment(data.updatedEquipment);
        saveLocalCache(CACHE_KEYS.INVENTORY, data.updatedEquipment);
      }
      if (Array.isArray(data.allSales)) {
        setSales(data.allSales);
        saveLocalCache(CACHE_KEYS.SALES, data.allSales);
      } else if (Array.isArray(data.sales)) {
        setSales((prev) => {
          const combined = [...data.sales, ...prev];
          saveLocalCache(CACHE_KEYS.SALES, combined);
          return combined;
        });
      }
      if (Array.isArray(data.monthlyIncomes)) {
        setMonthlyIncomes(data.monthlyIncomes);
        saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
      }
      if (data.stats) {
        setStats(data.stats);
      }
      markUserEdits();
      refreshAuditLogs();
      const targetPack = packs.find((p) => p.id === saleData.packId);
      const packNameLabel = data.packName || targetPack?.name || 'Pack';
      const packTotalVal = data.totalPackPrice ?? targetPack?.totalPackPrice ?? 0;
      addToast(
        'success',
        tr(
          `🎉 Vente de pack enregistrée : "${packNameLabel}" (${formatCurrency(packTotalVal, currency)})`,
          `🎉 تم تسجيل بيع الحزمة: "${packNameLabel}" (${formatCurrency(packTotalVal, currency)})`
        )
      );
    } catch (err: any) {
      addToast('error', err.message || tr('Erreur lors de la vente du pack', 'خطأ أثناء بيع الحزمة'));
      throw err;
    }
  };

  // =========================================================================
  // PANIER / MULTI-ITEM CART HANDLERS (Add multiple items & sell in 1 step)
  // =========================================================================
  const handleAddToCart = useCallback(
    (
      item: Equipment,
      variant?: {
        size?: string;
        color?: string;
        quantity?: number;
        unitPrice?: number;
        maxStock?: number;
      }
    ) => {
      const size = variant?.size;
      const color = variant?.color;
      const quantityToAdd = variant?.quantity || 1;
      const unitPrice = variant?.unitPrice !== undefined ? variant.unitPrice : item.sellingPrice;
      const maxStock =
        variant?.maxStock !== undefined
          ? variant.maxStock
          : item.stock !== undefined
          ? item.stock
          : 999;

      const lineId = `${item.id}::${normalizeSizeKey(size)}::${(color ?? '').trim().toLowerCase()}`;

      setCart((prev) => {
        const existing = prev.find((c) => c.cartLineId === lineId);
        let updated: CartItem[];

        if (existing) {
          const newQty = Math.min(maxStock, existing.quantity + quantityToAdd);
          updated = prev.map((c) =>
            c.cartLineId === lineId
              ? {
                  ...c,
                  quantity: newQty,
                  unitPrice: variant?.unitPrice !== undefined ? variant.unitPrice : c.unitPrice,
                }
              : c
          );
        } else {
          updated = [
            ...prev,
            {
              cartLineId: lineId,
              equipment: item,
              size,
              color,
              quantity: Math.min(maxStock, quantityToAdd),
              unitPrice,
              originalPrice: item.sellingPrice || unitPrice,
              costPrice: item.costPrice || 0,
              maxStock,
            },
          ];
        }

        saveLocalCache(CACHE_KEYS.CART, updated);
        return updated;
      });

      addToast(
        'success',
        tr(
          `🛒 "${item.name}" ajouté au panier (${formatCurrency(unitPrice * quantityToAdd, currency)})`,
          `🛒 تمت إضافة "${item.name}" إلى السلة (${formatCurrency(unitPrice * quantityToAdd, currency)})`
        )
      );
    },
    [currency, addToast, tr]
  );

  const handleAddBatchToCart = useCallback(
    (itemsToAdd: Equipment[]) => {
      if (itemsToAdd.length === 0) return;

      setCart((prev) => {
        let current = [...prev];

        for (const item of itemsToAdd) {
          const firstAvail = getFirstInStockVariant(item);
          if (firstAvail.quantity <= 0) continue;

          const firstSize = firstAvail.size;
          const firstColor = firstAvail.color;
          const maxStock = firstAvail.quantity;
          const lineId = `${item.id}::${normalizeSizeKey(firstSize)}::${(firstColor ?? '').trim().toLowerCase()}`;

          const existingIndex = current.findIndex((c) => c.cartLineId === lineId);
          if (existingIndex !== -1) {
            current[existingIndex] = {
              ...current[existingIndex],
              quantity: Math.min(maxStock, current[existingIndex].quantity + 1),
            };
          } else {
            current.push({
              cartLineId: lineId,
              equipment: item,
              size: firstSize,
              color: firstColor,
              quantity: 1,
              unitPrice: item.sellingPrice,
              originalPrice: item.sellingPrice,
              costPrice: item.costPrice || 0,
              maxStock,
            });
          }
        }

        saveLocalCache(CACHE_KEYS.CART, current);
        return current;
      });

      addToast(
        'success',
        tr(
          `🛒 ${itemsToAdd.length} article(s) ajouté(s) au panier`,
          `🛒 تمت إضافة ${itemsToAdd.length} منتج(ات) إلى السلة`
        )
      );
    },
    [addToast, tr]
  );

  const handleUpdateCartItemQuantity = useCallback((cartLineId: string, delta: number) => {
    setCart((prev) => {
      const updated = prev
        .map((item) => {
          if (item.cartLineId === cartLineId) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            if (nextQty > item.maxStock) return item;
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];

      saveLocalCache(CACHE_KEYS.CART, updated);
      return updated;
    });
  }, []);

  const handleUpdateCartItemPrice = useCallback((cartLineId: string, newPrice: number) => {
    setCart((prev) => {
      const updated = prev.map((item) =>
        item.cartLineId === cartLineId ? { ...item, unitPrice: Math.max(0, newPrice) } : item
      );
      saveLocalCache(CACHE_KEYS.CART, updated);
      return updated;
    });
  }, []);

  const handleRemoveFromCart = useCallback((cartLineId: string) => {
    setCart((prev) => {
      const updated = prev.filter((item) => item.cartLineId !== cartLineId);
      saveLocalCache(CACHE_KEYS.CART, updated);
      return updated;
    });
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
    saveLocalCache(CACHE_KEYS.CART, []);
  }, []);

  const handleCheckoutCart = useCallback(
    async (checkoutData: {
      buyerName: string;
      paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
      notes?: string;
    }) => {
      if (cart.length === 0) return;

      try {
        const payload = {
          items: cart.map((line) => ({
            equipmentId: line.equipment.id,
            size: line.size,
            color: line.color,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          })),
          buyerName: checkoutData.buyerName,
          paymentMethod: checkoutData.paymentMethod,
          notes: checkoutData.notes,
        };

        const res = await fetch('/api/sales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        // Update equipment & sales from response
        if (Array.isArray(data.updatedEquipment)) {
          setEquipment(data.updatedEquipment);
          saveLocalCache(CACHE_KEYS.INVENTORY, data.updatedEquipment);
        }
        if (Array.isArray(data.allSales)) {
          setSales(data.allSales);
          saveLocalCache(CACHE_KEYS.SALES, data.allSales);
        } else if (Array.isArray(data.sales)) {
          setSales((prev) => {
            const combinedSales = [...data.sales, ...prev];
            saveLocalCache(CACHE_KEYS.SALES, combinedSales);
            return combinedSales;
          });
        }
        if (Array.isArray(data.monthlyIncomes)) {
          setMonthlyIncomes(data.monthlyIncomes);
          saveLocalCache(CACHE_KEYS.MONTHLY_INCOMES, data.monthlyIncomes);
        }
        if (data.stats) {
          setStats(data.stats);
        }

        markUserEdits();
        refreshAuditLogs();
        handleClearCart();

        const totalSold = cart.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
        addToast(
          'success',
          tr(
            `🎉 Vente groupée enregistrée avec succès en 1 étape ! (${cart.length} articles pour ${formatCurrency(
              totalSold,
              currency
            )})`,
            `🎉 تم تسجيل البيع المجمّع بنجاح في خطوة واحدة! (${cart.length} أصناف بمبلغ ${formatCurrency(
              totalSold,
              currency
            )})`
          )
        );
      } catch (err: any) {
        addToast('error', err.message || tr('Erreur lors du règlement groupé', 'خطأ أثناء إتمام البيع المجمّع'));
        throw err;
      }
    },
    [cart, sales, currency, addToast, handleClearCart, refreshAuditLogs, tr]
  );

  return (
    <div className="min-h-screen bg-[#090B0E] text-slate-100 flex flex-col font-sans selection:bg-sky-500 selection:text-white">
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stats={stats}
        currency={currency}
        setCurrency={handleSetCurrency}
        onOpenAddModal={() => {
          setEditingItem(null);
          setIsAddModalOpen(true);
        }}
        onOpenHelpModal={() => setIsHelpModalOpen(true)}
        onLockSession={handleManualLock}
        cartItemCount={cart.reduce((s, i) => s + i.quantity, 0)}
        onOpenCart={() => setIsCartOpen(true)}
        auditLogsCount={auditLogs.length}
        onOpenAuditLogs={() => {
          setActiveTab('sales');
          setHistorySubTab('audit');
          refreshAuditLogs();
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {loading ? (
          <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-slate-400">
            <div className="w-10 h-10 border-4 border-sky-400 border-t-transparent rounded-full animate-spin shadow-[0_0_20px_rgba(56,189,248,0.4)]"></div>
            <p className="text-sm font-bold text-slate-300">
              {tr('Chargement de votre stock kickboxing...', 'جارٍ تحميل مخزون الكيك بوكسينغ...')}
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                stats={stats}
                equipment={equipment}
                sales={sales}
                expenses={expenses}
                monthlyIncomes={monthlyIncomes}
                onSaveMonthlyAdjustment={handleSaveMonthlyAdjustment}
                onAddExpense={handleAddExpense}
                onImportExpensesFromInventory={handleImportExpensesFromInventory}
                onDeleteExpense={handleDeleteExpense}
                onSaveInitialCashBalance={handleSetInitialCashBalance}
                currency={currency}
                onQuickRestock={(id, amt) => handleAdjustStock(id, amt)}
                onNavigateToInventory={() => setActiveTab('inventory')}
                onNavigateToPos={() => setActiveTab('pos')}
                onNavigateToSales={() => setActiveTab('sales')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onOpenAddModal={() => {
                  setEditingItem(null);
                  setIsAddModalOpen(true);
                }}
                onOpenHelpModal={() => setIsHelpModalOpen(true)}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryView
                equipment={equipment}
                packs={packs}
                cart={cart}
                currency={currency}
                onOpenAddModal={() => {
                  setEditingItem(null);
                  setIsAddModalOpen(true);
                }}
                onOpenEditModal={(item) => {
                  setEditingItem(item);
                  setIsAddModalOpen(true);
                }}
                onOpenSaleModal={(item) => setSaleItem(item)}
                onDuplicateItem={handleDuplicateEquipment}
                onDeleteItem={(item) => setItemToDelete(item)}
                onAdjustStock={handleAdjustStock}
                onOpenDeletionsHistory={() => {
                  setActiveTab('sales');
                  setHistorySubTab('deletions');
                }}
                deletionsCount={deletions.length}
                onOpenCreatePackModal={(preselected) => {
                  setEditingPack(null);
                  setPreSelectedPackItems(preselected || []);
                  setIsPackModalOpen(true);
                }}
                onOpenEditPackModal={(pack) => {
                  setEditingPack(pack);
                  setPreSelectedPackItems([]);
                  setIsPackModalOpen(true);
                }}
                onOpenSellPackModal={(pack) => {
                  setSellingPack(pack);
                }}
                onDeletePack={handleDeletePack}
                onAddToCart={handleAddToCart}
                onAddBatchToCart={handleAddBatchToCart}
                onOpenCart={() => setIsCartOpen(true)}
              />
            )}

            {activeTab === 'pos' && (
              <PosView
                equipment={equipment}
                currency={currency}
                cart={cart}
                onAddToCart={handleAddToCart}
                onUpdateCartItemQuantity={handleUpdateCartItemQuantity}
                onUpdateCartItemPrice={handleUpdateCartItemPrice}
                onRemoveCartItem={handleRemoveFromCart}
                onClearCart={handleClearCart}
                onCheckoutCart={handleCheckoutCart}
                onRecordSale={handleRecordSale}
              />
            )}

            {activeTab === 'sales' && (
              <SalesHistoryView
                equipment={equipment}
                sales={sales}
                deletions={deletions}
                expenses={expenses}
                monthlyIncomes={monthlyIncomes}
                auditLogs={auditLogs}
                isCloud={storageStatus.isCloud}
                storageProvider={storageStatus.provider}
                onRefreshAuditLogs={refreshAuditLogs}
                onClearAuditLogs={handleClearAuditLogs}
                onSaveMonthlyAdjustment={handleSaveMonthlyAdjustment}
                onAddExpense={handleAddExpense}
                onImportExpensesFromInventory={handleImportExpensesFromInventory}
                onDeleteExpense={handleDeleteExpense}
                currency={currency}
                onRefundSale={handleRefundSale}
                onRefundSalesBatch={handleRefundSalesBatch}
                onRestoreDeletedItem={handleRestoreDeletedItem}
                activeSubTab={historySubTab}
                onChangeSubTab={setHistorySubTab}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                equipment={equipment}
                sales={sales}
                packs={packs}
                deletions={deletions}
                monthlyIncomes={monthlyIncomes}
                expenses={expenses}
                auditLogs={auditLogs}
                onOpenAuditLogs={() => {
                  setActiveTab('sales');
                  setHistorySubTab('audit');
                  refreshAuditLogs();
                }}
                currency={currency}
                setCurrency={handleSetCurrency}
                onResetDatabase={handleResetDatabase}
                onImportDatabase={handleImportDatabase}
              />
            )}
          </>
        )}
      </main>

      {/* Add / Edit Equipment Modal */}
      <EquipmentModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveEquipment}
        initialData={editingItem}
        currency={currency}
      />

      {/* Quick Sale Modal */}
      <QuickSaleModal
        isOpen={!!saleItem}
        onClose={() => setSaleItem(null)}
        equipment={saleItem}
        onConfirmSale={handleRecordSale}
        onDirectAdjustStock={handleAdjustStock}
        onAddToCart={handleAddToCart}
        currency={currency}
      />

      {/* 5-Second Deletion Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!itemToDelete}
        onClose={() => setItemToDelete(null)}
        equipment={itemToDelete}
        currency={currency}
        onConfirmDelete={handleConfirmDelete}
      />

      {/* Panier / Multi-Item Cart Drawer (User Request: Group multiple items, edit unit prices, sell in 1 step) */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        currency={currency}
        onUpdateItemQuantity={handleUpdateCartItemQuantity}
        onUpdateItemPrice={handleUpdateCartItemPrice}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={handleClearCart}
        onCheckout={handleCheckoutCart}
        onNavigateToInventory={() => setActiveTab('inventory')}
      />

      {/* Pack Builder / Editor Modal */}
      <PackModal
        isOpen={isPackModalOpen}
        onClose={() => {
          setIsPackModalOpen(false);
          setEditingPack(null);
          setPreSelectedPackItems([]);
        }}
        onSave={handleSavePack}
        initialData={editingPack}
        preSelectedEquipment={preSelectedPackItems}
        allEquipment={equipment}
        currency={currency}
      />

      {/* Pack Sale Checkout Modal */}
      <PackSaleModal
        isOpen={!!sellingPack}
        onClose={() => setSellingPack(null)}
        pack={sellingPack}
        allEquipment={equipment}
        currency={currency}
        onConfirmSale={handleSellPack}
      />

      {/* Easy Beginner Help Modal */}
      <EasyHelpModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
        onNavigate={setActiveTab}
        onOpenAddModal={() => {
          setEditingItem(null);
          setIsAddModalOpen(true);
        }}
      />

      {/* Toast Notifications */}
      <Toast toasts={toasts} onDismiss={removeToast} />

      {/* 6-Digit PIN Security Screen (with 10-minute inactivity lockout) */}
      {!isUnlocked && authChecked && (
        <PinLockScreen
          onUnlock={() => {
            setIsUnlocked(true);
            setLockReason('initial');
          }}
          lockReason={lockReason}
        />
      )}

    </div>
  );
}
