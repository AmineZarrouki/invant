'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  Box,
  Tag,
  Coins,
  AlertCircle,
  Sparkles,
  Plus,
  Minus,
  Trash2,
  Layers,
  ChevronDown,
  Info,
  Check,
  Palette,
} from 'lucide-react';
import {
  Equipment,
  EquipmentCategory,
  SizeVariant,
  getEquipmentTotalStock,
} from '@/types/inventory';
import { CurrencyCode, CURRENCY_CONFIG, formatCurrency } from '@/lib/currency';
import { STANDARD_COLORS, getColorSwatch, CATEGORY_CONFIG } from '@/lib/categoryColors';
import { useLanguage, getCategoryLabel, getCategoryBadge } from '@/lib/i18n';

interface EquipmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (equipmentData: Partial<Equipment> & { recordExpense?: boolean }) => Promise<void>;
  initialData?: Equipment | null;
  currency: CurrencyCode;
}

// Category Configuration & Presets
export const GLOVE_STANDARD_SIZES = [
  '4 oz',
  '6 oz',
  '8 oz',
  '10 oz',
  '12 oz',
  '14 oz',
  '16 oz',
  '18 oz',
  '20 oz',
  '22 oz',
];

export const ALL_GLOVE_SIZES_RANGE = [
  '4 oz',
  '5 oz',
  '6 oz',
  '7 oz',
  '8 oz',
  '9 oz',
  '10 oz',
  '11 oz',
  '12 oz',
  '13 oz',
  '14 oz',
  '15 oz',
  '16 oz',
  '17 oz',
  '18 oz',
  '19 oz',
  '20 oz',
  '21 oz',
  '22 oz',
];

const EQUIPMENT_TYPES: Array<{
  id: EquipmentCategory;
  name: string;
  icon: string;
  defaultBrand: string;
  defaultSizes: string[];
  description: string;
}> = [
  {
    id: 'gants',
    name: 'Gants de Boxe',
    icon: '🥊',
    defaultBrand: 'Venum',
    defaultSizes: GLOVE_STANDARD_SIZES,
    description: 'Tailles en Oz de 4 oz à 22 oz (enfants, entraînement, sparring et poids lourds).',
  },
  {
    id: 'bandes',
    name: 'Bandes de Boxe',
    icon: '🎗️',
    defaultBrand: 'Standard Pro',
    defaultSizes: ['3,5m', '4,5m', '5,5m'],
    description: 'Longueurs en mètres (3,5m, 4,5m, 5,5m), matière coton / semi-élastique.',
  },
  {
    id: 'protege_tibias',
    name: 'Protège-Tibias',
    icon: '🦵',
    defaultBrand: 'Pakka',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Formats rigides à attaches ou chaussettes élastiques ("T9chira").',
  },
  {
    id: 'protege_dents',
    name: 'Protège-Dents',
    icon: '🦷',
    defaultBrand: 'Baklee',
    defaultSizes: ['Adulte (Senior)', 'Enfant (Junior)'],
    description: 'Simple, thermo-moulable ou boîte incluse, taille Adulte / Enfant.',
  },
  {
    id: 'coquilles',
    name: 'Coquilles de Protection',
    icon: '🛡️',
    defaultBrand: 'Standard Pro',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Slip avec poche ou cup anatomique rigide, tailles S, M, L, XL.',
  },
  {
    id: 'protections',
    name: 'Protections',
    icon: '🛡️',
    defaultBrand: '',
    defaultSizes: ['Unique', 'S', 'M', 'L', 'XL'],
    description: 'Casques, protège-chevilles, coudières et protections diverses.',
  },
  {
    id: 'textile',
    name: 'Textile',
    icon: '👕',
    defaultBrand: '',
    defaultSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    description: 'T-shirts, débardeurs, sweats et vêtements de sport.',
  },
  {
    id: 'tenue_competition',
    name: 'Tenue de compétition',
    icon: '🥋',
    defaultBrand: 'Full Contact',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Ensembles 2 pièces et uniformes de compétition homologués.',
  },
  {
    id: 'pantalon_combat',
    name: 'Pantalon de combat',
    icon: '👖',
    defaultBrand: 'Full Contact',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Pantalons kickboxing, full contact et arts martiaux.',
  },
  {
    id: 'textile_competition',
    name: 'Textile de compétition',
    icon: '🎽',
    defaultBrand: '',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Maillots sans manches, hauts bicolores de combat.',
  },
  {
    id: 'short_combat',
    name: 'Short de combat',
    icon: '🩳',
    defaultBrand: '',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Shorts Muay Thai, Kickboxing et MMA.',
  },
  {
    id: 'tenue_entrainement',
    name: 'Tenue d’entraînement',
    icon: '🏋️',
    defaultBrand: '',
    defaultSizes: ['S', 'M', 'L', 'XL'],
    description: 'Ensembles d’entraînement, rashguards et survêtements.',
  },
  {
    id: 'autres',
    name: 'Autres Accessoires',
    icon: '⚡',
    defaultBrand: '',
    defaultSizes: ['Unique', 'S', 'M', 'L'],
    description: 'Casques, paos, pattes d’ours, cordes à sauter, chevillères.',
  },
];

export interface EquipmentPreset {
  id: string;
  badge: string;
  name: string;
  category: EquipmentCategory;
  brand: string;
  model?: string;
  barcode?: string;
  description?: string;
  hasSizes: boolean;
  sizes: Array<{ size: string; colors: Array<{ color: string; quantity: number }> }>;
  directColors?: Array<{ color: string; quantity: number }>;
}

export const EQUIPMENT_PRESETS: EquipmentPreset[] = [
  {
    id: 'preset-protege-chevilles',
    badge: '1. Protège-chevilles',
    name: 'Protège-chevilles',
    category: 'protections',
    brand: '',
    description: 'Vendu par : paire',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: 'Rouge', quantity: 0 }] }],
  },
  {
    id: 'preset-tshirt',
    badge: '2. T-shirt',
    name: 'T-shirt',
    category: 'textile',
    brand: '',
    description: '',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: '', quantity: 0 }] }],
  },
  {
    id: 'preset-ensemble-full-contact',
    badge: '3. Ensemble Full Contact',
    name: 'Ensemble Full Contact',
    category: 'tenue_competition',
    brand: 'Full Contact',
    description: 'Vendu par : ensemble de 2 pièces',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: 'Noir / Rouge', quantity: 0 }] }],
  },
  {
    id: 'preset-pantalon-kickboxing',
    badge: '4. Pantalon Kickboxing Full Contact',
    name: 'Pantalon Kickboxing Full Contact',
    category: 'pantalon_combat',
    brand: 'Full Contact',
    description: '',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: '', quantity: 0 }] }],
  },
  {
    id: 'preset-maillot-sans-manches',
    badge: '5. Maillot sans manches',
    name: 'Maillot sans manches',
    category: 'textile_competition',
    brand: '',
    description: '',
    hasSizes: true,
    sizes: [
      {
        size: 'À renseigner',
        colors: [
          { color: 'Rouge / Blanc', quantity: 0 },
          { color: 'Bleu / Blanc', quantity: 0 },
        ],
      },
    ],
  },
  {
    id: 'preset-short-muay-thai',
    badge: '6. Short de Muay Thai',
    name: 'Short de Muay Thai',
    category: 'short_combat',
    brand: '',
    description: '',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: 'Noir / Blanc / Gris', quantity: 0 }] }],
  },
  {
    id: 'preset-ensemble-ufc',
    badge: '7. Ensemble UFC',
    name: 'Ensemble UFC',
    category: 'tenue_entrainement',
    brand: '',
    description: 'Vendu par : ensemble de 2 pièces',
    hasSizes: true,
    sizes: [{ size: 'À renseigner', colors: [{ color: 'Noir / Rouge', quantity: 0 }] }],
  },
  {
    id: 'preset-casque-integral',
    badge: '8. Casque intégral',
    name: 'Casque intégral',
    category: 'protections',
    brand: '',
    model: 'HGVE29',
    barcode: 'HGVE29',
    description: 'Référence : HGVE29',
    hasSizes: true,
    sizes: [
      { size: 'S', colors: [{ color: 'Blanc', quantity: 0 }] },
      { size: 'M', colors: [{ color: 'Blanc', quantity: 0 }] },
      { size: 'L', colors: [{ color: 'Blanc', quantity: 0 }] },
      { size: 'XL', colors: [{ color: 'Blanc', quantity: 0 }] },
    ],
  },
];

interface ColorEntryState {
  id: string;
  color: string;
  isCustom: boolean;
  quantity: number;
}

interface SizeEntryState {
  id: string;
  size: string;
  colors: ColorEntryState[];
}

export default function EquipmentModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  currency,
}: EquipmentModalProps) {
  const { lang, tr } = useLanguage();
  // Primary state
  const [category, setCategory] = useState<EquipmentCategory>('gants');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('Venum');
  const [model, setModel] = useState('');
  const [minStockAlert, setMinStockAlert] = useState(3);
  const [costPrice, setCostPrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');

  // Variants state (Sizes and Colors with quantities)
  const [hasSizes, setHasSizes] = useState<boolean>(true);
  const [sizesState, setSizesState] = useState<SizeEntryState[]>([]);
  const [directColorsState, setDirectColorsState] = useState<ColorEntryState[]>([]);

  // Default quantity for newly added colors
  const [newColorDefaultQty, setNewColorDefaultQty] = useState<number>(10);

  // Manual name edit tracking
  const [isNameManuallyEdited, setIsNameManuallyEdited] = useState(false);

  // Automatic purchase expense tracking (at costPrice, NOT sellingPrice)
  const [recordExpense, setRecordExpense] = useState<boolean>(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Helper to suggest product title
  const generateSuggestedName = (cat: EquipmentCategory, br: string, mod: string) => {
    const brandStr = br ? br.trim() : '';
    const modelStr = mod ? mod.trim() : '';
    const cfg = CATEGORY_CONFIG[cat];
    const catLabel = cfg?.badge || cfg?.label || 'Équipement';
    return `${catLabel} ${brandStr} ${modelStr}`.replace(/\s+/g, ' ').trim();
  };

  // Normalize color name against STANDARD_COLORS so <select value={color}> always matches exact casing
  const resolveColorOption = (cName: string): { color: string; isCustom: boolean } => {
    const trimmed = (cName || '').trim();
    if (!trimmed) return { color: '', isCustom: false };
    const matched = STANDARD_COLORS.find(
      (p) => p.value.toLowerCase() === trimmed.toLowerCase()
    );
    if (matched) {
      return { color: matched.value, isCustom: false };
    }
    return { color: trimmed, isCustom: true };
  };

  // Quick-fill with one of the 8 predefined templates
  const applyPreset = (preset: EquipmentPreset) => {
    setCategory(preset.category);
    setName(preset.name);
    setBrand(preset.brand || '');
    setModel(preset.model || '');
    setBarcode(preset.barcode || '');
    setDescription(preset.description || '');
    setIsNameManuallyEdited(true);
    setCostPrice(0);
    setSellingPrice(0);
    setMinStockAlert(3);
    setHasSizes(preset.hasSizes);

    if (preset.hasSizes && preset.sizes && preset.sizes.length > 0) {
      setSizesState(
        preset.sizes.map((sz, sIdx) => ({
          id: `sz-preset-${sIdx}-${Date.now()}`,
          size: sz.size || '',
          colors: sz.colors.map((c, cIdx) => {
            const resolved = resolveColorOption(c.color || '');
            return {
              id: `c-preset-${sIdx}-${cIdx}-${Date.now()}`,
              color: resolved.color,
              isCustom: resolved.isCustom,
              quantity: c.quantity || 0,
            };
          }),
        }))
      );
    } else {
      setHasSizes(false);
      setDirectColorsState([
        { id: `c-preset-${Date.now()}`, color: '', isCustom: false, quantity: 0 },
      ]);
    }
    setError(null);
  };

  // Initialize form on open
  useEffect(() => {
    if (initialData) {
      setCategory(initialData.category);
      setName(initialData.name);
      setBrand(initialData.brand || '');
      setModel(initialData.model || '');
      setMinStockAlert(initialData.minStockAlert ?? 3);
      setCostPrice(initialData.costPrice || 0);
      setSellingPrice(initialData.sellingPrice || 0);
      setBarcode(initialData.barcode || '');
      setDescription(initialData.description || '');
      setIsNameManuallyEdited(true);

      if (initialData.sizes && initialData.sizes.length > 0) {
        const isSingleSizeless =
          initialData.sizes.length === 1 &&
          (!initialData.sizes[0].size || initialData.sizes[0].size.trim() === '');
        setHasSizes(!isSingleSizeless);

        if (!isSingleSizeless) {
          setSizesState(
            initialData.sizes.map((sz) => ({
              id: `sz-${Math.random().toString(36).substring(2, 7)}`,
              size: sz.size || 'Unique',
              colors: (sz.colors || []).map((c) => {
                const resolved = resolveColorOption(c.color || '');
                return {
                  id: `c-${Math.random().toString(36).substring(2, 7)}`,
                  color: resolved.color,
                  isCustom: resolved.isCustom,
                  quantity: Number(c.quantity) || 0,
                };
              }),
            }))
          );
        } else {
          const allColors = (initialData.sizes[0]?.colors || []).map((c) => {
            const resolved = resolveColorOption(c.color || '');
            return {
              id: `c-${Math.random().toString(36).substring(2, 7)}`,
              color: resolved.color,
              isCustom: resolved.isCustom,
              quantity: Number(c.quantity) || 0,
            };
          });
          setDirectColorsState(
            allColors.length > 0
              ? allColors
              : [{ id: 'c-1', color: '', isCustom: false, quantity: 10 }]
          );
        }
      }
    } else {
      // Default to Gloves
      const def = EQUIPMENT_TYPES[0];
      setCategory(def.id);
      setBrand(def.defaultBrand);
      setModel('Challenger');
      setMinStockAlert(3);
      setCostPrice(0);
      setSellingPrice(0);
      setBarcode('');
      setDescription('');
      setIsNameManuallyEdited(false);
      setName(generateSuggestedName(def.id, def.defaultBrand, 'Challenger'));

      setHasSizes(true);
      setSizesState([
        {
          id: 'sz-1',
          size: '12 oz',
          colors: [
            { id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 },
            { id: 'c-2', color: 'Rouge / Noir', isCustom: false, quantity: 10 },
          ],
        },
        {
          id: 'sz-2',
          size: '14 oz',
          colors: [{ id: 'c-3', color: 'Noir', isCustom: false, quantity: 10 }],
        },
      ]);
      setDirectColorsState([
        { id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 },
      ]);
    }
    setRecordExpense(true);
    setError(null);
  }, [initialData, isOpen]);

  // When category changes
  const handleCategoryChange = (newCat: EquipmentCategory) => {
    setCategory(newCat);
    const catCfg = EQUIPMENT_TYPES.find((t) => t.id === newCat);
    if (!catCfg) return;

    const newBrand = catCfg.defaultBrand;
    let newModel = '';
    const shouldHaveSizes = newCat !== 'autres';
    setHasSizes(shouldHaveSizes);

    if (newCat === 'gants') {
      newModel = 'Challenger';
      setSizesState([
        {
          id: 'sz-1',
          size: '12 oz',
          colors: [
            { id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 },
            { id: 'c-2', color: 'Gold / Noir', isCustom: false, quantity: 5 },
          ],
        },
      ]);
    } else if (newCat === 'bandes') {
      newModel = 'Élastique Pro';
      setSizesState([
        {
          id: 'sz-1',
          size: '4,5m',
          colors: [{ id: 'c-1', color: 'Noir / Assorti', isCustom: false, quantity: 30 }],
        },
      ]);
    } else if (newCat === 'protege_tibias') {
      newModel = 'SHPA20';
      setSizesState([
        {
          id: 'sz-1',
          size: 'M',
          colors: [{ id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 }],
        },
        {
          id: 'sz-2',
          size: 'L',
          colors: [{ id: 'c-2', color: 'Noir', isCustom: false, quantity: 10 }],
        },
      ]);
    } else if (newCat === 'protege_dents') {
      newModel = 'BK 035';
      setHasSizes(false);
      setDirectColorsState([
        { id: 'c-1', color: 'Noir', isCustom: false, quantity: 20 },
        { id: 'c-2', color: 'Blanc', isCustom: false, quantity: 10 },
      ]);
    } else if (newCat === 'coquilles') {
      newModel = 'Anatomique Cup';
      setSizesState([
        {
          id: 'sz-1',
          size: 'M',
          colors: [{ id: 'c-1', color: 'Noir', isCustom: false, quantity: 15 }],
        },
      ]);
    } else if (newCat === 'protections') {
      newModel = '';
      setSizesState([
        {
          id: 'sz-1',
          size: 'Unique',
          colors: [{ id: 'c-1', color: 'Rouge', isCustom: false, quantity: 10 }],
        },
      ]);
    } else if (
      newCat === 'textile' ||
      newCat === 'tenue_competition' ||
      newCat === 'pantalon_combat' ||
      newCat === 'textile_competition' ||
      newCat === 'short_combat' ||
      newCat === 'tenue_entrainement'
    ) {
      newModel = '';
      setSizesState([
        {
          id: 'sz-1',
          size: 'M',
          colors: [{ id: 'c-1', color: 'Noir', isCustom: false, quantity: 5 }],
        },
        {
          id: 'sz-2',
          size: 'L',
          colors: [{ id: 'c-2', color: 'Noir', isCustom: false, quantity: 5 }],
        },
      ]);
    } else {
      setHasSizes(false);
      setDirectColorsState([{ id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 }]);
    }

    setBrand(newBrand);
    setModel(newModel);

    if (!isNameManuallyEdited) {
      setName(generateSuggestedName(newCat, newBrand, newModel));
    }
  };

  // Live computed total quantity
  const totalCalculatedQuantity = useMemo(() => {
    if (hasSizes) {
      return sizesState.reduce((sum, sz) => {
        return sum + sz.colors.reduce((cSum, c) => cSum + (Number(c.quantity) || 0), 0);
      }, 0);
    }
    return directColorsState.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0);
  }, [hasSizes, sizesState, directColorsState]);

  // Size manipulation
  const addSize = (sizePreset?: string) => {
    if (sizePreset) {
      const alreadyExists = sizesState.some(
        (s) => s.size.trim().toLowerCase() === sizePreset.trim().toLowerCase()
      );
      if (alreadyExists) {
        alert(`La taille "${sizePreset}" est déjà présente dans la liste.`);
        return;
      }
    }
    const newId = `sz-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    setSizesState((prev) => [
      ...prev,
      {
        id: newId,
        size: sizePreset || '',
        colors: [
          {
            id: `c-${Date.now()}`,
            color: 'Noir',
            isCustom: false,
            quantity: newColorDefaultQty,
          },
        ],
      },
    ]);
  };

  /** Adds all standard glove sizes from 4 oz to 22 oz in one click without duplicating */
  const addAllStandardGloveSizes = () => {
    const existing = new Set(sizesState.map((s) => s.size.trim().toLowerCase()));
    const missing = GLOVE_STANDARD_SIZES.filter(
      (sz) => !existing.has(sz.toLowerCase())
    );
    if (missing.length === 0) {
      alert('Toutes les tailles standard de 4 oz à 22 oz sont déjà présentes.');
      return;
    }
    const newEntries: SizeEntryState[] = missing.map((sz, idx) => ({
      id: `sz-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 5)}`,
      size: sz,
      colors: [
        {
          id: `c-${Date.now()}-${idx}`,
          color: 'Noir',
          isCustom: false,
          quantity: newColorDefaultQty,
        },
      ],
    }));
    setSizesState((prev) => [...prev, ...newEntries]);
  };

  const removeSize = (sizeId: string) => {
    setSizesState((prev) => prev.filter((s) => s.id !== sizeId));
  };

  const updateSizeName = (sizeId: string, newSize: string) => {
    setSizesState((prev) =>
      prev.map((s) => (s.id === sizeId ? { ...s, size: newSize } : s))
    );
  };

  // Bulk quantity setter for all colors of a specific size
  const applyBulkQuantityToSize = (sizeId: string, targetQty: number) => {
    setSizesState((prev) =>
      prev.map((s) => {
        if (s.id !== sizeId) return s;
        return {
          ...s,
          colors: s.colors.map((c) => ({ ...c, quantity: targetQty })),
        };
      })
    );
  };

  // Color inside size manipulation
  const addColorToSize = (sizeId: string, colorPreset: string = 'Noir', qty: number = newColorDefaultQty) => {
    setSizesState((prev) =>
      prev.map((s) => {
        if (s.id !== sizeId) return s;
        return {
          ...s,
          colors: [
            ...s.colors,
            {
              id: `c-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
              color: colorPreset,
              isCustom: false,
              quantity: qty,
            },
          ],
        };
      })
    );
  };

  const removeColorFromSize = (sizeId: string, colorId: string) => {
    setSizesState((prev) =>
      prev.map((s) => {
        if (s.id !== sizeId) return s;
        return {
          ...s,
          colors: s.colors.filter((c) => c.id !== colorId),
        };
      })
    );
  };

  const updateColorInSize = (
    sizeId: string,
    colorId: string,
    updates: Partial<ColorEntryState>
  ) => {
    setSizesState((prev) =>
      prev.map((s) => {
        if (s.id !== sizeId) return s;
        return {
          ...s,
          colors: s.colors.map((c) =>
            c.id === colorId ? { ...c, ...updates } : c
          ),
        };
      })
    );
  };

  // Direct color manipulation (when hasSizes === false)
  const addDirectColor = (colorPreset: string = 'Noir', qty: number = newColorDefaultQty) => {
    setDirectColorsState((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        color: colorPreset,
        isCustom: false,
        quantity: qty,
      },
    ]);
  };

  const removeDirectColor = (colorId: string) => {
    setDirectColorsState((prev) => prev.filter((c) => c.id !== colorId));
  };

  const updateDirectColor = (
    colorId: string,
    updates: Partial<ColorEntryState>
  ) => {
    setDirectColorsState((prev) =>
      prev.map((c) => (c.id === colorId ? { ...c, ...updates } : c))
    );
  };

  // Apply bulk quantity to all direct colors
  const applyBulkQuantityToDirect = (targetQty: number) => {
    setDirectColorsState((prev) =>
      prev.map((c) => ({ ...c, quantity: targetQty }))
    );
  };

  const currSymbol = CURRENCY_CONFIG[currency]?.symbol || 'DH';
  const profitMargin = sellingPrice - costPrice;
  const marginPercent = costPrice > 0 ? Math.round((profitMargin / costPrice) * 100) : 0;
  const activeCategoryCfg = EQUIPMENT_TYPES.find((t) => t.id === category);
  const existingStock = initialData ? getEquipmentTotalStock(initialData) : 0;
  const expenseQuantity = initialData
    ? Math.max(0, totalCalculatedQuantity - existingStock)
    : totalCalculatedQuantity;
  const totalPurchaseExpensePreview =
    Math.round(expenseQuantity * (Number(costPrice) || 0) * 100) / 100;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(tr('Veuillez spécifier le nom du matériel', 'يرجى إدخال اسم المعدة'));
      return;
    }

    // Build sizes array
    let finalSizes: SizeVariant[] = [];

    if (hasSizes) {
      const APPAREL_SIZE_ORDER: Record<string, number> = {
        xxs: 1,
        xs: 2,
        s: 3,
        m: 4,
        l: 5,
        xl: 6,
        xxl: 7,
        '2xl': 7,
        xxxl: 8,
        '3xl': 8,
        enfant: 10,
        'enfant (junior)': 10,
        junior: 11,
        adulte: 12,
        'adulte (senior)': 12,
        senior: 13,
        unique: 20,
      };

      const indexedSizes = sizesState
        .filter((sz) => sz.colors && sz.colors.length > 0)
        .map((sz, origIdx) => ({
          origIdx,
          variant: {
            size: sz.size.trim() || 'Unique',
            colors: sz.colors
              .filter((c) => c.color !== undefined)
              .map((c) => ({
                color: c.color.trim(),
                quantity: Math.max(0, Number(c.quantity) || 0),
              })),
          } as SizeVariant,
        }));

      indexedSizes.sort((a, b) => {
        const strA = (a.variant.size || '').trim().toLowerCase();
        const strB = (b.variant.size || '').trim().toLowerCase();

        const numMatchA = strA.match(/^(\d+(?:[.,]\d+)?)/);
        const numMatchB = strB.match(/^(\d+(?:[.,]\d+)?)/);
        if (numMatchA && numMatchB) {
          const numA = parseFloat(numMatchA[1].replace(',', '.'));
          const numB = parseFloat(numMatchB[1].replace(',', '.'));
          if (numA !== numB) return numA - numB;
        }

        const rankA = APPAREL_SIZE_ORDER[strA];
        const rankB = APPAREL_SIZE_ORDER[strB];
        if (rankA !== undefined && rankB !== undefined) {
          return rankA - rankB;
        }

        // Preserve user-entered order for custom size names
        return a.origIdx - b.origIdx;
      });

      finalSizes = indexedSizes.map((entry) => entry.variant);
    } else {
      finalSizes = [
        {
          colors: directColorsState
            .filter((c) => c.color !== undefined)
            .map((c) => ({
              color: c.color.trim(),
              quantity: Math.max(0, Number(c.quantity) || 0),
            })),
        },
      ];
    }

    if (
      finalSizes.length === 0 ||
      finalSizes.every((sz) => !sz.colors || sz.colors.length === 0)
    ) {
      setError('Veuillez ajouter au moins une ligne de variante avec une quantité pour ce matériel.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onSave({
        name: name.trim(),
        category,
        brand: brand.trim(),
        model: model.trim() || undefined,
        sizes: finalSizes,
        minStockAlert: Number(minStockAlert) || 3,
        costPrice: Number(costPrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        barcode: barcode.trim() || undefined,
        description: description.trim() || undefined,
        recordExpense,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erreur lors de l’enregistrement');
    } finally {
      setLoading(false);
    }
  };

  /** Renders color selector row with select dropdown, visual swatch, and flexible quantity controls */
  const renderColorRow = (
    colorItem: ColorEntryState,
    onUpdate: (updates: Partial<ColorEntryState>) => void,
    onRemove: () => void
  ) => {
    const isCustom = colorItem.isCustom;
    const swatch = getColorSwatch(colorItem.color);

    return (
      <div
        key={colorItem.id}
        className="p-3 rounded-xl bg-[#0F1218] border border-white/[0.08] space-y-2 hover:border-white/[0.18] transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Color Selection via Dropdown (no need to type) */}
          <div className="flex-1 flex items-center gap-2">
            {/* Visual Swatch Circle */}
            <div
              className="w-6 h-6 rounded-full shrink-0 border border-white/[0.12] shadow-sm"
              style={{ background: swatch }}
              title={colorItem.color}
            />

            {!isCustom ? (
              <select
                value={colorItem.color}
                onChange={(e) => {
                  if (e.target.value === '__custom__') {
                    onUpdate({ isCustom: true, color: '' });
                  } else {
                    onUpdate({ color: e.target.value, isCustom: false });
                  }
                }}
                className="w-full bg-[#14171E] border border-white/[0.12] rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-sky-400 cursor-pointer shadow-sm"
              >
                <option value="">{tr('Couleur non spécifiée (laisser vide)', 'لون غير محدد (اتركه فارغاً)')}</option>
                <optgroup label={tr('Couleurs Classiques', 'الألوان الكلاسيكية')}>
                  {STANDARD_COLORS.filter((c) => c.group === 'Classique').map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={tr('Combinaisons Bicolores', 'ألوان ثنائية')}>
                  {STANDARD_COLORS.filter((c) => c.group === 'Combinaisons Bicolores').map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={tr('Spécial & Fluo', 'ألوان خاصة')}>
                  {STANDARD_COLORS.filter((c) => c.group === 'Spécial & Fluo').map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
                <option value="__custom__" className="text-sky-400 font-bold">
                  {tr('+ Autre couleur (saisie personnalisée)...', '+ لون آخر (إدخال يدوي)...')}
                </option>
              </select>
            ) : (
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={colorItem.color}
                  onChange={(e) => onUpdate({ color: e.target.value })}
                  placeholder="Tapez le nom de la couleur..."
                  className="w-full bg-[#14171E] border border-sky-400/50 rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => onUpdate({ isCustom: false, color: 'Noir' })}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.10] hover:bg-white/[0.16] text-slate-300 text-xs font-semibold whitespace-nowrap"
                  title="Revenir à la liste déroulante"
                >
                  Liste
                </button>
              </div>
            )}
          </div>

          {/* Flexible Quantity Controls: Type 1, 10, 100 or use quick stepper/boosters */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">{tr('Quantité :', 'الكمية:')}</span>

            {/* Stepper -1 */}
            <button
              type="button"
              onClick={() => onUpdate({ quantity: Math.max(0, colorItem.quantity - 1) })}
              className="w-7 h-7 rounded-lg bg-white/[0.10] hover:bg-white/[0.16] text-slate-300 flex items-center justify-center font-bold text-xs transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            {/* Direct Editable Quantity Input */}
            <input
              type="number"
              min="0"
              required
              value={colorItem.quantity}
              onChange={(e) => onUpdate({ quantity: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-16 bg-[#14171E] border border-white/[0.12] rounded-lg px-2 py-1 text-sm text-white font-black text-center focus:outline-none focus:border-sky-400 shadow-sm"
            />

            {/* Stepper +1 */}
            <button
              type="button"
              onClick={() => onUpdate({ quantity: colorItem.quantity + 1 })}
              className="w-7 h-7 rounded-lg bg-white/[0.10] hover:bg-white/[0.16] text-slate-300 flex items-center justify-center font-bold text-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {/* Quick boost shortcuts: +10, +50, +100 */}
            <div className="flex items-center gap-1 pl-1">
              {[10, 50, 100].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => onUpdate({ quantity: colorItem.quantity + step })}
                  className="px-2 py-1 rounded-md bg-[#14171E] hover:bg-sky-500/15 hover:text-sky-300 border border-white/[0.08] text-xs font-bold text-slate-300 transition-colors shadow-sm"
                  title={`Ajouter +${step} pièces`}
                >
                  +{step}
                </button>
              ))}
            </div>

            {/* Delete Color */}
            <button
              type="button"
              onClick={onRemove}
              className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 rounded-lg transition-colors ml-1"
              title="Supprimer cette couleur"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#14171E] border border-white/[0.08] rounded-3xl w-full max-w-3xl shadow-2xl shadow-slate-900/15 overflow-hidden text-white animate-scaleUp ring-1 ring-slate-900/10 flex flex-col max-h-[92vh] sm:max-h-[88vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0F1218] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center font-bold text-lg shadow-sm">
              {activeCategoryCfg?.icon || '📦'}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight flex items-center gap-2">
                <span>
                  {initialData
                    ? tr('Modifier l’Équipement', 'تعديل المعدة')
                    : tr('Nouveau Matériel Kickboxing', 'إضافة معدة جديدة')}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/12 text-sky-300 border border-sky-400/25 font-bold">
                  {totalCalculatedQuantity} {tr('pcs au total', 'قطعة إجمالاً')}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                {tr(
                  'Choix des couleurs par liste déroulante et réglage libre des quantités (1, 10, 100 pcs...).',
                  'اختر الألوان من القائمة واضبط الكميات بحرية (1، 10، 100...).'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/12 border border-rose-400/25 text-rose-400 text-xs flex items-center gap-3 font-semibold">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* QUICK PRESETS (8 ARTICLES TYPES) */}
          {!initialData && (
            <div className="p-4 rounded-2xl obsidian-featured-blue space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-md bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-xs">
                    <Sparkles className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-black text-white uppercase tracking-wide">
                    {tr('Modèles suggérés & remplissage rapide (8 articles)', 'نماذج سريعة للتعبئة التلقائية (8 منتجات)')}
                  </span>
                </div>
                <span className="text-[11px] text-sky-400 font-bold hidden sm:inline">
                  {tr('Cliquez pour pré-remplir la fiche', 'اضغط لملء الاستمارة تلقائياً')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EQUIPMENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="p-2.5 rounded-xl bg-[#14171E] hover:bg-sky-500 text-slate-200 hover:text-white border border-white/[0.08] hover:border-blue-600 transition-all text-start shadow-xs flex flex-col justify-between group active:scale-95"
                    title={`${tr('Pré-remplir avec :', 'تعبئة بـ:')} ${preset.name}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-black truncate">{preset.name}</span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-1 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded-md bg-[#181C25] group-hover:bg-blue-500 font-bold truncate">
                        {getCategoryBadge(preset.category, lang)}
                      </span>
                      {preset.brand ? (
                        <span className="text-slate-400 group-hover:text-blue-100 font-semibold truncate">
                          {preset.brand}
                        </span>
                      ) : (
                        <span className="text-slate-400 group-hover:text-blue-200 italic">
                          {tr('Sans marque', 'بدون علامة')}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* STEP 1: CATEGORY SELECTION */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              {tr('1. Catégorie d’Équipement', '1. فئة المعدة')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-2">
              {EQUIPMENT_TYPES.map((t) => {
                const isSelected = category === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleCategoryChange(t.id)}
                    className={`p-3 rounded-xl border flex flex-col items-center gap-2 text-center transition-all ${
                      isSelected
                        ? 'bg-sky-500/12 border-sky-400/60 text-sky-200 shadow-sm ring-2 ring-sky-400/25 font-bold'
                        : 'bg-[#0F1218] border-white/[0.08] text-slate-400 hover:border-white/[0.18] hover:text-white'
                    }`}
                  >
                    <span className="text-2xl">{t.icon}</span>
                    <span className="text-xs font-bold truncate w-full">{getCategoryLabel(t.id, lang)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: GENERAL DETAILS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center justify-between">
                <span>{tr('Marque / Fabricant', 'العلامة التجارية')}</span>
                <span className="text-[10px] font-normal text-slate-400">{tr('(optionnel si sans marque)', '(اختياري)')}</span>
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  if (!isNameManuallyEdited) {
                    setName(generateSuggestedName(category, e.target.value, model));
                  }
                }}
                placeholder={tr('ex: Venum, Fairtex, Full Contact (ou laisser vide)', 'مثال: Venum، Fairtex (أو اتركه فارغاً)')}
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                {tr('Modèle / Gamme', 'الموديل / الصنف')}
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  if (!isNameManuallyEdited) {
                    setName(generateSuggestedName(category, brand, e.target.value));
                  }
                }}
                placeholder="ex: Challenger, BX1010, SHPA20"
                className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300">
                {tr('Désignation Commerciale du Produit *', 'اسم المنتج *')}
              </label>
              {!isNameManuallyEdited && (
                <span className="text-xs text-sky-400 font-semibold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> {tr('Nom auto-généré', 'اسم تلقائي')}
                </span>
              )}
            </div>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsNameManuallyEdited(true);
              }}
              placeholder={tr('ex: Gants Venum Challenger', 'مثال: قفازات Venum Challenger')}
              className="w-full bg-[#0F1218] border border-white/[0.08] rounded-xl px-4 py-2.5 text-sm text-white font-extrabold placeholder-slate-500 focus:outline-none focus:border-sky-400 focus:bg-[#141923]"
            />
          </div>

          <div className="p-5 rounded-2xl bg-[#0F1218]/85 border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div>
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-sky-400" />
                  <span>{tr('Gestion des Tailles, Couleurs & Quantités', 'إدارة المقاسات والألوان والكميات')}</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  {tr(
                    'Sélectionnez les couleurs dans la liste déroulante et ajustez les quantités (1, 10, 100 pcs...).',
                    'اختر الألوان من القائمة واضبط الكميات (1، 10، 100...).'
                  )}
                </p>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer bg-[#14171E] border border-white/[0.08] px-3.5 py-2 rounded-xl hover:border-white/[0.18] transition-colors shadow-sm">
                <input
                  type="checkbox"
                  checked={hasSizes}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setHasSizes(checked);
                    if (checked && sizesState.length === 0) {
                      setSizesState([
                        {
                          id: 'sz-1',
                          size: activeCategoryCfg?.defaultSizes[0] || '12 oz',
                          colors: [
                            { id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 },
                          ],
                        },
                      ]);
                    } else if (!checked && directColorsState.length === 0) {
                      setDirectColorsState([
                        { id: 'c-1', color: 'Noir', isCustom: false, quantity: 10 },
                      ]);
                    }
                  }}
                  className="w-4 h-4 rounded border-white/[0.12] text-sky-400 focus:ring-blue-500 bg-[#14171E]"
                />
                <span className="text-xs font-bold text-slate-200">
                  {tr('Cet équipement a des tailles (ex: 12oz, M, L)', 'هذه المعدة لها مقاسات (مثل 12oz, M, L)')}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#14171E] border border-white/[0.08] shadow-sm">
              <span className="text-xs font-bold text-slate-300">
                {tr('Quantité par défaut pour nouvelles couleurs :', 'الكمية الافتراضية للألوان الجديدة:')}
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 5, 10, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewColorDefaultQty(preset)}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all ${
                      newColorDefaultQty === preset
                        ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white shadow-sm ring-1 ring-blue-400'
                        : 'bg-[#181C25] text-slate-300 hover:bg-white/[0.14] border border-white/[0.08]'
                    }`}
                  >
                    {preset} pcs
                  </button>
                ))}
              </div>
            </div>

            {/* CASE A: WITH SIZES (TAILLES) */}
            {hasSizes ? (
              <div className="space-y-4">
                {/* Size preset chips for quick addition */}
                <div className="p-3.5 rounded-xl bg-[#14171E] border border-white/[0.08] shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-black uppercase text-slate-300 tracking-wider">
                      {category === 'gants' ? 'Tailles de Gants disponibles (4 oz à 22 oz) :' : 'Tailles suggérées :'}
                    </span>
                    {category === 'gants' && (
                      <button
                        type="button"
                        onClick={addAllStandardGloveSizes}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/12 hover:bg-sky-500 text-sky-400 hover:text-white border border-sky-400/25 text-xs font-black transition-all shadow-sm cursor-pointer"
                        title="Ajouter automatiquement toutes les tailles standard de 4 oz à 22 oz"
                      >
                        ⚡ Tout ajouter (4 à 22 oz)
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeCategoryCfg && activeCategoryCfg.defaultSizes.map((szPreset) => {
                      const isAlreadyAdded = sizesState.some(
                        (s) => s.size.trim().toLowerCase() === szPreset.toLowerCase()
                      );
                      return (
                        <button
                          key={szPreset}
                          type="button"
                          onClick={() => addSize(szPreset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all shadow-sm cursor-pointer border ${
                            isAlreadyAdded
                              ? 'bg-sky-500/12 text-sky-300 border-sky-400/35'
                              : 'bg-[#14171E] hover:bg-white/[0.08] text-slate-200 border-white/[0.08] hover:border-white/[0.18]'
                          }`}
                        >
                          {isAlreadyAdded ? `✓ ${szPreset}` : `+ ${szPreset}`}
                        </button>
                      );
                    })}

                    {category === 'gants' && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            addSize(e.target.value);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0F1218] hover:bg-white/[0.08] text-xs font-bold text-slate-300 border border-white/[0.12] focus:outline-none focus:border-sky-400 shadow-sm cursor-pointer"
                      >
                        <option value="">+ Autre taille (4 à 22 oz)...</option>
                        {ALL_GLOVE_SIZES_RANGE.map((sz) => (
                          <option key={sz} value={sz}>
                            + {sz}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* List of sizes */}
                <div className="space-y-3">
                  {sizesState.map((sizeEntry) => (
                    <div
                      key={sizeEntry.id}
                      className="p-4 rounded-xl bg-[#14171E] border border-white/[0.08] space-y-3 shadow-md shadow-black/50 ring-1 ring-white/[0.05]"
                    >
                      {/* Size row */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-1 max-w-md">
                          <span className="text-xs font-extrabold text-sky-400 shrink-0">Taille :</span>
                          {category === 'gants' && (
                            <select
                              value={ALL_GLOVE_SIZES_RANGE.includes(sizeEntry.size) ? sizeEntry.size : '__custom__'}
                              onChange={(e) => {
                                if (e.target.value !== '__custom__') {
                                  updateSizeName(sizeEntry.id, e.target.value);
                                }
                              }}
                              className="bg-[#14171E] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs font-black text-sky-200 focus:outline-none focus:border-sky-400 shadow-sm cursor-pointer"
                            >
                              <option value="__custom__">Choisir (4 - 22 oz)...</option>
                              <optgroup label="Tailles Paires (Standards)">
                                {GLOVE_STANDARD_SIZES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="Toutes les Tailles (4 à 22 oz)">
                                {ALL_GLOVE_SIZES_RANGE.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          )}
                          <input
                            type="text"
                            required
                            list="all-glove-sizes-datalist"
                            value={sizeEntry.size}
                            onChange={(e) => updateSizeName(sizeEntry.id, e.target.value)}
                            placeholder={category === 'gants' ? 'ex: 12 oz' : 'ex: 12 oz, S, M, 4,5m'}
                            className="bg-[#0F1218] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white font-extrabold focus:outline-none focus:border-sky-400 flex-1 min-w-[70px]"
                          />
                        </div>

                        {/* Quick bulk apply to this size */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400 font-semibold hidden sm:inline">
                            Remplir tout à :
                          </span>
                          <div className="flex items-center gap-1">
                            {[10, 50, 100].map((qty) => (
                              <button
                                key={qty}
                                type="button"
                                onClick={() => applyBulkQuantityToSize(sizeEntry.id, qty)}
                                className="px-2 py-0.5 rounded bg-[#181C25] hover:bg-white/[0.14] text-xs font-bold text-slate-300 border border-white/[0.08]"
                                title={`Définir ${qty} pcs pour toutes les couleurs de ${sizeEntry.size}`}
                              >
                                {qty}
                              </button>
                            ))}
                          </div>

                          <span className="text-xs text-slate-400 font-bold pl-2 border-l border-white/[0.08]">
                            Total :{' '}
                            <strong className="text-sky-400 font-black">
                              {sizeEntry.colors.reduce((s, c) => s + (Number(c.quantity) || 0), 0)} pcs
                            </strong>
                          </span>

                          <button
                            type="button"
                            onClick={() => removeSize(sizeEntry.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors ml-1"
                            title="Supprimer cette taille"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Colors of this size */}
                      <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                        <span className="text-xs font-bold text-slate-300 block">
                          Couleurs sélectionnées pour la taille "{sizeEntry.size || 'Sans nom'}" :
                        </span>

                        <div className="space-y-2">
                          {sizeEntry.colors.map((colorItem) =>
                            renderColorRow(
                              colorItem,
                              (updates) => updateColorInSize(sizeEntry.id, colorItem.id, updates),
                              () => removeColorFromSize(sizeEntry.id, colorItem.id)
                            )
                          )}
                        </div>

                        {/* Add color button for this size */}
                        <div className="pt-2 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => addColorToSize(sizeEntry.id, 'Noir', newColorDefaultQty)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-white/[0.14] text-slate-300 text-xs font-bold border border-white/[0.08] transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 text-sky-400" />
                            <span>Ajouter une couleur ({newColorDefaultQty} pcs)</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add new size button */}
                <button
                  type="button"
                  onClick={() => addSize()}
                  className="w-full py-3 rounded-xl border border-dashed border-white/[0.12] hover:border-blue-500 bg-[#14171E] hover:bg-sky-500/10 text-slate-300 hover:text-sky-300 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4 text-sky-400" />
                  <span>Ajouter une autre taille</span>
                </button>
              </div>
            ) : (
              /* CASE B: WITHOUT SIZES (COULEURS SEULEMENT) */
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 block">
                    Couleurs disponibles :
                  </span>

                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <span>Remplir tout à :</span>
                    {[10, 50, 100].map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        onClick={() => applyBulkQuantityToDirect(qty)}
                        className="px-2 py-0.5 rounded bg-[#181C25] hover:bg-white/[0.14] text-xs font-bold text-slate-300 border border-white/[0.08]"
                      >
                        {qty} pcs
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {directColorsState.map((colorItem) =>
                    renderColorRow(
                      colorItem,
                      (updates) => updateDirectColor(colorItem.id, updates),
                      () => removeDirectColor(colorItem.id)
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => addDirectColor('Noir', newColorDefaultQty)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14171E] hover:bg-white/[0.08] text-slate-300 text-xs font-bold border border-white/[0.08] transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4 text-sky-400" />
                  <span>Ajouter une couleur ({newColorDefaultQty} pcs)</span>
                </button>
              </div>
            )}

            {/* Total Stock Summary Banner */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-sky-500/12 border border-sky-400/25">
              <span className="text-xs font-bold text-sky-200">
                {tr('Stock total calculé (somme de toutes les couleurs) :', 'إجمالي المخزون المحسوب (مجموع جميع الألوان):')}
              </span>
              <span className="text-base font-black text-sky-400">
                {totalCalculatedQuantity} {tr('pièces', 'قطعة')}
              </span>
            </div>
          </div>

          {/* STEP 4: ALERT LIMIT & PRICING */}
          <div className="p-5 rounded-2xl bg-[#0F1218]/85 border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] space-y-3">
            <h4 className="text-xs font-black uppercase text-slate-300 tracking-wider">
              {tr('Tarification & Alertes', 'التسعير والتنبيهات')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-sky-400 mb-1.5">
                  {tr(`Prix de Vente Client (${currSymbol}) *`, `سعر البيع للزبون (${currSymbol}) *`)}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
                  placeholder={tr("Ce que l'adhérent paie", 'السعر الذي يدفعه الزبون')}
                  className="w-full bg-[#14171E] border-2 border-sky-400/50 rounded-xl px-3.5 py-2.5 text-sm text-sky-300 font-black focus:outline-none focus:border-sky-400 shadow-sm"
                />
                <p className="text-[11px] text-slate-400 mt-1">{tr("Montant payé par l'élève", 'المبلغ المدفوع من الزبون')}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {tr(`Prix d’Achat Fournisseur (${currSymbol})`, `سعر الشراء من المورّد (${currSymbol})`)}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={costPrice}
                  onChange={(e) => setCostPrice(parseFloat(e.target.value) || 0)}
                  placeholder={tr('Ce que vous avez payé', 'تكلفة الشراء')}
                  className="w-full bg-[#14171E] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-sky-400 shadow-sm"
                />
                <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
                  <span>{tr('Gain net :', 'الربح الصافي:')}</span>
                  <span
                    className={`font-black ${
                      profitMargin >= 0 ? 'text-sky-400' : 'text-rose-400'
                    }`}
                  >
                    {profitMargin >= 0 ? `+${profitMargin.toFixed(1)}` : profitMargin.toFixed(1)}{' '}
                    {currSymbol}
                    {costPrice > 0 && ` (${marginPercent}%)`}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {tr('Alerter quand le stock descend à :', 'التنبيه عند انخفاض المخزون إلى:')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={minStockAlert}
                  onChange={(e) => setMinStockAlert(parseInt(e.target.value) || 0)}
                  className="w-full bg-[#14171E] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-sky-400 shadow-sm"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {tr('Devient jaune quand il reste ce nombre', 'يظهر باللون الأصفر عند بلوغ هذا الحد')}
                </p>
              </div>
            </div>

            {(!initialData || expenseQuantity > 0) && (
              <div
                className={`mt-2 p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                  recordExpense && totalPurchaseExpensePreview > 0
                    ? 'bg-rose-500/10 border-rose-400/25'
                    : 'bg-[#14171E] border-white/[0.08]'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={recordExpense}
                    onChange={(e) => setRecordExpense(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-rose-600 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-black text-white block">
                      {initialData
                        ? tr(
                            `Enregistrer le réapprovisionnement (+${expenseQuantity} pcs) dans le graphique des dépenses`,
                            `تسجيل إعادة التزويد (+${expenseQuantity} قطعة) في سجل المصاريف`
                          )
                        : tr(
                            'Enregistrer cet achat dans le graphique des dépenses matériel',
                            'تسجيل هذا الشراء في مخطط مصاريف المعدات'
                          )}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {tr(
                        "Calculé uniquement sur le prix d'achat fournisseur (pas le prix de vente) et déduit de la caisse.",
                        'يُحسب فقط بسعر الشراء من المورّد (وليس سعر البيع) ويُخصم من الصندوق.'
                      )}
                    </span>
                  </div>
                </label>

                <div className="shrink-0 pl-6 sm:pl-0">
                  <div
                    className={`text-sm font-black ${
                      recordExpense && totalPurchaseExpensePreview > 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {recordExpense && totalPurchaseExpensePreview > 0
                      ? `−${formatCurrency(totalPurchaseExpensePreview, currency)}`
                      : '0 ' + currSymbol}
                  </div>
                  <div className="text-[10px] font-bold text-slate-400">
                    {expenseQuantity} × {costPrice || 0} {currSymbol}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* STEP 5: OPTIONAL DETAILS (BARCODE & DESCRIPTION) */}
          <details className="rounded-2xl bg-[#0F1218] border border-white/[0.08] p-4 group">
            <summary className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer flex items-center justify-between list-none">
              <span>{tr('➕ Détails avancés (Code-barres, notes...) · Facultatif', '➕ تفاصيل إضافية (الباركود، ملاحظات...) · اختياري')}</span>
              <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 pt-3 border-t border-white/[0.08]">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {tr('Code-Barres ou Référence interne', 'الباركود أو المرجع الداخلي')}
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder={tr('ex: GNT-VNM-001 (laisser vide si pas besoin)', 'مثال: GNT-VNM-001 (اختياري)')}
                  className="w-full bg-[#14171E] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {tr('Description / Remarques', 'الوصف / ملاحظات')}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tr('ex: Matière cuir synthétique...', 'مثال: جلد صناعي، طقم قطعتين...')}
                  className="w-full bg-[#14171E] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400 shadow-sm"
                />
              </div>
            </div>
          </details>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#181C25] hover:bg-white/[0.14] text-slate-300 text-xs font-bold transition-colors cursor-pointer"
            >
              {tr('Annuler', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl btn-blue-gradient font-extrabold text-xs shadow-md shadow-sky-500/30 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {loading
                  ? tr('Enregistrement...', 'جارٍ الحفظ...')
                  : tr('Enregistrer le Matériel', 'حفظ المعدة')}
              </span>
            </button>
          </div>

          {/* Datalist for all glove sizes (4 oz to 22 oz) */}
          <datalist id="all-glove-sizes-datalist">
            {ALL_GLOVE_SIZES_RANGE.map((sz) => (
              <option key={sz} value={sz} />
            ))}
          </datalist>
        </form>
      </div>
    </div>
  );
}
