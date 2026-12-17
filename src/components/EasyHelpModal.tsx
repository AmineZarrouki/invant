'use client';

import React from 'react';
import {
  X,
  HelpCircle,
  ShoppingBag,
  Package,
  PlusCircle,
  TrendingUp,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface EasyHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: 'dashboard' | 'inventory' | 'pos' | 'sales' | 'settings') => void;
  onOpenAddModal: () => void;
}

export default function EasyHelpModal({
  isOpen,
  onClose,
  onNavigate,
  onOpenAddModal,
}: EasyHelpModalProps) {
  const { isAr, tr } = useLanguage();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn overflow-y-auto">
      <div className="bg-[#14171E] border border-white/[0.08] rounded-3xl w-full max-w-2xl shadow-2xl my-6 overflow-hidden text-white animate-scaleUp ring-1 ring-white/[0.08]">
        {/* Header */}
        <div className="px-6 py-5 bg-[#0F1218] border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center shadow-sm">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2 flex-wrap">
                <span>{tr('Guide Facile & Rapide', 'الدليل السهل والسريع')}</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/12 text-sky-400 border border-sky-400/25 font-bold">
                  {tr('Pour Tous', 'للجميع')}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                {tr(
                  "Vous n'avez pas besoin d'être un expert en informatique. Tout est prévu pour être le plus simple possible !",
                  'لست بحاجة لأن تكون خبيراً في التقنية. كل شيء مصمم ليكون بسيطاً وسهل الاستخدام!'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Card 1: Vendre */}
          <div className="p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] flex gap-4 items-start hover:border-sky-400/50 transition-all">
            <div className="w-12 h-12 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-sm font-black text-white">
                  {tr('1. Encaisser une vente en 2 clics', '1. تسجيل عملية بيع بنقرتين')}
                </h4>
                <span className="text-xs font-bold text-sky-300 bg-sky-500/12 px-2 py-0.5 rounded-md border border-sky-400/25">
                  {tr('Le plus fréquent', 'الأكثر استخداماً')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {tr(
                  'Un adhérent achète des gants ou des bandes ? Cliquez sur le bouton vert ',
                  'منخرط يشتري قفازات أو أربطة؟ اضغط على الزر الأخضر '
                )}
                <strong className="text-sky-400">{tr('"🛒 Vendre"', '"🛒 بيع"')}</strong>
                {tr(
                  " sur la fiche de l'article ou depuis le tableau de bord. Choisissez la taille et la couleur, puis validez. Le stock diminue automatiquement !",
                  ' على بطاقة المنتج أو من لوحة التحكم. اختر المقاس واللون ثم أكّد. ينقص المخزون تلقائياً!'
                )}
              </p>
              <button
                onClick={() => {
                  onClose();
                  onNavigate('pos');
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-blue-gradient text-xs font-bold transition-all shadow-sm"
              >
                <span>{tr('Aller à la Caisse', 'الذهاب إلى الصندوق')}</span>
                <span>{isAr ? '←' : '→'}</span>
              </button>
            </div>
          </div>

          {/* Card 2: Stock */}
          <div className="p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] flex gap-4 items-start hover:border-sky-400/50 transition-all">
            <div className="w-12 h-12 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-sm font-black text-white">
                  {tr('2. Comprendre les couleurs du stock', '2. فهم ألوان حالة المخزون')}
                </h4>
                <span className="text-xs font-bold text-sky-400 bg-sky-500/12 px-2 py-0.5 rounded-md border border-sky-400/25">
                  {tr('Visuel & Simple', 'بصري وبسيط')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {tr('Dans ', 'في قسم ')}
                <strong className="text-white">{tr('"Mon Stock"', '"المخزون"')}</strong>
                {tr(', chaque matériel a un indicateur couleur très clair :', '، لكل منتج مؤشر لوني واضح جداً:')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2 text-xs">
                <div className="p-2 rounded-lg bg-sky-500/12 border border-sky-400/25 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-sky-400 shrink-0"></span>
                  <span className="font-bold text-sky-300">{tr('🔵 En Stock', '🔵 متوفر')}</span>
                </div>
                <div className="p-2 rounded-lg bg-amber-500/12 border border-amber-400/25 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-amber-400 shrink-0"></span>
                  <span className="font-bold text-amber-300">{tr('🟡 Bientôt épuisé', '🟡 أوشك على النفاد')}</span>
                </div>
                <div className="p-2 rounded-lg bg-rose-500/12 border border-rose-400/25 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-500 shrink-0"></span>
                  <span className="font-bold text-rose-300">{tr('🔴 Rupture (0 pc)', '🔴 نفد المخزون (0)')}</span>
                </div>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                {tr(
                  'Pour ajouter des pièces reçues du fournisseur, cliquez simplement sur ',
                  'لإضافة قطع جديدة مستلمة من المورد، اضغط ببساطة على '
                )}
                <strong className="text-sky-400">{tr('+ Stock', '+ مخزون')}</strong>.
              </p>
            </div>
          </div>

          {/* Card 3: Ajouter du matériel */}
          <div className="p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] flex gap-4 items-start hover:border-sky-400/50 transition-all">
            <div className="w-12 h-12 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center shrink-0">
              <PlusCircle className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-sm font-black text-white">
                  {tr('3. Ajouter un nouvel équipement', '3. إضافة معدات جديدة')}
                </h4>
                <span className="text-xs font-bold text-sky-400 bg-sky-500/12 px-2 py-0.5 rounded-md border border-sky-400/25">
                  {tr("Prêt à l'emploi", 'جاهز للاستخدام')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {tr('Cliquez sur le bouton bleu ', 'اضغط على الزر الأزرق ')}
                <strong className="text-sky-400">{tr('+ Nouveau Matériel', '+ منتج جديد')}</strong>
                {tr(
                  ". Sélectionnez l'icône de l'article (Gants, Protège-tibias, etc.). Les tailles habituelles (10oz, 12oz, M, L...) sont générées automatiquement. Indiquez le prix de vente et c'est terminé !",
                  '. اختر نوع المنتج (قفازات، واقي الساق، إلخ) أو نموذجاً جاهزاً. يتم إنشاء المقاسات الشائعة تلقائياً. أدخل سعر البيع وانتهى الأمر!'
                )}
              </p>
              <button
                onClick={() => {
                  onClose();
                  onOpenAddModal();
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-blue-gradient text-xs font-bold transition-all shadow-sm"
              >
                <span>{tr('Ajouter un article maintenant', 'إضافة منتج الآن')}</span>
                <span>+</span>
              </button>
            </div>
          </div>

          {/* Card 4: Suivi des bénéfices */}
          <div className="p-4 rounded-2xl bg-[#14171E] border border-white/[0.08] shadow-md shadow-black/50 ring-1 ring-white/[0.05] flex gap-4 items-start hover:border-sky-400/50 transition-all">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/12 border border-indigo-400/25 text-indigo-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h4 className="text-sm font-black text-white">
                {tr('4. Vos bénéfices & journal de base de données', '4. حساب الأرباح وسجل قاعدة البيانات')}
              </h4>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {tr(
                  "À chaque vente, l'application calcule automatiquement votre marge nette (Prix de vente - Prix d'achat). De plus, chaque modification dans la base de données est enregistrée dans ",
                  'مع كل عملية بيع يحسب التطبيق صافي الربح تلقائياً (سعر البيع - سعر الشراء). كما يتم تسجيل كل تعديل في قاعدة البيانات داخل '
                )}
                <strong className="text-white">{tr('"Historique → Journal DB"', '"السجل ← سجل المعاملات"')}</strong>
                {tr(' pour vérifier toute erreur éventuelle.', ' للتحقق من أي خطأ محتمل.')}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#0F1218] border-t border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-sky-400" />
            <span>
              {tr(
                'Vos données restent toujours enregistrées en toute sécurité.',
                'تبقى بياناتك محفوظة دائماً بأمان تام.'
              )}
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl btn-blue-gradient text-xs font-black shadow-md shadow-sky-500/30 transition-all active:scale-95"
          >
            {tr("J'ai compris, c'est parti !", 'فهمت، لنبدأ!')}
          </button>
        </div>
      </div>
    </div>
  );
}
