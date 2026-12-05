import React from 'react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const styles =
          toast.type === 'success'
            ? { bg: 'bg-emerald-950 border-emerald-700 text-emerald-50', icon: CheckCircle2, ic: 'text-emerald-400' }
            : toast.type === 'error'
            ? { bg: 'bg-red-950 border-red-700 text-red-50', icon: AlertCircle, ic: 'text-red-400' }
            : toast.type === 'warning'
            ? { bg: 'bg-amber-950 border-amber-700 text-amber-50', icon: AlertTriangle, ic: 'text-amber-400' }
            : { bg: 'bg-stone-900 border-stone-700 text-stone-50', icon: Info, ic: 'text-blue-400' };
        const Icon = styles.icon;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-2xl flex items-start gap-3 ${styles.bg}`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${styles.ic}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold">{toast.title}</div>
              {toast.description && <div className="text-[11px] opacity-80 mt-0.5">{toast.description}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
