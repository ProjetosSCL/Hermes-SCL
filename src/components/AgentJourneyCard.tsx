import React, { useState, useEffect } from 'react';
import { UserAgent, SLATicket } from '../types';
import { Play, Pause, Square, Clock, Navigation, Award } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface AgentJourneyCardProps {
  agent: UserAgent;
  activeTicket?: SLATicket;
  onUpdateStatus: (newStatus: 'EM_JORNADA' | 'PAUSADO' | 'FORA_DE_SERVICO') => void;
  onOpenSLATracker: () => void;
}

export const AgentJourneyCard: React.FC<AgentJourneyCardProps> = ({
  agent,
  activeTicket,
  onUpdateStatus,
  onOpenSLATracker,
}) => {
  const reduce = !!useReducedMotion();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // O anel da meta "enche" na primeira exibição.
  const [ringReady, setRingReady] = useState(reduce);

  useEffect(() => {
    const id = requestAnimationFrame(() => setRingReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Cronômetro ao vivo da jornada
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (agent.status === 'EM_JORNADA' && agent.shiftStart) {
      const calculateTime = () => {
        const start = new Date(agent.shiftStart!).getTime();
        const elapsed = Math.max(0, Math.floor((Date.now() - start) / 1000) - (agent.shiftPauseTotalSeconds ?? 0));
        setElapsedSeconds(elapsed);
      };
      calculateTime();
      interval = setInterval(calculateTime, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [agent.status, agent.shiftStart, agent.shiftPauseTotalSeconds]);

  const formatTime = (totalSecs: number) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const { target, completed } = agent.dailyGoal;
  const goalPercent = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;
  const remaining = Math.max(0, target - completed);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - ((ringReady ? goalPercent : 0) / 100) * circumference;

  const onDuty = agent.status === 'EM_JORNADA';
  const paused = agent.status === 'PAUSADO';

  const ctrl =
    'flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97] disabled:cursor-not-allowed';

  return (
    <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-12">
      {/* Meta do dia */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center gap-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:p-6 md:col-span-7"
      >
        <div className="relative flex flex-shrink-0 items-center justify-center">
          <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128" role="img" aria-label={`${goalPercent}% da meta do dia`}>
            <circle cx="64" cy="64" r={radius} className="stroke-slate-100" strokeWidth="10" fill="transparent" />
            <circle
              cx="64"
              cy="64"
              r={radius}
              className="stroke-emerald-500 transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-3xl font-black tabular-nums tracking-tight text-slate-900">{goalPercent}%</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">da meta</span>
          </div>
        </div>

        <div className="flex-1 text-center sm:text-left">
          <p className="mb-1 flex items-center justify-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-700 sm:justify-start">
            <Award className="h-4 w-4" aria-hidden="true" />
            Produtividade de hoje
          </p>
          <h2 className="text-2xl tracking-tight text-slate-900 sm:text-[1.75rem]">
            {completed} de {target} concluídos
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {remaining === 0
              ? 'Meta do dia batida. Bom trabalho!'
              : `Faltam ${remaining} ${remaining === 1 ? 'atendimento' : 'atendimentos'} para fechar a rota de hoje.`}
          </p>
        </div>
      </motion.div>

      {/* Jornada */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Tempo de jornada
            </p>
            <p className="mt-1 font-mono text-[1.75rem] font-bold leading-none tabular-nums text-slate-900">
              {onDuty ? formatTime(elapsedSeconds) : paused ? 'Em pausa' : 'Encerrada'}
            </p>
          </div>

          <span
            className={`flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
              onDuty
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : paused
                ? 'border-amber-300 bg-amber-50 text-amber-700'
                : 'border-slate-300 bg-slate-100 text-slate-600'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${onDuty ? 'bg-emerald-500' : paused ? 'bg-amber-500' : 'bg-slate-400'}`}
            />
            {onDuty ? 'Em campo' : paused ? 'Em pausa' : 'Finalizada'}
          </span>
        </div>

        {/* Chamado em andamento: é o que o agente mais precisa ver */}
        {activeTicket && (
          <button
            type="button"
            onClick={onOpenSLATracker}
            className="group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex-shrink-0 rounded-lg bg-emerald-100 p-2 text-emerald-700">
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-slate-900">{activeTicket.merchantName}</span>
                <span className="block text-[11px] text-slate-500">SLA alocado: {activeTicket.allocatedSlaMinutes} min</span>
              </span>
            </span>
            <span className="flex-shrink-0 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
              A caminho
            </span>
          </button>
        )}

        <div className="mt-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onUpdateStatus('EM_JORNADA')}
            disabled={onDuty}
            className={`${ctrl} ${onDuty ? 'border border-slate-200 bg-slate-100 text-slate-400' : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'}`}
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Iniciar
          </button>
          <button
            type="button"
            onClick={() => onUpdateStatus('PAUSADO')}
            disabled={!onDuty}
            className={`${ctrl} border ${!onDuty ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-amber-400 bg-white text-amber-700 hover:bg-amber-50'}`}
          >
            <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Pausar
          </button>
          <button
            type="button"
            onClick={() => onUpdateStatus('FORA_DE_SERVICO')}
            disabled={agent.status === 'FORA_DE_SERVICO'}
            className={`${ctrl} border ${agent.status === 'FORA_DE_SERVICO' ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-red-300 bg-white text-red-600 hover:bg-red-50'}`}
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Encerrar
          </button>
        </div>
      </motion.div>
    </div>
  );
};
