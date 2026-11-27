import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Tooltip } from './Tooltip';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  /** largura máxima da janela em telas grandes */
  size?: 'md' | 'lg' | 'xl';
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Base comum dos modais do app: no celular abre como folha que sobe da base da tela,
 * no computador como janela centralizada. Fecha com Esc, trava a rolagem do fundo,
 * devolve o foco a quem abriu e avisa o leitor de tela que é uma janela modal.
 * Não fecha ao tocar fora, para não perder um formulário preenchido no campo.
 */
let openModalCount = 0;
let previousBodyOverflow = '';
const modalStack: string[] = [];

export const ModalShell: React.FC<ModalShellProps> = ({ isOpen, onClose, title, subtitle, icon, size = 'md', headerActions, children }) => {
  const reduce = !!useReducedMotion();
  const painelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const anterior = document.activeElement as HTMLElement | null;
    if (openModalCount === 0) previousBodyOverflow = document.body.style.overflow;
    openModalCount += 1;
    modalStack.push(titleId);
    document.body.style.overflow = 'hidden';
    const focusable = () => painelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    requestAnimationFrame(() => (focusable()?.[0] ?? painelRef.current)?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== titleId) return;
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items?.length) { e.preventDefault(); painelRef.current?.focus(); return; }
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openModalCount = Math.max(0, openModalCount - 1);
      const stackIndex = modalStack.lastIndexOf(titleId);
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
      if (openModalCount === 0) document.body.style.overflow = previousBodyOverflow;
      anterior?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
      <motion.div
        ref={painelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descriptionId : undefined}
        tabIndex={-1}
        initial={reduce ? false : { opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl focus:outline-none sm:max-h-[90dvh] sm:rounded-3xl ${size === 'xl' ? 'sm:max-w-5xl' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-xl'}`}
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700" aria-hidden="true">
              {icon}
            </span>
            <div className="min-w-0">
              <h3 id={titleId} className="text-base font-extrabold leading-tight tracking-tight text-slate-900">{title}</h3>
              {subtitle && <p id={descriptionId} className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {headerActions && <div className="flex flex-shrink-0 items-center gap-2">{headerActions}</div>}
          <Tooltip content="Fechar janela"><button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button></Tooltip>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
      </motion.div>
    </div>
  );
};

/** Campos e botões padrão dos formulários dos modais (16px no celular evita o zoom do iPhone). */
export const campoCls =
  'w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:text-sm disabled:bg-slate-100 disabled:text-slate-500';
export const rotuloCls = 'mb-1.5 block text-sm font-bold text-slate-800';
export const btnPrimario =
  'flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-sm transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60';
export const btnSecundario =
  'flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-6 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.98]';
