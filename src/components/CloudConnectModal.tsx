'use client';

import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
  Zap,
  Lock,
  ArrowRight,
  Database,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface CloudConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  isCloud: boolean;
  currentProvider: string;
  onCloudConfigured: () => void;
}

export default function CloudConnectModal({
  isOpen,
  onClose,
  isCloud,
  currentProvider,
  onCloudConfigured,
}: CloudConnectModalProps) {
  const { isAr, tr } = useLanguage();
  const [upstashUrl, setUpstashUrl] = useState('');
  const [upstashToken, setUpstashToken] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isLockedByEnv, setIsLockedByEnv] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetch('/api/storage-status')
        .then((r) => r.json())
        .then((d) => {
          if (d && d.isLockedByEnv) {
            setIsLockedByEnv(true);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    if (!upstashUrl.trim() || !upstashToken.trim()) {
      setTestResult({
        success: false,
        message: tr(
          'Veuillez saisir à la fois l’URL et le Token REST d’Upstash.',
          'يرجى إدخال كل من رابط URL ورمز REST Token الخاص بـ Upstash.'
        ),
      });
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const res = await fetch('/api/storage-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          url: upstashUrl.trim(),
          token: upstashToken.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setTestResult({
          success: true,
          message: tr(
            '🔵 Connexion Upstash Cloud validée avec succès ! Vous pouvez maintenant l’activer.',
            '🔵 تم التحقق من اتصال Upstash السحابي بنجاح! يمكنك تفعيله الآن.'
          ),
        });
      } else {
        setTestResult({
          success: false,
          message: `❌ ${data.error || tr('Impossible de joindre la base Upstash.', 'تعذر الاتصال بقاعدة بيانات Upstash.')}`,
        });
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: `❌ ${tr('Erreur de communication :', 'خطأ في الاتصال:')} ${err.message}`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveAndSync = async () => {
    if (!upstashUrl.trim() || !upstashToken.trim()) {
      setTestResult({
        success: false,
        message: tr(
          'Veuillez saisir à la fois l’URL et le Token REST.',
          'يرجى إدخال كل من رابط URL ورمز REST Token.'
        ),
      });
      return;
    }

    setSaving(true);
    setTestResult(null);

    try {
      const res = await fetch('/api/storage-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          url: upstashUrl.trim(),
          token: upstashToken.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setTestResult({
          success: true,
          message: tr(
            '🚀 Base Cloud Upstash activée et inventaire synchronisé !',
            '🚀 تم تفعيل قاعدة Upstash السحابية ومزامنة المخزون بنجاح!'
          ),
        });
        onCloudConfigured();
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setTestResult({
          success: false,
          message: `❌ ${data.error || tr('Erreur lors de l’enregistrement.', 'خطأ أثناء الحفظ.')}`,
        });
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: `❌ ${tr('Erreur :', 'خطأ:')} ${err.message}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (
      !confirm(
        tr(
          'Voulez-vous déconnecter la base Cloud et repasser en mode stockage local ?',
          'هل تريد قطع الاتصال بقاعدة البيانات السحابية والعودة إلى التخزين المحلي؟'
        )
      )
    )
      return;

    try {
      await fetch('/api/storage-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect' }),
      });
      onCloudConfigured();
      onClose();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#14171E] border-2 border-sky-400/25 rounded-3xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 sm:p-7 space-y-6 text-white animate-scaleUp">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/12 text-sky-400 flex items-center justify-center border border-sky-400/20 shadow-sm shrink-0">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">
                {tr('Base de Données Cloud (100% Gratuite)', 'قاعدة بيانات سحابية (مجانية 100%)')}
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                {tr(
                  'Permet de sauvegarder vos modifications en direct sur l’application hébergée et de synchroniser tous vos appareils.',
                  'تتيح حفظ تعديلاتك مباشرة على التطبيق المستضاف ومزامنة جميع أجهزتك في الوقت الفعلي.'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-white/[0.08] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Status Pill */}
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
            isCloud
              ? 'bg-sky-500/12 border-sky-400/25 text-sky-100'
              : 'bg-sky-500/10 border-sky-400/25 text-sky-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-3 h-3 rounded-full shrink-0 ${
                isCloud ? 'bg-sky-400 animate-pulse' : 'bg-blue-500'
              }`}
            />
            <div>
              <span className="text-xs font-black uppercase tracking-wider block">
                {isCloud
                  ? tr('🔵 Mode Cloud Actif', '🔵 الوضع السحابي نشط')
                  : tr('⚡ Mode Local & Navigateur', '⚡ الوضع المحلي والمتصفح')}
              </span>
              <span className="text-xs font-medium opacity-80">
                {tr('Fournisseur :', 'المزود:')} {currentProvider}
              </span>
            </div>
          </div>

          {isCloud && !isLockedByEnv && (
            <button
              onClick={handleDisconnect}
              className="text-xs font-bold text-rose-400 hover:text-rose-300 px-3 py-1.5 rounded-xl hover:bg-rose-500/15 transition-colors cursor-pointer border border-rose-400/25"
            >
              {tr('Déconnecter', 'قطع الاتصال')}
            </button>
          )}

          {isLockedByEnv && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-300 text-xs font-black border border-sky-400/35 shadow-sm">
              <Lock className="w-3.5 h-3.5" />
              <span>{tr('Protégé Serveur', 'محمي على الخادم')}</span>
            </div>
          )}
        </div>

        {/* Security badge if locked by environment */}
        {isLockedByEnv && (
          <div className="p-4 rounded-2xl bg-sky-500/12 border-2 border-sky-400/25 text-sky-200 text-xs font-medium space-y-1.5 shadow-sm">
            <div className="flex items-center gap-2 font-black text-sky-100 uppercase tracking-wider">
              <Lock className="w-4 h-4 text-sky-400" />
              <span>{tr('Sécurité Maximale Activée', 'الحماية القصوى مفعّلة')}</span>
            </div>
            <p className="leading-relaxed">
              {tr(
                'Votre base Cloud est connectée et protégée par les variables d’environnement du serveur. Les accès sont strictement sécurisés et ne peuvent être altérés depuis le navigateur.',
                'قاعدة بياناتك السحابية متصلة ومحمية عبر متغيرات البيئة على الخادم. مفاتيح الوصول مؤمّنة تماماً ولا يمكن تعديلها من المتصفح.'
              )}
            </p>
          </div>
        )}

        {/* Recommendation box */}
        <div className="p-4 rounded-2xl bg-[#0F1218] border border-white/[0.08] space-y-2 text-xs text-slate-400">
          <div className="flex items-center gap-2 text-sky-400 font-black text-xs uppercase tracking-wider">
            <Zap className="w-4 h-4" />
            <span>
              {tr(
                'Pourquoi Upstash Redis est la meilleure option gratuite ?',
                'لماذا يُعد Upstash Redis أفضل خيار مجاني؟'
              )}
            </span>
          </div>
          <p className="leading-relaxed font-medium">
            • <strong>{tr('100% Gratuit à vie', 'مجاني 100% مدى الحياة')}</strong>{' '}
            {tr(
              '(10 000 requêtes par jour offertes, aucune carte bancaire requise).',
              '(10,000 طلب مجاني يومياً دون الحاجة لبطاقة بنكية).'
            )}
            <br />• <strong>{tr('Ultra rapide', 'سريع جداً')}</strong> :{' '}
            {tr(
              'vos ajouts et modifications de matériel sur la page inventaire s’enregistrent en moins de 15 millisecondes.',
              'يتم حفظ إضافاتك وتعديلاتك في صفحة المخزون في أقل من 15 ميلي ثانية.'
            )}
            <br />• <strong>{tr('Zéro maintenance', 'بدون صيانة')}</strong> :{' '}
            {tr(
              'aucune table SQL complexe à créer, vos données sont sauvegardées instantanément.',
              'لا حاجة لإنشاء جداول SQL معقدة، يتم حفظ بياناتك فورياً.'
            )}
          </p>
        </div>

        {!isLockedByEnv && (
          <>
            {/* Method 1: Automatic on Vercel */}
            <div className="border border-white/[0.08] rounded-2xl p-4 space-y-3 bg-[#14171E] shadow-sm">
              <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-200">
                <span className="w-5 h-5 rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
                <span>
                  {tr(
                    'Méthode 1 : Automatique en 1 clic sur Vercel (Recommandé)',
                    'الطريقة 1: تلقائياً بنقرة واحدة على Vercel (موصى به)'
                  )}
                </span>
              </div>
              <ol className={`text-xs text-slate-400 space-y-1.5 list-decimal font-medium leading-relaxed ${isAr ? 'pr-6' : 'pl-6'}`}>
                <li>
                  {tr('Sur votre tableau de bord ', 'في لوحة تحكم ')}
                  <strong>Vercel</strong>
                  {tr(', ouvrez votre projet ', '، افتح مشروعك ')}
                  <code>invant</code>.
                </li>
                <li>
                  {tr('Cliquez sur l’onglet ', 'اضغط على تبويب ')}
                  <strong>Storage</strong>
                  {tr(' puis ', ' ثم ')}
                  <strong>Create Database</strong> {isAr ? '←' : '→'}{' '}
                  {tr('choisissez ', 'اختر ')}
                  <strong>KV (Upstash)</strong>.
                </li>
                <li>
                  {tr('Cliquez sur ', 'اضغط على ')}
                  <strong>Connect</strong>
                  {tr(
                    '. Vercel relie automatiquement la base cloud gratuite sans copier aucun code !',
                    '. سيقوم Vercel بربط القاعدة السحابية المجانية تلقائياً بدون نسخ أي كود!'
                  )}
                </li>
              </ol>
            </div>

            {/* Method 2: Direct Credentials Form */}
            <div className="border-2 border-sky-400/25 rounded-2xl p-4 sm:p-5 space-y-4 obsidian-featured-blue shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-sky-200">
                  <span className="w-5 h-5 rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white flex items-center justify-center text-[10px]">2</span>
                  <span>
                    {tr(
                      'Méthode 2 : Connexion directe avec vos identifiants Upstash',
                      'الطريقة 2: اتصال مباشر باستخدام بيانات Upstash الخاصة بك'
                    )}
                  </span>
                </div>
                <a
                  href="https://console.upstash.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-sky-400 hover:text-sky-200 flex items-center gap-1 hover:underline"
                >
                  <span>{tr('Créer une base gratuite sur upstash.com', 'إنشاء قاعدة مجانية على upstash.com')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-black text-slate-300 uppercase tracking-wider mb-1">
                UPSTASH_REDIS_REST_URL :
              </label>
              <input
                type="text"
                dir="ltr"
                value={upstashUrl}
                onChange={(e) => setUpstashUrl(e.target.value)}
                placeholder="ex: https://usable-cougar-12345.upstash.io"
                className="w-full bg-[#14171E] border border-white/[0.12] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-400 shadow-inner"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-slate-300 uppercase tracking-wider mb-1">
                UPSTASH_REDIS_REST_TOKEN :
              </label>
              <input
                type="password"
                dir="ltr"
                value={upstashToken}
                onChange={(e) => setUpstashToken(e.target.value)}
                placeholder="ex: AX-cASQgZTRhYTM0..."
                className="w-full bg-[#14171E] border border-white/[0.12] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-400 shadow-inner"
              />
            </div>

            {testResult && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  testResult.success
                    ? 'bg-sky-500/12 border-sky-400/25 text-sky-300'
                    : 'bg-rose-500/12 border-rose-400/25 text-rose-300'
                }`}
              >
                {testResult.message}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing || saving}
                className="px-4 py-2 rounded-xl bg-[#181C25] hover:bg-white/[0.14] text-slate-200 font-bold text-xs transition-colors cursor-pointer border border-white/[0.08] flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                <span>
                  {testing
                    ? tr('Test en cours...', 'جارٍ الاختبار...')
                    : tr('1. Tester la connexion', '1. اختبار الاتصال')}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndSync}
                disabled={saving || testing}
                className="px-4 py-2 rounded-xl btn-blue-gradient font-black text-xs transition-colors cursor-pointer shadow-md shadow-sky-500/30 flex items-center gap-1.5 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? tr('Activation & Synchronisation...', 'جارٍ التفعيل والمزامنة...')
                    : tr('2. Activer & Synchroniser l’Inventaire', '2. تفعيل ومزامنة المخزون')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </>
    )}

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-white/[0.06] pt-4">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#181C25] hover:bg-white/[0.14] text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            {tr('Fermer', 'إغلاق')}
          </button>
        </div>
      </div>
    </div>
  );
}
