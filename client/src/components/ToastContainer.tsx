import React from 'react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-5 sm:right-5 z-[70] flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none pb-safe-sm sm:pb-0">
      {toasts.map((toast) => {
        const styles =
          toast.type === 'success'
            ? { ring: 'border-emerald-500/30', bar: 'bg-emerald-400', icon: CheckCircle2, ic: 'text-emerald-400' }
            : toast.type === 'error'
            ? { ring: 'border-rose-500/35', bar: 'bg-rose-400', icon: AlertCircle, ic: 'text-rose-400' }
            : toast.type === 'warning'
            ? { ring: 'border-amber-400/35', bar: 'bg-[#d49b57]', icon: AlertTriangle, ic: 'text-[#d49b57]' }
            : { ring: 'border-white/12', bar: 'bg-sky-400', icon: Info, ic: 'text-sky-400' };
        const Icon = styles.icon;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-[#121216]/92 backdrop-blur-xl text-zinc-100 px-4 py-3 shadow-float flex items-start gap-3 animate-toast-in ${styles.ring}`}
          >
            <span className={`absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-full ${styles.bar}`} />
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${styles.ic}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold leading-snug">{toast.title}</div>
              {toast.description && <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{toast.description}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
