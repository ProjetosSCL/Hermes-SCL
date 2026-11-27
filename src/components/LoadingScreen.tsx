import React from 'react';
import { RefreshCw } from 'lucide-react';
import { DeliveryLogo } from './DeliveryLogo';
import { Skeleton } from './Skeleton';

interface LoadingScreenProps {
  /** Mensagem de erro de carregamento; quando existe, mostra o botão de tentar de novo. */
  error?: string | null;
  onRetry?: () => void;
  label?: string;
}

/** Tela entre o login e o painel: carregando os dados ou falha ao carregar. */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({ error, onRetry, label = 'Carregando seus dados' }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-6 text-center" style={{ minHeight: '100dvh' }}>
    <DeliveryLogo size="xl" />
    {error ? (
      <div role="alert" className="max-w-sm space-y-4">
        <p className="text-sm leading-relaxed text-slate-600">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-bold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Tentar de novo
          </button>
        )}
      </div>
    ) : (
      <div role="status" aria-label={label} className="w-full max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm">
        <span className="sr-only">{label}…</span>
        <Skeleton className="mx-auto h-4 w-40" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
      </div>
    )}
  </div>
);
