'use client';

import React, { useState, useMemo } from 'react';
import {
  History,
  Search,
  RotateCcw,
  Download,
  Receipt,
  ShoppingCart,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  Equipment,
  Sale,
  SaleLineItem,
  DeletionLog,
  MonthlyIncomeRecord,
  InventoryExpense,
  AddExpensePayload,
} from '@/types/inventory';
import { formatCurrency, CurrencyCode } from '@/lib/currency';
import DeletionHistoryView from './DeletionHistoryView';
import MonthlySalesChart from './MonthlySalesChart';
import InventoryExpensesChart from './InventoryExpensesChart';

interface SalesHistoryViewProps {
  equipment?: Equipment[];
  sales: Sale[];
  deletions: DeletionLog[];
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
  currency: CurrencyCode;
  onRefundSale: (saleId: string) => Promise<void>;
  onRefundSalesBatch?: (saleIds: string[]) => Promise<void>;
  onRestoreDeletedItem: (deletionId: string) => Promise<void>;
  activeSubTab?: 'sales' | 'expenses' | 'deletions';
  onChangeSubTab?: (tab: 'sales' | 'expenses' | 'deletions') => void;
}

interface DisplaySaleTransaction {
  key: string;
  saleIds: string[];
  date: string;
  buyerName: string;
  paymentMethod: Sale['paymentMethod'];
  notes?: string;
  isGrouped: boolean;
  summaryTitle: string;
  lines: SaleLineItem[];
  totalQuantity: number;
  totalPrice: number;
  totalProfit: number;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Espèces',
  card: 'Carte',
  transfer: 'Virement',
  autre: 'Autre',
};

export default function SalesHistoryView({
  equipment = [],
  sales,
  deletions,
  expenses = [],
  monthlyIncomes = [],
  onSaveMonthlyAdjustment,
  onAddExpense,
  onImportExpensesFromInventory,
  onDeleteExpense,
  currency,
  onRefundSale,
  onRefundSalesBatch,
  onRestoreDeletedItem,
  activeSubTab = 'sales',
  onChangeSubTab,
}: SalesHistoryViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<'sales' | 'expenses' | 'deletions'>('sales');
  const currentSubTab = onChangeSubTab ? activeSubTab : internalSubTab;
  const setSubTab = onChangeSubTab ? onChangeSubTab : setInternalSubTab;

  const [searchTerm, setSearchTerm] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [loadingRefundKey, setLoadingRefundKey] = useState<string | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // Group both native single-record Panier sales (sale.items) and legacy multi-row Panier checkouts
  // sharing identical date + buyerName + paymentMethod into 1 single vente row.
  const groupedTransactions = useMemo<DisplaySaleTransaction[]>(() => {
    const result: DisplaySaleTransaction[] = [];
    const legacyGroupIndex = new Map<string, number>();

    for (const s of sales) {
      if (s.items && s.items.length > 0) {
        const isGrouped = s.items.length > 1;
        result.push({
          key: s.id,
          saleIds: [s.id],
          date: s.date,
          buyerName: s.buyerName || 'Client dojo',
          paymentMethod: s.paymentMethod,
          notes: s.notes,
          isGrouped,
          summaryTitle: s.equipmentName,
          lines: s.items,
          totalQuantity: s.quantity,
          totalPrice: s.totalPrice,
          totalProfit: s.profit,
        });
        continue;
      }

      const lineItem: SaleLineItem = {
        equipmentId: s.equipmentId,
        equipmentName: s.equipmentName,
        category: s.category,
        brand: s.brand || '',
        size: s.size,
        color: s.color,
        quantity: s.quantity,
        unitPrice: s.unitPrice,
        totalPrice: s.totalPrice,
        costPrice: s.costPrice,
        profit: s.profit,
      };

      const legacyKey = `${s.date}::${(s.buyerName || '').trim().toLowerCase()}::${s.paymentMethod}`;
      const existingIdx = legacyGroupIndex.get(legacyKey);
      if (existingIdx !== undefined) {
        const grp = result[existingIdx];
        grp.saleIds.push(s.id);
        grp.lines.push(lineItem);
        grp.totalQuantity += s.quantity;
        grp.totalPrice = Math.round((grp.totalPrice + (s.totalPrice || 0)) * 100) / 100;
        grp.totalProfit = Math.round((grp.totalProfit + (s.profit || 0)) * 100) / 100;
        grp.isGrouped = grp.lines.length > 1;
        grp.summaryTitle =
          grp.lines.length === 2
            ? `${grp.lines[0].equipmentName} + ${grp.lines[1].equipmentName}`
            : `${grp.lines[0].equipmentName} + ${grp.lines.length - 1} autres`;
      } else {
        legacyGroupIndex.set(legacyKey, result.length);
        result.push({
          key: s.id,
          saleIds: [s.id],
          date: s.date,
          buyerName: s.buyerName || 'Client dojo',
          paymentMethod: s.paymentMethod,
          notes: s.notes,
          isGrouped: false,
          summaryTitle: s.equipmentName,
          lines: [lineItem],
          totalQuantity: s.quantity,
          totalPrice: s.totalPrice,
          totalProfit: s.profit,
        });
      }
    }

    return result;
  }, [sales]);

  const filteredTransactions = useMemo(() => {
    return groupedTransactions.filter((tx) => {
      if (paymentFilter !== 'all' && tx.paymentMethod !== paymentFilter) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        if (
          tx.summaryTitle.toLowerCase().includes(q) ||
          tx.buyerName.toLowerCase().includes(q) ||
          (tx.notes || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        return tx.lines.some(
          (line) =>
            line.equipmentName.toLowerCase().includes(q) ||
            (line.brand || '').toLowerCase().includes(q) ||
            (line.size || '').toLowerCase().includes(q) ||
            (line.color || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [groupedTransactions, searchTerm, paymentFilter]);

  const totalRevenue = useMemo(
    () => filteredTransactions.reduce((acc, tx) => acc + (tx.totalPrice || 0), 0),
    [filteredTransactions]
  );
  const totalProfit = useMemo(
    () => filteredTransactions.reduce((acc, tx) => acc + (tx.totalProfit || 0), 0),
    [filteredTransactions]
  );
  const totalUnits = useMemo(
    () => filteredTransactions.reduce((acc, tx) => acc + (tx.totalQuantity || 0), 0),
    [filteredTransactions]
  );

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleRefundTransaction = async (tx: DisplaySaleTransaction) => {
    const desc = tx.isGrouped
      ? `la vente groupée (${tx.lines.length} articles, ${tx.totalQuantity} pièces : ${tx.lines
          .map((l) => `${l.quantity}x ${l.equipmentName}`)
          .join(', ')})`
      : `la vente de ${tx.totalQuantity}x "${tx.summaryTitle}"`;

    const confirmRefund = window.confirm(
      `Confirmer l'annulation de ${desc} pour ${tx.buyerName || 'Client'} ?\nLe stock de chaque article sera automatiquement réintégré dans l'inventaire et la caisse sera mise à jour.`
    );
    if (!confirmRefund) return;

    setLoadingRefundKey(tx.key);
    try {
      if (tx.saleIds.length > 1 && onRefundSalesBatch) {
        await onRefundSalesBatch(tx.saleIds);
      } else if (tx.saleIds.length > 1) {
        for (const sid of tx.saleIds) {
          await onRefundSale(sid);
        }
      } else {
        await onRefundSale(tx.saleIds[0]);
      }
    } catch (err: any) {
      alert(typeof err === 'string' ? err : err?.message || 'Erreur lors du remboursement');
    } finally {
      setLoadingRefundKey(null);
    }
  };

  const exportSalesCSV = () => {
    if (groupedTransactions.length === 0) return;
    const headers = [
      'ID',
      'Date',
      'Articles',
      'Nb_Lignes',
      'Quantite_Totale',
      'Montant_Total',
      'Marge',
      'Client',
      'Paiement',
    ];
    const rows = groupedTransactions.map((tx) => {
      const articlesDesc = tx.lines
        .map((l) => {
          const variant = [l.size, l.color].filter(Boolean).join(' ');
          return `${l.quantity}x ${l.equipmentName}${variant ? ` (${variant})` : ''}`;
        })
        .join(' | ');
      return [
        tx.saleIds[0],
        new Date(tx.date).toISOString(),
        `"${articlesDesc.replace(/"/g, '""')}"`,
        tx.lines.length,
        tx.totalQuantity,
        tx.totalPrice,
        tx.totalProfit,
        `"${(tx.buyerName || '').replace(/"/g, '""')}"`,
        PAYMENT_LABELS[tx.paymentMethod] || tx.paymentMethod,
      ];
    });

    const csvString = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kickboxing-ventes-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fadeIn text-slate-900">
      {/* Subtab Navigation */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl w-fit shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
        <button
          onClick={() => setSubTab('sales')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            currentSubTab === 'sales'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Toutes les Ventes</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold shadow-sm ${
              currentSubTab === 'sales'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {groupedTransactions.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('expenses')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            currentSubTab === 'expenses'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Achats &amp; Dépenses</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold shadow-sm ${
              currentSubTab === 'expenses'
                ? 'bg-white/20 text-white'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {expenses.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('deletions')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            currentSubTab === 'deletions'
              ? 'bg-slate-800 text-white shadow-md shadow-slate-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Corbeille (Matériel Supprimé)</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold shadow-sm ${
              currentSubTab === 'deletions'
                ? 'bg-white/20 text-white'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {deletions.length}
          </span>
        </button>
      </div>

      {currentSubTab === 'deletions' ? (
        <DeletionHistoryView
          deletions={deletions}
          currency={currency}
          onRestoreItem={onRestoreDeletedItem}
        />
      ) : currentSubTab === 'expenses' ? (
        <InventoryExpensesChart
          expenses={expenses}
          equipment={equipment}
          sales={sales}
          currency={currency}
          onAddExpense={onAddExpense}
          onImportFromInventory={onImportExpensesFromInventory}
          onDeleteExpense={onDeleteExpense}
          defaultOpenLedger={true}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                <History className="w-6 h-6 text-blue-600" />
                <span>Historique des Ventes &amp; Transactions</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Journal complet des ventes, réintégration automatique en stock par taille/couleur en cas d’annulation
              </p>
            </div>

            <button
              onClick={exportSalesCSV}
              disabled={sales.length === 0}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors border border-slate-200 disabled:opacity-40 shadow-sm cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>Exporter CSV</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 hover:shadow-lg transition-all">
              <span className="text-xs uppercase font-bold text-slate-500">
                Total Ventes (Filtrées)
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {filteredTransactions.length} vente{filteredTransactions.length > 1 ? 's' : ''}
              </div>
              <p className="text-xs text-slate-500 mt-1">{totalUnits} articles vendus au dojo</p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 hover:shadow-lg transition-all">
              <span className="text-xs uppercase font-bold text-blue-600">Chiffre d’Affaires</span>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {formatCurrency(totalRevenue, currency)}
              </div>
              <p className="text-xs text-slate-500 mt-1">Encaissé sur la sélection</p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 hover:shadow-lg transition-all">
              <span className="text-xs uppercase font-bold text-emerald-600">
                Marge Nette Réalisée
              </span>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                +{formatCurrency(totalProfit, currency)}
              </div>
              <p className="text-xs text-slate-500 mt-1">Bénéfice calculé après coût matériel</p>
            </div>
          </div>

          <MonthlySalesChart
            sales={sales}
            monthlyIncomes={monthlyIncomes}
            currency={currency}
            onSaveMonthlyAdjustment={onSaveMonthlyAdjustment}
          />

          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row gap-3 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher par article, client, taille, couleur..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white font-medium shadow-inner"
              />
            </div>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-600 focus:bg-white cursor-pointer shadow-sm"
            >
              <option value="all">Tous les modes de paiement</option>
              <option value="cash">Espèces</option>
              <option value="card">Carte bancaire</option>
              <option value="transfer">Virement</option>
              <option value="autre">Autre</option>
            </select>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
              <History className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-50" />
              <p className="text-sm font-semibold text-slate-700">
                Aucune vente ne correspond à ces critères.
              </p>
            </div>
          ) : (
            <div className="bg-white border-2 border-slate-200 rounded-3xl overflow-hidden shadow-lg shadow-slate-200/80 ring-1 ring-slate-900/5">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-300 bg-slate-100/80 text-xs font-black text-slate-700 uppercase tracking-wider">
                      <th className="py-4 px-4 border-r border-slate-200/80">Date &amp; Heure</th>
                      <th className="py-4 px-4 border-r border-slate-200/80">Article(s) Vendu(s)</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Qté</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Prix Unit.</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Montant Total</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Bénéfice</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Client</th>
                      <th className="py-4 px-3 border-r border-slate-200/80">Paiement</th>
                      <th className="py-4 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-slate-200 text-xs">
                    {filteredTransactions.map((tx) => {
                      const isExpanded = Boolean(expandedKeys[tx.key]);
                      const singleLine = tx.lines[0];

                      return (
                        <React.Fragment key={tx.key}>
                          <tr
                            onClick={tx.isGrouped ? () => toggleExpand(tx.key) : undefined}
                            className={`border-b-2 border-slate-200 transition-colors ${
                              tx.isGrouped
                                ? 'hover:bg-emerald-50/40 cursor-pointer'
                                : 'hover:bg-blue-50/40'
                            } ${isExpanded ? 'bg-emerald-50/30' : ''}`}
                          >
                            <td className="py-4 px-4 text-slate-500 whitespace-nowrap border-r border-slate-200/60 font-medium">
                              {new Date(tx.date).toLocaleDateString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-4 px-4 border-r border-slate-200/60">
                              {tx.isGrouped ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-black shadow-xs">
                                      <ShoppingCart className="w-3 h-3 text-emerald-600" />
                                      <span>Panier · {tx.lines.length} articles</span>
                                      {isExpanded ? (
                                        <ChevronUp className="w-3 h-3" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3" />
                                      )}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {tx.summaryTitle}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-medium">
                                    Cliquez pour {isExpanded ? 'masquer' : 'voir'} le détail des{' '}
                                    {tx.lines.length} articles
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="font-bold text-slate-900">
                                    {singleLine?.equipmentName || tx.summaryTitle}
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5 font-medium">
                                    {[singleLine?.brand, singleLine?.size, singleLine?.color]
                                      .filter(Boolean)
                                      .join(' • ')}
                                  </div>
                                </>
                              )}
                            </td>
                            <td className="py-4 px-3 border-r border-slate-200/60 whitespace-nowrap">
                              <span className="font-black text-slate-900 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 shadow-sm">
                                {tx.totalQuantity}x
                              </span>
                            </td>
                            <td className="py-4 px-3 text-slate-600 font-semibold border-r border-slate-200/60 whitespace-nowrap">
                              {tx.isGrouped ? (
                                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  Groupé
                                </span>
                              ) : (
                                formatCurrency(singleLine?.unitPrice || 0, currency)
                              )}
                            </td>
                            <td className="py-4 px-3 font-black text-blue-600 border-r border-slate-200/60 whitespace-nowrap">
                              {formatCurrency(tx.totalPrice, currency)}
                            </td>
                            <td className="py-4 px-3 font-bold text-emerald-700 border-r border-slate-200/60 whitespace-nowrap">
                              +{formatCurrency(tx.totalProfit, currency)}
                            </td>
                            <td className="py-4 px-3 text-slate-800 font-semibold border-r border-slate-200/60">
                              {tx.buyerName || 'Client'}
                            </td>
                            <td className="py-4 px-3 border-r border-slate-200/60">
                              <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 shadow-sm">
                                {PAYMENT_LABELS[tx.paymentMethod] || tx.paymentMethod}
                              </span>
                            </td>
                            <td
                              className="py-4 px-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                onClick={() => handleRefundTransaction(tx)}
                                disabled={loadingRefundKey === tx.key}
                                className="flex items-center gap-1 ml-auto px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 text-slate-600 text-xs font-bold transition-colors border border-slate-200 disabled:opacity-40 cursor-pointer shadow-sm"
                                title={
                                  tx.isGrouped
                                    ? 'Annuler toute cette vente groupée et réintégrer tout le stock'
                                    : 'Annuler cette vente et remettre le stock'
                                }
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>
                                  {loadingRefundKey === tx.key ? 'Annulation...' : 'Annuler'}
                                </span>
                              </button>
                            </td>
                          </tr>

                          {/* Expanded detail lines for grouped Panier checkout */}
                          {tx.isGrouped && isExpanded && (
                            <tr className="bg-slate-50/90 border-b-2 border-slate-200">
                              <td colSpan={9} className="px-5 py-3.5">
                                <div className="rounded-2xl bg-white border border-emerald-200/90 p-3.5 shadow-xs space-y-2">
                                  <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-emerald-800 pb-1.5 border-b border-slate-100">
                                    <span>
                                      Détail de la vente groupée ({tx.lines.length} articles ·{' '}
                                      {tx.totalQuantity} pièces)
                                    </span>
                                    {tx.notes && (
                                      <span className="normal-case font-medium text-slate-500">
                                        Note : {tx.notes}
                                      </span>
                                    )}
                                  </div>
                                  <div className="divide-y divide-slate-100">
                                    {tx.lines.map((line, lIdx) => (
                                      <div
                                        key={`${tx.key}-line-${lIdx}`}
                                        className="py-2 flex items-center justify-between gap-3 flex-wrap text-xs"
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-black text-slate-800 text-[11px]">
                                            {line.quantity}x
                                          </span>
                                          <div className="min-w-0">
                                            <span className="font-bold text-slate-900">
                                              {line.equipmentName}
                                            </span>
                                            <span className="text-slate-500 ml-2 text-[11px]">
                                              {[line.brand, line.size, line.color]
                                                .filter(Boolean)
                                                .join(' • ')}
                                            </span>
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-4 shrink-0 text-[11px]">
                                          <span className="text-slate-500 font-semibold">
                                            {formatCurrency(line.unitPrice, currency)} / u
                                          </span>
                                          <span className="font-black text-blue-700">
                                            {formatCurrency(line.totalPrice, currency)}
                                          </span>
                                          <span className="font-bold text-emerald-700">
                                            +{formatCurrency(line.profit, currency)} net
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
