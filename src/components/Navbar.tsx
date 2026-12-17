'use client';

import React from 'react';
import {
  Home,
  Boxes,
  History,
  Plus,
  Flame,
  HelpCircle,
  Lock,
  ShoppingCart,
  Settings,
  Languages,
  Activity,
} from 'lucide-react';
import { CurrencyCode } from '@/lib/currency';
import { InventoryStats } from '@/types/inventory';
import { useLanguage } from '@/lib/i18n';

interface NavbarProps {
  activeTab: 'dashboard' | 'inventory' | 'pos' | 'sales' | 'settings';
  setActiveTab: (tab: 'dashboard' | 'inventory' | 'pos' | 'sales' | 'settings') => void;
  stats: InventoryStats | null;
  currency?: CurrencyCode;
  setCurrency?: (c: CurrencyCode) => void;
  onOpenAddModal: () => void;
  onOpenHelpModal?: () => void;
  onLockSession?: () => void;
  cartItemCount?: number;
  onOpenCart?: () => void;
  auditLogsCount?: number;
  onOpenAuditLogs?: () => void;
}

export default function Navbar({
  activeTab,
  setActiveTab,
  stats,
  onOpenAddModal,
  onOpenHelpModal,
  onLockSession,
  cartItemCount = 0,
  onOpenCart,
  auditLogsCount = 0,
  onOpenAuditLogs,
}: NavbarProps) {
  const { lang, toggleLang, tr } = useLanguage();
  const lowStockCount = stats ? stats.lowStockCount + stats.outOfStockCount : 0;

  const tabs = [
    {
      id: 'dashboard' as const,
      label: tr('Accueil', 'الرئيسية'),
      shortLabel: tr('Accueil', 'الرئيسية'),
      icon: Home,
    },
    {
      id: 'inventory' as const,
      label: tr('Mon Stock', 'المخزون'),
      shortLabel: tr('Stock', 'المخزون'),
      icon: Boxes,
    },
    {
      id: 'sales' as const,
      label: tr('Historique', 'السجل'),
      shortLabel: tr('Historique', 'السجل'),
      icon: History,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#0D1015]/90 backdrop-blur-xl border-b border-white/[0.07] text-slate-200 shadow-[0_8px_32px_rgba(0,0,0,0.65)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20 gap-2">
          {/* Logo & Brand */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-3 text-start group focus:outline-none shrink-0 cursor-pointer"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center shadow-[0_0_24px_-4px_rgba(56,189,248,0.6)] ring-1 ring-sky-300/40 group-hover:scale-105 transition-transform">
              <Flame className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black tracking-wider text-base sm:text-lg uppercase text-white" dir="ltr">
                  KickBox<span className="bg-gradient-to-r from-sky-400 to-blue-500 bg-clip-text text-transparent">Stock</span>
                </span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                  PRO
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block font-medium">
                {tr('Gestion des Équipements & Ventes', 'إدارة المعدات والمبيعات')}
              </p>
            </div>
          </button>

          {/* Desktop Nav Tabs — Obsidian + Luminous Blue Gradient Pill */}
          <nav className="hidden md:flex items-center gap-1.5 bg-[#141820] p-1.5 rounded-2xl border border-white/[0.07]">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white shadow-[0_0_22px_-4px_rgba(56,189,248,0.65)]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.id === 'inventory' && lowStockCount > 0 && (
                    <span className="px-2 py-0.5 text-[11px] font-black rounded-full bg-amber-400 text-slate-950 shadow-sm animate-pulse">
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action Tools */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Language Switcher FR / AR */}
            <button
              onClick={toggleLang}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/25 text-sky-300 font-black text-xs transition-colors cursor-pointer"
              title={tr('Passer en Arabe (العربية)', 'التبديل إلى الفرنسية (Français)')}
            >
              <Languages className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{lang === 'fr' ? 'العربية' : 'FR'}</span>
            </button>

            {/* Quick DB Audit Log Shortcut */}
            {onOpenAuditLogs && (
              <button
                onClick={onOpenAuditLogs}
                className="relative p-2 rounded-xl bg-[#161A22] hover:bg-sky-500/15 border border-white/[0.08] hover:border-sky-400/30 text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
                title={tr(
                  'Journal des transactions DB (vérifier les modifications)',
                  'سجل معاملات قاعدة البيانات (مراجعة التعديلات)'
                )}
              >
                <Activity className="w-4 h-4" />
                {auditLogsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 text-white text-[9px] font-black flex items-center justify-center shadow-[0_0_10px_rgba(56,189,248,0.6)]">
                    {auditLogsCount > 99 ? '99+' : auditLogsCount}
                  </span>
                )}
              </button>
            )}

            {/* Panier Button */}
            {onOpenCart && (
              <button
                onClick={onOpenCart}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  cartItemCount > 0
                    ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white border-sky-300/40 shadow-[0_0_20px_-4px_rgba(56,189,248,0.6)]'
                    : 'bg-[#161A22] hover:bg-white/[0.07] text-slate-300 hover:text-white border-white/[0.08]'
                }`}
                title={tr('Consulter le panier de vente groupée', 'عرض سلة المبيعات المجمّعة')}
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">{tr('Panier', 'السلة')}</span>
                {cartItemCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#0B0E14] text-sky-300 text-[11px] font-black">
                    {cartItemCount}
                  </span>
                )}
              </button>
            )}

            {/* Beginner Quick Guide button */}
            {onOpenHelpModal && (
              <button
                onClick={onOpenHelpModal}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-300 font-bold text-xs transition-colors cursor-pointer"
                title={tr("Comment utiliser l'application ?", 'دليل استخدام التطبيق')}
              >
                <HelpCircle className="w-4 h-4 text-amber-400" />
                <span className="hidden xl:inline">{tr('Guide Facile', 'دليل سريع')}</span>
              </button>
            )}

            {/* Settings Button */}
            <button
              onClick={() => setActiveTab('settings')}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-sky-400 to-blue-600 text-white border-sky-300/40 shadow-[0_0_16px_-3px_rgba(56,189,248,0.6)]'
                  : 'bg-[#161A22] hover:bg-white/[0.07] border-white/[0.08] text-slate-300 hover:text-white'
              }`}
              title={tr('Paramètres & Sauvegardes', 'الإعدادات والنسخ الاحتياطي')}
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Quick Lock Button */}
            {onLockSession && (
              <button
                onClick={onLockSession}
                className="flex items-center gap-1.5 p-2 sm:px-3 py-2 rounded-xl bg-[#161A22] hover:bg-white/[0.07] border border-white/[0.08] text-slate-300 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                title={tr('Verrouiller la session (code PIN)', 'قفل الجلسة (رمز PIN)')}
              >
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span className="hidden xl:inline">{tr('Verrouiller', 'قفل')}</span>
              </button>
            )}

            {/* Big Quick Add Button */}
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-1.5 bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 hover:from-sky-300 hover:via-blue-400 hover:to-indigo-500 text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black shadow-[0_0_24px_-4px_rgba(56,189,248,0.6)] transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span className="hidden lg:inline">{tr('Nouveau Matériel', 'معدة جديدة')}</span>
              <span className="lg:hidden">{tr('Ajouter', 'إضافة')}</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Bar */}
        <div className="md:hidden flex items-center justify-between py-2 border-t border-white/[0.07] text-xs font-bold overflow-x-auto gap-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 text-white font-black shadow-[0_0_16px_-4px_rgba(56,189,248,0.6)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <div className="relative">
                  <Icon className="w-4 h-4" />
                  {tab.id === 'inventory' && lowStockCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center">
                      {lowStockCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px]">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
