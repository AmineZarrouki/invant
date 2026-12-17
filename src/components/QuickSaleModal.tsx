'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Check,
  ShoppingBag,
  Banknote,
  CreditCard,
  Landmark,
  AlertCircle,
  TrendingUp,
  AlertTriangle,
  Layers,
  Sparkles,
  ShoppingCart,
} from 'lucide-react';
import { Equipment, getFirstInStockVariant } from '@/types/inventory';
import { CurrencyCode, CURRENCY_CONFIG, formatCurrency } from '@/lib/currency';
import { getColorSwatch } from '@/lib/categoryColors';
import { useLanguage } from '@/lib/i18n';

interface QuickSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  onConfirmSale: (saleData: {
    equipmentId: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPrice: number;
    buyerName: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
  }) => Promise<void>;
  onDirectAdjustStock?: (
    equipmentId: string,
    delta: number,
    variant?: { size?: string; color?: string }
  ) => Promise<void>;
  onAddToCart?: (
    equipment: Equipment,
    variant?: { size?: string; color?: string; quantity?: number; unitPrice?: number; maxStock?: number }
  ) => void;
  currency: CurrencyCode;
}

export default function QuickSaleModal({
  isOpen,
  onClose,
  equipment,
  onConfirmSale,
  onDirectAdjustStock,
  onAddToCart,
  currency,
}: QuickSaleModalProps) {
  const { tr } = useLanguage();
  const [selectedSizeIndex, setSelectedSizeIndex] = useState<number>(0);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [soldPrice, setSoldPrice] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'autre'>('cash');
  const [notes, setNotes] = useState<string>('');
  const [isAdjustingWithoutSale, setIsAdjustingWithoutSale] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize selection when equipment opens (default to first in-stock variant)
  useEffect(() => {
    if (equipment) {
      const firstAvail = getFirstInStockVariant(equipment);
      setSelectedSizeIndex(firstAvail.sizeIdx);
      setSelectedColor(firstAvail.color);
      setQuantity(1);
      setSoldPrice(equipment.sellingPrice || 0);
      setBuyerName('');
      setPaymentMethod('cash');
      setNotes('');
      setIsAdjustingWithoutSale(false);
      setError(null);
    }
  }, [equipment, isOpen]);

  const handleSizeChange = (index: number) => {
    setSelectedSizeIndex(index);
    const sizeVariant = equipment?.sizes?.[index];
    if (sizeVariant && sizeVariant.colors.length > 0) {
      const firstInStock = sizeVariant.colors.find((c) => (Number(c.quantity) || 0) > 0);
      const chosen = firstInStock || sizeVariant.colors[0];
      setSelectedColor(chosen.color);
      const maxAvail = Math.max(1, Number(chosen.quantity) || 1);
      setQuantity((q) => Math.max(1, Math.min(q, maxAvail)));
    } else {
      setSelectedColor('');
      setQuantity(1);
    }
  };

  const currentSizeVariant = equipment?.sizes?.[selectedSizeIndex];
  const hasMultipleSizes = Boolean(
    equipment?.sizes &&
      equipment.sizes.length > 1 &&
      equipment.sizes.some((s) => s.size && s.size !== 'Unique')
  );

  const currentVariantStock = useMemo(() => {
    if (!currentSizeVariant) return 0;
    const colorEntry = currentSizeVariant.colors.find((c) => c.color === selectedColor);
    return colorEntry ? Number(colorEntry.quantity) || 0 : 0;
  }, [currentSizeVariant, selectedColor]);

  if (!isOpen || !equipment) return null;

  const costPerUnit = Number(equipment.costPrice) || 0;
  const unitProfit = soldPrice - costPerUnit;
  const totalProfit = unitProfit * quantity;
  const totalRevenue = soldPrice * quantity;
  const marginPercent = soldPrice > 0 ? Math.round((unitProfit / soldPrice) * 100) : 0;
  const currSymbol = CURRENCY_CONFIG[currency]?.symbol || 'DH';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentVariantStock < quantity) {
      setError(
        tr(
          `Stock insuffisant pour cette variante (${currentVariantStock} disponible(s))`,
          `المخزون غير كافٍ لهذا الخيار (${currentVariantStock} متوفر فقط)`
        )
      );
      return;
    }
    if (!isAdjustingWithoutSale && soldPrice <= 0) {
      setError(tr('Veuillez saisir le montant encaissé.', 'يرجى إدخال المبلغ المدفوع.'));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const chosenSize = currentSizeVariant?.size;
      if (isAdjustingWithoutSale && onDirectAdjustStock) {
        await onDirectAdjustStock(equipment.id, -quantity, {
          size: chosenSize,
          color: selectedColor,
        });
      } else {
        await onConfirmSale({
          equipmentId: equipment.id,
          size: chosenSize,
          color: selectedColor,
          quantity,
          unitPrice: Number(soldPrice),
          buyerName: buyerName.trim() || 'Client adhérent',
          paymentMethod,
          notes: notes.trim() || undefined,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erreur lors de la validation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#14171E] border-2 border-sky-400/25 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden text-white animate-scaleUp flex flex-col max-h-[90vh] sm:max-h-[85vh]">
        {/* Header - Sticky at top with Item Model prominently displayed */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-white/[0.08] bg-[#10131A] shrink-0 gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold shrink-0 mt-0.5 shadow-md shadow-sky-500/30">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                <span className="text-[10px] font-bold text-slate-300 bg-[#14171E] px-2 py-0.5 rounded-md border border-white/[0.08] shadow-xs">
                  {equipment.brand || 'Matériel'}
                </span>
                {/* USER REQUEST: Model clearly visible at the top */}
                {equipment.model && (
                  <span className="text-[11px] font-black text-amber-200 bg-amber-500/12 px-2 py-0.5 rounded-md border border-amber-400/35 shadow-xs">
                    Modèle : {equipment.model}
                  </span>
                )}
                {equipment.barcode && (
                  <span className="text-[10px] font-mono text-slate-400">
                    #{equipment.barcode}
                  </span>
                )}
                <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-sky-500/12 text-sky-300 border border-sky-400/25">
                  Total stock: {equipment.stock ?? 0} pcs
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                {equipment.name}
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                {isAdjustingWithoutSale
                  ? tr('Correction de stock (Perte/Casse)', 'تصحيح المخزون (تلف / ضياع)')
                  : tr('Vente directe ou ajout au Panier', 'بيع مباشر أو إضافة إلى السلة')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/[0.14] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Content - Scrollable if tall on mobile */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-400/25 text-rose-300 text-xs flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* VARIANT SELECTION (TAILLE & COULEUR) */}
          <div className="p-4 rounded-2xl bg-[#0F1218] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] space-y-3.5">
            {/* Size selection */}
            {hasMultipleSizes && (
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                  {tr('1. Choisir la Taille :', '1. اختر المقاس:')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {equipment.sizes?.map((sz, idx) => {
                    const isSelected = selectedSizeIndex === idx;
                    const sizeTotal = (sz.colors || []).reduce(
                      (s, c) => s + (Number(c.quantity) || 0),
                      0
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSizeChange(idx)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border ${
                          isSelected
                            ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-400/60 shadow-sm'
                            : 'bg-[#14171E] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                        }`}
                      >
                        {sz.size || 'Unique'} ({sizeTotal} pcs)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Color selection */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                {hasMultipleSizes
                  ? tr('2. Choisir la Couleur :', '2. اختر اللون:')
                  : tr('Choisir la Couleur :', 'اختر اللون:')}
              </label>
              <div className="flex flex-wrap gap-2">
                {currentSizeVariant?.colors.map((c) => {
                  const isSelected = selectedColor === c.color;
                  return (
                    <button
                      key={c.color}
                      type="button"
                      onClick={() => {
                        setSelectedColor(c.color);
                        const maxAvail = Math.max(1, Number(c.quantity) || 1);
                        setQuantity((q) => Math.max(1, Math.min(q, maxAvail)));
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border ${
                        isSelected
                          ? 'bg-sky-500/12 text-sky-400 border-sky-400/40 shadow-sm'
                          : 'bg-[#14171E] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/[0.12] shrink-0"
                        style={{ background: getColorSwatch(c.color) }}
                      />
                      <span>{c.color || 'Sans couleur'}</span>
                      <span className="px-1.5 py-0.2 rounded-md bg-white/[0.10] text-xs font-black text-slate-200">
                        {c.quantity} pcs
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stock status for chosen variant */}
            <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs">
              <span className="text-slate-400">
                {tr('Stock pour', 'المخزون لـ')} {currentSizeVariant?.size ? `${currentSizeVariant.size} - ` : ''}
                <strong className="text-white font-bold">{selectedColor}</strong> :
              </span>
              <span
                className={`font-black text-sm ${
                  currentVariantStock > 0 ? 'text-sky-400' : 'text-rose-400'
                }`}
              >
                {currentVariantStock > 0
                  ? tr(`🔵 ${currentVariantStock} disponible(s)`, `🔵 متوفر (${currentVariantStock})`)
                  : tr('🔴 Rupture (0 pc)', '🔴 نفد المخزون (0)')}
              </span>
            </div>
          </div>

          {!isAdjustingWithoutSale ? (
            <>
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0F1218] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
                <div>
                  <span className="text-xs font-black uppercase text-slate-300 block">
                    {tr('Quantité vendue', 'الكمية المباعة')}
                  </span>
                  <span className="text-xs text-slate-400">
                    {tr('Combien de pièces prend le client ?', 'كم قطعة سيشتري الزبون؟')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="w-10 h-10 rounded-xl bg-[#14171E] hover:bg-white/[0.08] text-slate-200 font-black text-base flex items-center justify-center border border-white/[0.12] disabled:opacity-30 transition-colors shadow-sm"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max={currentVariantStock}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.min(currentVariantStock, Math.max(1, parseInt(e.target.value) || 1))
                      )
                    }
                    className="w-14 bg-[#14171E] border-2 border-sky-400/40 rounded-xl text-center font-black text-sky-200 text-base py-1.5 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(currentVariantStock, q + 1))}
                    disabled={quantity >= currentVariantStock}
                    className="w-10 h-10 rounded-xl bg-[#14171E] hover:bg-white/[0.08] text-slate-200 font-black text-base flex items-center justify-center border border-white/[0.12] disabled:opacity-30 transition-colors shadow-sm"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Price & Profit */}
              <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-400/25 shadow-md shadow-blue-500/10 ring-1 ring-sky-400/25 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black uppercase text-sky-300">
                    {tr(`Prix de vente unitaire (${currSymbol})`, `سعر البيع للوحدة (${currSymbol})`)}
                  </label>
                  <span className="text-xs text-slate-400">
                    {tr('Modifiable en cas de remise', 'قابل للتعديل عند التخفيض')}
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    value={soldPrice}
                    onChange={(e) => setSoldPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#14171E] border-2 border-sky-400/40 rounded-2xl px-4 py-3 text-xl text-sky-200 font-black focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#14171E] border border-sky-400/20 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-sky-400" />
                    <span className="text-slate-300 font-bold">{tr('Votre bénéfice net :', 'ربحك الصافي:')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sky-400 text-sm">
                      +{totalProfit.toFixed(1)} {currSymbol}
                    </span>
                    {soldPrice > 0 && (
                      <span className="px-2 py-0.5 rounded bg-sky-500/12 text-sky-300 text-xs font-black border border-sky-400/25">
                        {marginPercent}% {tr('marge', 'هامش')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                  {tr('Moyen de paiement :', 'طريقة الدفع:')}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 'cash', label: tr('Espèces', 'نقداً'), icon: Banknote },
                    { id: 'card', label: tr('Carte', 'بطاقة'), icon: CreditCard },
                    { id: 'transfer', label: tr('Virement', 'تحويل'), icon: Landmark },
                    { id: 'autre', label: tr('Autre', 'أخرى'), icon: Check },
                  ].map((m) => {
                    const Icon = m.icon;
                    const isSelected = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as any)}
                        className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-xs font-bold transition-all ${
                          isSelected
                            ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 border-sky-400/60 text-white shadow-sm'
                            : 'bg-[#0F1218] border-white/[0.08] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder={tr("Nom de l'adhérent (optionnel)", 'اسم المنخرط / الزبون (اختياري)')}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:bg-[#141923] focus:border-sky-400 font-medium transition-colors"
                />
                <input
                  type="text"
                  placeholder={tr('Remarque (ex: taille essayée au dojo)', 'ملاحظة (اختياري)')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:bg-[#141923] focus:border-sky-400 font-medium transition-colors"
                />
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-400/25 text-xs text-amber-200">
              <span className="font-bold">{tr('Mode Correction :', 'وضع التصحيح:')}</span>{' '}
              {tr(
                `Le stock sera réduit de ${quantity} pièce(s) sans générer de vente commerciale (perte ou casse).`,
                `سيتم إنقاص المخزون بـ ${quantity} قطعة دون تسجيل عملية بيع (تلف أو ضياع).`
              )}
            </div>
          )}

          <div className="pt-1 flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setIsAdjustingWithoutSale(!isAdjustingWithoutSale)}
              className="text-slate-400 hover:text-white underline transition-colors cursor-pointer"
            >
              {isAdjustingWithoutSale
                ? tr('← Revenir à la vente normale', '→ العودة إلى البيع العادي')
                : tr('Ajuster sans vente (casse / perte)', 'خصم بدون بيع (تلف / ضياع)')}
            </button>
          </div>

          <div className="pt-2 space-y-2">
            {!isAdjustingWithoutSale && onAddToCart && (
              <button
                type="button"
                disabled={loading || currentVariantStock < quantity || !equipment}
                onClick={() => {
                  if (!equipment) return;
                  onAddToCart(equipment, {
                    size: currentSizeVariant?.size,
                    color: selectedColor,
                    quantity,
                    unitPrice: soldPrice,
                    maxStock: currentVariantStock,
                  });
                  onClose();
                }}
                className="w-full py-3 px-4 rounded-2xl bg-indigo-500/12 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-400/25 hover:border-indigo-600 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>
                  {tr('Ajouter au Panier & continuer', 'إضافة إلى السلة والمتابعة')} ({formatCurrency(totalRevenue, currency)})
                </span>
              </button>
            )}

            <button
              type="submit"
              disabled={loading || currentVariantStock < quantity}
              className="w-full py-3.5 rounded-2xl btn-blue-gradient font-black text-sm sm:text-base shadow-md shadow-sky-500/30 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-5 h-5 stroke-[3]" />
              <span>
                {loading
                  ? tr('Enregistrement...', 'جارٍ الحفظ...')
                  : isAdjustingWithoutSale
                  ? tr(`Confirmer la déduction (-${quantity} pcs)`, `تأكيد الخصم (-${quantity} قطعة)`)
                  : `${tr('Vendre Directement', 'بيع مباشر')} (${formatCurrency(totalRevenue, currency)})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
