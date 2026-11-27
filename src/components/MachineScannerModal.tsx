import React, { useState, useEffect } from 'react';
import { Machine, MachineStatus, MachineMovement, UserAgent } from '../types';
import { QrCode, Check, ArrowRightLeft, Battery, Wifi, User, Search, AlertTriangle, Loader2, ChevronRight, ShieldCheck } from 'lucide-react';
import { SignaturePad } from './SignaturePad';
import { ModalShell, campoCls, rotuloCls, btnPrimario, btnSecundario } from './ModalShell';

type Destino = 'AGENTE' | 'CLIENTE' | 'ESTOQUE' | 'MANUTENCAO';
type Motivo = MachineMovement['reason'];

interface MachineScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  currentUser: UserAgent;
  agents: UserAgent[];
  /** Devolve true quando a troca foi gravada no sistema. */
  onUpdateMachineCustody: (
    machineId: string,
    newCustodyId: string,
    newCustodyName: string,
    newStatus: MachineStatus,
    reason: Motivo,
    signatureUrl?: string
  ) => Promise<boolean> | boolean;
}

const STATUS_LABEL: Record<MachineStatus, string> = {
  ESTOQUE: 'Estoque',
  COM_AGENTE: 'Com agente',
  PRODUCAO: 'Em produção',
  MANUTENCAO: 'Manutenção',
};
const DESTINOS: { id: Destino; label: string; hint: string }[] = [
  { id: 'AGENTE', label: 'Com agente', hint: 'Passa para um agente de campo' },
  { id: 'CLIENTE', label: 'No cliente', hint: 'Instalada em um estabelecimento' },
  { id: 'ESTOQUE', label: 'Estoque', hint: 'Devolvida ao estoque da franquia' },
  { id: 'MANUTENCAO', label: 'Manutenção', hint: 'Enviada para reparo' },
];
const STATUS_DO_DESTINO: Record<Destino, MachineStatus> = { AGENTE: 'COM_AGENTE', CLIENTE: 'PRODUCAO', ESTOQUE: 'ESTOQUE', MANUTENCAO: 'MANUTENCAO' };
const MOTIVO_DO_DESTINO: Record<Destino, Motivo> = {
  AGENTE: 'Transferência Agente',
  CLIENTE: 'Entrega Cliente',
  ESTOQUE: 'Devolução',
  MANUTENCAO: 'Retirada Manutenção',
};

export const MachineScannerModal: React.FC<MachineScannerModalProps> = ({
  isOpen,
  onClose,
  machines,
  currentUser,
  agents,
  onUpdateMachineCustody,
}) => {
  const [serial, setSerial] = useState('');
  const [erro, setErro] = useState('');
  const [machine, setMachine] = useState<Machine | null>(null);
  const [destino, setDestino] = useState<Destino>('AGENTE');
  const [agenteId, setAgenteId] = useState(currentUser.id);
  const [clienteNome, setClienteNome] = useState('');
  const [manutencaoNome, setManutencaoNome] = useState('Manutenção');
  const [motivo, setMotivo] = useState<Motivo>('Transferência Agente');
  const [assinatura, setAssinatura] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [sucesso, setSucesso] = useState('');

  // Cada abertura começa do zero
  useEffect(() => {
    if (!isOpen) return;
    setSerial('');
    setErro('');
    setMachine(null);
    setDestino('AGENTE');
    setAgenteId(currentUser.id);
    setClienteNome('');
    setManutencaoNome('Manutenção');
    setMotivo('Transferência Agente');
    setAssinatura('');
    setEnviando(false);
    setSucesso('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const termo = serial.trim().toLowerCase();
  const sugestoes = termo.length >= 3 ? machines.filter((m) => m.serialNumber.toLowerCase().includes(termo)).slice(0, 5) : [];
  const minhas = machines.filter((m) => m.currentCustodyId === currentUser.id);
  const equipe = [currentUser, ...agents.filter((a) => a.id !== currentUser.id)];

  const escolher = (m: Machine) => {
    setMachine(m);
    setErro('');
  };

  const buscar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termo) {
      setErro('Digite o número de série (NS) da máquina.');
      return;
    }
    const exata = machines.find((m) => m.serialNumber.toLowerCase() === termo);
    if (exata) return escolher(exata);
    const parciais = machines.filter((m) => m.serialNumber.toLowerCase().includes(termo));
    if (parciais.length === 1) return escolher(parciais[0]);
    setErro(
      parciais.length > 1
        ? `${parciais.length} máquinas têm esse trecho no NS. Escolha uma na lista abaixo ou digite o NS completo.`
        : `Nenhuma máquina com o NS “${serial.trim()}” foi encontrada.`
    );
  };

  const escolhaAgente = equipe.find((a) => a.id === agenteId);
  const destinoNome =
    destino === 'AGENTE' ? escolhaAgente?.name ?? '' : destino === 'CLIENTE' ? clienteNome.trim() : destino === 'ESTOQUE' ? `Estoque ${currentUser.franchiseName}` : manutencaoNome.trim();

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!machine) return;
    setErro('');

    if (destino === 'AGENTE' && !escolhaAgente) return setErro('Escolha o agente que vai ficar com a máquina.');
    if (destino === 'CLIENTE' && clienteNome.trim().length < 2) return setErro('Informe o nome do cliente.');
    if (destino === 'MANUTENCAO' && manutencaoNome.trim().length < 2) return setErro('Informe o local da manutenção.');
    if (destino === 'AGENTE' && machine.currentCustodyId === agenteId && machine.status === 'COM_AGENTE') {
      return setErro('Essa máquina já está com este agente.');
    }

    // Agente: id do agente. Cliente: o nome do estabelecimento (é assim que o cadastro guarda). Estoque e manutenção: sem responsável.
    const novoId = destino === 'AGENTE' ? agenteId : destino === 'CLIENTE' ? clienteNome.trim() : '';

    setEnviando(true);
    try {
      const ok = await onUpdateMachineCustody(machine.id, novoId, destinoNome, STATUS_DO_DESTINO[destino], motivo, assinatura || undefined);
      if (!ok) throw new Error('falhou');
      setSucesso(`A máquina ${machine.serialNumber} agora está com “${destinoNome}”.`);
      setTimeout(onClose, 2000);
    } catch {
      setErro('Não foi possível registrar a troca. Confira a conexão e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  const linhaMaquina = (m: Machine) => (
    <button
      key={m.id}
      type="button"
      onClick={() => escolher(m)}
      className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <span className="min-w-0">
        <span className="block font-mono text-sm font-extrabold tabular-nums text-slate-900">{m.serialNumber}</span>
        <span className="block text-xs text-slate-500">{m.model} · {STATUS_LABEL[m.status]}</span>
      </span>
      <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-400" aria-hidden="true" />
    </button>
  );

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="Scanner de máquinas" subtitle="Localize pelo número de série e troque a custódia" icon={<QrCode className="h-5 w-5" />}>
      {sucesso ? (
        <div role="status" className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="text-base font-bold text-slate-900">{sucesso}</p>
          <p className="text-xs text-slate-500">Movimentação registrada no histórico da franquia.</p>
        </div>
      ) : !machine ? (
        <div className="space-y-5">
          <form onSubmit={buscar} noValidate className="space-y-3">
            <div>
              <label htmlFor="hm-sc-ns" className={rotuloCls}>Número de série (NS)</label>
              <div className="flex gap-2">
                <input
                  id="hm-sc-ns"
                  type="text"
                  value={serial}
                  onChange={(e) => {
                    setSerial(e.target.value);
                    setErro('');
                  }}
                  placeholder="Digite o NS impresso na máquina"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  className={`${campoCls} font-mono`}
                />
                <button type="submit" className="flex min-h-[48px] flex-shrink-0 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-extrabold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97]">
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Buscar
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">O NS fica na parte de trás da máquina. A leitura pela câmera ainda não está disponível.</p>
            </div>

            {erro && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /> {erro}
              </p>
            )}
          </form>

          {sugestoes.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">Resultados</p>
              {sugestoes.map(linhaMaquina)}
            </div>
          )}

          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Máquinas com você ({minhas.length})
            </p>
            {minhas.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">Nenhuma máquina sob sua custódia.</p>
            ) : (
              minhas.slice(0, 6).map(linhaMaquina)
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={confirmar} noValidate className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-emerald-300 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="rounded border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold uppercase text-emerald-800">Máquina localizada</span>
                <h4 className="mt-2 text-lg font-extrabold leading-tight text-slate-900">{machine.model}</h4>
                <p className="font-mono text-sm font-bold tabular-nums text-emerald-700">NS {machine.serialNumber}</p>
              </div>
              <button type="button" onClick={() => setMachine(null)} className="min-h-[44px] flex-shrink-0 rounded-full px-3 text-sm font-bold text-slate-600 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
                Trocar
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 text-sm text-slate-600 sm:grid-cols-3">
              <span className="flex items-center gap-1.5"><Battery className="h-4 w-4 text-emerald-600" aria-hidden="true" />{machine.batteryLevel}% de bateria</span>
              <span className="flex items-center gap-1.5"><Wifi className="h-4 w-4 text-emerald-600" aria-hidden="true" />{machine.connectivity}</span>
              <span className="flex items-center gap-1.5"><User className="h-4 w-4 flex-shrink-0 text-emerald-600" aria-hidden="true" /><span className="truncate">{machine.currentCustodyName || STATUS_LABEL[machine.status]}</span></span>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" /> Para onde vai a máquina?
            </legend>
            <div role="radiogroup" aria-label="Destino da máquina" className="grid grid-cols-2 gap-2">
              {DESTINOS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={destino === d.id}
                  onClick={() => {
                    setDestino(d.id);
                    setMotivo(MOTIVO_DO_DESTINO[d.id]);
                    setErro('');
                  }}
                  className={`min-h-[64px] rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    destino === d.id ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600' : 'border-slate-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <span className="block text-sm font-extrabold text-slate-900">{d.label}</span>
                  <span className="block text-[11px] leading-snug text-slate-500">{d.hint}</span>
                </button>
              ))}
            </div>

            {destino === 'AGENTE' && (
              <div>
                <label htmlFor="hm-sc-agente" className={rotuloCls}>Agente responsável</label>
                <select id="hm-sc-agente" value={agenteId} onChange={(e) => { setAgenteId(e.target.value); setErro(''); }} className={campoCls}>
                  {equipe.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}{a.id === currentUser.id ? ' (você)' : ''}</option>
                  ))}
                </select>
              </div>
            )}
            {destino === 'CLIENTE' && (
              <div>
                <label htmlFor="hm-sc-cliente" className={rotuloCls}>Nome do cliente</label>
                <input id="hm-sc-cliente" type="text" value={clienteNome} onChange={(e) => { setClienteNome(e.target.value); setErro(''); }} placeholder="Nome do estabelecimento" autoComplete="off" className={campoCls} />
              </div>
            )}
            {destino === 'ESTOQUE' && (
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600">A máquina volta para <b className="text-slate-900">{destinoNome}</b>.</p>
            )}
            {destino === 'MANUTENCAO' && (
              <div>
                <label htmlFor="hm-sc-manut" className={rotuloCls}>Local da manutenção</label>
                <input id="hm-sc-manut" type="text" value={manutencaoNome} onChange={(e) => { setManutencaoNome(e.target.value); setErro(''); }} autoComplete="off" className={campoCls} />
              </div>
            )}

            <div>
              <label htmlFor="hm-sc-motivo" className={rotuloCls}>Motivo da movimentação</label>
              <select id="hm-sc-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as Motivo)} className={campoCls}>
                <option value="Carga de Estoque">Carga de estoque para agente</option>
                <option value="Entrega Cliente">Entrega e instalação no cliente</option>
                <option value="Retirada Manutenção">Retirada para manutenção ou defeito</option>
                <option value="Transferência Agente">Transferência entre agentes</option>
                <option value="Devolução">Devolução ao estoque</option>
              </select>
            </div>

            <SignaturePad onSave={(url) => setAssinatura(url)} label="Assinatura de confirmação (opcional)" />
          </fieldset>

          {erro && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /> {erro}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => setMachine(null)} className={btnSecundario}>Voltar</button>
            <button type="submit" disabled={enviando} className={btnPrimario}>
              {enviando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {enviando ? 'Registrando…' : 'Confirmar troca'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
