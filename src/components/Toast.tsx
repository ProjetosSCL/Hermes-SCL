import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';

export type ToastType = 'ok' | 'err';
export interface ToastMessage { type: ToastType; text: string }

export function useToast(duration = 4500) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismiss = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setToast(null); }, []);
  const showToast = useCallback((type: ToastType, text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ type, text });
    timer.current = setTimeout(() => { timer.current = null; setToast(null); }, duration);
  }, [duration]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return { toast, showToast, dismiss };
}

export const Toast: React.FC<{ toast: ToastMessage | null; onDismiss: () => void }> = ({ toast, onDismiss }) => {
  if (!toast) return null;
  const error = toast.type === 'err';
  return <div className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex justify-center sm:justify-end" aria-live={error ? 'assertive' : 'polite'} aria-atomic="true">
    <div role={error ? 'alert' : 'status'} className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm font-semibold shadow-xl backdrop-blur-xl ${error ? 'border-red-200 bg-red-50/95 text-red-900' : 'border-emerald-200 bg-white/95 text-slate-900'}`}>
      {error ? <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />}
      <span className="min-w-0 flex-1 leading-5">{toast.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dispensar mensagem" className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-black/5 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X className="h-4 w-4" aria-hidden="true" /></button>
    </div>
  </div>;
};
