import React from 'react';
import { Machine } from '../types';
import { ShieldCheck, ArrowLeftRight } from 'lucide-react';

interface CustodyListProps {
  machines: Machine[];
  totalMachines: number;
  onSeeAll: () => void;
  onTransfer: () => void;
}

/** Terminais POS que estão com o agente em campo. */
export const CustodyList: React.FC<CustodyListProps> = ({ machines, totalMachines, onSeeAll, onTransfer }) => (
  <section aria-labelledby="hm-custody-title" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 id="hm-custody-title" className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
          <ShieldCheck className="h-4 w-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
          Terminais sob sua custódia
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {machines.length === 1 ? '1 máquina' : `${machines.length} máquinas`} no seu veículo de atendimento.
        </p>
      </div>
      <button
        type="button"
        onClick={onSeeAll}
        className="flex-shrink-0 rounded-full px-3 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        Ver todas ({totalMachines})
      </button>
    </div>

    {machines.length === 0 ? (
      <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
        Nenhuma máquina sob sua custódia no momento.
      </p>
    ) : (
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {machines.map((m) => {
          const low = m.batteryLevel < 20;
          return (
            <li
              key={m.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition-colors hover:border-emerald-400"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                  {m.model}
                </span>
                <span className="font-mono text-[11px] text-slate-500">{m.lote}</span>
              </div>

              <p className="font-mono text-sm font-extrabold tabular-nums text-slate-900">
                <span className="mr-1.5 font-sans text-[11px] font-medium text-slate-500">NS</span>
                {m.serialNumber}
              </p>

              <div className="flex items-center gap-3 border-t border-slate-200 pt-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Bateria</span>
                    <span className={`font-mono tabular-nums ${low ? 'font-bold text-red-600' : ''}`}>{m.batteryLevel}%</span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-slate-200"
                    role="progressbar"
                    aria-label="Nível de bateria"
                    aria-valuenow={m.batteryLevel}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`h-full rounded-full ${low ? 'bg-red-500' : 'bg-emerald-500'}`}
                      style={{ width: `${Math.max(0, Math.min(100, m.batteryLevel))}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onTransfer}
                  className="flex min-h-[44px] flex-shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  Transferir
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);
