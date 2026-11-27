import React from 'react';
import { QrCode, Navigation, Fuel, FileCheck, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface QuickActionsGridProps {
  onOpenScanner: () => void;
  onOpenSLATracker: () => void;
  onOpenFleetFuel: () => void;
  onOpenChecklist: () => void;
}

export const QuickActionsGrid: React.FC<QuickActionsGridProps> = ({
  onOpenScanner,
  onOpenSLATracker,
  onOpenFleetFuel,
  onOpenChecklist,
}) => {
  const reduce = !!useReducedMotion();

  // A primeira ação (escanear) é a mais usada no dia a dia: ganha destaque.
  const actions = [
    { id: 'scanner', title: 'Escanear máquina', subtitle: 'QR / código de barras e custódia', icon: QrCode, onClick: onOpenScanner, primary: true },
    { id: 'sla', title: 'Iniciar rota / SLA', subtitle: 'Deslocamento e chamado', icon: Navigation, onClick: onOpenSLATracker, primary: false },
    { id: 'fleet', title: 'Abastecimento', subtitle: 'KM, combustível e consumo', icon: Fuel, onClick: onOpenFleetFuel, primary: false },
    { id: 'checklist', title: 'Checklist operacional', subtitle: 'Inspeção, fotos e assinatura', icon: FileCheck, onClick: onOpenChecklist, primary: false },
  ];

  return (
    <section aria-labelledby="hm-quick-title" className="w-full">
      <h3 id="hm-quick-title" className="mb-3 px-1 text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
        Ações rápidas
      </h3>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {actions.map((action, idx) => {
          const Icon = action.icon;
          const p = action.primary;
          return (
            <motion.button
              key={action.id}
              type="button"
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileTap={{ scale: 0.97 }}
              onClick={action.onClick}
              className={`group flex min-h-[8.5rem] flex-col justify-between rounded-2xl border p-4 text-left transition-[background-color,border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:min-h-[10rem] sm:p-5 ${
                p
                  ? 'border-transparent bg-emerald-800 text-white shadow-[0_10px_28px_rgba(0,70,30,0.22)] hover:bg-emerald-900'
                  : 'border-slate-200 bg-white text-slate-900 shadow-sm hover:border-emerald-400 hover:shadow-md'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${
                    p ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5 ${
                    p ? 'bg-white/15 text-white' : 'bg-slate-100 text-emerald-700'
                  }`}
                  aria-hidden="true"
                >
                  <ChevronRight className="h-4 w-4" />
                </span>
              </div>

              <div className="mt-4">
                <h4 className="text-[15px] font-extrabold leading-tight sm:text-base">{action.title}</h4>
                <p className={`mt-1 text-xs leading-snug ${p ? 'text-white/70' : 'text-slate-500'}`}>{action.subtitle}</p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
};
