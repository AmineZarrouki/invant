'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuditAction, AuditEntityType, EquipmentCategory } from '@/types/inventory';
import { CATEGORY_CONFIG } from './categoryColors';

export type Language = 'fr' | 'ar';

const LANG_STORAGE_KEY = 'kickboxing_lang';

export const CATEGORY_AR: Record<string, { label: string; badge: string }> = {
  gants: { label: 'قفازات الملاكمة', badge: 'قفازات' },
  protege_tibias: { label: 'واقيات الساق', badge: 'واقيات ساق' },
  bandes: { label: 'أربطة اليد', badge: 'أربطة' },
  protege_dents: { label: 'واقيات الأسنان', badge: 'واقيات أسنان' },
  coquilles: { label: 'واقيات الحماية', badge: 'واقيات' },
  protections: { label: 'معدات الحماية', badge: 'حماية' },
  textile: { label: 'ملابس رياضية', badge: 'ملابس' },
  tenue_competition: { label: 'بدلة المنافسة', badge: 'بدلة منافسة' },
  pantalon_combat: { label: 'سروال قتال', badge: 'سروال قتال' },
  textile_competition: { label: 'ملابس المنافسة', badge: 'ملابس منافسة' },
  short_combat: { label: 'شورت قتال', badge: 'شورت قتال' },
  tenue_entrainement: { label: 'بدلة التدريب', badge: 'بدلة تدريب' },
  autres: { label: 'إكسسوارات أخرى', badge: 'إكسسوارات' },
  Protections: { label: 'معدات الحماية', badge: 'حماية' },
  Textile: { label: 'ملابس رياضية', badge: 'ملابس' },
  'Tenue de compétition': { label: 'بدلة المنافسة', badge: 'بدلة منافسة' },
  'Pantalon de combat': { label: 'سروال قتال', badge: 'سروال قتال' },
  'Textile de compétition': { label: 'ملابس المنافسة', badge: 'ملابس منافسة' },
  'Short de combat': { label: 'شورت قتال', badge: 'شورت قتال' },
  'Tenue d’entraînement': { label: 'بدلة التدريب', badge: 'بدلة تدريب' },
  "Tenue d'entraînement": { label: 'بدلة التدريب', badge: 'بدلة تدريب' },
};

export function getCategoryLabel(category: EquipmentCategory | string, lang: Language): string {
  if (lang === 'ar') {
    return CATEGORY_AR[category]?.label || CATEGORY_CONFIG[category]?.label || category;
  }
  return CATEGORY_CONFIG[category]?.label || category;
}

export function getCategoryBadge(category: EquipmentCategory | string, lang: Language): string {
  if (lang === 'ar') {
    return CATEGORY_AR[category]?.badge || CATEGORY_CONFIG[category]?.badge || category;
  }
  return CATEGORY_CONFIG[category]?.badge || category;
}

export function getPaymentLabel(method: string, lang: Language): string {
  const map: Record<string, { fr: string; ar: string }> = {
    cash: { fr: 'Espèces', ar: 'نقداً' },
    card: { fr: 'Carte Bancaire', ar: 'بطاقة بنكية' },
    transfer: { fr: 'Virement', ar: 'تحويل بنكي' },
    autre: { fr: 'Autre', ar: 'أخرى' },
  };
  return map[method]?.[lang] || method;
}

export function getMonthShortNames(lang: Language): string[] {
  if (lang === 'ar') {
    return ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
  }
  return ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
}

export function getMonthFullNames(lang: Language): string[] {
  if (lang === 'ar') {
    return [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ];
  }
  return [
    'Janvier',
    'Février',
    'Mars',
    'Avril',
    'Mai',
    'Juin',
    'Juillet',
    'Août',
    'Septembre',
    'Octobre',
    'Novembre',
    'Décembre',
  ];
}

export function getAuditActionLabel(action: AuditAction, lang: Language): string {
  const labels: Record<AuditAction, { fr: string; ar: string }> = {
    create: { fr: 'Ajout', ar: 'إضافة' },
    update: { fr: 'Modification', ar: 'تعديل' },
    delete: { fr: 'Suppression', ar: 'حذف' },
    restore: { fr: 'Restauration', ar: 'استعادة' },
    stock_adjust: { fr: 'Ajustement Stock', ar: 'تعديل المخزون' },
    sale: { fr: 'Vente', ar: 'بيع' },
    batch_sale: { fr: 'Vente Panier', ar: 'بيع سلة' },
    pack_sale: { fr: 'Vente Pack', ar: 'بيع حزمة' },
    refund: { fr: 'Annulation Vente', ar: 'إلغاء بيع' },
    expense_add: { fr: 'Ajout Dépense', ar: 'إضافة مصروف' },
    expense_import: { fr: 'Import Achats', ar: 'استيراد مشتريات' },
    expense_delete: { fr: 'Suppression Dépense', ar: 'حذف مصروف' },
    monthly_adjust: { fr: 'Ajustement Mensuel', ar: 'تعديل شهري' },
    cash_calibrate: { fr: 'Calibrage Caisse', ar: 'معايرة الصندوق' },
    backup_import: { fr: 'Import Backup', ar: 'استيراد نسخة احتياطية' },
    db_reset: { fr: 'Réinitialisation DB', ar: 'إعادة ضبط القاعدة' },
  };
  return labels[action]?.[lang] || action;
}

export function getAuditEntityLabel(entityType: AuditEntityType, lang: Language): string {
  const labels: Record<AuditEntityType, { fr: string; ar: string }> = {
    equipment: { fr: 'Équipement', ar: 'معدة' },
    sale: { fr: 'Vente', ar: 'مبيعة' },
    pack: { fr: 'Pack', ar: 'حزمة' },
    expense: { fr: 'Dépense', ar: 'مصروف' },
    monthly_income: { fr: 'Revenu Mensuel', ar: 'دخل شهري' },
    cash_config: { fr: 'Caisse', ar: 'الصندوق' },
    database: { fr: 'Base de Données', ar: 'قاعدة البيانات' },
  };
  return labels[entityType]?.[lang] || entityType;
}

export function formatLocaleDate(
  isoDate: string | Date,
  lang: Language,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(d.getTime())) return String(isoDate);
  const locale = lang === 'ar' ? 'ar-MA' : 'fr-FR';
  return d.toLocaleDateString(
    locale,
    options || { day: '2-digit', month: 'short', year: 'numeric' }
  );
}

export function formatLocaleDateTime(isoDate: string | Date, lang: Language): string {
  const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(d.getTime())) return String(isoDate);
  const locale = lang === 'ar' ? 'ar-MA' : 'fr-FR';
  return d.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

interface LanguageContextValue {
  lang: Language;
  isAr: boolean;
  dir: 'ltr' | 'rtl';
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  tr: (fr: string, ar: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'fr',
  isAr: false,
  dir: 'ltr',
  setLang: () => {},
  toggleLang: () => {},
  tr: (fr) => fr,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('fr');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ar' || saved === 'fr') {
        setLangState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === 'fr' ? 'ar' : 'fr';
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const tr = useCallback(
    (fr: string, ar: string) => (lang === 'ar' ? ar : fr),
    [lang]
  );

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isAr: lang === 'ar',
        dir: lang === 'ar' ? 'rtl' : 'ltr',
        setLang,
        toggleLang,
        tr,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
