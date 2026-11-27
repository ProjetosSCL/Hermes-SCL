import React, { useState, useEffect } from 'react';
import { SLATicket } from '../types';
import { Clock, MapPin, Navigation, CheckCircle2, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react';
import { ModalShell, btnPrimario } from './ModalShell';

interface SLATrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTicket?: SLATicket;
  /** Devolve true quando o chamado foi concluído no sistema. */
  onCompleteTicket: (ticketId: string) => Promise<boolean> | boolean;
}

const TIPO: Record<SLATicket['type'], string> = {
  INSTALACAO: 'Instalação',
  TROCA_DE_MAQUINA: 'Troca de máquina',
  MANUTENCAO_URGENTE: 'Manutenção urgente',
  TREINAMENTO: 'Treinamento',
};
const PRIORIDADE: Record<SLATicket['priority'], string> = { ALTA: 'Alta', MEDIA: 'Média', BAIXA: 'Baixa' };

const duracao = (totalSegundos: number) => {
  const t = Math.abs(totalSegundos);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export const SLATrackerModal: React.FC<SLATrackerModalProps> = ({ isOpen, onClose, activeTicket, onCompleteTicket }) => {
  const [agora, setAgora] = useState(() => Date.now());
  const [etapa, setEtapa] = useState<'A_CAMINHO' | 'EM_ATENDIMENTO' | 'CONCLUIDO'>('A_CAMINHO');
  const [concluindo, setConcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const [foraDoSla, setForaDoSla] = useState(false);

  // A cada abertura (ou troca de chamado) volta ao estado real do chamado
  useEffect(() => {
    if (!isOpen) return;
    setEtapa(activeTicket?.status === 'EM_ATENDIMENTO' ? 'EM_ATENDIMENTO' : 'A_CAMINHO');
    setConcluindo(false);
    setErro('');
    setForaDoSla(false);
    setAgora(Date.now());
  }, [isOpen, activeTicket?.id]);

  // Relógio: só roda com a janela aberta e o chamado ainda em andamento
  useEffect(() => {
    if (!isOpen || etapa === 'CONCLUIDO') return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isOpen, etapa]);

  if (!isOpen) return null;

  if (!activeTicket) {
    return (
      <ModalShell isOpen={isOpen} onClose={onClose} title="SLA e deslocamento" subtitle="Chamado em atendimento" icon={<Navigation className="h-5 w-5" />}>
        <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
          Você não tem nenhum chamado em andamento no momento.
        </p>
      </ModalShell>
    );
  }

  // O prazo do SLA conta a partir do início do chamado
  const inicio = Date.parse(activeTicket.startedAt);
  const totalSeg = activeTicket.allocatedSlaMinutes * 60;
  const temPrazo = Number.isFinite(inicio) && totalSeg > 0;
  const restante = temPrazo ? Math.round((inicio + totalSeg * 1000 - agora) / 1000) : 0;
  const estourou = temPrazo && restante < 0;
  const pctRestante = temPrazo ? Math.max(0, Math.min(100, Math.round((restante / totalSeg) * 100))) : 0;
  const cor = estourou ? 'red' : pctRestante > 33 ? 'emerald' : 'amber';
  const corTexto = { red: 'text-red-600', emerald: 'text-emerald-700', amber: 'text-amber-600' }[cor];
  const corBarra = { red: 'bg-red-600', emerald: 'bg-emerald-600', amber: 'bg-amber-500' }[cor];

  const rota = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(activeTicket.address)}`;

  const finalizar = async () => {
    setConcluindo(true);
    setErro('');
    const estourouAgora = estourou;
    try {
      const ok = await onCompleteTicket(activeTicket.id);
      if (!ok) throw new Error('falhou');
      setForaDoSla(estourouAgora);
      setEtapa('CONCLUIDO');
      setTimeout(onClose, 2200);
    } catch {
      setErro('Não foi possível concluir o chamado. Confira a conexão e tente de novo.');
    } finally {
      setConcluindo(false);
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="SLA e deslocamento" subtitle="Chamado em atendimento" icon={<Navigation className="h-5 w-5" />}>
      <div className="space-y-5">
        {/* Cronômetro do SLA */}
        <div className={`rounded-2xl border p-5 text-center ${estourou ? 'border-red-300 bg-red-50' : 'border-emerald-200 bg-slate-50'}`}>
          {temPrazo ? (
            <>
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">{estourou ? 'SLA excedido há' : 'Tempo restante no SLA'}</p>
              <p role="timer" aria-label={`${estourou ? 'Excedido há' : 'Restam'} ${duracao(restante)}`} className={`mt-1 font-mono text-5xl font-black tabular-nums tracking-tight ${corTexto}`}>
                {duracao(restante)}
              </p>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                SLA alocado: {activeTicket.allocatedSlaMinutes} minutos
              </p>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Tempo restante do SLA" aria-valuenow={pctRestante} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full transition-[width] duration-500 ${corBarra}`} style={{ width: `${pctRestante}%` }} />
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Prazo do SLA indisponível para este chamado.</p>
          )}
        </div>

        {/* Cliente */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="rounded border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-800">{TIPO[activeTicket.type]}</span>
              <h4 className="mt-2 text-lg font-extrabold leading-tight text-slate-900">{activeTicket.merchantName}</h4>
              {activeTicket.cnpjs && <p className="text-xs text-slate-500">CNPJ: {activeTicket.cnpjs}</p>}
            </div>
            <span className="flex-shrink-0 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">Prioridade {PRIORIDADE[activeTicket.priority]}</span>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{activeTicket.address}</span>
          </div>

          {activeTicket.notes && <p className="rounded-xl bg-slate-100 p-3 text-sm italic text-slate-600">“{activeTicket.notes}”</p>}

          <a
            href={rota}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-emerald-300 bg-white px-5 text-sm font-bold text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            Abrir rota no mapa
            <ExternalLink className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          </a>
        </div>

        {erro && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /> {erro}
          </p>
        )}

        {etapa === 'A_CAMINHO' ? (
          <button type="button" onClick={() => setEtapa('EM_ATENDIMENTO')} className={btnPrimario}>
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Cheguei no cliente
          </button>
        ) : etapa === 'EM_ATENDIMENTO' ? (
          <button type="button" onClick={finalizar} disabled={concluindo} className={btnPrimario}>
            {concluindo ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            {concluindo ? 'Concluindo…' : 'Finalizar atendimento'}
          </button>
        ) : (
          <p role="status" className={`rounded-2xl border p-4 text-center text-sm font-bold ${foraDoSla ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>
            {foraDoSla ? 'Chamado concluído, mas fora do prazo do SLA.' : 'Chamado concluído dentro do SLA.'}
          </p>
        )}
      </div>
    </ModalShell>
  );
};
