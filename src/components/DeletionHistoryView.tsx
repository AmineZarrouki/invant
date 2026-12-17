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
    <div className="space-y-6 animate-fadeIn text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Trash2 className="w-6 h-6 text-rose-400" />
            <span>{tr('Journal des Suppressions', 'سجل المحذوفات')}</span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-rose-500/12 text-rose-400 border border-rose-400/25 font-bold">
              {deletions.length} {tr(deletions.length > 1 ? 'archivés' : 'archivé', 'مؤرشف')}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {tr(
              'Historique d’audit de tous les matériels supprimés. Restaurez tout article en un clic dans le stock actif.',
              'سجل كامل لجميع المعدات المحذوفة مع إمكانية استعادة أي عنصر بنقرة واحدة.'
            )}
          </p>
        </div>

        <button
          onClick={exportDeletionsCSV}
          disabled={deletions.length === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14171E] hover:bg-white/[0.05] text-slate-300 text-xs font-bold transition-colors border border-white/[0.08] disabled:opacity-40 shadow-sm cursor-pointer"
        >
          <Download className="w-4 h-4 text-slate-400" />
          <span>{tr('Exporter CSV', 'تصدير CSV')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
          <span className="text-xs uppercase font-bold text-slate-400">{tr('Total Suppressions', 'إجمالي المحذوفات')}</span>
          <div className="text-2xl font-black text-white mt-1">
            {filteredDeletions.length} {tr(filteredDeletions.length > 1 ? 'références' : 'référence', 'عنصر')}
          </div>
          <p className="text-xs text-slate-400 mt-1">{tr('Éléments tracés dans le journal', 'عناصر محفوظة في السجل')}</p>
        </div>

        <div className="p-4 rounded-xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
          <span className="text-xs uppercase font-bold text-amber-400">{tr('Volume de Stock Retiré', 'حجم المخزون المحذوف')}</span>
          <div className="text-2xl font-black text-amber-400 mt-1">
            {totalLostUnits} {tr('pièces', 'قطعة')}
          </div>
          <p className="text-xs text-slate-400 mt-1">{tr('Unités retirées du stock actif', 'وحدات أُزيلت من المخزون النشط')}</p>
        </div>

        <div className="p-4 rounded-xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
          <span className="text-xs uppercase font-bold text-sky-400">{tr('Restauration Rapide', 'استعادة سريعة')}</span>
          <div className="text-2xl font-black text-sky-400 mt-1">{tr('100% Réversible', 'قابل للاستعادة 100%')}</div>
          <p className="text-xs text-slate-400 mt-1">{tr('Restauration directe avec variantes d’origine', 'استعادة فورية مع جميع المقاسات والألوان')}</p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] flex items-center gap-3 shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
        <div className="flex-1 relative">
          <Search className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-3.5' : 'left-3.5'}`} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("Rechercher dans l'historique par nom, marque, taille, motif...", 'ابحث في المحذوفات بالاسم أو العلامة أو المقاس...')}
            className={`w-full bg-[#0F1218] border border-white/[0.08] rounded-xl py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923] font-medium ${
              isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
            }`}
          />
        </div>
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="px-3 py-2 rounded-xl bg-[#181C25] text-xs font-bold text-slate-300 hover:bg-white/[0.14] cursor-pointer"
          >
            {tr('Effacer', 'مسح')}
          </button>
        )}
      </div>

      {filteredDeletions.length === 0 ? (
        <div className="bg-[#14171E] border border-white/[0.08] rounded-2xl p-12 text-center text-slate-400 shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
          <Trash2 className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-50" />
          <p className="text-sm font-bold text-slate-300">
            {deletions.length === 0
              ? tr('Aucune suppression enregistrée.', 'لا توجد محذوفات مسجلة.')
              : tr('Aucun résultat trouvé pour votre recherche.', 'لم يتم العثور على نتائج لبحثك.')}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {deletions.length === 0
              ? tr(
                  'Tous les articles supprimés via le compte à rebours de 5s apparaîtront ici avec possibilité de restauration.',
                  'جميع العناصر المحذوفة ستظهر هنا مع إمكانية استعادتها.'
                )
              : tr('Essayez avec un autre mot-clé.', 'جرّب كلمة بحث أخرى.')}
          </p>
        </div>
      ) : (
        <div className="bg-[#14171E] border border-white/[0.08] rounded-2xl overflow-hidden shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-white/[0.08] bg-[#0F1218] text-xs font-extrabold text-slate-300 uppercase tracking-wider">
                  <th className="py-3.5 px-4 border-r border-white/[0.07]">{tr('Date & Heure', 'التاريخ والوقت')}</th>
                  <th className="py-3.5 px-4 border-r border-white/[0.07]">{tr('Matériel Supprimé', 'المعدة المحذوفة')}</th>
                  <th className="py-3.5 px-3 border-r border-white/[0.07]">{tr('Taille & Couleur', 'المقاس واللون')}</th>
                  <th className="py-3.5 px-3 border-r border-white/[0.07]">{tr('Stock au Retrait', 'المخزون عند الحذف')}</th>
                  <th className="py-3.5 px-3 border-r border-white/[0.07]">{tr('Prix', 'السعر')}</th>
                  <th className="py-3.5 px-3 border-r border-white/[0.07]">{tr('Motif Archivé', 'سبب الحذف')}</th>
                  <th className="py-3.5 px-4 text-right">{tr('Action', 'إجراء')}</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-white/[0.07] text-xs">
                {filteredDeletions.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.05] transition-colors border-b-2 border-white/[0.08]">
                    <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap border-r border-white/[0.06]">
                      {formatLocaleDateTime(log.deletedAt, lang)}
                    </td>
                    <td className="py-3.5 px-4 border-r border-white/[0.06]">
                      <div className="font-bold text-white">{log.equipmentName}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {log.brand} {log.model ? `· ${log.model}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-300 border-r border-white/[0.06]">
                      {log.sizes && log.sizes.length > 0 ? (
                        <div className="space-y-1">
                          {log.sizes.map((sz, i) => (
                            <div key={i} className="text-xs flex flex-wrap items-center gap-1.5">
                              {sz.size && sz.size !== 'Unique' && (
                                <span className="font-bold text-rose-400 mr-1">{sz.size}:</span>
                              )}
                              <div className="flex flex-wrap gap-1">
                                {sz.colors.map((c, cIdx) => (
                                  <span
                                    key={cIdx}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#181C25] border border-white/[0.08] text-xs text-slate-300"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full border border-white/[0.12]"
                                      style={{ background: getColorSwatch(c.color) }}
                                    />
                                    <span>{c.color || 'Sans couleur'}</span>
                                    <strong className="text-white ml-0.5">({c.quantity})</strong>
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
                    <td className="py-3.5 px-3 border-r border-white/[0.06]">
                      <span className="font-bold text-amber-300 px-2 py-0.5 rounded bg-amber-500/12 border border-amber-400/25">
                        {log.stockAtDeletion} pcs
                      </span>
                    </td>
                    <td className="py-3.5 px-3 border-r border-white/[0.06]">
                      {log.sellingPrice > 0 ? (
                        <span className="font-bold text-slate-300">
                          {formatCurrency(log.sellingPrice, currency)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">Non fixé</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-slate-300 border-r border-white/[0.06]">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-[#181C25] text-slate-300 border border-white/[0.08]">
                        {log.deletedReason || 'Suppression manuelle'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleRestore(log)}
                        disabled={restoringId === log.id}
                        className="flex items-center gap-1.5 ml-auto px-3 py-1.5 rounded-lg bg-sky-500/12 hover:bg-sky-500 hover:text-white border border-sky-400/35 text-sky-300 text-xs font-bold transition-all disabled:opacity-40 active:scale-95 shadow-sm cursor-pointer"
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
