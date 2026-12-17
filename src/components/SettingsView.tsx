'use client';

import React, { useState, useEffect } from 'react';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  FileCode,
  Cloud,
  Server,
  Sparkles,
  ExternalLink,
  Languages,
  Activity,
} from 'lucide-react';
import {
  Equipment,
  Sale,
  EquipmentPack,
  DeletionLog,
  MonthlyIncomeRecord,
  InventoryExpense,
  DatabaseAuditLog,
} from '@/types/inventory';
import { CurrencyCode, CURRENCY_CONFIG } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';

interface SettingsViewProps {
  equipment: Equipment[];
  sales: Sale[];
  packs?: EquipmentPack[];
  deletions?: DeletionLog[];
  monthlyIncomes?: MonthlyIncomeRecord[];
  expenses?: InventoryExpense[];
  auditLogs?: DatabaseAuditLog[];
  onOpenAuditLogs?: () => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  onResetDatabase: () => Promise<void>;
  onImportDatabase: (data: {
    equipment: Equipment[];
    sales: Sale[];
    packs?: EquipmentPack[];
    deletions?: DeletionLog[];
    monthlyIncomes?: MonthlyIncomeRecord[];
    expenses?: InventoryExpense[];
    auditLogs?: DatabaseAuditLog[];
  }) => Promise<void>;
}

export default function SettingsView({
  equipment,
  sales,
  packs = [],
  deletions = [],
  monthlyIncomes = [],
  expenses = [],
  auditLogs = [],
  onOpenAuditLogs,
  currency,
  setCurrency,
  onResetDatabase,
  onImportDatabase,
}: SettingsViewProps) {
  const { lang, setLang, tr } = useLanguage();
  const [activeJsonTab, setActiveJsonTab] = useState<'inventory' | 'sales' | 'monthly_incomes' | 'expenses' | 'audit_logs'>('inventory');
  const [resetting, setResetting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [storageStatus, setStorageStatus] = useState<{ provider: string; isCloud: boolean } | null>(null);

  useEffect(() => {
    fetch('/api/storage-status')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setStorageStatus({ provider: data.provider, isCloud: data.isCloud });
        }
      })
      .catch(() => {});
  }, []);

  const handleDownloadBackup = () => {
    try {
      const payload = {
        version: '2.2',
        exportedAt: new Date().toISOString(),
        equipment,
        sales,
        packs,
        deletions,
        monthlyIncomes,
        expenses,
        auditLogs,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kickboxing-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      window.open('/api/backup', '_blank');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed.equipment || !Array.isArray(parsed.equipment)) {
          alert(
            tr(
              'Format JSON non valide : le tableau "equipment" est requis.',
              'صيغة ملف JSON غير صالحة: المصفوفة "equipment" مطلوبة.'
            )
          );
          return;
        }
        await onImportDatabase(parsed);
        setSuccessMsg(
          tr(
            'Base de données restaurée avec succès depuis le fichier JSON !',
            'تمت استعادة قاعدة البيانات بنجاح من ملف JSON!'
          )
        );
        setTimeout(() => setSuccessMsg(null), 4000);
      } catch (err: any) {
        alert(
          tr('Erreur lors du traitement du fichier JSON: ', 'خطأ أثناء معالجة ملف JSON: ') + err.message
        );
      }
    };
    reader.readAsText(file);
  };

  const handleReset = async () => {
    const confirmed = window.confirm(
      tr(
        'Voulez-vous vraiment réinitialiser la base de données avec la liste d’équipements Kickboxing initiale ?\nToutes les modifications manuelles seront remplacées.',
        'هل تريد حقاً إعادة ضبط قاعدة البيانات إلى قائمة معدات الكيك بوكسينغ الأولية؟\nسيتم استبدال جميع التعديلات اليدوية.'
      )
    );
    if (!confirmed) return;

    setResetting(true);
    try {
      await onResetDatabase();
      setSuccessMsg(
        tr(
          'Données réinitialisées au stock de kickboxing d’origine !',
          'تمت إعادة ضبط البيانات إلى مخزون الكيك بوكسينغ الأصلي!'
        )
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(tr('Erreur: ', 'خطأ: ') + err.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn text-slate-900">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <Database className="w-6 h-6 text-blue-600" />
          <span>{tr('Gestion de la Base de Données & Paramètres', 'إدارة قاعدة البيانات والإعدادات')}</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          {tr(
            'Persistance des données, sauvegardes JSON, import/export, langue et devises',
            'حفظ البيانات، النسخ الاحتياطي بصيغة JSON، الاستيراد والتصدير، اللغة والعملات'
          )}
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 shadow-sm font-semibold">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Cloud & Storage Status Banner */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold shrink-0 ${
              storageStatus?.isCloud
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-sm'
                : 'bg-blue-50 text-blue-600 border border-blue-200 shadow-sm'
            }`}>
              {storageStatus?.isCloud ? <Cloud className="w-6 h-6" /> : <Server className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-slate-900">
                  {tr('Moteur de Stockage :', 'محرك التخزين:')} {storageStatus?.provider || tr('Chargement...', 'جارٍ التحميل...')}
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  storageStatus?.isCloud
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {storageStatus?.isCloud
                    ? tr('🟢 Cloud Sync', '🟢 مزامنة سحابية')
                    : tr('⚡ Hybride (Local & Hosted)', '⚡ هجين (محلي وسحابي)')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {storageStatus?.isCloud
                  ? tr(
                      'Vos données sont sauvegardées en temps réel dans votre base de données Cloud et synchronisées sur tous vos appareils.',
                      'يتم حفظ بياناتك في الوقت الفعلي في قاعدة البيانات السحابية ومزامنتها عبر جميع أجهزتك.'
                    )
                  : tr(
                      "Vos modifications sont enregistrées immédiatement dans votre navigateur et le serveur. Vous pouvez éditer l'application en ligne sans restriction.",
                      'يتم حفظ تعديلاتك فوراً في المتصفح والخادم. يمكنك التعديل على التطبيق بدون قيود.'
                    )}
              </p>
            </div>
          </div>

          {onOpenAuditLogs && (
            <button
              type="button"
              onClick={onOpenAuditLogs}
              className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-black transition-all shadow-sm shrink-0 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              <span>{tr('Journal des Transactions DB', 'سجل معاملات قاعدة البيانات')}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px]">
                {auditLogs.length}
              </span>
            </button>
          )}
        </div>

        {/* Free Cloud Database Setup Instructions (Collapsible) */}
        {!storageStatus?.isCloud && (
          <details className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 group">
            <summary className="cursor-pointer text-xs font-bold text-slate-700 hover:text-blue-600 flex items-center justify-between list-none">
              <span className="flex items-center gap-1.5 font-black text-blue-700">
                <Sparkles className="w-4 h-4" />
                {tr(
                  'Comment activer la synchronisation Cloud gratuite (Upstash Redis) en 3 clics sur Vercel ?',
                  'كيف تفعّل المزامنة السحابية المجانية (Upstash Redis) في 3 نقرات على Vercel؟'
                )}
              </span>
              <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="pt-3 mt-2 border-t border-slate-200 text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                {tr(
                  'Pour synchroniser vos modifications entre plusieurs téléphones ou ordinateurs, Vercel propose une base de données Redis gratuite (Upstash) intégrée :',
                  'لمزامنة تعديلاتك بين عدة هواتف أو حواسيب، يوفر Vercel قاعدة بيانات Redis مجانية (Upstash) مدمجة:'
                )}
              </p>
              <ol className="list-decimal list-inside space-y-1 font-medium pl-1 text-slate-700">
                <li>
                  {tr('Allez sur le tableau de bord de votre projet sur ', 'انتقل إلى لوحة تحكم مشروعك على ')}
                  <strong>vercel.com</strong>.
                </li>
                <li>
                  {tr("Cliquez sur l'onglet ", 'اضغط على تبويب ')}
                  <strong>Storage</strong>
                  {tr(' en haut.', ' في الأعلى.')}
                </li>
                <li>
                  {tr('Cliquez sur ', 'اضغط على ')}
                  <strong>Create Database</strong>
                  {tr(', choisissez ', ' واختر ')}
                  <strong>KV (Upstash Redis)</strong>
                  {tr(' et confirmez.', ' ثم أكّد.')}
                </li>
                <li>
                  {tr('Cliquez sur ', 'اضغط على ')}
                  <strong>Connect to Project</strong>
                  {tr('. Vercel ajoute automatiquement les clés de connexion !', '. سيضيف Vercel مفاتيح الاتصال تلقائياً!')}
                </li>
              </ol>
              <p className="text-slate-500 text-[11px] pt-1">
                {tr(
                  "Dès la reconnexion, l'application passera automatiquement au statut 🟢 Cloud Sync sans aucune manipulation de code !",
                  'بمجرد إعادة الاتصال، سينتقل التطبيق تلقائياً إلى حالة 🟢 مزامنة سحابية بدون أي تعديل برمجي!'
                )}
              </p>
            </div>
          </details>
        )}
      </div>

      {/* Language Switcher (FR / العربية) */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
        <div className="flex items-center gap-2 mb-1">
          <Languages className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">
            {tr("Langue de l'interface", 'لغة الواجهة')}
          </h3>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          {tr(
            "Basculez instantanément entre le français et l'arabe (avec adaptation automatique droite-à-gauche RTL).",
            'بدّل فوراً بين اللغة العربية والفرنسية (مع تفعيل تلقائي لاتجاه الكتابة من اليمين إلى اليسار RTL).'
          )}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setLang('fr')}
            className={`p-4 rounded-xl border text-start transition-all cursor-pointer flex items-center justify-between ${
              lang === 'fr'
                ? 'bg-blue-50 text-blue-900 border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div>
              <div className="text-sm font-black">Français</div>
              <div className="text-xs text-slate-500 mt-0.5 font-semibold">
                {tr('Interface standard (Gauche → Droite)', 'الواجهة الفرنسية (من اليسار إلى اليمين)')}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-black text-blue-700">
              FR
            </span>
          </button>

          <button
            type="button"
            onClick={() => setLang('ar')}
            className={`p-4 rounded-xl border text-start transition-all cursor-pointer flex items-center justify-between ${
              lang === 'ar'
                ? 'bg-blue-50 text-blue-900 border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div>
              <div className="text-sm font-black">العربية</div>
              <div className="text-xs text-slate-500 mt-0.5 font-semibold">
                {tr('Interface arabe complète (RTL)', 'الواجهة العربية الكاملة (من اليمين إلى اليسار)')}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-black text-blue-700">
              AR
            </span>
          </button>
        </div>
      </div>

      {/* Grid: Actions & Configuration */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Export JSON Card */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mb-3">
              <Download className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {tr('Sauvegarde Complète JSON', 'نسخة احتياطية كاملة JSON')}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Téléchargez un fichier JSON contenant tout votre inventaire actuel, vos ventes et le journal des transactions.',
                'حمّل ملف JSON يحتوي على كامل المخزون الحالي والمبيعات وسجل معاملات قاعدة البيانات.'
              )}
            </p>
          </div>
          <button
            onClick={handleDownloadBackup}
            className="mt-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-500/20 active:scale-95 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{tr('Télécharger backup.json', 'تحميل backup.json')}</span>
          </button>
        </div>

        {/* Import JSON Card */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {tr('Restaurer un fichier JSON', 'استعادة ملف JSON')}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Importez un fichier JSON sauvegardé pour restaurer ou mettre à jour le catalogue de matériels.',
                'استورد ملف JSON محفوظاً لاستعادة أو تحديث كتالوج المعدات.'
              )}
            </p>
          </div>
          <label className="mt-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all border border-slate-200 cursor-pointer active:scale-95 shadow-sm">
            <Upload className="w-4 h-4 text-slate-600" />
            <span>{tr('Sélectionner un JSON', 'اختيار ملف JSON')}</span>
            <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* Reset Database Card */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-3">
              <RotateCcw className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {tr('Réinitialiser les Données', 'إعادة ضبط البيانات')}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Remet à zéro l’inventaire avec le stock officiel kickboxing (Venum, Pakka, Fairtex, Baklee, BS, etc.).',
                'يعيد المخزون إلى الوضع الافتراضي الأصلي لمعدات الكيك بوكسينغ (Venum، Pakka، Fairtex، Baklee، BS...).'
              )}
            </p>
          </div>
          <button
            onClick={handleReset}
            disabled={resetting}
            className="mt-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-md shadow-rose-500/20 disabled:opacity-40 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>
              {resetting
                ? tr('Réinitialisation...', 'جارٍ إعادة الضبط...')
                : tr('Restaurer Matériel Initial', 'استعادة المخزون الأولي')}
            </span>
          </button>
        </div>
      </div>

      {/* Currency Preference */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5">
        <h3 className="text-sm font-bold text-slate-900 mb-1">
          {tr('Devise d’Affichage', 'عملة العرض')}
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          {tr(
            'Choisissez la devise pour l’affichage des prix, des coûts d’achat, des marges et du chiffre d’affaires.',
            'اختر العملة لعرض الأسعار وتكاليف الشراء وهوامش الربح ورقم المعاملات.'
          )}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((c) => (
            <button
              key={c}
              onClick={() => setCurrency(c)}
              className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer ${
                currency === c
                  ? 'bg-blue-50 text-blue-900 border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="text-xs font-bold">{CURRENCY_CONFIG[c].label}</div>
              <div className="text-xs text-slate-500 mt-1 font-semibold">
                {tr('Symbole:', 'الرمز:')} {CURRENCY_CONFIG[c].symbol}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Live JSON Inspector (Collapsible for advanced users only) */}
      <details className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 group">
        <summary className="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center justify-between list-none">
          <div className="flex items-center gap-2">
            <FileCode className="w-4 h-4 text-blue-600" />
            <span className="font-bold text-slate-700">
              {tr(
                'Outils informatiques avancés (Afficher les fichiers JSON bruts)',
                'أدوات متقدمة (عرض ملفات JSON الخام)'
              )}
            </span>
          </div>
          <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">▼</span>
        </summary>

        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-slate-600 font-medium">
              {tr('Contenu brut stocké dans le fichier :', 'المحتوى الخام المخزن في الملف:')}
            </span>
            <div className="flex items-center flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs gap-1">
              <button
                onClick={() => setActiveJsonTab('inventory')}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeJsonTab === 'inventory' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Stock', 'المخزون')} ({equipment.length})
              </button>
              <button
                onClick={() => setActiveJsonTab('sales')}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeJsonTab === 'sales' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Ventes', 'المبيعات')} ({sales.length})
              </button>
              <button
                onClick={() => setActiveJsonTab('monthly_incomes')}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeJsonTab === 'monthly_incomes' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Revenus Mensuels', 'المداخيل الشهرية')} ({monthlyIncomes.length})
              </button>
              <button
                onClick={() => setActiveJsonTab('expenses')}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeJsonTab === 'expenses' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Achats', 'المشتريات')} ({expenses.length})
              </button>
              <button
                onClick={() => setActiveJsonTab('audit_logs')}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeJsonTab === 'audit_logs' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Journal DB', 'سجل المعاملات')} ({auditLogs.length})
              </button>
            </div>
          </div>

          <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 max-h-80 overflow-y-auto text-xs font-mono text-slate-200" dir="ltr">
            <pre>
              {JSON.stringify(
                activeJsonTab === 'inventory'
                  ? equipment.slice(0, 10)
                  : activeJsonTab === 'sales'
                  ? sales.slice(0, 10)
                  : activeJsonTab === 'expenses'
                  ? expenses.slice(0, 15)
                  : activeJsonTab === 'audit_logs'
                  ? auditLogs.slice(0, 15)
                  : monthlyIncomes.slice(0, 12),
                null,
                2
              )}
            </pre>
            <div className="mt-2 text-xs text-slate-400 italic">
              {tr(
                `(Affichage des premiers éléments - Sauvegardé automatiquement dans data/${activeJsonTab}.json)`,
                `(عرض العناصر الأولى - يتم الحفظ تلقائياً في data/${activeJsonTab}.json)`
              )}
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
