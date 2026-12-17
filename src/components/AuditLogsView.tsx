'use client';

import React, { useState, useMemo } from 'react';
import { DatabaseAuditLog, AuditAction, AuditEntityType } from '@/types/inventory';
import {
  useLanguage,
  getAuditActionLabel,
  getAuditEntityLabel,
  formatLocaleDateTime,
} from '@/lib/i18n';
import {
  Activity,
  Search,
  Download,
  RefreshCw,
  Trash2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowLeft,
  Cloud,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Database,
  PlusCircle,
  Edit3,
  RotateCcw,
  SlidersHorizontal,
  ShoppingBag,
  Undo2,
  Receipt,
  Calendar,
  Wallet,
  Package,
  Filter,
  ChevronsUpDown,
} from 'lucide-react';

interface AuditLogsViewProps {
  logs: DatabaseAuditLog[];
  isCloud: boolean;
  provider?: string;
  onRefresh: () => Promise<void> | void;
  onClearLogs?: () => Promise<void> | void;
}

type ActionGroup = 'all' | 'updates' | 'creates' | 'stock' | 'sales' | 'deletes' | 'finance';
type DateRange = 'all' | 'today' | '7d' | '30d';

function getActionStyle(action: AuditAction): {
  bg: string;
  text: string;
  border: string;
  icon: React.ReactNode;
} {
  switch (action) {
    case 'create':
      return {
        bg: 'bg-sky-500/15',
        text: 'text-sky-300',
        border: 'border-sky-400/25',
        icon: <PlusCircle className="w-3.5 h-3.5" />,
      };
    case 'update':
      return {
        bg: 'bg-amber-500/15',
        text: 'text-amber-300',
        border: 'border-amber-400/25',
        icon: <Edit3 className="w-3.5 h-3.5" />,
      };
    case 'delete':
    case 'expense_delete':
    case 'db_reset':
      return {
        bg: 'bg-rose-500/15',
        text: 'text-rose-300',
        border: 'border-rose-400/25',
        icon: <Trash2 className="w-3.5 h-3.5" />,
      };
    case 'restore':
      return {
        bg: 'bg-cyan-500/15',
        text: 'text-cyan-300',
        border: 'border-cyan-400/25',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
      };
    case 'stock_adjust':
      return {
        bg: 'bg-indigo-500/15',
        text: 'text-indigo-300',
        border: 'border-indigo-400/25',
        icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
      };
    case 'sale':
    case 'batch_sale':
    case 'pack_sale':
      return {
        bg: 'bg-blue-500/15',
        text: 'text-sky-300',
        border: 'border-sky-400/25',
        icon: <ShoppingBag className="w-3.5 h-3.5" />,
      };
    case 'refund':
      return {
        bg: 'bg-orange-500/15',
        text: 'text-orange-300',
        border: 'border-orange-400/25',
        icon: <Undo2 className="w-3.5 h-3.5" />,
      };
    case 'expense_add':
    case 'expense_import':
      return {
        bg: 'bg-violet-500/15',
        text: 'text-violet-300',
        border: 'border-violet-400/25',
        icon: <Receipt className="w-3.5 h-3.5" />,
      };
    case 'monthly_adjust':
      return {
        bg: 'bg-cyan-500/15',
        text: 'text-cyan-300',
        border: 'border-cyan-400/25',
        icon: <Calendar className="w-3.5 h-3.5" />,
      };
    case 'cash_calibrate':
      return {
        bg: 'bg-sky-500/15',
        text: 'text-sky-300',
        border: 'border-sky-400/25',
        icon: <Wallet className="w-3.5 h-3.5" />,
      };
    case 'backup_import':
    default:
      return {
        bg: 'bg-white/[0.06]',
        text: 'text-slate-300',
        border: 'border-white/10',
        icon: <Database className="w-3.5 h-3.5" />,
      };
  }
}

function matchesActionGroup(action: AuditAction, group: ActionGroup): boolean {
  if (group === 'all') return true;
  if (group === 'updates') return action === 'update' || action === 'monthly_adjust';
  if (group === 'creates') return action === 'create' || action === 'restore';
  if (group === 'stock') return action === 'stock_adjust';
  if (group === 'sales')
    return action === 'sale' || action === 'batch_sale' || action === 'pack_sale' || action === 'refund';
  if (group === 'deletes') return action === 'delete' || action === 'expense_delete' || action === 'db_reset';
  if (group === 'finance')
    return (
      action === 'expense_add' ||
      action === 'expense_import' ||
      action === 'expense_delete' ||
      action === 'monthly_adjust' ||
      action === 'cash_calibrate'
    );
  return true;
}

export default function AuditLogsView({
  logs,
  isCloud,
  provider,
  onRefresh,
  onClearLogs,
}: AuditLogsViewProps) {
  const { lang, isAr, tr } = useLanguage();
  const [search, setSearch] = useState('');
  const [actionGroup, setActionGroup] = useState<ActionGroup>('all');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return logs.filter((log) => {
      if (!matchesActionGroup(log.action, actionGroup)) return false;
      if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;

      if (dateRange !== 'all') {
        const ts = new Date(log.timestamp).getTime();
        if (dateRange === 'today' && ts < startOfToday.getTime()) return false;
        if (dateRange === '7d' && now - ts > 7 * 24 * 60 * 60 * 1000) return false;
        if (dateRange === '30d' && now - ts > 30 * 24 * 60 * 60 * 1000) return false;
      }

      if (q) {
        const hay = [
          log.entityName,
          log.entityId,
          log.summaryFr,
          log.summaryAr,
          log.action,
          log.entityType,
          log.provider,
          ...(log.affectedKeys || []),
          ...(log.changes || []).flatMap((c) => [
            c.field,
            c.labelFr,
            c.labelAr,
            c.before !== null ? String(c.before) : '',
            c.after !== null ? String(c.after) : '',
          ]),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [logs, search, actionGroup, entityFilter, dateRange]);

  const statsSummary = useMemo(() => {
    let updates = 0;
    let salesAndRefunds = 0;
    let deletesAndResets = 0;
    let stockChanges = 0;
    for (const l of logs) {
      if (l.action === 'update' || l.action === 'monthly_adjust') updates++;
      else if (l.action === 'sale' || l.action === 'batch_sale' || l.action === 'pack_sale' || l.action === 'refund')
        salesAndRefunds++;
      else if (l.action === 'delete' || l.action === 'expense_delete' || l.action === 'db_reset')
        deletesAndResets++;
      else if (l.action === 'stock_adjust') stockChanges++;
    }
    return {
      total: logs.length,
      updates,
      salesAndRefunds,
      deletesAndResets,
      stockChanges,
    };
  }, [logs]);

  const isExpanded = (id: string) => {
    if (expandedIds[id] !== undefined) return expandedIds[id];
    return expandAll;
  };

  const toggleItem = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !(prev[id] !== undefined ? prev[id] : expandAll),
    }));
  };

  const toggleAll = () => {
    const next = !expandAll;
    setExpandAll(next);
    setExpandedIds({});
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      tr('Date / Heure', 'التاريخ والوقت'),
      tr('Action', 'العملية'),
      tr('Type', 'النوع'),
      tr('Élément', 'العنصر'),
      tr('ID', 'المعرّف'),
      tr('Résumé', 'الملخص'),
      tr('Données modifiées (Avant -> Après)', 'البيانات المتأثرة (قبل -> بعد)'),
      tr('Tables DB', 'جداول القاعدة'),
      tr('Base de données', 'قاعدة البيانات'),
      tr('Statut', 'الحالة'),
    ];
    const rows = filteredLogs.map((l) => [
      formatLocaleDateTime(l.timestamp, lang),
      getAuditActionLabel(l.action, lang),
      getAuditEntityLabel(l.entityType, lang),
      l.entityName,
      l.entityId,
      isAr ? l.summaryAr : l.summaryFr,
      (l.changes || [])
        .map(
          (c) =>
            `${isAr ? c.labelAr : c.labelFr}: ${c.before ?? '∅'} -> ${c.after ?? '∅'}`
        )
        .join(' ; '),
      (l.affectedKeys || []).join(', '),
      l.provider,
      l.status,
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `journal-transactions-db-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatCellValue = (val: string | number | null) => {
    if (val === null || val === undefined || val === '') {
      return <span className="text-slate-400 italic">{tr('Vide', 'فارغ')}</span>;
    }
    return String(val);
  };

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Info Banner & KPIs */}
      <div className="bg-[#14171E] border border-white/[0.08] rounded-2xl p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center text-sky-400">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white tracking-tight">
                  {tr(
                    'Journal des Transactions Base de Données',
                    'سجل معاملات قاعدة البيانات (تتبع التعديلات)'
                  )}
                </h2>
                <p className="text-xs text-slate-400 font-medium">
                  {tr(
                    'Chaque ajout, modification, ajustement de stock, vente ou suppression est enregistré avec les valeurs Avant / Après pour repérer immédiatement toute erreur.',
                    'يتم تسجيل كل إضافة أو تعديل أو تغيير مخزون أو بيع أو حذف مع القيم (قبل / بعد) لاكتشاف أي خطأ والبيانات المتأثرة فوراً.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Storage backend pill */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                isCloud
                  ? 'bg-sky-500/12 border-sky-400/25 text-sky-400'
                  : 'bg-[#0F1218] border-white/[0.08] text-slate-300'
              }`}
            >
              {isCloud ? <Cloud className="w-3.5 h-3.5" /> : <HardDrive className="w-3.5 h-3.5" />}
              <span>{provider || (isCloud ? 'Cloud DB' : 'Local JSON')}</span>
            </div>

            <button
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#14171E] hover:bg-white/[0.05] border border-white/[0.08] text-slate-300 text-xs font-bold transition-all cursor-pointer shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-sky-400' : ''}`} />
              <span>{tr('Actualiser', 'تحديث')}</span>
            </button>

            <button
              onClick={handleExportCSV}
              disabled={filteredLogs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 hover:from-sky-300 hover:via-blue-400 hover:to-indigo-500 disabled:opacity-40 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('Exporter CSV', 'تصدير CSV')}</span>
            </button>

            {onClearLogs && logs.length > 0 && (
              confirmClear ? (
                <div className="inline-flex items-center gap-1.5 bg-rose-500/12 border border-rose-400/25 rounded-xl px-2.5 py-1">
                  <span className="text-[11px] font-bold text-rose-400">
                    {tr('Vider le journal ?', 'مسح السجل؟')}
                  </span>
                  <button
                    onClick={async () => {
                      await onClearLogs();
                      setConfirmClear(false);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                  >
                    {tr('Oui', 'نعم')}
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-0.5 rounded-lg bg-[#14171E] border border-white/[0.08] text-slate-400 text-[11px] font-bold hover:bg-white/[0.05] cursor-pointer"
                  >
                    {tr('Non', 'لا')}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#14171E] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-200 text-slate-400 hover:text-rose-300 text-xs font-bold transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tr('Vider', 'مسح السجل')}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Quick Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-white/[0.06]">
          <div className="rounded-xl bg-[#0F1218] border border-white/[0.08] p-3">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {tr('Total Transactions', 'إجمالي المعاملات')}
            </p>
            <p className="text-xl font-black text-white mt-0.5">{statsSummary.total}</p>
          </div>
          <div className="rounded-xl bg-amber-500/10 border border-amber-200/70 p-3">
            <p className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
              {tr('Modifications', 'التعديلات')}
            </p>
            <p className="text-xl font-black text-amber-300 mt-0.5">{statsSummary.updates}</p>
          </div>
          <div className="rounded-xl bg-sky-500/10 border border-blue-200/70 p-3">
            <p className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">
              {tr('Ventes & Annulations', 'المبيعات والإلغاءات')}
            </p>
            <p className="text-xl font-black text-sky-300 mt-0.5">{statsSummary.salesAndRefunds}</p>
          </div>
          <div className="rounded-xl bg-rose-500/10 border border-rose-200/70 p-3">
            <p className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
              {tr('Suppressions / Stock', 'الحذف وتعديل المخزون')}
            </p>
            <p className="text-xl font-black text-rose-300 mt-0.5">
              {statsSummary.deletesAndResets + statsSummary.stockChanges}
            </p>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-[#14171E] border border-white/[0.08] rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${
                isAr ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(
                'Rechercher un article, champ modifié, ancienne/nouvelle valeur, ID...',
                'ابحث عن منتج، حقل معدّل، قيمة قديمة أو جديدة، معرّف...'
              )}
              className={`w-full py-2.5 bg-[#0F1218] border border-white/[0.08] rounded-xl text-xs font-medium text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923] transition-all ${
                isAr ? 'pr-10 pl-3' : 'pl-10 pr-3'
              }`}
            />
          </div>

          {/* Entity Type Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="bg-[#0F1218] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-300 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="all">{tr('Toutes les données', 'جميع البيانات')}</option>
              {(
                [
                  'equipment',
                  'sale',
                  'pack',
                  'expense',
                  'monthly_income',
                  'cash_config',
                  'database',
                ] as AuditEntityType[]
              ).map((et) => (
                <option key={et} value={et}>
                  {getAuditEntityLabel(et, lang)}
                </option>
              ))}
            </select>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="bg-[#0F1218] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-300 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="all">{tr('Toute période', 'كل الفترات')}</option>
              <option value="today">{tr("Aujourd'hui", 'اليوم')}</option>
              <option value="7d">{tr('7 derniers jours', 'آخر 7 أيام')}</option>
              <option value="30d">{tr('30 derniers jours', 'آخر 30 يوماً')}</option>
            </select>

            <button
              onClick={toggleAll}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F1218] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-bold text-slate-300 transition-all cursor-pointer whitespace-nowrap"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {expandAll ? tr('Tout replier', 'طيّ الكل') : tr('Tout déplier', 'توسيع الكل')}
              </span>
            </button>
          </div>
        </div>

        {/* Action Group Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', fr: 'Toutes', ar: 'الكل' },
              { id: 'updates', fr: 'Modifications', ar: 'التعديلات' },
              { id: 'creates', fr: 'Ajouts & Restaurations', ar: 'الإضافات والاستعادة' },
              { id: 'stock', fr: 'Ajustements Stock', ar: 'تعديلات المخزون' },
              { id: 'sales', fr: 'Ventes & Annulations', ar: 'المبيعات والإلغاءات' },
              { id: 'deletes', fr: 'Suppressions', ar: 'المحذوفات' },
              { id: 'finance', fr: 'Dépenses & Caisse', ar: 'المصاريف والصندوق' },
            ] as Array<{ id: ActionGroup; fr: string; ar: string }>
          ).map((pill) => {
            const active = actionGroup === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => setActionGroup(pill.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-400/60 shadow-xs'
                    : 'bg-[#0F1218] text-slate-400 border-white/[0.08] hover:bg-white/[0.08]'
                }`}
              >
                {tr(pill.fr, pill.ar)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results List */}
      {filteredLogs.length === 0 ? (
        <div className="bg-[#14171E] border border-white/[0.08] rounded-2xl p-12 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#181C25] text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Database className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-200">
            {logs.length === 0
              ? tr(
                  'Aucune transaction enregistrée pour le moment',
                  'لا توجد معاملات مسجلة في السجل بعد'
                )
              : tr(
                  'Aucune transaction ne correspond à vos filtres',
                  'لا توجد معاملات تطابق خيارات البحث الحالية'
                )}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            {logs.length === 0
              ? tr(
                  'Dès que vous ajoutez, modifiez ou vendez un article, ajustez le stock ou calibrez la caisse, la transaction complète (Avant / Après) apparaîtra ici automatiquement.',
                  'بمجرد إضافة أو تعديل أو بيع منتج أو تغيير المخزون أو معايرة الصندوق، ستظهر المعاملة كاملة مع القيم (قبل / بعد) هنا تلقائياً.'
                )
              : tr(
                  'Essayez de réinitialiser les filtres ou votre recherche.',
                  'جرّب إعادة ضبط الفلاتر أو تغيير كلمة البحث.'
                )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => {
            const style = getActionStyle(log.action);
            const open = isExpanded(log.id);
            const hasChanges = Array.isArray(log.changes) && log.changes.length > 0;

            return (
              <div
                key={log.id}
                className="bg-[#14171E] border border-white/[0.08] hover:border-blue-200 rounded-2xl shadow-xs transition-all overflow-hidden"
              >
                {/* Header Row */}
                <div
                  onClick={() => hasChanges && toggleItem(log.id)}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    hasChanges ? 'cursor-pointer hover:bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Action Badge */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-extrabold shrink-0 ${style.bg} ${style.text} ${style.border}`}
                    >
                      {style.icon}
                      <span>{getAuditActionLabel(log.action, lang)}</span>
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-black text-white truncate">
                          {log.entityName}
                        </h4>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#181C25] text-slate-400 text-[10px] font-bold">
                          <Package className="w-3 h-3 text-slate-400" />
                          {getAuditEntityLabel(log.entityType, lang)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 bg-[#0F1218] border border-white/[0.08] px-1.5 py-0.5 rounded">
                          {log.entityId}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 font-medium mt-1">
                        {isAr ? log.summaryAr : log.summaryFr}
                      </p>

                      {/* Affected DB Keys & Provider */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            log.status === 'error'
                              ? 'bg-rose-500/12 text-rose-400 border-rose-400/25'
                              : 'bg-sky-500/12 text-sky-400 border-sky-400/25'
                          }`}
                        >
                          {log.status === 'error' ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {log.status === 'error'
                            ? tr('Erreur', 'خطأ')
                            : tr('Enregistré', 'تم الحفظ')}
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#0F1218] text-slate-400 border border-white/[0.08]">
                          {log.isCloud ? (
                            <Cloud className="w-3 h-3 text-sky-400" />
                          ) : (
                            <HardDrive className="w-3 h-3 text-slate-400" />
                          )}
                          {log.provider}
                        </span>

                        {(log.affectedKeys || []).map((k) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-sky-500/10 text-sky-400 border border-blue-200/70"
                          >
                            {k}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right side: Timestamp + Expand Button */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap" dir="ltr">
                      {formatLocaleDateTime(log.timestamp, lang)}
                    </span>
                    {hasChanges && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 bg-sky-500/12 px-2.5 py-1 rounded-lg border border-sky-400/20">
                        <span>
                          {log.changes.length}{' '}
                          {tr(
                            log.changes.length > 1 ? 'données affectées' : 'donnée affectée',
                            'حقول متأثرة'
                          )}
                        </span>
                        {open ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* Before -> After Diff Table */}
                {hasChanges && open && (
                  <div className="border-t border-white/[0.06] bg-[#0F1218]/75 px-4 py-3">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-white/[0.08]">
                            <th className="py-1.5 px-2 font-bold text-left">
                              {tr('Champ / Donnée affectée', 'الحقل / البيان المتأثر')}
                            </th>
                            <th className="py-1.5 px-2 font-bold text-left">
                              {tr('Avant', 'قبل التغيير')}
                            </th>
                            <th className="py-1.5 px-1 w-6 text-center"></th>
                            <th className="py-1.5 px-2 font-bold text-left">
                              {tr('Après', 'بعد التغيير')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60">
                          {log.changes.map((ch, idx) => (
                            <tr key={`${ch.field}-${idx}`} className="hover:bg-white/[0.08]">
                              <td className="py-2 px-2 font-bold text-slate-300 whitespace-nowrap">
                                {isAr ? ch.labelAr : ch.labelFr}
                              </td>
                              <td className="py-2 px-2">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md font-mono text-[11px] ${
                                    ch.before !== null && ch.before !== ''
                                      ? 'bg-rose-500/12 text-rose-400 border border-rose-200/80 line-through decoration-rose-400'
                                      : 'bg-[#181C25] text-slate-400'
                                  }`}
                                >
                                  {formatCellValue(ch.before)}
                                </span>
                              </td>
                              <td className="py-2 px-1 text-center text-slate-400">
                                <ArrowIcon className="w-3.5 h-3.5 inline" />
                              </td>
                              <td className="py-2 px-2">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                                    ch.after !== null && ch.after !== ''
                                      ? 'bg-sky-500/12 text-sky-300 border border-sky-400/25'
                                      : 'bg-[#181C25] text-slate-400'
                                  }`}
                                >
                                  {formatCellValue(ch.after)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
