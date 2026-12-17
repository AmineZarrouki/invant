'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Package,
  Plus,
  Trash2,
  Tag,
  Sparkles,
  Percent,
  Coins,
  Check,
  AlertCircle,
  Search,
  Layers,
  ArrowRight,
  Info,
} from 'lucide-react';
import { Equipment, EquipmentPack, PackItem, getFirstInStockVariant } from '@/types/inventory';
import { CurrencyCode, formatCurrency, CURRENCY_CONFIG } from '@/lib/currency';
import { CATEGORY_CONFIG, getColorSwatch } from '@/lib/categoryColors';
import { useLanguage } from '@/lib/i18n';

interface PackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (packData: Partial<EquipmentPack>) => Promise<void>;
  initialData?: EquipmentPack | null;
  preSelectedEquipment?: Equipment[]; // If opened from inventory multi-select!
  allEquipment: Equipment[];
  currency: CurrencyCode;
}

export default function PackModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  preSelectedEquipment = [],
  allEquipment,
  currency,
}: PackModalProps) {
  const { isAr, tr } = useLanguage();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [barcode, setBarcode] = useState('');
  const [items, setItems] = useState<PackItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Initialize or reset modal
  useEffect(() => {
    if (!isOpen) return;

    if (initialData) {
      setName(initialData.name);
      setDescription(initialData.description || '');
      setBarcode(initialData.barcode || '');
      setItems(
        initialData.items.map((it) => ({
          ...it,
          quantity: Number(it.quantity) || 1,
          originalPrice: Number(it.originalPrice) || 0,
          packPrice: Number(it.packPrice) !== undefined ? Number(it.packPrice) : Number(it.originalPrice) || 0,
          costPrice: Number(it.costPrice) || 0,
        }))
      );
    } else if (preSelectedEquipment.length > 0) {
      // Prepopulate with selected equipment from inventory
      setName(`Pack ${preSelectedEquipment.map((e) => e.name).slice(0, 2).join(' + ')}${preSelectedEquipment.length > 2 ? ' ...' : ''}`);
      setDescription(`Pack composé de ${preSelectedEquipment.length} articles.`);
      setBarcode('');
      setItems(
        preSelectedEquipment.map((eq) => {
          const firstAvail = getFirstInStockVariant(eq);
          return {
            equipmentId: eq.id,
            equipmentName: eq.name,
            category: eq.category,
            brand: eq.brand || '',
            model: eq.model || '',
            size: firstAvail.size,
            color: firstAvail.color || undefined,
            quantity: 1,
            originalPrice: Number(eq.sellingPrice) || 0,
            packPrice: Number(eq.sellingPrice) || 0,
            costPrice: Number(eq.costPrice) || 0,
          };
        })
      );
    } else {
      setName('');
      setDescription('');
      setBarcode('');
      setItems([]);
    }
    setError(null);
    setSearchTerm('');
  }, [isOpen, initialData, preSelectedEquipment]);

  // Available equipment search for adding into the pack
  const availableToAdd = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return allEquipment
      .filter((eq) => {
        if (!q) return true;
        return (
          eq.name.toLowerCase().includes(q) ||
          (eq.brand || '').toLowerCase().includes(q) ||
          (eq.model || '').toLowerCase().includes(q) ||
          (eq.category || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [allEquipment, searchTerm]);

  // Add an item to pack (default to first in-stock variant)
  const handleAddItem = (eq: Equipment) => {
    const firstAvail = getFirstInStockVariant(eq);

    const newItem: PackItem = {
      equipmentId: eq.id,
      equipmentName: eq.name,
      category: eq.category,
      brand: eq.brand || '',
      model: eq.model || '',
      size: firstAvail.size,
      color: firstAvail.color || undefined,
      quantity: 1,
      originalPrice: Number(eq.sellingPrice) || 0,
      packPrice: Number(eq.sellingPrice) || 0, // Defaults to original price
      costPrice: Number(eq.costPrice) || 0,
    };

    setItems((prev) => [...prev, newItem]);
    setSearchTerm('');
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateItem = (index: number, updates: Partial<PackItem>) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        return { ...it, ...updates };
      })
    );
  };

  // Helper: Apply percentage discount to all element prices in pack
  const applyGlobalDiscount = (percentage: number) => {
    setItems((prev) =>
      prev.map((it) => {
        const discounted = Math.max(0, Math.round(it.originalPrice * (1 - percentage / 100)));
        return { ...it, packPrice: discounted };
      })
    );
  };

  // Live computed pricing totals
  const totalOriginalPrice = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.originalPrice) || 0) * (Number(it.quantity) || 1), 0);
  }, [items]);

  const totalPackPrice = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.packPrice) || 0) * (Number(it.quantity) || 1), 0);
  }, [items]);

  const totalCostPrice = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.costPrice) || 0) * (Number(it.quantity) || 1), 0);
  }, [items]);

  const totalDiscount = Math.max(0, totalOriginalPrice - totalPackPrice);
  const discountPercent = totalOriginalPrice > 0 ? Math.round((totalDiscount / totalOriginalPrice) * 100) : 0;
  const estimatedProfit = totalPackPrice - totalCostPrice;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(tr('Veuillez indiquer un nom pour ce pack.', 'يرجى إدخال اسم لهذه الحزمة.'));
      return;
    }
    if (items.length === 0) {
      setError(tr('Veuillez ajouter au moins un équipement dans le pack.', 'يرجى إضافة معدة واحدة على الأقل داخل الحزمة.'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onSave({
        name: name.trim(),
        description: description.trim() || undefined,
        barcode: barcode.trim() || undefined,
        items,
        totalOriginalPrice,
        totalPackPrice,
        discountAmount: totalDiscount,
        discountPercentage: discountPercent,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erreur lors de l’enregistrement du pack.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#14171E] border border-white/[0.08] rounded-3xl w-full max-w-4xl shadow-2xl shadow-slate-900/20 overflow-hidden text-white animate-scaleUp ring-1 ring-slate-900/10 flex flex-col max-h-[92vh] sm:max-h-[88vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#10131A] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xl shadow-md shadow-sky-500/30">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight flex items-center gap-2">
                <span>
                  {initialData
                    ? tr('Modifier le Pack', 'تعديل الحزمة')
                    : tr('Créer un Pack d’Équipements', 'إنشاء حزمة معدات')}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25 font-bold">
                  {items.length} {tr('article(s) inclus', 'منتج مضاف')}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                {tr(
                  'Regroupez plusieurs équipements et ajustez librement le prix de chaque élément du pack.',
                  'جمّع عدة معدات وعدّل سعر كل عنصر داخل الحزمة بحرية.'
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

        {/* Modal Body Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/12 border border-rose-400/25 text-rose-400 text-xs flex items-center gap-3 font-semibold">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Informations Générales du Pack */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                {tr('Nom du Pack *', 'اسم الحزمة *')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr('ex: Pack Boxe Débutant (Gants + Bandes + Protège-dents)', 'مثال: حزمة المبتدئين (قفازات + أربطة + واقي أسنان)')}
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center justify-between">
                <span>{tr('Réf / Code-barres', 'المرجع / الباركود')}</span>
                <span className="text-[10px] text-slate-400 font-normal">{tr('Optionnel', 'اختياري')}</span>
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="ex: PACK-BOXE-01"
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923] transition-colors"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center justify-between">
                <span>{tr('Description / Avantages du Pack', 'وصف ومزايا الحزمة')}</span>
                <span className="text-[10px] text-slate-400 font-normal">{tr('Optionnel', 'اختياري')}</span>
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr('ex: Idéal pour les nouveaux adhérents de kickboxing.', 'مثال: مثالية للمنخرطين الجدد بسعر مخفّض.')}
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs font-medium text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923] transition-colors"
              />
            </div>
          </div>

          {/* Section 2: Ajouter des Articles depuis le Stock */}
          <div className="p-4 rounded-2xl bg-[#0F1218] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-sky-400 stroke-[3]" />
                {tr('Ajouter des articles du stock dans ce pack', 'إضافة منتجات من المخزون إلى هذه الحزمة')}
              </span>
              <span className="text-[11px] text-slate-400">
                {allEquipment.length} {tr('articles disponibles en inventaire', 'منتج متوفر في المخزون')}
              </span>
            </div>

            <div className="relative">
              <Search className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-3.5' : 'left-3.5'}`} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tr('Chercher un équipement à ajouter (nom, gants, bandes, tibias, marque)...', 'ابحث عن معدة لإضافتها (الاسم، القفازات، العلامة...)')}
                className={`w-full bg-[#14171E] border border-white/[0.12] rounded-xl py-2 text-xs font-medium text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-blue-500/20 shadow-xs ${isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'}`}
              />
            </div>

            {/* Quick Suggestions Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1 max-h-36 overflow-y-auto">
              {availableToAdd.map((eq) => {
                const isAlreadyIn = items.some((it) => it.equipmentId === eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => handleAddItem(eq)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isAlreadyIn
                        ? 'bg-sky-500/12 border-sky-400/25 text-sky-300 hover:bg-sky-500/20'
                        : 'bg-[#14171E] border-white/[0.08] text-slate-300 hover:border-blue-500 hover:text-sky-300 hover:shadow-xs'
                    }`}
                  >
                    <span>{CATEGORY_CONFIG[eq.category]?.icon || '🥊'}</span>
                    <span className="truncate max-w-[140px] sm:max-w-[200px]">{eq.name}</span>
                    <span className="text-[11px] text-slate-400 font-semibold">
                      ({formatCurrency(eq.sellingPrice, currency)})
                    </span>
                    <Plus className="w-3 h-3 text-sky-400 stroke-[3] ml-0.5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Éléments du Pack & Modification du Prix de Chaque Élément */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-white">
                  {tr(`Éléments du Pack (${items.length}) & Prix de chaque article`, `عناصر الحزمة (${items.length}) وسعر كل منتج`)}
                </label>
                <p className="text-[11px] text-slate-400">
                  {tr('Vous pouvez modifier le prix de vente de chaque élément au sein de ce pack.', 'يمكنك تعديل سعر بيع كل عنصر داخل هذه الحزمة.')}
                </p>
              </div>

              {/* Quick discount helpers */}
              {items.length > 0 && (
                <div className="flex items-center gap-1 bg-[#181C25] p-1 rounded-xl border border-white/[0.08] text-xs">
                  <span className="text-[10px] font-bold text-slate-400 px-1.5 flex items-center gap-1">
                    <Percent className="w-3 h-3" /> {tr('Remise rapide :', 'تخفيض سريع:')}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyGlobalDiscount(10)}
                    className="px-2 py-0.5 rounded-lg bg-[#14171E] hover:bg-sky-500/15 hover:text-sky-300 text-slate-300 text-[11px] font-bold border border-white/[0.08] shadow-2xs"
                  >
                    -10%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyGlobalDiscount(15)}
                    className="px-2 py-0.5 rounded-lg bg-[#14171E] hover:bg-sky-500/15 hover:text-sky-300 text-slate-300 text-[11px] font-bold border border-white/[0.08] shadow-2xs"
                  >
                    -15%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyGlobalDiscount(20)}
                    className="px-2 py-0.5 rounded-lg bg-[#14171E] hover:bg-sky-500/15 hover:text-sky-300 text-slate-300 text-[11px] font-bold border border-white/[0.08] shadow-2xs"
                  >
                    -20%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyGlobalDiscount(0)}
                    className="px-2 py-0.5 rounded-lg bg-[#14171E] hover:bg-white/[0.14] text-slate-400 text-[11px] font-bold border border-white/[0.08] shadow-2xs"
                    title={tr('Rétablir les prix normaux', 'استعادة الأسعار الأصلية')}
                  >
                    {tr('Reset', 'إعادة')}
                  </button>
                </div>
              )}
            </div>

            {items.length === 0 ? (
              <div className="p-8 text-center rounded-2xl border-2 border-dashed border-white/[0.08] text-slate-400 space-y-2">
                <Package className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-400">
                  {tr('Aucun équipement dans le pack pour le moment', 'لا توجد معدات في الحزمة حالياً')}
                </p>
                <p className="text-[11px] text-slate-400">
                  {tr('Utilisez la recherche ci-dessus pour ajouter les équipements qui composent ce pack.', 'استخدم البحث أعلاه لإضافة المعدات المكوّنة لهذه الحزمة.')}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {items.map((it, idx) => {
                  const eq = allEquipment.find((e) => e.id === it.equipmentId);
                  const sizesList = (eq?.sizes?.map((s) => s.size).filter(Boolean) as string[]) || [];
                  const matchedSizeObj = it.size
                    ? eq?.sizes?.find((s) => (s.size || '').toLowerCase() === it.size?.toLowerCase())
                    : undefined;
                  const colorsList = matchedSizeObj
                    ? matchedSizeObj.colors.map((c) => c.color)
                    : eq?.sizes?.flatMap((s) => s.colors.map((c) => c.color)) || [];
                  const uniqueColors = Array.from(new Set(colorsList.filter(Boolean)));

                  const itemDiff = it.packPrice - it.originalPrice;
                  const itemDiscountPercent =
                    it.originalPrice > 0 ? Math.round(((it.originalPrice - it.packPrice) / it.originalPrice) * 100) : 0;

                  return (
                    <div
                      key={`${it.equipmentId}-${idx}`}
                      className="p-3.5 rounded-2xl bg-[#14171E] border border-white/[0.08] hover:border-sky-400/40 transition-all shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                    >
                      {/* Left info: Icon, Name, Category */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{CATEGORY_CONFIG[it.category]?.icon || '📦'}</span>
                          <span className="text-xs font-black text-white truncate">
                            {it.equipmentName}
                          </span>
                          {it.brand && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#181C25] text-slate-400 font-bold shrink-0">
                              {it.brand}
                            </span>
                          )}
                        </div>

                        {/* Variant selectors (size / color) */}
                        <div className="flex items-center gap-2 mt-2 text-xs">
                          {sizesList.length > 0 ? (
                            <select
                              value={it.size || ''}
                              onChange={(e) => {
                                const nextSize = e.target.value || undefined;
                                const nextSzObj = nextSize
                                  ? eq?.sizes?.find((s) => (s.size || '').toLowerCase() === nextSize.toLowerCase())
                                  : undefined;
                                const validColor =
                                  nextSzObj && it.color && !nextSzObj.colors.some((c) => c.color === it.color)
                                    ? nextSzObj.colors[0]?.color || undefined
                                    : it.color;
                                handleUpdateItem(idx, { size: nextSize, color: validColor });
                              }}
                              className="bg-[#0F1218] border border-white/[0.08] rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer focus:outline-none focus:border-sky-400"
                            >
                              <option value="">{tr('Taille : au choix / libre', 'المقاس: حسب الاختيار')}</option>
                              {sizesList.map((sz) => (
                                <option key={sz} value={sz}>
                                  {tr('Taille :', 'المقاس:')} {sz}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[11px] text-slate-400">{tr('Taille unique', 'مقاس موحّد')}</span>
                          )}

                          {uniqueColors.length > 0 && (
                            <select
                              value={it.color || ''}
                              onChange={(e) => handleUpdateItem(idx, { color: e.target.value || undefined })}
                              className="bg-[#0F1218] border border-white/[0.08] rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer focus:outline-none focus:border-sky-400"
                            >
                              <option value="">{tr('Couleur : au choix / libre', 'اللون: حسب الاختيار')}</option>
                              {uniqueColors.map((cl) => (
                                <option key={cl} value={cl}>
                                  {cl}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {/* Right: Quantity, Original Price, and CUSTOM PACK PRICE */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1 bg-[#0F1218] border border-white/[0.08] rounded-xl p-1">
                          <span className="text-[10px] font-bold text-slate-400 px-1">{tr('Qté:', 'الكمية:')}</span>
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) => handleUpdateItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-10 text-center bg-[#14171E] border border-white/[0.08] rounded-lg py-1 text-xs font-black text-white focus:outline-none focus:border-sky-400"
                          />
                        </div>

                        <div className="text-right hidden sm:block">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase">{tr('Prix normal', 'السعر الأصلي')}</span>
                          <span className="text-xs font-semibold text-slate-400 line-through">
                            {formatCurrency(it.originalPrice, currency)}
                          </span>
                        </div>

                        <div className="flex flex-col items-end">
                          <span className="text-[10px] font-black text-sky-400 block uppercase tracking-wider">
                            {tr('Prix dans le pack *', 'السعر داخل الحزمة *')}
                          </span>
                          <div className="flex items-center gap-1 mt-0.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.packPrice}
                              onChange={(e) =>
                                handleUpdateItem(idx, { packPrice: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-20 sm:w-24 bg-sky-500/10 border-2 border-sky-400/35 focus:border-sky-400 focus:bg-[#141923] rounded-xl px-2 py-1 text-right text-xs sm:text-sm font-black text-sky-200 focus:outline-none transition-colors shadow-2xs"
                            />
                            <span className="text-xs font-bold text-slate-400">
                              {CURRENCY_CONFIG[currency]?.symbol || 'DH'}
                            </span>
                          </div>

                          {itemDiscountPercent > 0 ? (
                            <span className="text-[10px] font-bold text-sky-400 mt-0.5">
                              -{it.originalPrice - it.packPrice} {CURRENCY_CONFIG[currency]?.symbol || 'DH'} (-{itemDiscountPercent}%)
                            </span>
                          ) : itemDiff > 0 ? (
                            <span className="text-[10px] font-bold text-amber-400 mt-0.5">
                              +{itemDiff} {CURRENCY_CONFIG[currency]?.symbol || 'DH'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 mt-0.5 font-medium">{tr('Prix inchangé', 'نفس السعر')}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1.5 text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 rounded-lg transition-colors cursor-pointer"
                          title={tr('Retirer cet article du pack', 'إزالة المنتج من الحزمة')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: Récapitulatif Tarifaire Global du Pack */}
          {items.length > 0 && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-900 to-indigo-900 text-white shadow-lg space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-300" />
                  <span className="text-xs font-black uppercase tracking-wider text-blue-100">
                    {tr('Bilan Tarifaire du Pack', 'ملخص تسعيرة الحزمة')}
                  </span>
                </div>
                {totalDiscount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 text-xs font-black">
                    🎉 {tr('Économie client :', 'توفير للزبون:')} -{totalDiscount} {CURRENCY_CONFIG[currency]?.symbol || 'DH'} (-{discountPercent}%)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-2.5 rounded-xl bg-white/10 backdrop-blur-xs">
                  <span className="text-[10px] text-blue-200 font-bold uppercase block">{tr('Articles inclus', 'العناصر المضمنة')}</span>
                  <span className="text-base font-black text-white">{items.length} {tr('équipement(s)', 'منتج')}</span>
                </div>

                <div className="p-2.5 rounded-xl bg-white/10 backdrop-blur-xs">
                  <span className="text-[10px] text-blue-200 font-bold uppercase block">{tr('Total prix standard', 'مجموع السعر الأصلي')}</span>
                  <span className="text-base font-black text-slate-300 line-through">
                    {formatCurrency(totalOriginalPrice, currency)}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-sky-500/20 border border-sky-400/35">
                  <span className="text-[10px] text-sky-300 font-black uppercase block">{tr('PRIX TOTAL DU PACK', 'السعر الإجمالي للحزمة')}</span>
                  <span className="text-lg font-black text-white">
                    {formatCurrency(totalPackPrice, currency)}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white/10 backdrop-blur-xs">
                  <span className="text-[10px] text-blue-200 font-bold uppercase block">{tr('Marge estimée', 'الربح المتوقع')}</span>
                  <span className="text-base font-black text-cyan-300">
                    +{formatCurrency(Math.max(0, estimatedProfit), currency)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Modal Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl border border-white/[0.12] text-slate-300 hover:bg-white/[0.08] font-bold text-xs cursor-pointer transition-colors"
            >
              {tr('Annuler', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={loading || items.length === 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl btn-blue-gradient font-black text-xs shadow-md shadow-sky-500/30 cursor-pointer transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{tr('Enregistrement...', 'جارٍ الحفظ...')}</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>{initialData ? tr('Mettre à jour le Pack', 'تحديث الحزمة') : tr('Créer le Pack', 'إنشاء الحزمة')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
