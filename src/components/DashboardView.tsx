'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PackageCheck,
  AlertTriangle,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
  PlusCircle,
  BarChart3,
  ShoppingBag,
  Clock,
  Sparkles,
  HelpCircle,
  TrendingUp,
  Boxes,
  Plus,
  Coins,
  ChevronDown,
  ChevronUp,
  Receipt,
  Scale,
  Wallet,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react';
import {
  Equipment,
  InventoryStats,
  Sale,
  MonthlyIncomeRecord,
  InventoryExpense,
  AddExpensePayload,
} from '@/types/inventory';
import { formatCurrency, CurrencyCode, CURRENCY_CONFIG } from '@/lib/currency';
import { CATEGORY_CONFIG } from '@/lib/categoryColors';
import { useLanguage, getCategoryBadge, getCategoryLabel, getPaymentLabel, formatLocaleDate } from '@/lib/i18n';
import MonthlySalesChart from './MonthlySalesChart';
import InventoryExpensesChart from './InventoryExpensesChart';

interface DashboardViewProps {
  stats: InventoryStats | null;
  equipment?: Equipment[];
  sales?: Sale[];
  expenses?: InventoryExpense[];
  monthlyIncomes?: MonthlyIncomeRecord[];
  onSaveMonthlyAdjustment?: (payload: {
    monthKey: string;
    manualIncome: number;
    extraCharges: number;
    notes?: string;
  }) => Promise<void>;
  onAddExpense?: (payload: AddExpensePayload) => Promise<void>;
  onImportExpensesFromInventory?: (items: AddExpensePayload[]) => Promise<void>;
  onDeleteExpense?: (id: string) => Promise<void>;
  onSaveInitialCashBalance?: (amount: number) => Promise<void>;
  currency: CurrencyCode;
  onQuickRestock: (equipmentId: string, amount: number) => void;
  onNavigateToInventory: () => void;
  onNavigateToPos: () => void;
  onNavigateToSales: () => void;
  onNavigateToSettings?: () => void;
  onOpenAddModal?: () => void;
  onOpenHelpModal?: () => void;
}

export default function DashboardView({
  stats,
  equipment = [],
  sales = [],
  expenses = [],
  monthlyIncomes,
  onSaveMonthlyAdjustment,
  onAddExpense,
  onImportExpensesFromInventory,
  onDeleteExpense,
  onSaveInitialCashBalance,
  currency,
  onQuickRestock,
  onNavigateToInventory,
  onNavigateToPos,
  onNavigateToSales,
  onNavigateToSettings,
  onOpenAddModal,
  onOpenHelpModal,
}: DashboardViewProps) {
  const { lang, isAr, tr } = useLanguage();
  const [showTips, setShowTips] = useState(true);
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [draftInitialCash, setDraftInitialCash] = useState<string>('0');
  const [savingCash, setSavingCash] = useState(false);

  if (!stats) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-sky-400 border-t-transparent rounded-full animate-spin shadow-[0_0_20px_rgba(56,189,248,0.4)]"></div>
          <p className="text-sm font-bold text-slate-300">
            {tr('Chargement de votre stock...', 'جارٍ تحميل المخزون...')}
          </p>
        </div>
      </div>
    );
  }

  const profitMarginPercent =
    stats.totalSalesRevenue > 0
      ? Math.round((stats.totalProfitEarned / stats.totalSalesRevenue) * 100)
      : 0;
  const maxSold = stats.topSoldItems.length > 0 ? stats.topSoldItems[0].unitsSold : 1;
  const totalAlerts = stats.lowStockCount + stats.outOfStockCount;

  const totalInventoryExpenses = stats.totalInventoryExpenses ?? 0;
  const netProfitAfterInvestments =
    stats.netProfitAfterInvestments ?? stats.totalProfitEarned - totalInventoryExpenses;
  const totalExtraCharges = stats.totalExtraCharges ?? 0;
  const totalManualIncome = stats.totalManualIncome ?? 0;
  const initialCashBalance = stats.initialCashBalance ?? 0;
  const cashCalibratedAt = stats.cashCalibratedAt;
  const cashDeltaSinceCalibration = stats.cashDeltaSinceCalibration ?? 0;
  const expectedCashInRegister =
    stats.expectedCashInRegister ??
    initialCashBalance +
      stats.totalSalesRevenue +
      totalManualIncome -
      totalInventoryExpenses -
      totalExtraCharges;
  const totalCashInflows =
    Math.round((stats.totalSalesRevenue + totalManualIncome + initialCashBalance) * 100) / 100;
  const currSymbol = CURRENCY_CONFIG[currency]?.symbol || currency;

  const openCashModal = () => {
    setDraftInitialCash(String(expectedCashInRegister));
    setIsCashModalOpen(true);
  };

  const handleSaveInitialCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveInitialCashBalance) return;
    setSavingCash(true);
    try {
      await onSaveInitialCashBalance(parseFloat(draftInitialCash) || 0);
      setIsCashModalOpen(false);
    } finally {
      setSavingCash(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn text-slate-100">
      {/* 1. TOP FRIENDLY ACTION HUB: 3 BIG BUTTONS */}
      <div className="rounded-3xl obsidian-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {tr('Bonjour & Bienvenue 👋', 'مرحباً بك 👋')}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-bold border border-sky-400/30">
                {tr("Prêt à l'emploi", 'جاهز للاستعمال')}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {tr(
                'Que souhaitez-vous faire maintenant ? Cliquez sur une action ci-dessous :',
                'ماذا تريد أن تفعل الآن؟ اختر أحد الإجراءات أدناه:'
              )}
            </p>
          </div>

          {onOpenHelpModal && (
            <button
              onClick={onOpenHelpModal}
              className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-300 font-bold text-xs transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{tr('Comment ça marche ?', 'كيف يعمل التطبيق؟')}</span>
            </button>
          )}
        </div>

        {/* 3 HUGE CLICKABLE ACTION TILES */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <button
            onClick={onNavigateToPos}
            className="p-5 rounded-2xl obsidian-featured-blue hover:border-sky-400/60 text-start transition-all hover:-translate-y-0.5 group active:scale-95 cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-[0_0_24px_-4px_rgba(56,189,248,0.65)] group-hover:scale-105 transition-transform">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/35">
                {tr('1 clic', 'نقرة واحدة')}
              </span>
            </div>
            <h3 className="text-base font-black text-white group-hover:text-sky-300 transition-colors">
              {tr('🛒 Vendre un Article', '🛒 بيع منتج')}
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-medium leading-relaxed">
              {tr(
                'Encaisser un élève (gants, protège-tibias, bandes). Le stock diminue tout seul.',
                'تسجيل عملية بيع لمتدرب (قفازات، واقيات ساق، أربطة). يتم خصم المخزون تلقائياً.'
              )}
            </p>
          </button>

          <button
            onClick={onNavigateToInventory}
            className="p-5 rounded-2xl bg-[#181C25] border border-white/[0.08] hover:border-sky-400/45 hover:bg-[#1B202C] text-start transition-all hover:-translate-y-0.5 group active:scale-95 cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-[0_0_20px_-4px_rgba(59,130,246,0.55)] group-hover:scale-105 transition-transform">
                <Boxes className="w-6 h-6" />
              </div>
              <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-300 border border-blue-400/30">
                {stats.totalItemsCount} {tr('pièces', 'قطعة')}
              </span>
            </div>
            <h3 className="text-base font-black text-white group-hover:text-sky-300 transition-colors">
              {tr('📦 Consulter le Stock', '📦 عرض المخزون')}
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-medium leading-relaxed">
              {tr(
                'Voir la liste de tout le matériel disponible par taille, marque et couleur.',
                'استعراض جميع المعدات المتوفرة حسب المقاس والعلامة التجارية واللون.'
              )}
            </p>
          </button>

          <button
            onClick={onOpenAddModal}
            className="p-5 rounded-2xl bg-[#181C25] border border-white/[0.08] hover:border-indigo-400/45 hover:bg-[#1B202C] text-start transition-all hover:-translate-y-0.5 group active:scale-95 cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white shadow-[0_0_20px_-4px_rgba(99,102,241,0.55)] group-hover:scale-105 transition-transform">
                <Plus className="w-6 h-6 stroke-[3]" />
              </div>
              <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-400/30">
                {tr('Nouveau', 'جديد')}
              </span>
            </div>
            <h3 className="text-base font-black text-white group-hover:text-indigo-300 transition-colors">
              {tr('➕ Ajouter du Matériel', '➕ إضافة معدات')}
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-medium leading-relaxed">
              {tr(
                'Enregistrer une nouvelle livraison ou un nouvel équipement dans votre club.',
                'إضافة شحنة جديدة أو معدات جديدة إلى مخزون النادي.'
              )}
            </p>
          </button>
        </div>

        {/* Collapsible beginner tip */}
        <div className="mt-4 pt-3.5 border-t border-white/[0.07]">
          <button
            onClick={() => setShowTips(!showTips)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-sky-400">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>{tr('Astuce rapide : comment fonctionne votre stock ?', 'نصيحة سريعة: كيف تقرأ حالة المخزون؟')}</span>
            </span>
            {showTips ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showTips && (
            <div className="mt-2.5 p-3.5 rounded-xl bg-[#0F1218] border border-white/[0.07] text-xs text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                • <strong className="text-sky-400">{tr('Bleu 🔵', 'أزرق 🔵')}</strong> ={' '}
                {tr('Tout va bien, vous avez du stock disponible au club.', 'المخزون متوفر بشكل جيد في النادي.')}
              </p>
              <p>
                • <strong className="text-amber-400">{tr('Jaune 🟡', 'أصفر 🟡')}</strong> ={' '}
                {tr('Attention, il ne reste que quelques pièces. Pensez à réapprovisionner.', 'تنبيه: تبقى عدد قليل من القطع، يُنصح بإعادة التزويد.')}
              </p>
              <p>
                • <strong className="text-rose-400">{tr('Rouge 🔴', 'أحمر 🔴')}</strong> ={' '}
                {tr('Rupture complète (0 pièce restante).', 'نفاد كامل للمخزون (0 قطعة متبقية).')}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. 4 KPI STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl obsidian-card p-5 hover:border-sky-400/35 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold tracking-wide text-slate-400">
              {tr('Total en Stock', 'إجمالي المخزون')}
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-400/25 flex items-center justify-center font-bold">
              <PackageCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-black text-white tabular-nums">{stats.totalItemsCount}</span>
            <span className="text-xs text-slate-400 font-bold">{tr('pièces au club', 'قطعة في النادي')}</span>
          </div>
          <p className="text-xs text-slate-400 mt-2 font-medium">
            {tr('Réparties sur', 'موزّعة على')}{' '}
            <span className="text-white font-bold">{stats.uniqueProductsCount}</span>{' '}
            {tr('articles différents', 'منتج مختلف')}
          </p>
        </div>

        <div className="rounded-2xl obsidian-card p-5 hover:border-sky-400/40 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold tracking-wide text-slate-400">
              {tr('Total des Ventes', 'إجمالي المبيعات')}
            </span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400/20 to-blue-600/25 text-sky-300 border border-sky-400/30 flex items-center justify-center font-bold">
              <Coins className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent tabular-nums">
            {formatCurrency(stats.totalSalesRevenue, currency)}
          </div>
          <div className="text-xs text-slate-400 mt-2 flex items-center justify-between font-medium gap-2">
            <span>
              {tr('Bénéfice net :', 'الربح الصافي:')}{' '}
              <strong className="text-sky-400 font-black tabular-nums">
                +{formatCurrency(stats.totalProfitEarned, currency)}
              </strong>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-xs font-black border border-sky-400/25">
              {profitMarginPercent}% {tr('marge', 'هامش')}
            </span>
          </div>
        </div>

        <div className="rounded-2xl obsidian-card p-5 hover:border-blue-400/35 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold tracking-wide text-slate-400">
              {tr('Valeur du Matériel', 'قيمة المخزون')}
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 flex items-center justify-center font-bold">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white tabular-nums">
            {formatCurrency(stats.totalInventoryCost, currency)}
          </div>
          <p className="text-xs text-slate-400 mt-2 font-medium">
            {tr(
              "Valeur totale au prix d'achat (prix primaire) de tout le matériel en stock",
              'القيمة الإجمالية بسعر الشراء (السعر الأصلي) لجميع المعدات المتوفرة'
            )}
          </p>
        </div>

        <div
          className={`rounded-2xl p-5 border transition-all hover:-translate-y-0.5 ${
            totalAlerts > 0
              ? 'bg-[#181512] border-amber-400/30 shadow-[inset_0_1px_0_rgba(251,191,36,0.12)]'
              : 'obsidian-card'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold tracking-wide text-amber-300">
              {tr('Alertes de Stock', 'تنبيهات المخزون')}
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-400/25 flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-3xl font-black tabular-nums ${
                totalAlerts > 0 ? 'text-amber-400' : 'text-sky-400'
              }`}
            >
              {totalAlerts}
            </span>
            <span className="text-xs text-slate-400 font-bold">
              {totalAlerts === 0
                ? tr('Tout est plein', 'كل شيء متوفر')
                : tr('article(s) à recommander', 'منتج يحتاج تزويداً')}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-2 font-medium">
            {stats.outOfStockCount > 0 ? (
              <span className="text-rose-400 font-black">
                ⚠️ {stats.outOfStockCount} {tr('en rupture totale (0 pc)', 'نفد تماماً (0 قطعة)')}
              </span>
            ) : (
              <span className="text-sky-400 font-bold">
                {tr('✓ Aucune rupture totale', '✓ لا يوجد نفاد كامل')}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* 2B. FINANCIAL & CASH REGISTER KPIS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl obsidian-card p-5 hover:border-rose-400/35 hover:-translate-y-0.5 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold tracking-wide text-slate-400">
                {tr('Dépenses Matériel (Achats)', 'مصاريف شراء المعدات')}
              </span>
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center font-bold border border-rose-400/25">
                <Receipt className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-rose-400 tabular-nums">
              {totalInventoryExpenses > 0 ? '−' : ''}
              {formatCurrency(totalInventoryExpenses, currency)}
            </div>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-white/[0.07] flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>
              <strong className="text-white font-black">
                {stats.inventoryExpensesCount ?? expenses.length}
              </strong>{' '}
              {tr('achat(s)', 'عملية شراء')} ·{' '}
              <strong className="text-white font-black">
                {stats.totalUnitsPurchased ?? 0}
              </strong>{' '}
              {tr('pcs', 'قطعة')}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-300 text-[11px] font-black border border-rose-400/25">
              {tr("Prix d'achat", 'سعر الشراء')}
            </span>
          </div>
        </div>

        <div
          className={`rounded-2xl p-5 border hover:-translate-y-0.5 transition-all flex flex-col justify-between ${
            netProfitAfterInvestments < 0
              ? 'bg-[#191216] border-rose-400/30 shadow-[inset_0_1px_0_rgba(251,113,133,0.12)]'
              : 'obsidian-card border-sky-400/25'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span
                className={`text-xs font-bold tracking-wide ${
                  netProfitAfterInvestments < 0 ? 'text-rose-300' : 'text-sky-300'
                }`}
              >
                {tr('Profit Net − Investissements', 'الربح الصافي − الاستثمارات')}
              </span>
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                  netProfitAfterInvestments < 0
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                    : 'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-[0_0_18px_-4px_rgba(56,189,248,0.55)]'
                }`}
              >
                <Scale className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-3xl font-black tabular-nums ${
                  netProfitAfterInvestments < 0 ? 'text-rose-400' : 'text-sky-300'
                }`}
              >
                {netProfitAfterInvestments >= 0 ? '+' : ''}
                {formatCurrency(netProfitAfterInvestments, currency)}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border ${
                  netProfitAfterInvestments < 0
                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                    : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                }`}
              >
                {netProfitAfterInvestments < 0 ? (
                  <>
                    <ArrowDownRight className="w-3 h-3" />
                    {tr('Négatif (À amortir)', 'سالب (قيد التغطية)')}
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-3 h-3" />
                    {tr('Positif', 'إيجابي')}
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-white/[0.07] text-[11px] text-slate-400 font-medium space-y-0.5">
            <div className="flex items-center justify-between">
              <span>{tr('Profit ventes :', 'ربح المبيعات:')}</span>
              <strong className="text-sky-400 font-black tabular-nums">
                +{formatCurrency(stats.totalProfitEarned, currency)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span>{tr('Investissements stock :', 'استثمارات المخزون:')}</span>
              <strong className="text-rose-400 font-black tabular-nums">
                −{formatCurrency(totalInventoryExpenses, currency)}
              </strong>
            </div>
          </div>
        </div>

        <div
          className={`rounded-2xl p-5 hover:-translate-y-0.5 transition-all flex flex-col justify-between ${
            expectedCashInRegister < 0
              ? 'bg-[#1A1116] border border-rose-400/40'
              : 'obsidian-featured-blue'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold tracking-wide text-sky-200">
                  {tr('Montant en Caisse', 'المبلغ في الصندوق')}
                </span>
                {onSaveInitialCashBalance && (
                  <button
                    type="button"
                    onClick={openCashModal}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-sky-400/20 border border-sky-300/30 text-sky-200 text-[10px] font-black transition-colors cursor-pointer"
                    title={tr('Définir le montant actuel en caisse', 'تحديد المبلغ الفعلي في الصندوق')}
                  >
                    <SlidersHorizontal className="w-2.5 h-2.5" />
                    <span>{tr('Ajuster', 'تعديل')}</span>
                  </button>
                )}
              </div>
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                  expectedCashInRegister < 0
                    ? 'bg-rose-500/25 text-rose-300 border border-rose-400/30'
                    : 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white shadow-[0_0_20px_-3px_rgba(56,189,248,0.65)]'
                }`}
              >
                <Wallet className="w-5 h-5" />
              </div>
            </div>
            <div
              className={`text-3xl font-black tabular-nums ${
                expectedCashInRegister < 0
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {formatCurrency(expectedCashInRegister, currency)}
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-white/[0.1] text-[11px] text-slate-300 font-medium space-y-0.5">
            {cashCalibratedAt ? (
              <>
                <div className="flex items-center justify-between">
                  <span>
                    {tr('Base', 'المرجع')} ({formatLocaleDate(cashCalibratedAt, lang, { day: '2-digit', month: 'short' })}) :
                  </span>
                  <strong className="text-white font-black tabular-nums">
                    {formatCurrency(initialCashBalance, currency)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>{tr('Variation depuis :', 'التغيّر منذ المعايرة:')}</span>
                  <strong
                    className={`font-black tabular-nums ${
                      cashDeltaSinceCalibration > 0
                        ? 'text-sky-300'
                        : cashDeltaSinceCalibration < 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {cashDeltaSinceCalibration > 0 ? '+' : ''}
                    {formatCurrency(cashDeltaSinceCalibration, currency)}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span>
                    {tr('Encaissé', 'المداخيل')}
                    {initialCashBalance !== 0 ? tr(' (+ fond)', ' (+ رصيد)') : ''} :
                  </span>
                  <strong className="text-sky-300 font-black tabular-nums">
                    +{formatCurrency(totalCashInflows, currency)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    {tr('Achats', 'المشتريات')}
                    {totalExtraCharges > 0 ? tr(' + Frais', ' + مصاريف') : ''} :
                  </span>
                  <strong className="text-rose-400 font-black tabular-nums">
                    −{formatCurrency(totalInventoryExpenses + totalExtraCharges, currency)}
                  </strong>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 2C. INVENTORY PURCHASE EXPENSES GRAPH */}
      <InventoryExpensesChart
        expenses={expenses}
        equipment={equipment}
        sales={sales}
        currency={currency}
        onAddExpense={onAddExpense}
        onImportFromInventory={onImportExpensesFromInventory}
        onDeleteExpense={onDeleteExpense}
      />

      {/* 2D. MONTHLY SALES & PROFIT VS CHARGE CURVE */}
      <MonthlySalesChart
        sales={sales}
        monthlyIncomes={monthlyIncomes || stats.monthlyIncomes || []}
        currency={currency}
        onSaveMonthlyAdjustment={onSaveMonthlyAdjustment}
      />

      {/* 3. URGENT RESTOCK BAR */}
      {stats.lowStockItems.length > 0 && (
        <div className="rounded-3xl bg-[#181512] border border-amber-400/25 p-5 shadow-[inset_0_1px_0_rgba(251,191,36,0.12)]">
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-400/25 flex items-center justify-center font-bold">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
                  <span>
                    {tr(
                      `Articles à Réapprovisionner (${stats.lowStockItems.length})`,
                      `منتجات تحتاج إعادة تزويد (${stats.lowStockItems.length})`
                    )}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 font-black">
                    {tr('Action requise', 'إجراء مطلوب')}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Cliquez directement sur "+5 pcs" pour ajouter 5 pièces sans ouvrir de formulaire.',
                    'اضغط مباشرة على "+5 قطع" لإضافة 5 قطع بسرعة دون فتح استمارة.'
                  )}
                </p>
              </div>
            </div>
            <button
              onClick={onNavigateToInventory}
              className="text-xs font-black text-slate-200 hover:text-white px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
            >
              {tr('Voir tout dans le Stock →', 'عرض الكل في المخزون ←')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.lowStockItems.slice(0, 6).map((item) => {
              const currentStock = item.stock ?? 0;
              const isZero = currentStock === 0;

              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-[#11141B] border border-white/[0.07] flex items-center justify-between gap-3 hover:border-amber-400/40 transition-all"
                >
                  <div className="min-w-0">
                    <h4 className="text-xs font-black text-white truncate">{item.name}</h4>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {item.brand} {item.model ? `· ${item.model}` : ''}
                    </p>
                    <div className="mt-1">
                      <span
                        className={`text-xs font-black px-2 py-0.5 rounded-md border ${
                          isZero
                            ? 'bg-rose-500/12 text-rose-300 border-rose-400/25'
                            : 'bg-amber-500/12 text-amber-300 border-amber-400/25'
                        }`}
                      >
                        {isZero
                          ? tr('🔴 0 pc restante', '🔴 نفد (0 قطعة)')
                          : tr(`🟡 Reste ${currentStock} pcs`, `🟡 متبقٍ ${currentStock} قطعة`)}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => onQuickRestock(item.id, 5)}
                    className="flex items-center gap-1 px-3 py-2.5 rounded-xl btn-blue-gradient font-black text-xs transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
                    title={tr('Ajouter 5 pièces directement', 'إضافة 5 قطع مباشرة')}
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{tr('+5 pcs', '+5 قطع')}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. MAIN GRID: TOP SOLD LEADERBOARD & CATEGORY OVERVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 obsidian-card rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-400/25 flex items-center justify-center font-bold">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  {tr('🏆 Les Articles les Plus Demandés', '🏆 المنتجات الأكثر طلباً')}
                </h3>
                <p className="text-xs text-slate-400">
                  {tr('Ce que vos élèves achètent le plus souvent', 'ما يشتريه المتدربون بكثرة')}
                </p>
              </div>
            </div>
            <button
              onClick={onNavigateToSales}
              className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 font-bold transition-colors cursor-pointer"
            >
              {tr('Historique complet', 'السجل الكامل')} <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {stats.topSoldItems.length === 0 ? (
            <div className="py-12 text-center text-slate-400 flex flex-col items-center justify-center">
              <span className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-500 mb-3">
                <ShoppingBag className="w-6 h-6" />
              </span>
              <p className="text-sm font-bold text-slate-200">
                {tr('Aucune vente enregistrée pour le moment', 'لا توجد مبيعات مسجلة حتى الآن')}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                {tr(
                  'Dès que vous vendrez une paire de gants ou des bandes, le classement et vos gains nets apparaîtront ici automatiquement !',
                  'بمجرد بيع أي منتج، سيظهر الترتيب وأرباحك الصافية هنا تلقائياً!'
                )}
              </p>
              <button
                onClick={onNavigateToPos}
                className="mt-4 px-4 py-2 rounded-xl btn-blue-gradient font-bold text-xs transition-all cursor-pointer"
              >
                {tr('Faire ma première vente maintenant', 'تسجيل أول عملية بيع الآن')}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {stats.topSoldItems.map((item, idx) => {
                const ratio = Math.round((item.unitsSold / maxSold) * 100);
                return (
                  <div
                    key={item.equipmentId}
                    className="p-3.5 rounded-2xl bg-[#10131A] border border-white/[0.07] hover:border-sky-400/35 transition-all"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-xl bg-sky-500/15 text-sky-300 border border-sky-400/25 font-black flex items-center justify-center text-xs">
                          #{idx + 1}
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-white">
                            {item.name}
                          </h4>
                          <div className="text-xs text-slate-400 mt-0.5">
                            <span className="font-bold text-slate-300">{item.brand}</span>
                            <span> · </span>
                            <span>{getCategoryBadge(item.category, lang)}</span>
                          </div>
                        </div>
                      </div>

                      <div className={isAr ? 'text-left' : 'text-right'}>
                        <div className="text-sm font-black text-sky-400 tabular-nums">
                          {formatCurrency(item.totalRevenue, currency)}
                        </div>
                        <div className="text-xs text-slate-400 font-medium">
                          <strong className="text-white font-bold">{item.unitsSold}</strong>{' '}
                          {tr('vendus', 'مباع')} ·{' '}
                          <span className="text-sky-300 font-bold tabular-nums">
                            +{formatCurrency(item.profitEarned, currency)} {tr('net', 'صافي')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-full bg-white/[0.06] rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(10, ratio)}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="obsidian-card rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/25 text-sky-400 flex items-center justify-center font-bold">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  {tr('📦 Votre Matériel par Famille', '📦 المعدات حسب الفئة')}
                </h3>
                <p className="text-xs text-slate-400">
                  {tr('Quantités disponibles au club', 'الكميات المتوفرة في النادي')}
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              {stats.categoryDistribution.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">
                      {getCategoryLabel(cat.category, lang)}
                    </span>
                    <div className="flex items-center gap-2 text-slate-400 text-xs tabular-nums">
                      <span className="font-bold text-white">
                        {cat.unitsInStock} {tr('pcs', 'قطعة')}
                      </span>
                      <span className="text-slate-500">({cat.percentage}%)</span>
                    </div>
                  </div>
                  <div className="w-full bg-white/[0.06] rounded-full h-2.5 overflow-hidden border border-white/[0.05]">
                    <div
                      className="bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 h-2.5 rounded-full"
                      style={{ width: `${cat.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="obsidian-card rounded-3xl p-4 flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-white">
                {tr('Sauvegardes & Paramètres', 'النسخ الاحتياطي والإعدادات')}
              </h4>
              <p className="text-xs text-slate-400">
                {tr(
                  'Exportez votre stock JSON ou réinitialisez la base de données.',
                  'صدّر مخزونك بصيغة JSON أو عدّل الإعدادات واللغة.'
                )}
              </p>
            </div>
            {onNavigateToSettings && (
              <button
                onClick={onNavigateToSettings}
                className="text-xs px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 font-bold border border-white/10 transition-colors whitespace-nowrap cursor-pointer"
              >
                {tr('Réglages ⚙️', 'الإعدادات ⚙️')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5. RECENT SALES ACTIVITY */}
      <div className="obsidian-card rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-sky-400" />
            <h3 className="text-sm sm:text-base font-black text-white">
              {tr('Dernières Ventes Enregistrées au Club', 'آخر المبيعات المسجلة في النادي')}
            </h3>
          </div>
          <button
            onClick={onNavigateToSales}
            className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            {tr("Voir tout l'historique →", 'عرض كل السجل ←')}
          </button>
        </div>

        {stats.recentSales.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-4">
            {tr('Aucune vente enregistrée pour le moment.', 'لا توجد مبيعات مسجلة حالياً.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.recentSales.slice(0, 4).map((sale) => (
              <div
                key={sale.id}
                className="p-3.5 rounded-2xl bg-[#10131A] border border-white/[0.07] hover:border-sky-400/35 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                    <span>
                      {formatLocaleDate(sale.date, lang, { day: '2-digit', month: 'short' })}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 text-xs font-bold border border-white/10">
                      {getPaymentLabel(sale.paymentMethod, lang)}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-white line-clamp-1">
                    {sale.items && sale.items.length > 1 ? `🛒 ${sale.equipmentName}` : sale.equipmentName}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {sale.items && sale.items.length > 1 ? (
                      <>
                        <strong className="text-sky-400">
                          {sale.items.length} {tr('articles', 'أصناف')}
                        </strong>{' '}
                        ({sale.quantity} {tr('pcs', 'قطعة')}) ·{' '}
                      </>
                    ) : (
                      <>
                        {tr('Quantité :', 'الكمية:')}{' '}
                        <strong className="text-slate-200">{sale.quantity}x</strong> ·{' '}
                      </>
                    )}
                    {sale.buyerName || tr('Client', 'زبون')}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-white/[0.07] flex items-center justify-between text-xs font-bold tabular-nums">
                  <span className="text-sky-400 text-sm font-black">
                    +{formatCurrency(sale.totalPrice, currency)}
                  </span>
                  <span className="text-cyan-300 font-bold">
                    {tr('Net:', 'الصافي:')} +{formatCurrency(sale.profit, currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* INITIAL CASH FLOAT MODAL (Portal Centered) */}
      {isCashModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
            <div className="bg-[#14171E] border border-white/10 rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
              <div className="flex items-center justify-between p-5 border-b border-white/[0.07] bg-[#101319] shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-[0_0_16px_-3px_rgba(56,189,248,0.55)]">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">
                      {tr('Montant Actuel en Caisse', 'المبلغ الحالي في الصندوق')}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {tr(
                        'Définissez le solde réel en caisse maintenant — suivi dynamique automatique ensuite',
                        'أدخل الرصيد الفعلي الموجود في الصندوق الآن — سيُحدَّث تلقائياً بعد ذلك'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCashModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveInitialCash} className="p-5 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    {tr(
                      `Montant réel dans la caisse maintenant (${currSymbol})`,
                      `المبلغ الفعلي في الصندوق الآن (${currSymbol})`
                    )}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={draftInitialCash}
                    onChange={(e) => setDraftInitialCash(e.target.value)}
                    className="w-full bg-[#0D1016] border border-sky-400/50 rounded-xl px-3.5 py-2.5 text-base font-black text-white focus:outline-none focus:border-sky-400"
                  />
                  <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                    {tr(
                      "À partir de ce point de référence, chaque nouvelle vente (+), annulation (−), achat matériel au prix d'achat (−) ou frais mensuel (−) mettra automatiquement la caisse à jour.",
                      'بدءاً من هذه النقطة المرجعية، كل بيع جديد (+) أو إلغاء (−) أو شراء معدات بسعر الشراء (−) أو مصروف شهري (−) سيُحدِّث الصندوق تلقائياً.'
                    )}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 space-y-1 text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span>{tr('Montant actuellement affiché :', 'المبلغ المعروض حالياً:')}</span>
                    <strong className="text-white tabular-nums">
                      {formatCurrency(expectedCashInRegister, currency)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between pt-2 mt-1 border-t border-sky-400/20 font-black text-sm text-sky-300">
                    <span>{tr('Nouveau solde de départ (maintenant) :', 'الرصيد الجديد (الآن):')}</span>
                    <span className="tabular-nums">
                      {formatCurrency(parseFloat(draftInitialCash) || 0, currency)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setIsCashModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    {tr('Annuler', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingCash}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl btn-blue-gradient text-xs font-black disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {savingCash
                        ? tr('Enregistrement...', 'جارٍ الحفظ...')
                        : tr('Enregistrer', 'حفظ')}
                    </span>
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
