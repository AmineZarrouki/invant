'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Package,
  ShoppingCart,
  User,
  CreditCard,
  Banknote,
  Landmark,
  FileText,
  AlertCircle,
  CheckCircle,
  Check,
  Tag,
  Coins,
} from 'lucide-react';
import { Equipment, EquipmentPack, getPackAvailableStock, getFirstInStockVariant } from '@/types/inventory';
import { CurrencyCode, formatCurrency, CURRENCY_CONFIG } from '@/lib/currency';
import { CATEGORY_CONFIG } from '@/lib/categoryColors';
import { useLanguage } from '@/lib/i18n';

interface PackSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  pack: EquipmentPack | null;
  allEquipment: Equipment[];
  currency: CurrencyCode;
  onConfirmSale: (saleData: {
    packId: string;
    buyerName?: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
    variantSelections?: Record<string, { size?: string; color?: string }>;
  }) => Promise<void>;
}

export default function PackSaleModal({
  isOpen,
  onClose,
  pack,
  allEquipment,
  currency,
  onConfirmSale,
}: PackSaleModalProps) {
  const { tr } = useLanguage();
  const [buyerName, setBuyerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'autre'>('cash');
  const [notes, setNotes] = useState('');
  const [variantSelections, setVariantSelections] = useState<Record<string, { size?: string; color?: string }>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !pack) return;

    setBuyerName('');
    setPaymentMethod('cash');
    setNotes('');
    setError(null);

    // Initialize variant selections keyed by item index so duplicate items in a pack never collide
    const initialVariants: Record<string, { size?: string; color?: string }> = {};
    pack.items.forEach((it, idx) => {
      const eq = allEquipment.find((e) => e.id === it.equipmentId);
      const fallback = eq ? getFirstInStockVariant(eq) : undefined;
      const chosenSize = it.size !== undefined ? it.size : fallback?.size;
      const chosenColor = it.color !== undefined ? it.color : fallback?.color;
      initialVariants[String(idx)] = {
        size: chosenSize,
        color: chosenColor,
      };
    });
    setVariantSelections(initialVariants);
  }, [isOpen, pack, allEquipment]);

  if (!isOpen || !pack) return null;

  const packStock = getPackAvailableStock(pack, allEquipment);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (packStock <= 0) {
      setError(tr('Impossible de vendre ce pack : un ou plusieurs articles sont en rupture de stock.', 'لا يمكن بيع هذه الحزمة: منتج واحد أو أكثر غير متوفر في المخزون.'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onConfirmSale({
        packId: pack.id,
        buyerName: buyerName.trim() || undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
        variantSelections,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erreur lors de la vente du pack.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#14171E] border border-white/[0.08] rounded-3xl w-full max-w-2xl shadow-2xl shadow-slate-900/20 overflow-hidden text-white animate-scaleUp ring-1 ring-slate-900/10 flex flex-col max-h-[92vh] sm:max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#10131A] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xl shadow-md shadow-sky-500/30">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight flex items-center gap-2">
                <span>{tr('Vente de Pack :', 'بيع حزمة:')} {pack.name}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {tr(
                  'Enregistre la vente de tous les articles du pack aux tarifs personnalisés et décrémente les stocks.',
                  'يسجّل بيع جميع عناصر الحزمة بالأسعار المخصّصة ويخصم المخزون تلقائياً.'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/[0.10] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/25 text-rose-400 text-xs flex items-center gap-2.5 font-semibold">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#0F1218] border border-white/[0.08] text-xs">
            <span className="font-bold text-slate-300">{tr('Disponibilité du pack selon le stock réel :', 'توفر الحزمة حسب المخزون الفعلي:')}</span>
            {packStock > 0 ? (
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 font-black border border-sky-400/25">
                🔵 {packStock} {tr('pack(s) disponible(s)', 'حزمة متوفرة')}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-black border border-rose-400/25">
                🔴 {tr('Rupture de stock sur un article', 'نفد مخزون أحد المنتجات')}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-300 block">
              {tr(`Articles inclus dans ce pack (${pack.items.length})`, `المنتجات المضمنة في هذه الحزمة (${pack.items.length})`)}
            </span>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {pack.items.map((it, idx) => {
                const slotKey = String(idx);
                const selectedSlot = variantSelections[slotKey] || {};
                const eq = allEquipment.find((e) => e.id === it.equipmentId);
                const sizesList = (eq?.sizes?.map((s) => s.size).filter(Boolean) as string[]) || [];
                const activeSizeObj = selectedSlot.size
                  ? eq?.sizes?.find((s) => (s.size || '').toLowerCase() === selectedSlot.size?.toLowerCase())
                  : undefined;
                const colorsList = activeSizeObj
                  ? activeSizeObj.colors.map((c) => c.color)
                  : eq?.sizes?.flatMap((s) => s.colors.map((c) => c.color)) || [];
                const uniqueColors = Array.from(new Set(colorsList.filter(Boolean)));

                return (
                  <div
                    key={`${it.equipmentId}-${idx}`}
                    className="p-3 rounded-xl bg-[#0F1218] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-white">
                        <span>{CATEGORY_CONFIG[it.category]?.icon || '📦'}</span>
                        <span>{it.equipmentName}</span>
                        <span className="text-slate-400 font-semibold">x{it.quantity}</span>
                      </div>

                      {/* Variant pickers per item slot */}
                      <div className="flex items-center gap-2 mt-1.5">
                        {sizesList.length > 0 && (
                          <select
                            value={selectedSlot.size || ''}
                            onChange={(e) => {
                              const nextSize = e.target.value || undefined;
                              const nextSzObj = nextSize
                                ? eq?.sizes?.find((s) => (s.size || '').toLowerCase() === nextSize.toLowerCase())
                                : undefined;
                              const inStockCol = nextSzObj?.colors.find((c) => (Number(c.quantity) || 0) > 0);
                              const validColor =
                                nextSzObj &&
                                selectedSlot.color &&
                                !nextSzObj.colors.some((c) => c.color === selectedSlot.color)
                                  ? (inStockCol || nextSzObj.colors[0])?.color
                                  : selectedSlot.color;
                              setVariantSelections((prev) => ({
                                ...prev,
                                [slotKey]: {
                                  ...prev[slotKey],
                                  size: nextSize,
                                  color: validColor,
                                },
                              }));
                            }}
                            className="bg-[#14171E] border border-white/[0.08] rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-300"
                          >
                            <option value="">{tr('Taille par défaut', 'المقاس الافتراضي')}</option>
                            {sizesList.map((sz) => (
                              <option key={sz} value={sz}>
                                {sz}
                              </option>
                            ))}
                          </select>
                        )}

                        {uniqueColors.length > 0 && (
                          <select
                            value={selectedSlot.color || ''}
                            onChange={(e) =>
                              setVariantSelections((prev) => ({
                                ...prev,
                                [slotKey]: {
                                  ...prev[slotKey],
                                  color: e.target.value || undefined,
                                },
                              }))
                            }
                            className="bg-[#14171E] border border-white/[0.08] rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-300"
                          >
                            <option value="">{tr('Couleur par défaut', 'اللون الافتراضي')}</option>
                            {uniqueColors.map((cl) => (
                              <option key={cl} value={cl}>
                                {cl}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Element Price in Pack */}
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-400 block line-through">
                        {tr('Normal:', 'الأصلي:')} {formatCurrency(it.originalPrice, currency)}
                      </span>
                      <span className="text-xs font-black text-sky-400">
                        {tr('Dans le pack :', 'في الحزمة:')} {formatCurrency(it.packPrice, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pricing Highlight Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white flex items-center justify-between shadow-[0_0_24px_-4px_rgba(56,189,248,0.55)]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-100 block">
                {tr('Total à encaisser', 'المبلغ الإجمالي للدفع')}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black tabular-nums">{formatCurrency(pack.totalPackPrice, currency)}</span>
                {pack.totalOriginalPrice > pack.totalPackPrice && (
                  <span className="text-xs text-sky-200 line-through">
                    {formatCurrency(pack.totalOriginalPrice, currency)}
                  </span>
                )}
              </div>
            </div>
            {pack.discountAmount > 0 && (
              <div className="text-right">
                <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black">
                  {tr('Remise', 'تخفيض')} -{pack.discountAmount} {CURRENCY_CONFIG[currency]?.symbol || 'DH'}
                </span>
              </div>
            )}
          </div>

          {/* Buyer & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                {tr('Nom de l’acheteur / Adhérent', 'اسم المشتري / المنخرط')}
              </label>
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder={tr('ex: Youssef K., Nouvel Adhérent...', 'مثال: يوسف، منخرط جديد...')}
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-400 focus:bg-[#141923]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                {tr('Mode de paiement', 'طريقة الدفع')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'cash' as const, label: tr('Espèces', 'نقداً'), icon: Banknote },
                  { id: 'card' as const, label: tr('Carte', 'بطاقة'), icon: CreditCard },
                  { id: 'transfer' as const, label: tr('Virement', 'تحويل'), icon: Landmark },
                  { id: 'autre' as const, label: tr('Autre', 'أخرى'), icon: Coins },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-400/50 shadow-xs'
                          : 'bg-[#0F1218] border-white/[0.08] text-slate-400 hover:bg-white/[0.08]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                {tr('Notes sur la vente (optionnel)', 'ملاحظات حول البيع (اختياري)')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={tr('ex: Inscription saison 2026, payé en 2 fois...', 'مثال: تسجيل الموسم الرياضي...')}
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs font-medium text-white focus:outline-none focus:border-sky-400 focus:bg-[#141923]"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl border border-white/[0.12] text-slate-300 hover:bg-white/[0.08] font-bold text-xs cursor-pointer"
            >
              {tr('Annuler', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={loading || packStock <= 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl btn-blue-gradient font-black text-xs shadow-md shadow-sky-500/30 cursor-pointer transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span>{tr('Validation...', 'جارٍ التأكيد...')}</span>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>
                    {tr('Confirmer la Vente du Pack', 'تأكيد بيع الحزمة')} ({formatCurrency(pack.totalPackPrice, currency)})
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
