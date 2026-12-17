'use client';

import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Download,
  Trash2,
  X,
  Check,
  Table,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowDownRight,
  PackagePlus,
  Receipt,
  BarChart3,
  Layers,
  Upload,
} from 'lucide-react';
import {
  Equipment,
  Sale,
  InventoryExpense,
  AddExpensePayload,
  getEquipmentTotalStock,
} from '@/types/inventory';
import { formatCurrency, CurrencyCode, CURRENCY_CONFIG } from '@/lib/currency';
import { CATEGORY_CONFIG } from '@/lib/categoryColors';
import { useLanguage, getMonthShortNames, getMonthFullNames, formatLocaleDate } from '@/lib/i18n';

interface InventoryExpensesChartProps {
  expenses: InventoryExpense[];
  equipment: Equipment[];
  sales: Sale[];
  currency: CurrencyCode;
  onAddExpense?: (payload: AddExpensePayload) => Promise<void>;
  onImportFromInventory?: (items: AddExpensePayload[]) => Promise<void>;
  onDeleteExpense?: (id: string) => Promise<void>;
  defaultOpenLedger?: boolean;
}

const MONTH_SHORT_FR = [
  'Janv',
  'Févr',
  'Mars',
  'Avr',
  'Mai',
  'Juin',
  'Juil',
  'Août',
  'Sept',
  'Oct',
  'Nov',
  'Déc',
];

const MONTH_FULL_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

interface Point2D {
  x: number;
  y: number;
}

function buildMonotoneCubicPath(points: Point2D[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x} ${points[0].y}`;

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dxi = points[i + 1].x - points[i].x;
    const dyi = points[i + 1].y - points[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dxi !== 0 ? dyi / dxi : 0);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / slopes[i];
      const beta = tangents[i + 1] / slopes[i];
      const hypot = Math.hypot(alpha, beta);
      if (hypot > 3) {
        const tau = 3 / hypot;
        tangents[i] = tau * alpha * slopes[i];
        tangents[i + 1] = tau * beta * slopes[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const step = dx[i] / 3;
    const cp1x = p0.x + step;
    const cp1y = p0.y + tangents[i] * step;
    const cp2x = p1.x - step;
    const cp2y = p1.y - tangents[i + 1] * step;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  return d;
}

function computeNiceCeiling(rawMax: number): number {
  if (rawMax <= 0) return 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNorm = 10;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 2.5) niceNorm = 2.5;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 8) niceNorm = 8;
  return niceNorm * magnitude;
}

function formatCompactAxisValue(val: number, symbol: string): string {
  if (val === 0) return '0';
  if (Math.abs(val) >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M ${symbol}`;
  }
  if (Math.abs(val) >= 1_000) {
    return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(val)}`;
}

const EXPENSE_TYPE_BADGE: Record<string, { label: string; className: string }> = {
  new_item: {
    label: 'Nouvel article',
    className: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/25',
  },
  restock: {
    label: 'Réapprovisionnement',
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
  },
  manual: {
    label: 'Dépense manuelle',
    className: 'bg-white/[0.06] text-slate-300 border-white/10',
  },
};

export default function InventoryExpensesChart({
  expenses = [],
  equipment = [],
  sales = [],
  currency,
  onAddExpense,
  onImportFromInventory,
  onDeleteExpense,
  defaultOpenLedger = false,
}: InventoryExpensesChartProps) {
  const { lang, tr } = useLanguage();
  const monthShortNames = getMonthShortNames(lang);
  const monthFullNames = getMonthFullNames(lang);
  const currentYear = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth();
  const currencySymbol = CURRENCY_CONFIG[currency]?.symbol || currency;

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [chartView, setChartView] = useState<'monthly' | 'by_item'>('monthly');
  const [showProfitOverlay, setShowProfitOverlay] = useState<boolean>(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showLedger, setShowLedger] = useState<boolean>(defaultOpenLedger);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Manual expense modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [draftEquipmentId, setDraftEquipmentId] = useState<string>('');
  const [draftName, setDraftName] = useState<string>('');
  const [draftBrand, setDraftBrand] = useState<string>('');
  const [draftCategory, setDraftCategory] = useState<string>('autres');
  const [draftQty, setDraftQty] = useState<string>('1');
  const [draftUnitCost, setDraftUnitCost] = useState<string>('0');
  const [draftDate, setDraftDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Import existing stock modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importQtyMode, setImportQtyMode] = useState<'stock_plus_sold' | 'current_stock'>(
    'stock_plus_sold'
  );
  const [selectedImportIds, setSelectedImportIds] = useState<Record<string, boolean>>({});
  const [customImportQty, setCustomImportQty] = useState<Record<string, number>>({});
  const [importingStock, setImportingStock] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Compute sold quantities per equipmentId (supporting both single and grouped Panier sales)
  const soldQtyByEquipment = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sales) {
      if (Array.isArray(s.items) && s.items.length > 0) {
        for (const line of s.items) {
          map.set(
            line.equipmentId,
            (map.get(line.equipmentId) || 0) + Math.max(0, Number(line.quantity) || 0)
          );
        }
      } else {
        map.set(
          s.equipmentId,
          (map.get(s.equipmentId) || 0) + Math.max(0, Number(s.quantity) || 0)
        );
      }
    }
    return map;
  }, [sales]);

  const recordedEquipmentIds = useMemo(() => {
    return new Set(expenses.map((e) => e.equipmentId).filter(Boolean));
  }, [expenses]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear - 1, currentYear]);
    for (const e of expenses) {
      const d = new Date(e.date);
      if (!Number.isNaN(d.getTime())) yrs.add(d.getFullYear());
    }
    for (const s of sales) {
      const d = new Date(s.date);
      if (!Number.isNaN(d.getTime())) yrs.add(d.getFullYear());
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [expenses, sales, currentYear]);

  // Aggregate monthly purchase expenses AND monthly sales profit for selectedYear
  const monthsData = useMemo(() => {
    const expByMonth = new Map<
      number,
      { totalSpent: number; count: number; units: number; items: InventoryExpense[] }
    >();
    const profitByMonth = new Map<number, { salesProfit: number; salesRevenue: number }>();

    for (const e of expenses) {
      const d = new Date(e.date);
      if (Number.isNaN(d.getTime()) || d.getFullYear() !== selectedYear) continue;
      const mIdx = d.getMonth();
      const curr = expByMonth.get(mIdx) || { totalSpent: 0, count: 0, units: 0, items: [] };
      curr.totalSpent += Math.max(0, Number(e.totalCost) || 0);
      curr.count += 1;
      curr.units += Math.max(0, Number(e.quantity) || 0);
      curr.items.push(e);
      expByMonth.set(mIdx, curr);
    }

    for (const s of sales) {
      const d = new Date(s.date);
      if (Number.isNaN(d.getTime()) || d.getFullYear() !== selectedYear) continue;
      const mIdx = d.getMonth();
      const curr = profitByMonth.get(mIdx) || { salesProfit: 0, salesRevenue: 0 };
      curr.salesProfit += Number(s.profit) || 0;
      curr.salesRevenue += Number(s.totalPrice) || 0;
      profitByMonth.set(mIdx, curr);
    }

    return Array.from({ length: 12 }, (_, idx) => {
      const exp = expByMonth.get(idx) || { totalSpent: 0, count: 0, units: 0, items: [] };
      const prof = profitByMonth.get(idx) || { salesProfit: 0, salesRevenue: 0 };
      const totalSpent = Math.round(exp.totalSpent * 100) / 100;
      const salesProfit = Math.round(prof.salesProfit * 100) / 100;
      const balance = Math.round((salesProfit - totalSpent) * 100) / 100;

      return {
        monthIdx: idx,
        monthKey: `${selectedYear}-${String(idx + 1).padStart(2, '0')}`,
        shortLabel: monthShortNames[idx],
        fullLabel: `${monthFullNames[idx]} ${selectedYear}`,
        totalSpent,
        count: exp.count,
        units: exp.units,
        items: exp.items,
        salesProfit,
        salesRevenue: Math.round(prof.salesRevenue * 100) / 100,
        balance,
      };
    });
  }, [expenses, sales, selectedYear, monthShortNames, monthFullNames]);

  // Per-item aggregated purchase breakdown for "Par Article" chart view
  const itemExpensesBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        brand: string;
        category: string;
        totalSpent: number;
        totalUnits: number;
        entriesCount: number;
        avgUnitCost: number;
        latestDate: string;
        sellingPrice?: number;
      }
    >();

    const eqById = new Map<string, Equipment>();
    for (const eq of equipment) eqById.set(eq.id, eq);

    for (const e of expenses) {
      const key = e.equipmentId || e.equipmentName.toLowerCase();
      const existing = map.get(key);
      const eq = e.equipmentId ? eqById.get(e.equipmentId) : undefined;
      if (existing) {
        existing.totalSpent = Math.round((existing.totalSpent + (Number(e.totalCost) || 0)) * 100) / 100;
        existing.totalUnits += Math.max(0, Number(e.quantity) || 0);
        existing.entriesCount += 1;
        existing.avgUnitCost =
          existing.totalUnits > 0
            ? Math.round((existing.totalSpent / existing.totalUnits) * 100) / 100
            : e.unitCost;
        if (e.date > existing.latestDate) existing.latestDate = e.date;
      } else {
        map.set(key, {
          key,
          name: e.equipmentName,
          brand: e.brand || '',
          category: e.category || 'autres',
          totalSpent: Math.round((Number(e.totalCost) || 0) * 100) / 100,
          totalUnits: Math.max(0, Number(e.quantity) || 0),
          entriesCount: 1,
          avgUnitCost: Number(e.unitCost) || 0,
          latestDate: e.date,
          sellingPrice: eq?.sellingPrice,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [expenses, equipment]);

  const yearTotals = useMemo(() => {
    let spent = 0;
    let count = 0;
    let units = 0;
    let salesProfit = 0;

    for (const m of monthsData) {
      spent += m.totalSpent;
      count += m.count;
      units += m.units;
      salesProfit += m.salesProfit;
    }

    spent = Math.round(spent * 100) / 100;
    salesProfit = Math.round(salesProfit * 100) / 100;
    const netBalance = Math.round((salesProfit - spent) * 100) / 100;
    return { spent, count, units, salesProfit, netBalance };
  }, [monthsData]);

  const allTimeTotals = useMemo(() => {
    const spent =
      Math.round(expenses.reduce((s, e) => s + Math.max(0, Number(e.totalCost) || 0), 0) * 100) /
      100;
    const units = expenses.reduce((s, e) => s + Math.max(0, Number(e.quantity) || 0), 0);
    return { spent, units, count: expenses.length };
  }, [expenses]);

  // SVG Coordinate System
  const svgWidth = 960;
  const svgHeight = 310;
  const padLeft = 68;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 44;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const baselineY = padTop + plotHeight;

  const yCeiling = useMemo(() => {
    const rawMax = Math.max(
      ...monthsData.map((m) =>
        Math.max(m.totalSpent, showProfitOverlay ? Math.max(0, m.salesProfit) : 0)
      ),
      0
    );
    return computeNiceCeiling(rawMax);
  }, [monthsData, showProfitOverlay]);

  const colSlotWidth = plotWidth / 12;
  const barWidth = Math.min(36, colSlotWidth * 0.48);
  const toCenterX = (idx: number) => padLeft + colSlotWidth * (idx + 0.5);
  const toY = (val: number) => {
    const clamped = Math.max(0, val);
    return padTop + plotHeight - (clamped / yCeiling) * plotHeight;
  };

  const profitPoints: Point2D[] = useMemo(
    () => monthsData.map((m, idx) => ({ x: toCenterX(idx), y: toY(Math.max(0, m.salesProfit)) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthsData, yCeiling]
  );
  const profitLinePath = useMemo(() => buildMonotoneCubicPath(profitPoints), [profitPoints]);

  const yTicks = useMemo(
    () =>
      [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const value = yCeiling * ratio;
        return { value, y: toY(value) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [yCeiling]
  );

  const hoveredMonth = hoveredIdx !== null ? monthsData[hoveredIdx] : null;

  // Handlers for Manual Expense Modal
  const openManualExpenseModal = () => {
    setDraftEquipmentId('');
    setDraftName('');
    setDraftBrand('');
    setDraftCategory('autres');
    setDraftQty('1');
    setDraftUnitCost('0');
    setDraftDate(new Date().toISOString().slice(0, 10));
    setDraftNotes('');
    setExpenseError(null);
    setIsAddModalOpen(true);
  };

  const handleSelectExistingEquipment = (eqId: string) => {
    setDraftEquipmentId(eqId);
    const found = equipment.find((e) => e.id === eqId);
    if (found) {
      setDraftName(found.name);
      setDraftBrand(found.brand || '');
      setDraftCategory(found.category || 'autres');
      setDraftUnitCost(String(found.costPrice || 0));
    }
  };

  const handleSaveManualExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddExpense) return;
    const qty = Math.max(1, parseInt(draftQty, 10) || 0);
    const unitCost = parseFloat(draftUnitCost) || 0;
    if (!draftName.trim()) {
      setExpenseError(tr("Veuillez indiquer le nom de l'article ou de la dépense.", 'يرجى إدخال اسم المنتج أو المصروف.'));
      return;
    }
    if (unitCost <= 0) {
      setExpenseError(tr("Le prix d'achat unitaire doit être supérieur à 0.", 'يجب أن يكون سعر الشراء للوحدة أكبر من 0.'));
      return;
    }

    setSavingExpense(true);
    setExpenseError(null);
    try {
      const isoDate = draftDate ? new Date(`${draftDate}T12:00:00.000Z`).toISOString() : undefined;
      await onAddExpense({
        equipmentId: draftEquipmentId || undefined,
        equipmentName: draftName.trim(),
        category: draftCategory,
        brand: draftBrand.trim(),
        quantity: qty,
        unitCost,
        expenseType: draftEquipmentId ? 'restock' : 'manual',
        date: isoDate,
        notes: draftNotes.trim() || undefined,
      });
      setIsAddModalOpen(false);
    } catch (err: any) {
      setExpenseError(typeof err === 'string' ? err : err?.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSavingExpense(false);
    }
  };

  // Handlers for Import Existing Stock Modal
  const openImportStockModal = () => {
    const initialSelected: Record<string, boolean> = {};
    const initialQty: Record<string, number> = {};
    for (const eq of equipment) {
      const stock = getEquipmentTotalStock(eq);
      const sold = soldQtyByEquipment.get(eq.id) || 0;
      const qty = stock + sold;
      initialQty[eq.id] = qty;
      const isUserAdded = eq.id.startsWith('eq-') || (eq.createdAt || '') > '2026-10-02';
      initialSelected[eq.id] =
        isUserAdded && !recordedEquipmentIds.has(eq.id) && (eq.costPrice || 0) > 0 && qty > 0;
    }
    setImportQtyMode('stock_plus_sold');
    setSelectedImportIds(initialSelected);
    setCustomImportQty(initialQty);
    setImportError(null);
    setIsImportModalOpen(true);
  };

  const switchImportQtyMode = (mode: 'stock_plus_sold' | 'current_stock') => {
    setImportQtyMode(mode);
    const updatedQty: Record<string, number> = {};
    for (const eq of equipment) {
      const stock = getEquipmentTotalStock(eq);
      const sold = soldQtyByEquipment.get(eq.id) || 0;
      updatedQty[eq.id] = mode === 'stock_plus_sold' ? stock + sold : stock;
    }
    setCustomImportQty(updatedQty);
  };

  const selectedImportSummary = useMemo(() => {
    let count = 0;
    let totalUnits = 0;
    let totalCost = 0;
    for (const eq of equipment) {
      if (!selectedImportIds[eq.id]) continue;
      const q = Math.max(0, Number(customImportQty[eq.id]) || 0);
      const cost = Number(eq.costPrice) || 0;
      if (q > 0 && cost > 0) {
        count++;
        totalUnits += q;
        totalCost += q * cost;
      }
    }
    return { count, totalUnits, totalCost: Math.round(totalCost * 100) / 100 };
  }, [equipment, selectedImportIds, customImportQty]);

  const handleConfirmImportStock = async () => {
    if (!onImportFromInventory) return;
    const payload: AddExpensePayload[] = [];
    for (const eq of equipment) {
      if (!selectedImportIds[eq.id]) continue;
      const q = Math.max(0, Number(customImportQty[eq.id]) || 0);
      const cost = Number(eq.costPrice) || 0;
      if (q <= 0 || cost <= 0) continue;
      payload.push({
        equipmentId: eq.id,
        equipmentName: eq.name,
        category: eq.category,
        brand: eq.brand || '',
        quantity: q,
        unitCost: cost,
        expenseType: 'new_item',
        date: eq.createdAt || new Date().toISOString(),
        notes: 'Importé depuis le stock existant (prix d’achat)',
      });
    }
    if (payload.length === 0) {
      setImportError('Veuillez sélectionner au moins un article avec une quantité et un prix d’achat > 0.');
      return;
    }
    setImportingStock(true);
    setImportError(null);
    try {
      await onImportFromInventory(payload);
      setIsImportModalOpen(false);
    } catch (err: any) {
      setImportError(typeof err === 'string' ? err : err?.message || "Erreur lors de l'import");
    } finally {
      setImportingStock(false);
    }
  };

  const handleDeleteRow = async (exp: InventoryExpense) => {
    if (!onDeleteExpense) return;
    const ok = window.confirm(
      tr(
        `Supprimer la dépense "${exp.equipmentName}" (${exp.quantity} × ${formatCurrency(
          exp.unitCost,
          currency
        )} = ${formatCurrency(exp.totalCost, currency)}) ?\nLe bilan Profit − Investissements et le Montant en Caisse seront recalculés immédiatement.`,
        `هل تريد حذف المصروف "${exp.equipmentName}" (${exp.quantity} × ${formatCurrency(
          exp.unitCost,
          currency
        )} = ${formatCurrency(exp.totalCost, currency)})؟\nسيتم إعادة حساب الربح الصافي ورصيد الصندوق فوراً.`
      )
    );
    if (!ok) return;
    setDeletingId(exp.id);
    try {
      await onDeleteExpense(exp.id);
    } finally {
      setDeletingId(null);
    }
  };

  const exportExpensesCSV = () => {
    if (expenses.length === 0) return;
    const headers = [
      'ID',
      'Date',
      'Article',
      'Marque',
      'Categorie',
      'Type',
      'Quantite',
      'Prix_Achat_Unitaire',
      'Total_Depense',
      'Notes',
    ];
    const rows = expenses.map((e) => [
      e.id,
      e.date,
      `"${(e.equipmentName || '').replace(/"/g, '""')}"`,
      `"${(e.brand || '').replace(/"/g, '""')}"`,
      e.category || '',
      e.expenseType || '',
      e.quantity,
      e.unitCost,
      e.totalCost,
      `"${(e.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvString = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kickboxing-depenses-achats-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const maxItemExpense =
    itemExpensesBreakdown.length > 0 ? itemExpensesBreakdown[0].totalSpent : 1;

  return (
    <div className="rounded-3xl obsidian-card p-5 sm:p-6 space-y-5">
      {/* 1. HEADER & CONTROLS */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center shadow-[0_0_22px_-4px_rgba(244,63,94,0.55)] shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                {tr("Graphique des Dépenses d'Achat Matériel", 'مخطط مصاريف شراء المعدات')}
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/25">
                <TrendingDown className="w-3 h-3 text-rose-400" />
                <span>{tr("Prix d'achat uniquement", 'بسعر الشراء فقط')}</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {tr(
                "Chaque ajout au stock ou réapprovisionnement est comptabilisé automatiquement à son prix d'achat fournisseur (et non au prix de vente) pour suivre vos investissements réels.",
                'يتم احتساب كل إضافة أو إعادة تزويد للمخزون تلقائياً بسعر الشراء (وليس سعر البيع) لمتابعة استثماراتك الفعلية.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#0E1117] border border-white/[0.08] p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setChartView('monthly')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                chartView === 'monthly'
                  ? 'bg-gradient-to-r from-sky-400 to-blue-600 text-white shadow-[0_0_14px_-3px_rgba(56,189,248,0.55)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{tr('Par Mois', 'حسب الشهر')}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartView('by_item')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                chartView === 'by_item'
                  ? 'bg-gradient-to-r from-sky-400 to-blue-600 text-white shadow-[0_0_14px_-3px_rgba(56,189,248,0.55)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{tr(`Par Article (${itemExpensesBreakdown.length})`, `حسب المنتج (${itemExpensesBreakdown.length})`)}</span>
            </button>
          </div>

          {chartView === 'monthly' && (
            <>
              <button
                type="button"
                onClick={() => setShowProfitOverlay((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  showProfitOverlay
                    ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                    : 'bg-[#0E1117] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
                title={tr('Comparer avec la courbe du bénéfice net des ventes', 'مقارنة مع منحنى الربح الصافي للمبيعات')}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    showProfitOverlay ? 'bg-sky-400' : 'bg-slate-600'
                  }`}
                />
                <span>{tr('Profit Ventes', 'ربح المبيعات')}</span>
              </button>

              <div className="flex items-center gap-1 bg-[#0E1117] border border-white/[0.08] rounded-xl p-1" dir="ltr">
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y - 1)}
                  className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-300 transition-colors cursor-pointer"
                  title={tr('Année précédente', 'السنة السابقة')}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-2 py-1 bg-transparent text-xs font-black text-white outline-none cursor-pointer"
                  aria-label={tr("Choisir l'année des dépenses", 'اختر سنة المصاريف')}
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                  {!availableYears.includes(selectedYear) && (
                    <option value={selectedYear}>{selectedYear}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y + 1)}
                  className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-300 transition-colors cursor-pointer"
                  title={tr('Année suivante', 'السنة القادمة')}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {onImportFromInventory && equipment.length > 0 && (
            <button
              type="button"
              onClick={openImportStockModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/25 text-sky-300 text-xs font-black transition-colors cursor-pointer"
              title={tr('Importer les achats des articles déjà présents dans votre stock', 'استيراد مشتريات المعدات الموجودة في المخزون')}
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span>{tr('Importer du stock', 'استيراد من المخزون')}</span>
            </button>
          )}

          {onAddExpense && (
            <button
              type="button"
              onClick={openManualExpenseModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-black transition-colors cursor-pointer shadow-[0_0_16px_-4px_rgba(244,63,94,0.55)]"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>{tr('Dépense', 'مصروف')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SUMMARY PILLS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#181216] border border-rose-400/20 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-rose-400">
              {tr(`Achats Matériel (${selectedYear})`, `مشتريات المعدات (${selectedYear})`)}
            </span>
            <div className="text-lg sm:text-xl font-black text-rose-300 mt-0.5 tabular-nums">
              −{formatCurrency(yearTotals.spent, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {yearTotals.count} {tr('achat(s)', 'عملية شراء')} · {yearTotals.units} {tr("pcs au prix d'achat", 'قطعة بسعر الشراء')}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-400/30 flex items-center justify-center">
            <PackagePlus className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#10131A] border border-white/[0.08] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              {tr('Total Investi (Cumulé)', 'إجمالي الاستثمار التراكمي')}
            </span>
            <div className="text-lg sm:text-xl font-black text-white mt-0.5 tabular-nums">
              {formatCurrency(allTimeTotals.spent, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {allTimeTotals.count} {tr('opérations', 'عملية')} · {allTimeTotals.units} {tr('pièces achetées', 'قطعة مشتراة')}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-white/[0.08] text-slate-200 border border-white/10 flex items-center justify-center">
            <Receipt className="w-4 h-4" />
          </div>
        </div>

        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between ${
            yearTotals.netBalance >= 0
              ? 'bg-[#0F1722] border-sky-400/25'
              : 'bg-[#181216] border-rose-400/25'
          }`}
        >
          <div>
            <span
              className={`text-[11px] font-black uppercase tracking-wider ${
                yearTotals.netBalance >= 0 ? 'text-sky-300' : 'text-rose-400'
              }`}
            >
              {tr(`Profit Ventes − Achats (${selectedYear})`, `ربح المبيعات − المشتريات (${selectedYear})`)}
            </span>
            <div
              className={`text-lg sm:text-xl font-black mt-0.5 tabular-nums ${
                yearTotals.netBalance >= 0 ? 'text-sky-300' : 'text-rose-400'
              }`}
            >
              {yearTotals.netBalance >= 0 ? '+' : ''}
              {formatCurrency(yearTotals.netBalance, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {yearTotals.netBalance >= 0
                ? tr('🔵 Achats amortis par le profit', '🔵 الأرباح غطّت المشتريات')
                : tr('🔴 En déficit sur les achats', '🔴 عجز في تغطية المشتريات')}
            </span>
          </div>
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center ${
              yearTotals.netBalance >= 0
                ? 'bg-gradient-to-br from-sky-400 to-blue-600 shadow-[0_0_16px_-3px_rgba(56,189,248,0.55)]'
                : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
            }`}
          >
            {yearTotals.netBalance >= 0 ? (
              <ArrowUpRight className="w-4 h-4" />
            ) : (
              <ArrowDownRight className="w-4 h-4" />
            )}
          </div>
        </div>
      </div>

      {/* 3. CHART BODY (MONTHLY BAR+CURVE OR PER-ITEM BARS) */}
      {chartView === 'monthly' ? (
        <div
          className="relative rounded-2xl obsidian-chart-surface border border-white/[0.07] p-2 sm:p-4 select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={`Graphique des dépenses d'achat matériel ${selectedYear}`}
          >
            <defs>
              <linearGradient id="expenseBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fb7185" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#e11d48" stopOpacity="0.55" />
              </linearGradient>
              <linearGradient id="expenseBarHoverGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fda4af" stopOpacity="1" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.85" />
              </linearGradient>
            </defs>

            {/* Horizontal Y-Axis Grid Lines & Labels */}
            {yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={svgWidth - padRight}
                  y2={tick.y}
                  stroke={idx === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)'}
                  strokeWidth={idx === 0 ? 1.5 : 1}
                  strokeDasharray={idx === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] font-bold"
                >
                  {formatCompactAxisValue(tick.value, currencySymbol)}
                </text>
              </g>
            ))}

            {/* Hover Column Highlight */}
            {hoveredIdx !== null && (
              <rect
                x={padLeft + hoveredIdx * colSlotWidth + 4}
                y={padTop}
                width={colSlotWidth - 8}
                height={plotHeight}
                rx={10}
                fill="#38bdf8"
                opacity="0.08"
              />
            )}

            {/* Monthly Expense Columns (Prix d'achat) */}
            {monthsData.map((m, idx) => {
              const cx = toCenterX(idx);
              const topY = toY(m.totalSpent);
              const barH = Math.max(0, baselineY - topY);
              const isHovered = hoveredIdx === idx;
              const isCurrentMonth = selectedYear === currentYear && idx === currentMonthIdx;

              return (
                <g key={m.monthKey}>
                  {barH > 0 ? (
                    <>
                      <rect
                        x={cx - barWidth / 2}
                        y={topY}
                        width={barWidth}
                        height={barH}
                        rx={6}
                        fill={isHovered ? 'url(#expenseBarHoverGrad)' : 'url(#expenseBarGrad)'}
                      />
                      <text
                        x={cx}
                        y={Math.max(padTop - 6, topY - 6)}
                        textAnchor="middle"
                        className={`text-[10px] font-black ${
                          isHovered ? 'fill-rose-300' : 'fill-rose-400/90'
                        }`}
                      >
                        {formatCompactAxisValue(m.totalSpent, currencySymbol)}
                      </text>
                    </>
                  ) : (
                    <rect
                      x={cx - barWidth / 2}
                      y={baselineY - 3}
                      width={barWidth}
                      height={3}
                      rx={1.5}
                      fill="rgba(255,255,255,0.08)"
                    />
                  )}

                  <text
                    x={cx}
                    y={baselineY + 22}
                    textAnchor="middle"
                    className={`text-[11px] transition-colors ${
                      isHovered
                        ? 'fill-sky-300 font-black'
                        : isCurrentMonth
                        ? 'fill-white font-black'
                        : 'fill-slate-500 font-semibold'
                    }`}
                  >
                    {m.shortLabel}
                  </text>
                  {isCurrentMonth && <circle cx={cx} cy={baselineY + 31} r={2.5} fill="#38bdf8" />}
                </g>
              );
            })}

            {/* Optional Sales Profit Overlay Curve (Luminous Sky Blue) */}
            {showProfitOverlay && (
              <>
                <path
                  d={profitLinePath}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray="6 3"
                />
                {monthsData.map((m, idx) => {
                  const isHovered = hoveredIdx === idx;
                  if (!isHovered && m.salesProfit <= 0) return null;
                  return (
                    <circle
                      key={`prof-pt-${m.monthKey}`}
                      cx={profitPoints[idx].x}
                      cy={profitPoints[idx].y}
                      r={isHovered ? 5.5 : 3.5}
                      fill="#0e1117"
                      stroke="#38bdf8"
                      strokeWidth={isHovered ? 2.8 : 2}
                    />
                  );
                })}
              </>
            )}

            {/* Full-Height Invisible Hover Hit Columns */}
            {monthsData.map((m, idx) => (
              <rect
                key={`hit-exp-${m.monthKey}`}
                x={padLeft + idx * colSlotWidth}
                y={padTop - 10}
                width={colSlotWidth}
                height={plotHeight + 48}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
              />
            ))}
          </svg>

          {/* Rich Dark Glassmorphic Hover Tooltip */}
          {hoveredMonth && hoveredIdx !== null && (
            <div
              className="pointer-events-none absolute top-3 z-30 w-72 sm:w-80 rounded-2xl bg-slate-900/95 backdrop-blur-md text-white p-4 shadow-2xl border border-slate-700/80 transition-all duration-150"
              style={
                hoveredIdx >= 6
                  ? { left: '16px' }
                  : { right: '16px' }
              }
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-700/80">
                <div>
                  <div className="text-sm font-black tracking-tight">{hoveredMonth.fullLabel}</div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    {hoveredMonth.count} {tr('achat(s)', 'عملية شراء')} · {hoveredMonth.units} {tr('pièce(s) achetée(s)', 'قطعة مشتراة')}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-black px-2 py-0.5 rounded-lg border ${
                    hoveredMonth.balance >= 0
                      ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {hoveredMonth.balance >= 0 ? tr('Positif', 'إيجابي') : tr('Négatif', 'سالب')}
                </span>
              </div>

              <div className="mt-2.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-semibold">{tr('Dépenses Matériel (coût) :', 'مصاريف المعدات (التكلفة):')}</span>
                  <span className="text-rose-400 font-black text-sm">
                    −{formatCurrency(hoveredMonth.totalSpent, currency)}
                  </span>
                </div>

                {hoveredMonth.items.length > 0 ? (
                  <div className="p-2.5 rounded-xl bg-slate-800/90 border border-slate-700/70 space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-black text-slate-400">
                      {tr("Matériel acheté ce mois (Prix d'achat) :", 'المعدات المشتراة هذا الشهر (بسعر الشراء):')}
                    </div>
                    {hoveredMonth.items.slice(0, 4).map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-200 truncate font-medium">
                          • {it.equipmentName}{' '}
                          <span className="text-slate-400">
                            ({it.quantity}×{it.unitCost})
                          </span>
                        </span>
                        <span className="text-rose-300 font-bold shrink-0">
                          {formatCurrency(it.totalCost, currency)}
                        </span>
                      </div>
                    ))}
                    {hoveredMonth.items.length > 4 && (
                      <div className="text-[10px] text-slate-400 italic">
                        + {hoveredMonth.items.length - 4} {tr('autre(s) achat(s)...', 'عمليات شراء أخرى...')}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 italic">
                    {tr('Aucun achat matériel enregistré ce mois.', 'لا توجد مشتريات معدات مسجلة في هذا الشهر.')}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-700/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-sky-300 font-semibold">{tr('Bénéfice net ventes :', 'صافي ربح المبيعات:')}</span>
                    <span className="text-sky-400 font-black">
                      +{formatCurrency(hoveredMonth.salesProfit, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-slate-300 font-bold">{tr('Profit − Achats du mois :', 'الربح − مشتريات الشهر:')}</span>
                    <span
                      className={`font-black ${
                        hoveredMonth.balance >= 0 ? 'text-sky-400' : 'text-rose-400'
                      }`}
                    >
                      {hoveredMonth.balance >= 0 ? '+' : ''}
                      {formatCurrency(hoveredMonth.balance, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="mt-2 px-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-semibold">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-rose-500 inline-block" />
                <span>{tr("Dépenses d'achat matériel (Prix d'achat × Qté)", 'مصاريف شراء المعدات (سعر الشراء × الكمية)')}</span>
              </span>
              {showProfitOverlay && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-sky-400 border-t-2 border-dashed border-sky-400 inline-block" />
                  <span>{tr('Bénéfice net des ventes', 'الربح الصافي للمبيعات')}</span>
                </span>
              )}
            </div>
            <span>{tr('Survolez un mois pour voir le détail des articles achetés', 'مرّر المؤشر على أي شهر لرؤية تفاصيل المشتريات')}</span>
          </div>
        </div>
      ) : (
        /* PER-ITEM VISUAL BAR GRAPH */
        <div className="rounded-2xl bg-[#0F1218] border border-white/[0.07] p-4 space-y-3">
          {itemExpensesBreakdown.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs space-y-2">
              <Receipt className="w-8 h-8 mx-auto text-slate-600" />
              <p className="font-bold text-slate-200">
                {tr('Aucun achat matériel enregistré pour le moment.', 'لا توجد مشتريات معدات مسجلة حتى الآن.')}
              </p>
              <p>
                {tr(
                  'Ajoutez un article via + Nouveau Matériel ou cliquez sur Importer du stock pour visualiser les dépenses par article.',
                  'أضف منتجاً عبر زر "معدة جديدة" أو اضغط على "استيراد من المخزون" لعرض المصاريف حسب كل منتج.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {itemExpensesBreakdown.map((item) => {
                const widthPct = Math.max(6, Math.round((item.totalSpent / maxItemExpense) * 100));
                const catCfg = CATEGORY_CONFIG[item.category];
                return (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-[#141821] border border-white/[0.07] hover:border-rose-400/35 transition-all space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-white truncate">
                            {catCfg?.icon || '📦'} {item.name}
                          </span>
                          {item.brand && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/[0.06] text-slate-300 border border-white/10">
                              {item.brand}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-medium">
                          <strong className="text-slate-200">{item.totalUnits} {tr('pcs', 'قطعة')}</strong> ×{' '}
                          <strong className="text-rose-400">
                            {formatCurrency(item.avgUnitCost, currency)}
                          </strong>{' '}
                          ({tr("prix d'achat", 'سعر الشراء')})
                          {item.sellingPrice && item.sellingPrice > 0 ? (
                            <span className="mx-2 text-slate-500">
                              · {tr('Prix de vente affiché :', 'سعر البيع المحدد:')} {formatCurrency(item.sellingPrice, currency)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="shrink-0">
                        <div className="text-sm font-black text-rose-400 tabular-nums">
                          −{formatCurrency(item.totalSpent, currency)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-semibold">
                          {item.entriesCount} {tr('opération(s)', 'عملية')}
                        </div>
                      </div>
                    </div>

                    <div className="w-full bg-white/[0.06] rounded-full h-2.5 overflow-hidden">
                      <div
                        className="h-2.5 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. COLLAPSIBLE DETAILED EXPENSES LEDGER */}
      <div className="border-t border-white/[0.07] pt-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="flex items-center gap-2 text-xs font-black text-slate-200 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <Table className="w-4 h-4 text-rose-400" />
            <span>
              {tr(`Journal détaillé des achats matériel (${expenses.length})`, `السجل المفصل لمشتريات المعدات (${expenses.length})`)}
            </span>
            {showLedger ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {expenses.length > 0 && (
            <button
              type="button"
              onClick={exportExpensesCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 text-xs font-bold border border-white/[0.08] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('Export CSV', 'تصدير CSV')}</span>
            </button>
          )}
        </div>

        {showLedger && (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-white/[0.08]">
            {expenses.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {tr("Aucune dépense d'achat enregistrée.", 'لا توجد مصاريف شراء مسجلة.')}
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0F1218] border-b border-white/[0.07] text-[11px] font-black uppercase text-slate-400">
                    <th className="py-3 px-3.5">{tr('Date', 'التاريخ')}</th>
                    <th className="py-3 px-3.5">{tr('Article / Matériel', 'المنتج / المعدة')}</th>
                    <th className="py-3 px-3">{tr('Type', 'النوع')}</th>
                    <th className="py-3 px-3 text-right">{tr('Qté', 'الكمية')}</th>
                    <th className="py-3 px-3 text-right">{tr("Prix d'achat unit.", 'سعر الشراء')}</th>
                    <th className="py-3 px-3.5 text-right">{tr('Total Dépensé', 'المجموع')}</th>
                    {onDeleteExpense && <th className="py-3 px-3 text-right">{tr('Action', 'إجراء')}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#12151C]">
                  {expenses.slice(0, 50).map((exp) => {
                    const badge = EXPENSE_TYPE_BADGE[exp.expenseType] || EXPENSE_TYPE_BADGE.manual;
                    const badgeLabel =
                      exp.expenseType === 'new_item'
                        ? tr('Nouvel article', 'منتج جديد')
                        : exp.expenseType === 'restock'
                        ? tr('Réapprovisionnement', 'إعادة تزويد')
                        : tr('Dépense manuelle', 'مصروف يدوي');
                    return (
                      <tr key={exp.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 px-3.5 text-slate-400 whitespace-nowrap font-medium">
                          {formatLocaleDate(exp.date, lang)}
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-white">{exp.equipmentName}</div>
                          <div className="text-[11px] text-slate-400">
                            {[exp.brand, exp.size, exp.color, exp.notes]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black border ${badge.className}`}
                          >
                            {badgeLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-black text-white tabular-nums">
                          +{exp.quantity}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-300 tabular-nums">
                          {formatCurrency(exp.unitCost, currency)}
                        </td>
                        <td className="py-3 px-3.5 text-right font-black text-rose-400 tabular-nums">
                          −{formatCurrency(exp.totalCost, currency)}
                        </td>
                        {onDeleteExpense && (
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(exp)}
                              disabled={deletingId === exp.id}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer disabled:opacity-40"
                              title={tr('Supprimer cette dépense', 'حذف هذا المصروف')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: ADD MANUAL EXPENSE (Portal Centered) */}
      {isAddModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
            <div className="bg-[#14171E] border border-white/10 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
              <div className="flex items-center justify-between p-5 border-b border-white/[0.07] bg-[#101319] shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-400/30 flex items-center justify-center">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">
                      {tr("Enregistrer une Dépense d'Achat", 'تسجيل مصروف شراء')}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {tr("Saisissez le prix d'achat fournisseur (hors prix de vente)", 'أدخل سعر الشراء من المورّد (وليس سعر البيع)')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveManualExpense} className="p-5 space-y-4 overflow-y-auto flex-1">
                {expenseError && (
                  <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-300 text-xs font-bold">
                    {expenseError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {tr('Associer à un article existant (facultatif)', 'ربط بمنتج موجود (اختياري)')}
                  </label>
                  <select
                    value={draftEquipmentId}
                    onChange={(e) => handleSelectExistingEquipment(e.target.value)}
                    className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                  >
                    <option value="">{tr('-- Achat / Matériel personnalisé --', '-- شراء / معدة مخصصة --')}</option>
                    {equipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.brand || tr('Sans marque', 'بدون علامة')}) — {tr("Prix d'achat :", 'سعر الشراء:')}{' '}
                        {formatCurrency(eq.costPrice, currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {tr('Nom du matériel *', 'اسم المعدة *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder={tr('ex: Gants Venum Challenger', 'مثال: قفازات Venum')}
                      className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {tr("Date d'achat", 'تاريخ الشراء')}
                    </label>
                    <input
                      type="date"
                      value={draftDate}
                      onChange={(e) => setDraftDate(e.target.value)}
                      className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {tr('Quantité achetée *', 'الكمية المشتراة *')}
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={draftQty}
                      onChange={(e) => setDraftQty(e.target.value)}
                      className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3 py-2 text-xs font-black text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-rose-300 mb-1">
                      {tr(`Prix d'achat unitaire (${currencySymbol}) *`, `سعر الشراء للوحدة (${currencySymbol}) *`)}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      required
                      value={draftUnitCost}
                      onChange={(e) => setDraftUnitCost(e.target.value)}
                      className="w-full bg-[#0D1016] border border-rose-400/50 rounded-xl px-3 py-2 text-xs font-black text-rose-300 focus:outline-none focus:border-rose-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {tr('Notes / Fournisseur (facultatif)', 'ملاحظات / المورّد (اختياري)')}
                  </label>
                  <input
                    type="text"
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder={tr('ex: Commande grossiste Casablanca...', 'مثال: طلبية بالجملة من المورّد...')}
                    className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-400/25 flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-200">
                    {tr('Total dépense enregistrée :', 'إجمالي المصروف المسجل:')}
                  </span>
                  <span className="text-base font-black text-rose-300 tabular-nums">
                    −
                    {formatCurrency(
                      Math.max(0, (parseInt(draftQty, 10) || 0) * (parseFloat(draftUnitCost) || 0)),
                      currency
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    {tr('Annuler', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingExpense}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-black shadow-[0_0_18px_-4px_rgba(244,63,94,0.55)] disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingExpense ? tr('Enregistrement...', 'جارٍ الحفظ...') : tr('Enregistrer', 'حفظ')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 2: IMPORT EXISTING INVENTORY PURCHASES (Portal Centered) */}
      {isImportModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
            <div className="bg-[#14171E] border border-white/10 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
              <div className="flex items-center justify-between p-5 border-b border-white/[0.07] bg-[#101319] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-400/25 flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">
                      {tr('Importer les Achats depuis le Stock Existant', 'استيراد المشتريات من المخزون الحالي')}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {tr(
                        "Cochez les équipements déjà ajoutés que vous souhaitez comptabiliser dans le graphique des dépenses (au prix d'achat).",
                        'حدّد المعدات المضافة مسبقاً التي تريد احتسابها في مخطط المصاريف (بسعر الشراء).'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-5 py-3 bg-[#101520] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-sky-300">{tr('Quantité initiale :', 'الكمية الأولية:')}</span>
                  <button
                    type="button"
                    onClick={() => switchImportQtyMode('stock_plus_sold')}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      importQtyMode === 'stock_plus_sold'
                        ? 'btn-blue-gradient'
                        : 'bg-white/[0.06] text-slate-300 border border-white/10'
                    }`}
                  >
                    {tr('Stock + Vendus (total acheté)', 'المخزون + المباع (إجمالي الشراء)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchImportQtyMode('current_stock')}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      importQtyMode === 'current_stock'
                        ? 'btn-blue-gradient'
                        : 'bg-white/[0.06] text-slate-300 border border-white/10'
                    }`}
                  >
                    {tr('Stock restant seul', 'المخزون المتبقي فقط')}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      equipment.forEach((eq) => {
                        if ((eq.costPrice || 0) > 0) all[eq.id] = true;
                      });
                      setSelectedImportIds(all);
                    }}
                    className="text-sky-400 font-black hover:underline cursor-pointer"
                  >
                    {tr('Tout cocher', 'تحديد الكل')}
                  </button>
                  <span className="text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedImportIds({})}
                    className="text-slate-400 font-bold hover:underline cursor-pointer"
                  >
                    {tr('Tout décocher', 'إلغاء التحديد')}
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-2 overflow-y-auto flex-1">
                {importError && (
                  <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-300 text-xs font-bold mb-2">
                    {importError}
                  </div>
                )}

                {equipment.map((eq) => {
                  const checked = Boolean(selectedImportIds[eq.id]);
                  const qty = customImportQty[eq.id] ?? getEquipmentTotalStock(eq);
                  const cost = Number(eq.costPrice) || 0;
                  const alreadyInExpenses = recordedEquipmentIds.has(eq.id);
                  const lineTotal = Math.round(qty * cost * 100) / 100;

                  return (
                    <div
                      key={eq.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                        checked
                          ? 'bg-sky-500/10 border-sky-400/35'
                          : 'bg-[#10131A] border-white/[0.07]'
                      }`}
                    >
                      <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={cost <= 0}
                          onChange={(e) =>
                            setSelectedImportIds((prev) => ({
                              ...prev,
                              [eq.id]: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-sky-500 rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-white truncate">
                              {eq.name}
                            </span>
                            {alreadyInExpenses && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25">
                                {tr('Déjà enregistré', 'مسجّل مسبقاً')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {tr('Ajouté le', 'أضيف في')}{' '}
                            {eq.createdAt ? formatLocaleDate(eq.createdAt, lang) : '—'} ·{' '}
                            {tr("Prix d'achat :", 'سعر الشراء:')}{' '}
                            <strong className="text-rose-400">
                              {formatCurrency(cost, currency)}
                            </strong>
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min="0"
                          value={qty}
                          onChange={(e) =>
                            setCustomImportQty((prev) => ({
                              ...prev,
                              [eq.id]: Math.max(0, parseInt(e.target.value, 10) || 0),
                            }))
                          }
                          className="w-16 bg-[#0D1016] border border-white/10 rounded-lg px-2 py-1 text-xs font-black text-center text-white"
                          title={tr('Quantité achetée', 'الكمية المشتراة')}
                        />
                        <div className="w-24 text-right text-xs font-black text-rose-400 tabular-nums">
                          {formatCurrency(lineTotal, currency)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 sm:p-5 border-t border-white/[0.07] bg-[#101319] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="text-xs">
                  <span className="text-slate-400 font-semibold">
                    {selectedImportSummary.count} {tr('article(s)', 'منتج')} · {selectedImportSummary.totalUnits} {tr('pcs', 'قطعة')} :
                  </span>{' '}
                  <strong className="text-rose-400 text-sm font-black tabular-nums">
                    −{formatCurrency(selectedImportSummary.totalCost, currency)}
                  </strong>
                </div>
                <div className="flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    {tr('Annuler', 'إلغاء')}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmImportStock}
                    disabled={importingStock || selectedImportSummary.count === 0}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl btn-blue-gradient text-xs font-black disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {importingStock
                        ? tr('Importation...', 'جارٍ الاستيراد...')
                        : tr('Importer dans les dépenses', 'استيراد إلى المصاريف')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
