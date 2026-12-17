'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Coins,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
  CheckCircle2,
  SlidersHorizontal,
  Download,
  X,
  Check,
  Table,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import {
  Sale,
  MonthlyIncomeRecord,
  buildMonthlyIncomeRecords,
} from '@/types/inventory';
import { formatCurrency, CurrencyCode, CURRENCY_CONFIG } from '@/lib/currency';
import { useLanguage, getMonthShortNames, getMonthFullNames } from '@/lib/i18n';

interface MonthlySalesChartProps {
  sales: Sale[];
  monthlyIncomes: MonthlyIncomeRecord[];
  currency: CurrencyCode;
  onSaveMonthlyAdjustment?: (payload: {
    monthKey: string;
    manualIncome: number;
    extraCharges: number;
    notes?: string;
  }) => Promise<void>;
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

/**
 * Fritsch-Carlson monotone cubic Hermite spline for SVG path generation.
 * Ensures smooth curves through every month point without overshooting below 0.
 */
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

export default function MonthlySalesChart({
  sales,
  monthlyIncomes,
  currency,
  onSaveMonthlyAdjustment,
}: MonthlySalesChartProps) {
  const { lang, tr } = useLanguage();
  const monthShortNames = getMonthShortNames(lang);
  const monthFullNames = getMonthFullNames(lang);
  const currentYear = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth(); // 0..11

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showProfitCurve, setShowProfitCurve] = useState<boolean>(true);
  const [showChargesCurve, setShowChargesCurve] = useState<boolean>(true);
  const [showLedgerTable, setShowLedgerTable] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  // Month adjustment modal state
  const [editingMonth, setEditingMonth] = useState<MonthlyIncomeRecord | null>(null);
  const [draftManualIncome, setDraftManualIncome] = useState<string>('0');
  const [draftExtraCharges, setDraftExtraCharges] = useState<string>('0');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [savingMonth, setSavingMonth] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reconcile stored monthly incomes with live sales so chart is always instant & exact
  const allMergedRecords = useMemo(() => {
    return buildMonthlyIncomeRecords(sales, monthlyIncomes);
  }, [sales, monthlyIncomes]);

  const storedKeysSet = useMemo(() => {
    return new Set((monthlyIncomes || []).map((m) => m.monthKey));
  }, [monthlyIncomes]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear - 1, currentYear]);
    for (const r of allMergedRecords) {
      if (r.year) yrs.add(r.year);
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [allMergedRecords, currentYear]);

  // Build all 12 months (Jan..Dec) for the selected year
  const monthsData = useMemo(() => {
    const byKey = new Map<string, MonthlyIncomeRecord>();
    for (const r of allMergedRecords) {
      byKey.set(r.monthKey, r);
    }

    return Array.from({ length: 12 }, (_, idx) => {
      const monthNum = idx + 1;
      const monthKey = `${selectedYear}-${String(monthNum).padStart(2, '0')}`;
      const existing = byKey.get(monthKey);

      const record: MonthlyIncomeRecord = existing || {
        monthKey,
        year: selectedYear,
        month: monthNum,
        salesIncome: 0,
        manualIncome: 0,
        totalIncome: 0,
        productCharges: 0,
        extraCharges: 0,
        totalCharges: 0,
        netProfit: 0,
        profitMarginPercent: 0,
        chargePercent: 0,
        salesCount: 0,
        unitsSold: 0,
        updatedAt: '',
      };

      return {
        ...record,
        shortLabel: monthShortNames[idx],
        fullLabel: `${monthFullNames[idx]} ${selectedYear}`,
        isPersisted:
          storedKeysSet.has(monthKey) ||
          record.totalIncome > 0 ||
          record.totalCharges > 0 ||
          (selectedYear === currentYear && idx === currentMonthIdx),
      };
    });
  }, [allMergedRecords, selectedYear, storedKeysSet, currentYear, currentMonthIdx, monthShortNames, monthFullNames]);

  // Yearly totals
  const yearTotals = useMemo(() => {
    let income = 0;
    let charges = 0;
    let profit = 0;
    let salesCount = 0;
    let unitsSold = 0;
    let activeMonths = 0;

    for (const m of monthsData) {
      income += m.totalIncome;
      charges += m.totalCharges;
      profit += m.netProfit;
      salesCount += m.salesCount;
      unitsSold += m.unitsSold;
      if (m.totalIncome > 0 || m.totalCharges > 0) activeMonths++;
    }

    const profitPct = income > 0 ? Math.round((profit / income) * 1000) / 10 : 0;
    const chargePct = income > 0 ? Math.round((charges / income) * 1000) / 10 : 0;

    return { income, charges, profit, profitPct, chargePct, salesCount, unitsSold, activeMonths };
  }, [monthsData]);

  // SVG coordinate system
  const svgWidth = 960;
  const svgHeight = 320;
  const padLeft = 68;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 44;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const baselineY = padTop + plotHeight;

  const yCeiling = useMemo(() => {
    const rawMax = Math.max(
      ...monthsData.map((m) => Math.max(m.totalIncome, m.totalCharges, Math.max(0, m.netProfit))),
      0
    );
    return computeNiceCeiling(rawMax);
  }, [monthsData]);

  const toX = (idx: number) => padLeft + (idx / 11) * plotWidth;
  const toY = (val: number) => {
    const clamped = Math.max(0, val);
    return padTop + plotHeight - (clamped / yCeiling) * plotHeight;
  };

  const incomePoints: Point2D[] = useMemo(
    () => monthsData.map((m, idx) => ({ x: toX(idx), y: toY(m.totalIncome) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthsData, yCeiling]
  );

  const profitPoints: Point2D[] = useMemo(
    () => monthsData.map((m, idx) => ({ x: toX(idx), y: toY(Math.max(0, m.netProfit)) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthsData, yCeiling]
  );

  const chargesPoints: Point2D[] = useMemo(
    () => monthsData.map((m, idx) => ({ x: toX(idx), y: toY(m.totalCharges) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthsData, yCeiling]
  );

  const incomeLinePath = useMemo(() => buildMonotoneCubicPath(incomePoints), [incomePoints]);
  const incomeAreaPath = useMemo(() => {
    if (incomePoints.length === 0) return '';
    return `${incomeLinePath} L ${incomePoints[incomePoints.length - 1].x.toFixed(2)} ${baselineY} L ${incomePoints[0].x.toFixed(2)} ${baselineY} Z`;
  }, [incomeLinePath, incomePoints, baselineY]);

  const profitLinePath = useMemo(() => buildMonotoneCubicPath(profitPoints), [profitPoints]);
  const profitAreaPath = useMemo(() => {
    if (profitPoints.length === 0) return '';
    return `${profitLinePath} L ${profitPoints[profitPoints.length - 1].x.toFixed(2)} ${baselineY} L ${profitPoints[0].x.toFixed(2)} ${baselineY} Z`;
  }, [profitLinePath, profitPoints, baselineY]);

  const chargesLinePath = useMemo(() => buildMonotoneCubicPath(chargesPoints), [chargesPoints]);

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const value = yCeiling * ratio;
      return {
        value,
        y: toY(value),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yCeiling]);

  const currencySymbol = CURRENCY_CONFIG[currency]?.symbol || currency;

  const openEditMonthModal = (m: MonthlyIncomeRecord) => {
    setEditingMonth(m);
    setDraftManualIncome(String(m.manualIncome || 0));
    setDraftExtraCharges(String(m.extraCharges || 0));
    setDraftNotes(m.notes || '');
    setSaveError(null);
  };

  const handleSaveMonthForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonth || !onSaveMonthlyAdjustment) return;
    setSavingMonth(true);
    setSaveError(null);
    try {
      await onSaveMonthlyAdjustment({
        monthKey: editingMonth.monthKey,
        manualIncome: Number(draftManualIncome) || 0,
        extraCharges: Math.max(0, Number(draftExtraCharges) || 0),
        notes: draftNotes.trim(),
      });
      setEditingMonth(null);
    } catch (err: any) {
      setSaveError(err.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSavingMonth(false);
    }
  };

  const exportMonthlyCSV = () => {
    const headers = [
      'Mois',
      'Ventes_CA',
      'Revenu_Manuel',
      'Revenu_Total',
      'Charges_Produits',
      'Charges_Supplementaires',
      'Charges_Totales',
      'Benefice_Net',
      'Marge_Pct',
      'Nb_Ventes',
      'Articles_Vendus',
      'Notes',
    ];
    const rows = monthsData.map((m) => [
      m.monthKey,
      m.salesIncome,
      m.manualIncome,
      m.totalIncome,
      m.productCharges,
      m.extraCharges,
      m.totalCharges,
      m.netProfit,
      `${m.profitMarginPercent}%`,
      m.salesCount,
      m.unitsSold,
      `"${(m.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvString = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kickboxing-revenus-mensuels-${selectedYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hoveredMonth = hoveredIdx !== null ? monthsData[hoveredIdx] : null;

  // Compute split bar widths for hovered month
  const getIncomeSplit = (m: MonthlyIncomeRecord) => {
    if (m.totalIncome <= 0) {
      return {
        chargeBarPct: m.totalCharges > 0 ? 100 : 0,
        profitBarPct: 0,
        chargePctLabel: m.totalCharges > 0 ? '100%' : '0%',
        profitPctLabel: '0%',
      };
    }
    if (m.netProfit < 0) {
      return {
        chargeBarPct: 100,
        profitBarPct: 0,
        chargePctLabel: `${m.chargePercent}%`,
        profitPctLabel: `${m.profitMarginPercent}%`,
      };
    }
    const rawChargePct = Math.min(100, Math.max(0, (m.totalCharges / m.totalIncome) * 100));
    const rawProfitPct = Math.max(0, 100 - rawChargePct);
    return {
      chargeBarPct: rawChargePct,
      profitBarPct: rawProfitPct,
      chargePctLabel: `${Math.round(rawChargePct * 10) / 10}%`,
      profitPctLabel: `${Math.round(rawProfitPct * 10) / 10}%`,
    };
  };

  // Live preview inside edit modal
  const previewSalesIncome = editingMonth?.salesIncome || 0;
  const previewProductCharges = editingMonth?.productCharges || 0;
  const previewTotalIncome = previewSalesIncome + (Number(draftManualIncome) || 0);
  const previewTotalCharges = previewProductCharges + Math.max(0, Number(draftExtraCharges) || 0);
  const previewNetProfit = previewTotalIncome - previewTotalCharges;

  return (
    <div className="rounded-3xl obsidian-card p-5 sm:p-6 space-y-5">
      {/* 1. HEADER & CONTROLS */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-[0_0_24px_-4px_rgba(56,189,248,0.6)] shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                {tr('Courbe des Ventes & Revenus Mensuels', 'منحنى المبيعات والمداخيل الشهرية')}
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                <CheckCircle2 className="w-3 h-3 text-sky-400" />
                <span>{tr('Revenus stockés mois par mois', 'المداخيل محفوظة شهراً بشهر')}</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {tr(
                'Survolez un mois sur la courbe pour voir la part du Bénéfice net par rapport aux Charges sur le revenu du mois.',
                'مرّر المؤشر على أي شهر لمعرفة نسبة الربح الصافي مقارنة بالتكاليف والمصاريف.'
              )}
            </p>
          </div>
        </div>

        {/* Year Selector + Curve Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive Legend Toggles */}
          <div className="flex items-center gap-1.5 bg-[#0E1117] border border-white/[0.08] p-1 rounded-xl text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-sky-400 to-blue-600 text-white font-bold shadow-[0_0_14px_-3px_rgba(56,189,248,0.6)]">
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>{tr('Revenu', 'الدخل')}</span>
            </span>

            <button
              type="button"
              onClick={() => setShowProfitCurve((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                showProfitCurve
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
                  : 'text-slate-400 hover:text-white'
              }`}
              title={tr('Afficher / masquer la courbe du bénéfice net', 'إظهار / إخفاء منحنى الربح الصافي')}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  showProfitCurve ? 'bg-cyan-400' : 'bg-cyan-500/50'
                }`}
              />
              <span>{tr('Profit', 'الربح')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowChargesCurve((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                showChargesCurve
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                  : 'text-slate-400 hover:text-white'
              }`}
              title={tr('Afficher / masquer la courbe des charges', 'إظهار / إخفاء منحنى التكاليف')}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  showChargesCurve ? 'bg-amber-400' : 'bg-amber-500/50'
                }`}
              />
              <span>{tr('Charges', 'التكاليف')}</span>
            </button>
          </div>

          {/* Year Stepper */}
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
              aria-label={tr("Choisir l'année", 'اختر السنة')}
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
        </div>
      </div>

      {/* 2. ANNUAL SUMMARY PILLS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#10141D] border border-sky-400/20 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-sky-400">
              {tr(`Revenu Annuel (${selectedYear})`, `الدخل السنوي (${selectedYear})`)}
            </span>
            <div className="text-lg sm:text-xl font-black text-white mt-0.5 tabular-nums">
              {formatCurrency(yearTotals.income, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {yearTotals.salesCount} {tr('ventes', 'مبيعات')} · {yearTotals.unitsSold} {tr('pcs', 'قطعة')}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-[0_0_16px_-3px_rgba(56,189,248,0.55)]">
            <Coins className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#141310] border border-amber-400/20 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
              {tr(`Charges Cumulées (${selectedYear})`, `إجمالي التكاليف (${selectedYear})`)}
            </span>
            <div className="text-lg sm:text-xl font-black text-amber-300 mt-0.5 tabular-nums">
              {formatCurrency(yearTotals.charges, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {yearTotals.chargePct}% {tr('du revenu annuel', 'من الدخل السنوي')}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#0F1722] border border-cyan-400/25 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
              {tr(`Bénéfice Net (${selectedYear})`, `الربح الصافي (${selectedYear})`)}
            </span>
            <div
              className={`text-lg sm:text-xl font-black mt-0.5 tabular-nums ${
                yearTotals.profit >= 0 ? 'text-cyan-300' : 'text-rose-400'
              }`}
            >
              {yearTotals.profit >= 0 ? '+' : ''}
              {formatCurrency(yearTotals.profit, currency)}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              {tr('Marge nette :', 'صافي الهامش:')}{' '}
              <strong className="text-sky-300">{yearTotals.profitPct}%</strong>
            </span>
          </div>
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center ${
              yearTotals.profit >= 0
                ? 'bg-gradient-to-br from-cyan-400 to-blue-600 shadow-[0_0_16px_-3px_rgba(34,211,238,0.55)]'
                : 'bg-rose-500/25 text-rose-300 border border-rose-400/30'
            }`}
          >
            {yearTotals.profit >= 0 ? (
              <ArrowUpRight className="w-4 h-4" />
            ) : (
              <ArrowDownRight className="w-4 h-4" />
            )}
          </div>
        </div>
      </div>

      {/* 3. INTERACTIVE SVG CURVE AREA WITH RICH HOVER TOOLTIP */}
      <div
        className="relative rounded-2xl obsidian-chart-surface border border-white/[0.07] p-2 sm:p-4 select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`Courbe des ventes mensuelles ${selectedYear}`}
        >
          <defs>
            <linearGradient id="incomeStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
            <linearGradient id="incomeAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
              <stop offset="55%" stopColor="#2563eb" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="profitAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.0" />
            </linearGradient>
            <filter id="blueCurveGlow" x="-10%" y="-20%" width="120%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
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

          {/* Active Month Vertical Highlight Bar */}
          {hoveredIdx !== null && (
            <g>
              <rect
                x={toX(hoveredIdx) - plotWidth / 24}
                y={padTop}
                width={plotWidth / 12}
                height={plotHeight}
                rx={8}
                fill="#38bdf8"
                opacity="0.1"
              />
              <line
                x1={toX(hoveredIdx)}
                y1={padTop}
                x2={toX(hoveredIdx)}
                y2={baselineY}
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            </g>
          )}

          {/* Area Fills */}
          <path d={incomeAreaPath} fill="url(#incomeAreaGrad)" />
          {showProfitCurve && <path d={profitAreaPath} fill="url(#profitAreaGrad)" />}

          {/* Charges Curve (Amber Dashed) */}
          {showChargesCurve && (
            <path
              d={chargesLinePath}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
          )}

          {/* Net Profit Curve (Luminous Cyan) */}
          {showProfitCurve && (
            <path
              d={profitLinePath}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}

          {/* Total Income / Sales Curve (Primary Glowing Blue Gradient) */}
          <path
            d={incomeLinePath}
            fill="none"
            stroke="url(#incomeStrokeGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            filter="url(#blueCurveGlow)"
          />

          {/* Data Points & X-Axis Labels */}
          {monthsData.map((m, idx) => {
            const cx = toX(idx);
            const cyIncome = incomePoints[idx].y;
            const cyProfit = profitPoints[idx].y;
            const cyCharges = chargesPoints[idx].y;
            const isHovered = hoveredIdx === idx;
            const isCurrentMonth =
              selectedYear === currentYear && idx === currentMonthIdx;

            return (
              <g key={m.monthKey}>
                {/* Charges Dot */}
                {showChargesCurve && (isHovered || m.totalCharges > 0) && (
                  <circle
                    cx={cx}
                    cy={cyCharges}
                    r={isHovered ? 5 : 3}
                    fill="#0e1117"
                    stroke="#fbbf24"
                    strokeWidth={isHovered ? 2.5 : 2}
                  />
                )}

                {/* Profit Dot */}
                {showProfitCurve && (isHovered || m.totalIncome > 0 || m.netProfit !== 0) && (
                  <circle
                    cx={cx}
                    cy={cyProfit}
                    r={isHovered ? 5.5 : 3.5}
                    fill="#0e1117"
                    stroke={m.netProfit < 0 ? '#fb7185' : '#22d3ee'}
                    strokeWidth={isHovered ? 2.8 : 2}
                  />
                )}

                {/* Income Primary Dot */}
                {isHovered && (
                  <circle
                    cx={cx}
                    cy={cyIncome}
                    r={11}
                    fill="#38bdf8"
                    opacity="0.24"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cyIncome}
                  r={isHovered ? 6 : m.totalIncome > 0 ? 4.2 : 3}
                  fill={isHovered ? '#38bdf8' : '#0e1117'}
                  stroke={m.totalIncome > 0 || isHovered ? '#38bdf8' : '#475569'}
                  strokeWidth={isHovered ? 3 : 2.2}
                />

                {/* Month Label on X-Axis */}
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
                {isCurrentMonth && (
                  <circle cx={cx} cy={baselineY + 31} r={2.5} fill="#38bdf8" />
                )}
              </g>
            );
          })}

          {/* Full-Height Invisible Hover & Click Hit Columns (1 per month) */}
          {monthsData.map((m, idx) => {
            const colWidth = plotWidth / 12;
            const xStart = toX(idx) - colWidth / 2;
            return (
              <rect
                key={`hit-${m.monthKey}`}
                x={xStart}
                y={padTop - 10}
                width={colWidth}
                height={plotHeight + 42}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onTouchStart={() => setHoveredIdx(idx)}
                onClick={() => {
                  if (onSaveMonthlyAdjustment) {
                    openEditMonthModal(m);
                  }
                }}
              />
            );
          })}
        </svg>

        {/* FLOATING HOVER TOOLTIP: INCOME -> PROFIT VS CHARGE BREAKDOWN */}
        {hoveredMonth && hoveredIdx !== null && (() => {
          const split = getIncomeSplit(hoveredMonth);
          const leftPct = (toX(hoveredIdx) / svgWidth) * 100;
          const alignClass =
            hoveredIdx <= 2
              ? 'left-2 sm:left-6 translate-x-0'
              : hoveredIdx >= 9
              ? 'right-2 sm:right-6 translate-x-0'
              : '-translate-x-1/2';

          return (
            <div
              style={
                hoveredIdx > 2 && hoveredIdx < 9
                  ? { left: `${leftPct}%` }
                  : undefined
              }
              className={`z-30 pointer-events-none sm:absolute top-2 ${alignClass} mt-2 sm:mt-0 w-full sm:w-80 rounded-2xl bg-slate-900/95 backdrop-blur-md text-white p-4 shadow-2xl border border-slate-700/80 ring-1 ring-white/10 animate-fadeIn`}
            >
              {/* Tooltip Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-700/80">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="text-xs font-black tracking-wide uppercase text-white">
                    {hoveredMonth.fullLabel}
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {hoveredMonth.salesCount} {tr(hoveredMonth.salesCount > 1 ? 'ventes' : 'vente', 'مبيعات')} · {hoveredMonth.unitsSold} {tr('pcs', 'قطعة')}
                </span>
              </div>

              {/* Month Total Income */}
              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="text-xs text-slate-300 font-semibold">
                  {tr('Revenu du mois (CA) :', 'دخل الشهر:')}
                </span>
                <span className="text-base font-black text-blue-400">
                  {formatCurrency(hoveredMonth.totalIncome, currency)}
                </span>
              </div>

              {/* Visual Split Bar: Profit vs Charges out of Month Income */}
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>{tr('Répartition Charges / Profit', 'توزيع التكاليف / الربح')}</span>
                  <span>
                    {hoveredMonth.totalIncome > 0 || hoveredMonth.totalCharges > 0
                      ? tr(
                          `${split.chargePctLabel} charges · ${split.profitPctLabel} profit`,
                          `${split.chargePctLabel} تكاليف · ${split.profitPctLabel} ربح`
                        )
                      : tr('Aucune activité', 'لا يوجد نشاط')}
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex border border-slate-700/80">
                  {split.chargeBarPct > 0 && (
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${split.chargeBarPct}%` }}
                    />
                  )}
                  {split.profitBarPct > 0 && (
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
                      style={{ width: `${split.profitBarPct}%` }}
                    />
                  )}
                </div>
              </div>

              {/* Detailed Charges & Net Profit Rows */}
              <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>{tr('Charges (Coût & frais)', 'التكاليف (الشراء والمصاريف)')}</span>
                  </span>
                  <div>
                    <span className="font-black text-amber-300">
                      {formatCurrency(hoveredMonth.totalCharges, currency)}
                    </span>
                    <span className="text-[10px] text-slate-400 mx-1.5">
                      ({split.chargePctLabel})
                    </span>
                  </div>
                </div>

                {hoveredMonth.extraCharges > 0 && (
                  <div className="text-[10px] text-slate-400 px-3 flex justify-between">
                    <span>{tr('Dont achats stock:', 'تكلفة السلع:')} {formatCurrency(hoveredMonth.productCharges, currency)}</span>
                    <span>+ {tr('Frais:', 'مصاريف:')} {formatCurrency(hoveredMonth.extraCharges, currency)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="flex items-center gap-1.5 text-cyan-300 font-bold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        hoveredMonth.netProfit >= 0 ? 'bg-cyan-400' : 'bg-rose-400'
                      }`}
                    />
                    <span>{tr('Bénéfice Net (Profit)', 'الربح الصافي')}</span>
                  </span>
                  <div>
                    <span
                      className={`font-black text-sm ${
                        hoveredMonth.netProfit >= 0 ? 'text-cyan-300' : 'text-rose-400'
                      }`}
                    >
                      {hoveredMonth.netProfit >= 0 ? '+' : ''}
                      {formatCurrency(hoveredMonth.netProfit, currency)}
                    </span>
                    <span className="text-[10px] text-slate-300 mx-1.5 font-bold">
                      ({split.profitPctLabel})
                    </span>
                  </div>
                </div>
              </div>

              {hoveredMonth.notes && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 text-[11px] text-slate-300 italic truncate">
                  📝 {hoveredMonth.notes}
                </div>
              )}

              {onSaveMonthlyAdjustment && (
                <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[10px] text-blue-300/90 font-semibold flex items-center justify-between">
                  <span>{tr('Cliquez sur le mois pour ajuster charges / revenus', 'اضغط على الشهر لتعديل التكاليف أو المداخيل')}</span>
                  <span>✎</span>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* 4. STORED MONTHLY INCOME LEDGER BAR & COLLAPSIBLE TABLE */}
      <div className="pt-3 border-t border-white/[0.07]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setShowLedgerTable((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-black text-slate-200 hover:text-sky-300 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-sky-500/10 border border-white/[0.08] transition-colors cursor-pointer"
          >
            <Table className="w-4 h-4 text-sky-400" />
            <span>
              {tr(`Registre des Revenus Mensuels Stockés (${selectedYear})`, `سجل المداخيل الشهرية المحفوظة (${selectedYear})`)}
            </span>
            {showLedgerTable ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div className="flex items-center gap-2">
            {onSaveMonthlyAdjustment && (
              <button
                type="button"
                onClick={() =>
                  openEditMonthModal(
                    monthsData[selectedYear === currentYear ? currentMonthIdx : 0]
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25 text-xs font-bold transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                <span>{tr('Ajuster Charges / Mois', 'تعديل المصاريف / الشهر')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={exportMonthlyCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] text-xs font-bold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>{tr('CSV Mensuel', 'تصدير CSV الشهري')}</span>
            </button>
          </div>
        </div>

        {showLedgerTable && (
          <div className="mt-4 rounded-2xl border border-white/[0.08] overflow-hidden animate-fadeIn">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0F1218] border-b border-white/[0.07] text-[11px] font-black uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">{tr('Mois', 'الشهر')}</th>
                    <th className="py-3 px-3">{tr('Opérations', 'العمليات')}</th>
                    <th className="py-3 px-3">{tr('Revenu Stocké (CA)', 'الدخل المحفوظ')}</th>
                    <th className="py-3 px-3">{tr('Charges (Coût + Frais)', 'التكاليف والمصاريف')}</th>
                    <th className="py-3 px-3">{tr('Bénéfice Net', 'الربح الصافي')}</th>
                    <th className="py-3 px-3">{tr('Part Profit / Charges', 'نسبة الربح / التكاليف')}</th>
                    {onSaveMonthlyAdjustment && (
                      <th className="py-3 px-4 text-right">{tr('Action', 'إجراء')}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {monthsData.map((m, idx) => {
                    const split = getIncomeSplit(m);
                    const isCurrent =
                      selectedYear === currentYear && idx === currentMonthIdx;
                    return (
                      <tr
                        key={m.monthKey}
                        className={`hover:bg-sky-500/[0.06] transition-colors ${
                          isCurrent ? 'bg-sky-500/[0.07]' : 'bg-[#12151C]'
                        }`}
                      >
                        <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span>{m.fullLabel}</span>
                            {isCurrent && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 font-black">
                                {tr('En cours', 'الحالي')}
                              </span>
                            )}
                          </div>
                          {m.notes && (
                            <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                              {m.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-400 font-semibold whitespace-nowrap">
                          {m.salesCount} {tr(m.salesCount > 1 ? 'ventes' : 'vente', 'مبيعات')} ({m.unitsSold} {tr('pcs', 'قطعة')})
                        </td>
                        <td className="py-3 px-3 font-black text-sky-400 whitespace-nowrap tabular-nums">
                          {formatCurrency(m.totalIncome, currency)}
                          {m.manualIncome !== 0 && (
                            <span className="block text-[10px] text-indigo-300 font-semibold">
                              {tr('dont manuel:', 'منها يدوي:')} {formatCurrency(m.manualIncome, currency)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-bold text-amber-400 whitespace-nowrap tabular-nums">
                          {formatCurrency(m.totalCharges, currency)}
                          {m.extraCharges > 0 && (
                            <span className="block text-[10px] text-amber-300 font-semibold">
                              {tr('dont frais:', 'منها مصاريف:')} +{formatCurrency(m.extraCharges, currency)}
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-3 font-black whitespace-nowrap tabular-nums ${
                            m.netProfit >= 0 ? 'text-cyan-300' : 'text-rose-400'
                          }`}
                        >
                          {m.netProfit >= 0 ? '+' : ''}
                          {formatCurrency(m.netProfit, currency)}
                        </td>
                        <td className="py-3 px-3 min-w-[150px]">
                          {m.totalIncome > 0 || m.totalCharges > 0 ? (
                            <div className="space-y-1">
                              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden flex">
                                <div
                                  className="bg-amber-400 h-full"
                                  style={{ width: `${split.chargeBarPct}%` }}
                                />
                                <div
                                  className="bg-gradient-to-r from-cyan-400 to-blue-500 h-full"
                                  style={{ width: `${split.profitBarPct}%` }}
                                />
                              </div>
                              <div className="flex justify-between text-[10px] font-bold">
                                <span className="text-amber-300">{split.chargePctLabel} {tr('chg', 'تكاليف')}</span>
                                <span className="text-cyan-300">{split.profitPctLabel} {tr('profit', 'ربح')}</span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-600 text-[11px]">—</span>
                          )}
                        </td>
                        {onSaveMonthlyAdjustment && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditMonthModal(m)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-sky-500 hover:text-white text-slate-300 font-bold text-[11px] transition-colors cursor-pointer"
                            >
                              {tr('Modifier', 'تعديل')}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 5. CENTERED MODAL FOR SAVING MONTHLY EXTRA CHARGES / MANUAL INCOME */}
      {editingMonth &&
        mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
            <div className="bg-[#14171E] border border-white/10 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden text-slate-100 animate-scaleUp flex flex-col max-h-[90vh]">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07] bg-[#101319] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center font-bold shadow-[0_0_16px_-3px_rgba(56,189,248,0.55)]">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">
                      {tr('Bilan Mensuel', 'الحصيلة الشهرية')} · {monthFullNames[editingMonth.month - 1]} {editingMonth.year}
                    </h4>
                    <p className="text-xs text-slate-400">
                      {tr('Enregistrer des charges annexes ou un revenu complémentaire', 'تسجيل مصاريف إضافية أو مداخيل تكميلية')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMonth(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveMonthForm} className="p-5 space-y-4 overflow-y-auto">
                {saveError && (
                  <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-300 text-xs font-bold">
                    {saveError}
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-[#0F1218] border border-white/[0.07] space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-black text-slate-300 mb-1">
                    <Info className="w-3.5 h-3.5 text-sky-400" />
                    <span>
                      {tr(
                        `Calculé automatiquement depuis vos ventes (${editingMonth.salesCount}) :`,
                        `محسوب تلقائياً من مبيعاتك (${editingMonth.salesCount}):`
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{tr('Ventes enregistrées :', 'المبيعات المسجلة:')}</span>
                    <strong className="text-sky-400 tabular-nums">
                      {formatCurrency(editingMonth.salesIncome, currency)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{tr("Coût d'achat des articles vendus :", 'تكلفة شراء المنتجات المباعة:')}</span>
                    <strong className="text-amber-400 tabular-nums">
                      {formatCurrency(editingMonth.productCharges, currency)}
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-300 mb-1">
                    {tr(`Charges supplémentaires du mois (${currencySymbol}) :`, `مصاريف إضافية للشهر (${currencySymbol}):`)}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draftExtraCharges}
                    onChange={(e) => setDraftExtraCharges(e.target.value)}
                    placeholder={tr('Ex: transport, livraison, loyer...', 'مثال: نقل، توصيل، كراء...')}
                    className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {tr(
                      "S'ajoute au coût d'achat des équipements pour calculer votre profit réel du mois.",
                      'تُضاف إلى تكلفة الشراء لحساب الربح الحقيقي للشهر.'
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-300 mb-1">
                    {tr(`Revenu complémentaire / Archive manuelle (${currencySymbol}) :`, `دخل تكميلي / أرشيف يدوي (${currencySymbol}):`)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draftManualIncome}
                    onChange={(e) => setDraftManualIncome(e.target.value)}
                    placeholder="0"
                    className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-sky-400"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {tr(
                      "Utile pour stocker le revenu d'un ancien mois ou une recette hors inventaire.",
                      'مفيد لحفظ مداخيل شهر سابق أو مداخيل خارج المخزون.'
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-300 mb-1">
                    {tr('Note du mois (optionnel) :', 'ملاحظة الشهر (اختياري):')}
                  </label>
                  <input
                    type="text"
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder={tr('Ex: Rentrée sportive Septembre, arrivage gants...', 'مثال: بداية الموسم الرياضي، شحنة قفازات...')}
                    className="w-full bg-[#0D1016] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-medium text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold text-slate-300">
                    <span>{tr('Revenu Total Stocké :', 'إجمالي الدخل المحفوظ:')}</span>
                    <span className="text-sky-300 tabular-nums">
                      {formatCurrency(previewTotalIncome, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-300">
                    <span>{tr('Charges Totales :', 'إجمالي التكاليف:')}</span>
                    <span className="text-amber-300 tabular-nums">
                      {formatCurrency(previewTotalCharges, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-sm pt-1 border-t border-sky-400/20">
                    <span className="text-white">{tr('Bénéfice Net du Mois :', 'الربح الصافي للشهر:')}</span>
                    <span
                      className={
                        previewNetProfit >= 0 ? 'text-cyan-300' : 'text-rose-400'
                      }
                    >
                      {previewNetProfit >= 0 ? '+' : ''}
                      {formatCurrency(previewNetProfit, currency)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingMonth(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {tr('Annuler', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingMonth}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl btn-blue-gradient text-xs font-black transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingMonth ? tr('Sauvegarde...', 'جارٍ الحفظ...') : tr('Enregistrer le Mois', 'حفظ الشهر')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
