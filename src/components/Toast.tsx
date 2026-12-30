import { useEffect } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';

interface ToastProps {
  message: string | null;
  tone?: 'success' | 'error';
  onDismiss: () => void;
}

export function Toast({ message, tone = 'success', onDismiss }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDismiss, tone === 'error' ? 5000 : 3200);
    return () => window.clearTimeout(timer);
  }, [message, tone, onDismiss]);

  if (!message) return null;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
      className="animate-modal-in fixed left-4 right-4 z-[70] flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-900 pl-4 pr-1.5 py-1.5 text-sm font-medium text-white shadow-lg sm:left-auto sm:right-5 sm:max-w-md"
    >
      <div className="flex min-w-0 items-center gap-2.5 py-1.5">
        {tone === 'error' ? (
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
        ) : (
          <Check className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
