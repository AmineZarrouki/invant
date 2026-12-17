'use client';

import React, { useState, useMemo } from 'react';
import {
  Trash2,
  RotateCcw,
  Search,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { DeletionLog } from '@/types/inventory';
import { formatCurrency, CurrencyCode } from '@/lib/currency';
import { getColorSwatch } from '@/lib/categoryColors';
import { useLanguage, formatLocaleDateTime } from '@/lib/i18n';

interface DeletionHistoryViewProps {
  deletions: DeletionLog[];
  currency: CurrencyCode;
  onRestoreItem: (deletionId: string) => Promise<void>;
}

export default function DeletionHistoryView({
  deletions,
  currency,
  onRestoreItem,
}: DeletionHistoryViewProps) {
  const { lang, isAr, tr } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const filteredDeletions = useMemo(() => {
    if (!searchTerm.trim()) return deletions;
    const q = searchTerm.toLowerCase();
    return deletions.filter(
      (d) =>
        d.equipmentName.toLowerCase().includes(q) ||
        (d.brand || '').toLowerCase().includes(q) ||
        (d.deletedReason || '').toLowerCase().includes(q) ||
        d.sizes?.some(
          (s) =>
            (s.size || '').toLowerCase().includes(q) ||
            s.colors?.some((c) => c.color.toLowerCase().includes(q))
        )
    );
  }, [deletions, searchTerm]);

  const totalLostUnits = useMemo(() => {
    return filteredDeletions.reduce((acc, d) => acc + (d.stockAtDeletion || 0), 0);
  }, [filteredDeletions]);

  const handleRestore = async (log: DeletionLog) => {
    const confirm = window.confirm(
      tr(
        `Restaurer "${log.equipmentName}" (${log.stockAtDeletion} pcs) dans l’inventaire actif ?`,
        `استعادة "${log.equipmentName}" (${log.stockAtDeletion} قطعة) إلى المخزون النشط؟`
      )
    );
    if (!confirm) return;

    setRestoringId(log.id);
    try {
      await onRestoreItem(log.id);
    } finally {
      setRestoringId(null);
    }
  };

  const exportDeletionsCSV = () => {
    if (deletions.length === 0) return;
    const headers = [
      'ID Suppression',
      'Date Suppression',
      'Article',
      'Marque',
      'Tailles & Couleurs',
      'Stock Supprime',
      'Prix Vente',
      'Cout Achat',
      'Motif Suppression',
    ];
    const rows = deletions.map((d) => {
      const variantSummary = (d.sizes || [])
        .map(
          (s) =>
            (s.size ? `${s.size}: ` : '') +
            (s.colors || []).map((c) => `${c.color}(${c.quantity})`).join(' ')
        )
        .join(' | ');

      return [
        d.id,
        new Date(d.deletedAt).toISOString(),
        `"${d.equipmentName.replace(/"/g, '""')}"`,
        d.brand || '',
        `"${variantSummary.replace(/"/g, '""')}"`,
        d.stockAtDeletion,
        d.sellingPrice,
        d.costPrice,
        `"${(d.deletedReason || 'Suppression manuelle').replace(/"/g, '""')}"`,
      ];
    });

    const csvString = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kickboxing-journal-suppressions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fadeIn text-slate-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Trash2 className="w-6 h-6 text-rose-600" />
            <span>{tr('Journal des Suppressions', 'سجل المحذوفات')}</span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold">
              {deletions.length} {tr(deletions.length > 1 ? 'archivés' : 'archivé', 'مؤرشف')}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {tr(
              'Historique d’audit de tous les matériels supprimés. Restaurez tout article en un clic dans le stock actif.',
              'سجل كامل لجميع المعدات المحذوفة مع إمكانية استعادة أي عنصر بنقرة واحدة.'
            )}
          </p>
        </div>

        <button
          onClick={exportDeletionsCSV}
          disabled={deletions.length === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors border border-slate-200 disabled:opacity-40 shadow-sm cursor-pointer"
        >
          <Download className="w-4 h-4 text-slate-500" />
          <span>{tr('Exporter CSV', 'تصدير CSV')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
          <span className="text-xs uppercase font-bold text-slate-500">{tr('Total Suppressions', 'إجمالي المحذوفات')}</span>
          <div className="text-2xl font-black text-slate-900 mt-1">
            {filteredDeletions.length} {tr(filteredDeletions.length > 1 ? 'références' : 'référence', 'عنصر')}
          </div>
          <p className="text-xs text-slate-500 mt-1">{tr('Éléments tracés dans le journal', 'عناصر محفوظة في السجل')}</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
          <span className="text-xs uppercase font-bold text-amber-700">{tr('Volume de Stock Retiré', 'حجم المخزون المحذوف')}</span>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {totalLostUnits} {tr('pièces', 'قطعة')}
          </div>
          <p className="text-xs text-slate-500 mt-1">{tr('Unités retirées du stock actif', 'وحدات أُزيلت من المخزون النشط')}</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
          <span className="text-xs uppercase font-bold text-emerald-700">{tr('Restauration Rapide', 'استعادة سريعة')}</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{tr('100% Réversible', 'قابل للاستعادة 100%')}</div>
          <p className="text-xs text-slate-500 mt-1">{tr('Restauration directe avec variantes d’origine', 'استعادة فورية مع جميع المقاسات والألوان')}</p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white border border-slate-200 flex items-center gap-3 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
        <div className="flex-1 relative">
          <Search className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-3.5' : 'left-3.5'}`} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("Rechercher dans l'historique par nom, marque, taille, motif...", 'ابحث في المحذوفات بالاسم أو العلامة أو المقاس...')}
            className={`w-full bg-slate-50 border border-slate-200 rounded-xl py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white font-medium ${
              isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
            }`}
          />
        </div>
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            {tr('Effacer', 'مسح')}
          </button>
        )}
      </div>

      {filteredDeletions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
          <Trash2 className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-50" />
          <p className="text-sm font-bold text-slate-700">
            {deletions.length === 0
              ? tr('Aucune suppression enregistrée.', 'لا توجد محذوفات مسجلة.')
              : tr('Aucun résultat trouvé pour votre recherche.', 'لم يتم العثور على نتائج لبحثك.')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {deletions.length === 0
              ? tr(
                  'Tous les articles supprimés via le compte à rebours de 5s apparaîtront ici avec possibilité de restauration.',
                  'جميع العناصر المحذوفة ستظهر هنا مع إمكانية استعادتها.'
                )
              : tr('Essayez avec un autre mot-clé.', 'جرّب كلمة بحث أخرى.')}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  <th className="py-3.5 px-4 border-r border-slate-200/70">{tr('Date & Heure', 'التاريخ والوقت')}</th>
                  <th className="py-3.5 px-4 border-r border-slate-200/70">{tr('Matériel Supprimé', 'المعدة المحذوفة')}</th>
                  <th className="py-3.5 px-3 border-r border-slate-200/70">{tr('Taille & Couleur', 'المقاس واللون')}</th>
                  <th className="py-3.5 px-3 border-r border-slate-200/70">{tr('Stock au Retrait', 'المخزون عند الحذف')}</th>
                  <th className="py-3.5 px-3 border-r border-slate-200/70">{tr('Prix', 'السعر')}</th>
                  <th className="py-3.5 px-3 border-r border-slate-200/70">{tr('Motif Archivé', 'سبب الحذف')}</th>
                  <th className="py-3.5 px-4 text-right">{tr('Action', 'إجراء')}</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-200 text-xs">
                {filteredDeletions.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors border-b-2 border-slate-200">
                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap border-r border-slate-200/60">
                      {formatLocaleDateTime(log.deletedAt, lang)}
                    </td>
                    <td className="py-3.5 px-4 border-r border-slate-200/60">
                      <div className="font-bold text-slate-900">{log.equipmentName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {log.brand} {log.model ? `· ${log.model}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 border-r border-slate-200/60">
                      {log.sizes && log.sizes.length > 0 ? (
                        <div className="space-y-1">
                          {log.sizes.map((sz, i) => (
                            <div key={i} className="text-xs flex flex-wrap items-center gap-1.5">
                              {sz.size && sz.size !== 'Unique' && (
                                <span className="font-bold text-rose-600 mr-1">{sz.size}:</span>
                              )}
                              <div className="flex flex-wrap gap-1">
                                {sz.colors.map((c, cIdx) => (
                                  <span
                                    key={cIdx}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs text-slate-700"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full border border-slate-300"
                                      style={{ background: getColorSwatch(c.color) }}
                                    />
                                    <span>{c.color || 'Sans couleur'}</span>
                                    <strong className="text-slate-900 ml-0.5">({c.quantity})</strong>
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-xs">Standard</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200/60">
                      <span className="font-bold text-amber-800 px-2 py-0.5 rounded bg-amber-50 border border-amber-200">
                        {log.stockAtDeletion} pcs
                      </span>
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200/60">
                      {log.sellingPrice > 0 ? (
                        <span className="font-bold text-slate-700">
                          {formatCurrency(log.sellingPrice, currency)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">Non fixé</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 border-r border-slate-200/60">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        {log.deletedReason || 'Suppression manuelle'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleRestore(log)}
                        disabled={restoringId === log.id}
                        className="flex items-center gap-1.5 ml-auto px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-300 text-emerald-800 text-xs font-bold transition-all disabled:opacity-40 active:scale-95 shadow-sm cursor-pointer"
                        title="Restaurer cet équipement dans l’inventaire actif"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {restoringId === log.id
                            ? tr('Restauration...', 'جارٍ الاستعادة...')
                            : tr('Restaurer', 'استعادة')}
                        </span>
                      </button>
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
}
