'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export default function Toast({ toasts, onDismiss }: ToastProps) {
  const { isAr } = useLanguage();
  if (toasts.length === 0) return null;

  return (
    <div className={`fixed bottom-5 ${isAr ? 'left-5' : 'right-5'} z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none`}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg backdrop-blur-md animate-fadeIn ${
            toast.type === 'success'
              ? 'bg-[#14171E] border-sky-400/35 text-sky-100 shadow-sky-500/15 ring-1 ring-sky-400/20'
              : toast.type === 'error'
              ? 'bg-[#14171E] border-rose-400/35 text-rose-100 shadow-rose-500/10 ring-1 ring-rose-400/20'
              : 'bg-[#14171E] border-sky-400/35 text-white shadow-blue-500/10 ring-1 ring-sky-400/20'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-sky-400 flex-shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-sky-400 flex-shrink-0" />}
            <span className="text-xs font-bold">{toast.message}</span>
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            className="text-slate-400 hover:text-slate-200 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
