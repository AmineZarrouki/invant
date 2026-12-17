'use client';

import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Trash2,
  Lock,
  Unlock,
  X,
  Archive,
} from 'lucide-react';
import { Equipment } from '@/types/inventory';
import { formatCurrency, CurrencyCode } from '@/lib/currency';
import { getColorSwatch } from '@/lib/categoryColors';
import { useLanguage } from '@/lib/i18n';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  currency: CurrencyCode;
  onConfirmDelete: (id: string, name: string, reason: string) => Promise<void>;
}

const COMMON_REASONS = [
  'Suppression manuelle',
  'Article en rupture définitive / Fin de série',
  'Article endommagé ou défectueux',
  'Erreur de saisie / Doublon',
  'Autre motif',
];

export default function DeleteConfirmModal({
  isOpen,
  onClose,
  equipment,
  currency,
  onConfirmDelete,
}: DeleteConfirmModalProps) {
  const { tr } = useLanguage();
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [selectedReason, setSelectedReason] = useState('Suppression manuelle');
  const [customReason, setCustomReason] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen || !equipment) {
      setSecondsLeft(5);
      setIsDeleting(false);
      return;
    }

    setSecondsLeft(5);
    setIsDeleting(false);
    setSelectedReason('Suppression manuelle');
    setCustomReason('');

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, equipment]);

  if (!isOpen || !equipment) return null;

  const progressPercent = ((5 - secondsLeft) / 5) * 100;
  const isUnlocked = secondsLeft === 0;

  const handleConfirm = async () => {
    if (!isUnlocked || isDeleting) return;

    setIsDeleting(true);
    const finalReason =
      selectedReason === 'Autre motif' && customReason.trim()
        ? customReason.trim()
        : selectedReason;

    try {
      await onConfirmDelete(equipment.id, equipment.name, finalReason);
      onClose();
    } catch {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg bg-[#14171E] border border-rose-400/25 rounded-3xl shadow-2xl overflow-hidden animate-scaleUp text-white ring-1 ring-rose-400/20 max-h-[92vh] flex flex-col">
        {/* Progress Bar of the 5s Timer */}
        <div className="h-1.5 w-full bg-[#181C25]">
          <div
            className={`h-full transition-all duration-1000 ease-linear ${
              isUnlocked ? 'bg-rose-600' : 'bg-amber-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Modal Header */}
        <div className="p-5 sm:p-6 pb-4 flex items-start justify-between gap-3 border-b border-rose-400/20 bg-rose-500/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/25 flex items-center justify-center text-rose-400 shrink-0 shadow-sm">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight flex items-center gap-2">
                <span>{tr('Confirmation de Suppression', 'تأكيد الحذف')}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/25 font-mono font-bold">
                  {tr('SÉCURITÉ 5S', 'أمان 5 ثوانٍ')}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {tr('Vérifiez les informations avant de confirmer la suppression', 'تحقق من المعلومات قبل تأكيد الحذف')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {/* Equipment Info Card */}
          <div className="p-4 rounded-xl bg-[#0F1218] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Article ciblé
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-[#14171E] text-slate-300 border border-white/[0.08] font-bold">
                ID: {equipment.id.slice(0, 10)}...
              </span>
            </div>

            <div className="text-base font-black text-white">{equipment.name}</div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded bg-[#14171E] border border-white/[0.08] text-slate-300 font-bold shadow-sm">
                {equipment.brand || 'Sans marque'}
              </span>
              {equipment.sizes && equipment.sizes.length > 0 ? (
                equipment.sizes.map((sz, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#14171E] border border-white/[0.08] text-slate-300 shadow-sm"
                  >
                    {sz.size && sz.size !== 'Unique' ? (
                      <span className="font-bold text-rose-400">{sz.size}: </span>
                    ) : null}
                    <div className="flex flex-wrap gap-1">
                      {sz.colors.map((c, cIdx) => (
                        <span key={cIdx} className="inline-flex items-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/[0.12]"
                            style={{ background: getColorSwatch(c.color) }}
                          />
                          <span>{c.color}</span>
                          <b className="text-white">({c.quantity})</b>
                        </span>
                      ))}
                    </div>
                  </span>
                ))
              ) : null}
              <span className="px-2 py-0.5 rounded bg-rose-500/12 text-rose-400 border border-rose-400/25 font-bold">
                {tr('Stock total :', 'إجمالي المخزون:')} {equipment.stock ?? 0} {tr('pcs', 'قطعة')}
              </span>
            </div>

            {(equipment.costPrice > 0 || equipment.sellingPrice > 0) && (
              <div className="text-xs text-slate-400 pt-1 flex flex-wrap items-center gap-3">
                {equipment.costPrice > 0 && (
                  <span>
                    {tr("Prix d'achat :", 'سعر الشراء:')}{' '}
                    <span className="font-bold text-white">
                      {formatCurrency(equipment.costPrice, currency)}
                    </span>
                  </span>
                )}
                {equipment.sellingPrice > 0 && (
                  <span>
                    {tr('Prix de vente :', 'سعر البيع:')}{' '}
                    <span className="font-bold text-sky-400">
                      {formatCurrency(equipment.sellingPrice, currency)}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-400/25 flex items-start gap-3 text-xs text-amber-200">
            <Archive className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-100">
                {tr('Archivage automatique dans l’historique :', 'أرشفة تلقائية في السجل:')}
              </span>{' '}
              {tr(
                'Cet équipement ne sera pas définitivement perdu. Il sera transféré dans le Journal des suppressions avec l’ensemble de ses variantes, et vous pourrez le restaurer en un clic.',
                'لن تضيع هذه المعدة نهائياً. ستُنقل إلى سلة المحذوفات مع جميع المقاسات والألوان ويمكنك استعادتها بنقرة واحدة.'
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">
              {tr('Motif de suppression (archivé dans l’historique) :', 'سبب الحذف (يُحفظ في السجل):')}
            </label>
            <select
              value={selectedReason}
              onChange={(e) => setSelectedReason(e.target.value)}
              className="w-full bg-[#14171E] border border-white/[0.12] rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-rose-500 cursor-pointer shadow-sm"
            >
              {COMMON_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            {selectedReason === 'Autre motif' && (
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={tr('Précisez la raison de suppression...', 'حدّد سبب الحذف...')}
                className="w-full mt-2 bg-[#14171E] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium shadow-sm"
              />
            )}
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0F1218] border border-white/[0.08] text-xs">
            <div className="flex items-center gap-2">
              {isUnlocked ? (
                <Unlock className="w-4 h-4 text-rose-400" />
              ) : (
                <Lock className="w-4 h-4 text-amber-400 animate-pulse" />
              )}
              <span className="font-semibold text-slate-300">
                {isUnlocked
                  ? tr('Compte à rebours terminé. Action autorisée.', 'انتهى العد التنازلي. يمكنك التأكيد الآن.')
                  : tr(
                      `Temporisation de sécurité active (${secondsLeft}s restante${secondsLeft > 1 ? 's' : ''})`,
                      `مؤقت الأمان نشط (متبقٍ ${secondsLeft} ثوانٍ)`
                    )}
              </span>
            </div>

            <span
              className={`font-mono font-black text-sm px-2.5 py-0.5 rounded-lg border ${
                isUnlocked
                  ? 'bg-rose-500/15 text-rose-300 border-rose-400/25'
                  : 'bg-amber-500/15 text-amber-200 border-amber-400/25 animate-pulse'
              }`}
            >
              {isUnlocked ? '0s' : `${secondsLeft}s`}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-6 pt-3 bg-[#0F1218] border-t border-white/[0.08] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/[0.10] hover:bg-white/[0.16] text-slate-300 text-xs font-bold transition-colors cursor-pointer"
          >
            {tr('Annuler immédiatement', 'إلغاء فوراً')}
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isUnlocked || isDeleting}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition-all shadow-md ${
              isUnlocked && !isDeleting
                ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer active:scale-95 shadow-rose-500/30'
                : 'bg-[#181C25] text-slate-400 cursor-not-allowed border border-white/[0.08]'
            }`}
          >
            {isDeleting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{tr('Suppression en cours...', 'جارٍ الحذف...')}</span>
              </>
            ) : isUnlocked ? (
              <>
                <Trash2 className="w-4 h-4" />
                <span>{tr('Confirmer la suppression', 'تأكيد الحذف')}</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{tr(`Attendez ${secondsLeft}s pour confirmer`, `انتظر ${secondsLeft} ثوانٍ للتأكيد`)}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
