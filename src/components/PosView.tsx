'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ShoppingCart,
  Trash2,
  CheckCircle,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  Landmark,
  User,
  FileText,
  Flame,
  X,
  Layers,
  Sparkles,
  HelpCircle,
  Check,
} from 'lucide-react';
import { Equipment, CartItem, getFirstInStockVariant } from '@/types/inventory';
import { formatCurrency, CurrencyCode, CURRENCY_CONFIG } from '@/lib/currency';
import { getColorSwatch, CATEGORY_CONFIG } from '@/lib/categoryColors';
import { useLanguage, getCategoryBadge, getPaymentLabel } from '@/lib/i18n';

interface PosViewProps {
  equipment: Equipment[];
  currency: CurrencyCode;
  cart?: CartItem[];
  onAddToCart?: (
    item: Equipment,
    variant?: {
      size?: string;
      color?: string;
      quantity?: number;
      unitPrice?: number;
      maxStock?: number;
    }
  ) => void;
  onUpdateCartItemQuantity?: (cartLineId: string, delta: number) => void;
  onUpdateCartItemPrice?: (cartLineId: string, newPrice: number) => void;
  onRemoveCartItem?: (cartLineId: string) => void;
  onClearCart?: () => void;
  onCheckoutCart?: (checkoutData: {
    buyerName: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
  }) => Promise<void>;
  onRecordSale: (saleData: {
    equipmentId: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPrice: number;
    buyerName: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'autre';
    notes?: string;
  }) => Promise<void>;
}

export default function PosView({
  equipment,
  currency,
  cart: externalCart,
  onAddToCart,
  onUpdateCartItemQuantity,
  onUpdateCartItemPrice,
  onRemoveCartItem,
  onClearCart,
  onCheckoutCart,
  onRecordSale,
}: PosViewProps) {
  const { lang, isAr, tr } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [localCart, setLocalCart] = useState<CartItem[]>([]);
  const cart = externalCart ?? localCart;

  const [buyerName, setBuyerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'autre'>('cash');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastSaleReceipt, setLastSaleReceipt] = useState<{
    items: CartItem[];
    total: number;
    buyer: string;
    date: string;
  } | null>(null);

  // Restore draft checkout info from localStorage on mount
  useEffect(() => {
    try {
      const savedBuyer = localStorage.getItem('kickboxing_cart_buyer');
      const savedPayment = localStorage.getItem('kickboxing_cart_payment') as any;
      const savedNotes = localStorage.getItem('kickboxing_cart_notes');
      if (savedBuyer) setBuyerName(savedBuyer);
      if (savedPayment && ['cash', 'card', 'transfer', 'autre'].includes(savedPayment)) {
        setPaymentMethod(savedPayment);
      }
      if (savedNotes) setNotes(savedNotes);
    } catch {}
  }, []);

  const handleBuyerNameChange = (name: string) => {
    setBuyerName(name);
    try {
      localStorage.setItem('kickboxing_cart_buyer', name);
    } catch {}
  };

  const handlePaymentMethodChange = (pm: 'cash' | 'card' | 'transfer' | 'autre') => {
    setPaymentMethod(pm);
    try {
      localStorage.setItem('kickboxing_cart_payment', pm);
    } catch {}
  };

  const handleNotesChange = (n: string) => {
    setNotes(n);
    try {
      localStorage.setItem('kickboxing_cart_notes', n);
    } catch {}
  };

  // Variant selector popup state
  const [pickingItem, setPickingItem] = useState<Equipment | null>(null);
  const [pickerSizeIndex, setPickerSizeIndex] = useState<number>(0);
  const [pickerColor, setPickerColor] = useState<string>('');

  // Filter available items
  const availableItems = useMemo(() => {
    return equipment.filter((item) => {
      const stock = item.stock ?? 0;
      if (stock <= 0) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesBrand = (item.brand || '').toLowerCase().includes(q);
        const matchesModel = (item.model || '').toLowerCase().includes(q);
        const matchesVariant = item.sizes?.some(
          (s) =>
            (s.size || '').toLowerCase().includes(q) ||
            s.colors?.some((c) => c.color.toLowerCase().includes(q))
        );
        return matchesName || matchesBrand || matchesModel || matchesVariant;
      }
      return true;
    });
  }, [equipment, searchTerm, categoryFilter]);

  const addVariantToCart = (
    item: Equipment,
    size?: string,
    color?: string,
    variantMaxStock: number = 0
  ) => {
    if (onAddToCart) {
      onAddToCart(item, {
        size,
        color,
        quantity: 1,
        maxStock: variantMaxStock,
      });
      return;
    }

    const lineId = `${item.id}-${size || 'none'}-${color || 'none'}`;
    setLocalCart((prev) => {
      const existing = prev.find((c) => c.cartLineId === lineId);
      if (existing) {
        if (existing.quantity >= variantMaxStock) return prev;
        return prev.map((c) =>
          c.cartLineId === lineId ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          cartLineId: lineId,
          equipment: item,
          size,
          color,
          quantity: 1,
          unitPrice: item.sellingPrice,
          originalPrice: item.sellingPrice,
          costPrice: item.costPrice || 0,
          maxStock: variantMaxStock,
        },
      ];
    });
  };

  const handleProductCardClick = (item: Equipment) => {
    const sizes = item.sizes || [];
    // If only 1 size with 1 color, add directly
    if (sizes.length === 1 && sizes[0].colors.length === 1) {
      const singleSize = sizes[0].size;
      const singleColor = sizes[0].colors[0].color;
      const singleStock = sizes[0].colors[0].quantity;
      if (singleStock > 0) {
        addVariantToCart(item, singleSize, singleColor, singleStock);
      }
      return;
    }

    // Otherwise, open variant picker preselected to the first in-stock variant
    const firstAvail = getFirstInStockVariant(item);
    setPickingItem(item);
    setPickerSizeIndex(firstAvail.sizeIdx);
    setPickerColor(firstAvail.color);
  };

  const pickerSelectedStock = useMemo(() => {
    if (!pickingItem) return 0;
    const sz = pickingItem.sizes?.[pickerSizeIndex];
    const cl = sz?.colors.find((c) => c.color === pickerColor);
    return Number(cl?.quantity) || 0;
  }, [pickingItem, pickerSizeIndex, pickerColor]);

  const handlePickerConfirm = () => {
    if (!pickingItem) return;
    const sizeVariant = pickingItem.sizes?.[pickerSizeIndex];
    const colorEntry = sizeVariant?.colors.find((c) => c.color === pickerColor);
    const stock = Number(colorEntry?.quantity) || 0;
    if (stock <= 0) return;

    addVariantToCart(pickingItem, sizeVariant?.size, pickerColor, stock);
    setPickingItem(null);
  };

  const updateCartQuantity = (cartLineId: string, delta: number) => {
    if (onUpdateCartItemQuantity) {
      onUpdateCartItemQuantity(cartLineId, delta);
      return;
    }
    setLocalCart((prev) => {
      return prev
        .map((c) => {
          if (c.cartLineId === cartLineId) {
            const nextQty = c.quantity + delta;
            if (nextQty <= 0) return null;
            if (nextQty > c.maxStock) return c;
            return { ...c, quantity: nextQty };
          }
          return c;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const updateCartPrice = (cartLineId: string, newPrice: number) => {
    if (onUpdateCartItemPrice) {
      onUpdateCartItemPrice(cartLineId, newPrice);
      return;
    }
    setLocalCart((prev) =>
      prev.map((c) =>
        c.cartLineId === cartLineId ? { ...c, unitPrice: Math.max(0, newPrice) } : c
      )
    );
  };

  const removeFromCart = (cartLineId: string) => {
    if (onRemoveCartItem) {
      onRemoveCartItem(cartLineId);
      return;
    }
    setLocalCart((prev) => prev.filter((c) => c.cartLineId !== cartLineId));
  };

  const clearCart = () => {
    if (onClearCart) {
      onClearCart();
      return;
    }
    setLocalCart([]);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setLoading(true);
    try {
      if (onCheckoutCart) {
        await onCheckoutCart({
          buyerName: buyerName.trim() || tr('Client Dojo', 'عميل النادي'),
          paymentMethod,
          notes: notes.trim() || tr('Vente Caisse', 'بيع عبر الصندوق'),
        });
      } else {
        for (const item of cart) {
          await onRecordSale({
            equipmentId: item.equipment.id,
            size: item.size,
            color: item.color,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            buyerName: buyerName.trim() || tr('Client Dojo', 'عميل النادي'),
            paymentMethod,
            notes: notes.trim() || tr('Vente Caisse', 'بيع عبر الصندوق'),
          });
        }
        setLocalCart([]);
      }

      setLastSaleReceipt({
        items: [...cart],
        total: cartTotal,
        buyer: buyerName.trim() || tr('Client Dojo', 'عميل النادي'),
        date: new Date().toLocaleTimeString(lang === 'ar' ? 'ar-MA' : 'fr-FR', { hour: '2-digit', minute: '2-digit' }),
      });

      setBuyerName('');
      setNotes('');
      try {
        localStorage.removeItem('kickboxing_cart_buyer');
        localStorage.removeItem('kickboxing_cart_notes');
      } catch {}
    } catch (err: any) {
      alert(err.message || tr('Erreur lors du règlement', 'خطأ أثناء إتمام الدفع'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn text-white">
      {/* Friendly Guide Banner */}
      <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md shadow-sky-500/10 ring-1 ring-sky-400/15">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-400/25 flex items-center justify-center font-bold shadow-sm">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2 flex-wrap">
              <span>{tr('Caisse Rapide · Encaisser une vente', 'الصندوق السريع · تحصيل عملية بيع')}</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/12 text-sky-300 border border-sky-400/25 font-bold shadow-sm">
                {tr('Étape par étape', 'خطوة بخطوة')}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {tr(
                '1️⃣ Cliquez sur un article à gauche → 2️⃣ Choisissez la taille/couleur → 3️⃣ Cliquez sur le gros bouton vert à droite pour valider !',
                '1️⃣ اضغط على منتج من الكتالوج ← 2️⃣ اختر المقاس واللون ← 3️⃣ اضغط على الزر الأخضر لتأكيد البيع!'
              )}
            </p>
          </div>
        </div>

        {lastSaleReceipt && (
          <div className="px-3.5 py-2 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-300 text-xs font-bold flex items-center gap-2 shadow-sm">
            <CheckCircle className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              {tr('Dernière vente :', 'آخر عملية بيع:')} {formatCurrency(lastSaleReceipt.total, currency)}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Product Selection Catalog (Left 7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Search & Category Pills */}
          <div className="p-4 rounded-3xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] space-y-3">
            <div className="relative">
              <Search className={`w-5 h-5 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-4' : 'left-4'}`} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tr(
                  '🔍 Rechercher un article à vendre (ex: 12oz, Venum, Rouge)...',
                  '🔍 ابحث عن منتج للبيع (مثال: 12oz، Venum، أحمر)...'
                )}
                className={`w-full bg-[#0F1218] border border-white/[0.08] rounded-2xl py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:bg-[#141923] focus:border-sky-400 font-medium transition-all shadow-inner ${isAr ? 'pr-12 pl-4' : 'pl-12 pr-4'}`}
              />
            </div>

            {/* Quick Categories */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              {[
                { id: 'all', label: tr('Tous', 'الكل'), icon: '🥊' },
                { id: 'gants', label: tr('Gants', 'قفازات'), icon: '🥊' },
                { id: 'protege_tibias', label: tr('Tibias', 'واقي الساق'), icon: '🦵' },
                { id: 'bandes', label: tr('Bandes', 'أربطة'), icon: '🎗️' },
                { id: 'protege_dents', label: tr('Dents', 'واقي الأسنان'), icon: '🦷' },
                { id: 'coquilles', label: tr('Coquilles', 'واقي الحوض'), icon: '🛡️' },
                { id: 'protections', label: tr('Protections', 'واقيات'), icon: '🛡️' },
                { id: 'textile', label: tr('Textile', 'ملابس'), icon: '👕' },
                { id: 'tenue_competition', label: tr('Tenue Compétition', 'بدلة منافسة'), icon: '🥋' },
                { id: 'pantalon_combat', label: tr('Pantalon Combat', 'سروال قتال'), icon: '👖' },
                { id: 'textile_competition', label: tr('Textile Compétition', 'ملابس منافسة'), icon: '🎽' },
                { id: 'short_combat', label: tr('Short Combat', 'شورت قتال'), icon: '🩳' },
                { id: 'tenue_entrainement', label: tr('Tenue Entraînement', 'بدلة تدريب'), icon: '🏋️' },
                { id: 'autres', label: tr('Autres', 'أخرى'), icon: '⚡' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-all border cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-400/60 shadow-md shadow-sky-500/30'
                      : 'bg-[#0F1218] text-slate-300 hover:text-white border-white/[0.08] hover:bg-white/[0.08] shadow-sm'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          {availableItems.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-[#14171E] border border-white/[0.08] rounded-3xl shadow-md shadow-black/50 ring-1 ring-white/[0.05]">
              <p className="text-sm font-bold text-slate-200">{tr('Aucun article disponible', 'لا توجد منتجات متوفرة')}</p>
              <p className="text-xs text-slate-400 mt-1">
                {tr(
                  'Tous les articles correspondants sont soit épuisés soit introuvables.',
                  'جميع المنتجات المطابقة إما نفدت من المخزون أو غير موجودة.'
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[640px] overflow-y-auto pr-1">
              {availableItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleProductCardClick(item)}
                  className="text-start p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] hover:border-sky-400/50 hover:shadow-xl hover:-translate-y-0.5 transition-all flex flex-col justify-between group active:scale-95 shadow-md shadow-black/45 ring-1 ring-white/[0.05] relative cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                      <span className="font-bold text-slate-300">
                        {item.brand || getCategoryBadge(item.category, lang) || CATEGORY_CONFIG[item.category]?.badge || tr('Matériel', 'معدات')}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-500/12 text-sky-300 font-black border border-sky-400/25 shadow-sm">
                        🔵 {item.stock ?? 0} {tr('dispo', 'متاح')}
                      </span>
                    </div>

                    <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-sky-300 line-clamp-2 leading-snug">
                      {item.name}
                    </h4>

                    {/* Variants preview */}
                    <div className="text-xs text-slate-400 mt-2 flex flex-wrap gap-1">
                      {item.sizes?.map((sz, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#181C25] rounded-md text-[11px] text-slate-300 border border-white/[0.08] shadow-sm"
                        >
                          {sz.size && sz.size !== 'Unique' ? (
                            <strong className="text-sky-400">{sz.size}: </strong>
                          ) : null}
                          <span>{sz.colors.map((c) => c.color).join(', ')}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-2.5 border-t border-white/[0.06] flex items-center justify-between">
                    <span className="text-sm font-black text-sky-400">
                      {formatCurrency(item.sellingPrice, currency)}
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-sky-500/12 group-hover:bg-sky-500 text-sky-400 group-hover:text-white font-black text-xs flex items-center gap-1 border border-sky-400/25 transition-all shadow-sm">
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      <span>{tr('Ajouter', 'إضافة')}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cart & Checkout Panel (Right 5 Cols) */}
        <div className="lg:col-span-5 bg-[#14171E] border border-white/[0.08] rounded-3xl p-5 sm:p-6 flex flex-col justify-between shadow-lg shadow-black/50 ring-1 ring-white/[0.05]">
          <div>
            {/* Cart Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08] mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-400 flex items-center justify-center font-bold">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">{tr('Ticket de Caisse', 'وصل الصندوق')}</h3>
                  <p className="text-xs text-slate-400">
                    {tr(`${cart.length} ligne(s) sélectionnée(s)`, `${cart.length} صنف محدد`)}
                  </p>
                </div>
              </div>

              {cart.length > 0 && (
                <button
                  onClick={clearCart}
                  className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1 font-bold py-1 px-2 rounded-lg hover:bg-rose-500/15 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Tout vider', 'إفراغ الكل')}</span>
                </button>
              )}
            </div>

            {/* Cart Item List */}
            {cart.length === 0 ? (
              <div className="text-center py-12 text-slate-400 border-2 border-dashed border-white/[0.08] rounded-2xl p-6">
                <ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-30 text-slate-400" />
                <p className="text-sm font-bold text-slate-300">
                  {tr("Le ticket est vide pour l'instant", 'الوصل فارغ حالياً')}
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                  {tr(
                    "Cliquez sur un article à gauche dans le catalogue pour l'ajouter à la commande.",
                    'اضغط على منتج في الكتالوج لإضافته إلى الطلب.'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {cart.map((line) => (
                  <div
                    key={line.cartLineId}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#0F1218] border border-white/[0.08] text-xs shadow-sm"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <h5 className="font-black text-white truncate text-xs sm:text-sm">
                        {line.equipment.name}
                      </h5>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                        {line.size && (
                          <span className="px-2 py-0.5 rounded-md bg-[#14171E] border border-white/[0.08] text-sky-400 font-bold">
                            {line.size}
                          </span>
                        )}
                        {line.color && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#14171E] border border-white/[0.08] text-slate-300">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-white/[0.12]"
                              style={{ background: getColorSwatch(line.color) }}
                            />
                            <span>{line.color}</span>
                          </span>
                        )}
                      </div>

                      {/* Editable Unit Price per line (User Request) */}
                      <div className="flex items-center gap-1 mt-1.5">
                        <span className="text-[10px] text-slate-400 font-bold">
                          {tr('Prix unitaire :', 'سعر الوحدة:')}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={line.unitPrice}
                          onChange={(e) => updateCartPrice(line.cartLineId, parseFloat(e.target.value) || 0)}
                          className="w-20 px-1.5 py-0.5 text-xs font-black text-sky-300 bg-[#14171E] border border-white/[0.12] rounded-lg focus:outline-none focus:border-sky-400 text-right"
                        />
                        <span className="text-[10px] text-slate-400 font-bold">
                          {CURRENCY_CONFIG[currency]?.symbol || currency}
                        </span>
                      </div>
                    </div>

                    {/* Quantity & Delete */}
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 bg-[#14171E] rounded-xl p-1 border border-white/[0.08]">
                        <button
                          onClick={() => updateCartQuantity(line.cartLineId, -1)}
                          className="w-7 h-7 rounded-lg bg-[#181C25] hover:bg-white/[0.14] text-slate-200 flex items-center justify-center font-black text-xs transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-black text-white text-sm">
                          {line.quantity}
                        </span>
                        <button
                          onClick={() => updateCartQuantity(line.cartLineId, 1)}
                          disabled={line.quantity >= line.maxStock}
                          className="w-7 h-7 rounded-lg bg-[#181C25] hover:bg-white/[0.14] text-slate-200 flex items-center justify-center font-black text-xs disabled:opacity-30 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right w-16">
                        <span className="font-black text-sky-400 text-sm block">
                          {formatCurrency(line.quantity * line.unitPrice, currency)}
                        </span>
                      </div>

                      <button
                        onClick={() => removeFromCart(line.cartLineId)}
                        className="p-1.5 text-slate-400 hover:text-rose-300 transition-colors"
                        title={tr('Retirer cette ligne', 'إزالة هذا الصنف')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Checkout Form & Total */}
          <div className="mt-5 pt-4 border-t border-white/[0.06] space-y-4">
            {/* Total Row */}
            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-baseline justify-between">
              <div>
                <span className="text-xs uppercase font-black tracking-wider text-slate-400 block">
                  {tr('Total à payer', 'الإجمالي المستحق')}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {tr(
                    `${cart.reduce((sum, item) => sum + item.quantity, 0)} article(s) au total`,
                    `${cart.reduce((sum, item) => sum + item.quantity, 0)} قطعة بالإجمالي`
                  )}
                </span>
              </div>
              <span className="text-3xl font-black text-sky-400">
                {formatCurrency(cartTotal, currency)}
              </span>
            </div>

            {/* Payment Method Selector */}
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-slate-400 block mb-1.5">
                {tr('Moyen de règlement :', 'وسيلة الدفع:')}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'cash', label: getPaymentLabel('cash', lang), icon: Banknote },
                  { id: 'card', label: getPaymentLabel('card', lang), icon: CreditCard },
                  { id: 'transfer', label: getPaymentLabel('transfer', lang), icon: Landmark },
                  { id: 'autre', label: getPaymentLabel('autre', lang), icon: Check },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handlePaymentMethodChange(m.id as any)}
                      className={`py-2.5 px-2 rounded-2xl border flex flex-col items-center gap-1 text-xs font-bold transition-all ${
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

            {/* Client & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="relative">
                <User className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-3' : 'left-3'}`} />
                <input
                  type="text"
                  placeholder={tr("Nom de l'adhérent (optionnel)", 'اسم المنخرط (اختياري)')}
                  value={buyerName}
                  onChange={(e) => handleBuyerNameChange(e.target.value)}
                  className={`w-full bg-[#0F1218] border border-white/[0.08] rounded-xl py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:bg-[#141923] focus:border-sky-400 font-medium transition-colors ${isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'}`}
                />
              </div>
              <div className="relative">
                <FileText className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isAr ? 'right-3' : 'left-3'}`} />
                <input
                  type="text"
                  placeholder={tr('Remarque (ex: Payé en avance)', 'ملاحظة (مثال: مدفوع مسبقاً)')}
                  value={notes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  className={`w-full bg-[#0F1218] border border-white/[0.08] rounded-xl py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:bg-[#141923] focus:border-sky-400 font-medium transition-colors ${isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'}`}
                />
              </div>
            </div>

            {/* Giant Checkout Button */}
            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || loading}
              className="w-full py-4 rounded-2xl btn-blue-gradient font-black text-base shadow-md shadow-sky-500/30 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
            >
              <Check className="w-6 h-6 stroke-[3]" />
              <span>
                {loading
                  ? tr('Encaissement en cours...', 'جارٍ التحصيل...')
                  : tr(
                      `Valider l'Encaissement (${formatCurrency(cartTotal, currency)})`,
                      `تأكيد التحصيل (${formatCurrency(cartTotal, currency)})`
                    )}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* VARIANT PICKER MODAL */}
      {pickingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#14171E] border-2 border-sky-400/25 rounded-3xl w-full max-w-sm p-6 space-y-5 shadow-2xl text-white animate-scaleUp">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <h4 className="text-base font-black text-white">{pickingItem.name}</h4>
                <p className="text-xs text-slate-400">
                  {tr('Sélectionnez la taille et la couleur désirées', 'اختر المقاس واللون المطلوبين')}
                </p>
              </div>
              <button
                onClick={() => setPickingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Size selection if has sizes */}
            {pickingItem.sizes && pickingItem.sizes.length > 1 && (
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                  {tr('1. Choisir la taille :', '1. اختر المقاس:')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {pickingItem.sizes.map((sz, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setPickerSizeIndex(idx);
                        if (sz.colors.length > 0) {
                          const inStock = sz.colors.find((c) => (Number(c.quantity) || 0) > 0);
                          setPickerColor((inStock || sz.colors[0]).color);
                        }
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border ${
                        pickerSizeIndex === idx
                          ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-400/60 shadow-sm'
                          : 'bg-[#0F1218] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                      }`}
                    >
                      {sz.size || tr('Unique', 'مقاس موحد')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Color selection */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                {tr('2. Choisir la couleur :', '2. اختر اللون:')}
              </label>
              <div className="flex flex-wrap gap-2">
                {pickingItem.sizes?.[pickerSizeIndex]?.colors.map((c) => {
                  const isSelected = pickerColor === c.color;
                  return (
                    <button
                      key={c.color}
                      onClick={() => setPickerColor(c.color)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border ${
                        isSelected
                          ? 'bg-sky-500/12 text-sky-400 border-sky-400/40 shadow-sm'
                          : 'bg-[#0F1218] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/[0.12] shrink-0"
                        style={{ background: getColorSwatch(c.color) }}
                      />
                      <span>{c.color || tr('Sans couleur', 'بدون لون')}</span>
                      <span className="px-1.5 py-0.2 rounded-md bg-white/[0.10] text-xs font-black text-slate-200">
                        {c.quantity} {tr('pcs', 'قطعة')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Price reminder */}
            <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">{tr('Prix unitaire :', 'سعر الوحدة:')}</span>
              <span className="text-base font-black text-sky-400">
                {formatCurrency(pickingItem.sellingPrice, currency)}
              </span>
            </div>

            {/* Confirm add to cart */}
            <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.08]">
              <button
                onClick={() => setPickingItem(null)}
                className="px-4 py-2.5 rounded-xl bg-[#181C25] hover:bg-white/[0.14] text-slate-300 text-xs font-bold border border-white/[0.08]"
              >
                {tr('Annuler', 'إلغاء')}
              </button>
              <button
                onClick={handlePickerConfirm}
                disabled={pickerSelectedStock <= 0}
                className="px-5 py-2.5 rounded-xl btn-blue-gradient text-xs font-black flex items-center gap-1.5 shadow-md shadow-sky-500/30 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>
                  {pickerSelectedStock <= 0
                    ? tr('Rupture', 'نفد المخزون')
                    : tr('Ajouter au Ticket', 'إضافة إلى الوصل')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
