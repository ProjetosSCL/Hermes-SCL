import React, { useState, useEffect } from 'react';
import { Vehicle, FuelLog, UserAgent } from '../types';
import { Fuel, AlertTriangle, Check, Calculator, Loader2 } from 'lucide-react';
import { ModalShell, campoCls, rotuloCls, btnPrimario, btnSecundario } from './ModalShell';

interface FleetModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: Vehicle[];
  fuelLogs: FuelLog[];
  currentUser: UserAgent;
  /** Devolve true quando o abastecimento foi gravado no sistema. */
  onAddFuelLog: (log: FuelLog) => Promise<boolean> | boolean;
}

const num = (t: string) => {
  const v = parseFloat(t.trim().replace(',', '.'));
  return Number.isFinite(v) ? v : NaN;
};
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dec = (v: number, c = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

export const FleetModal: React.FC<FleetModalProps> = ({ isOpen, onClose, vehicles, fuelLogs, currentUser, onAddFuelLog }) => {
  const [placa, setPlaca] = useState('');
  const [km, setKm] = useState('');
  const [litros, setLitros] = useState('');
  const [valor, setValor] = useState('');
  const [combustivel, setCombustivel] = useState<FuelLog['fuelType']>('GASOLINA');
  const [posto, setPosto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [sucesso, setSucesso] = useState(false);

  // Cada abertura começa em branco, já no veículo do próprio agente quando houver
  useEffect(() => {
    if (!isOpen) return;
    const meu = vehicles.find((v) => v.assignedAgentId === currentUser.id) ?? vehicles[0];
    setPlaca(meu?.plate ?? '');
    setKm('');
    setLitros('');
    setValor('');
    setCombustivel('GASOLINA');
    setPosto('');
    setErro('');
    setEnviando(false);
    setSucesso(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const veiculo = vehicles.find((v) => v.plate === placa);
  const kmAnterior = veiculo?.currentKm ?? 0;
  const kmNum = num(km);
  const lNum = num(litros);
  const vNum = num(valor);
  const rodados = kmNum - kmAnterior;

  const kmOk = Number.isFinite(kmNum) && rodados > 0;
  const calculavel = kmOk && Number.isFinite(lNum) && lNum > 0 && Number.isFinite(vNum) && vNum > 0;
  const kmPorLitro = calculavel ? Number((rodados / lNum).toFixed(1)) : 0;
  const custoPorKm = calculavel ? Number((vNum / rodados).toFixed(2)) : 0;
  // Alerta quando o consumo fica mais de 30% pior que a média do próprio veículo
  const consumoAlto = calculavel && !!veiculo && veiculo.averageKmL > 0 && kmPorLitro < veiculo.averageKmL * 0.7;

  const recentes = [...fuelLogs].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 5);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (!veiculo) return setErro('Escolha o veículo.');
    if (!kmOk) return setErro(`O odômetro precisa ser maior que o último registrado (${kmAnterior.toLocaleString('pt-BR')} km).`);
    if (!(Number.isFinite(lNum) && lNum > 0)) return setErro('Informe os litros abastecidos.');
    if (!(Number.isFinite(vNum) && vNum > 0)) return setErro('Informe o valor total pago.');
    if (posto.trim().length < 2) return setErro('Informe o nome do posto.');

    const log: FuelLog = {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `FUE-${Date.now()}`,
      vehiclePlate: veiculo.plate,
      vehicleModel: veiculo.model,
      agentId: currentUser.id,
      agentName: currentUser.name,
      timestamp: new Date().toISOString(),
      currentKm: kmNum,
      liters: lNum,
      totalCostR$: vNum,
      fuelType: combustivel,
      gasStation: posto.trim(),
      calculatedKmL: kmPorLitro,
      calculatedCostPerKm: custoPorKm,
    };

    setEnviando(true);
    try {
      const ok = await onAddFuelLog(log);
      if (!ok) throw new Error('falhou');
      setSucesso(true);
      setTimeout(onClose, 1800);
    } catch {
      setErro('Não foi possível registrar o abastecimento. Confira a conexão e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="Frota e abastecimento" subtitle="Consumo médio (km/L) e custo por km calculados na hora" icon={<Fuel className="h-5 w-5" />}>
      <div className="space-y-6">
        {sucesso ? (
          <div role="status" className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="text-base font-bold text-slate-900">Abastecimento registrado!</p>
            <p className="text-xs text-slate-500">As métricas de consumo do veículo foram atualizadas.</p>
          </div>
        ) : vehicles.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">Nenhum veículo cadastrado para registrar abastecimento.</p>
        ) : (
          <form onSubmit={salvar} noValidate className="space-y-4">
            <div>
              <label htmlFor="hm-fl-veiculo" className={rotuloCls}>Veículo</label>
              <select id="hm-fl-veiculo" value={placa} onChange={(e) => setPlaca(e.target.value)} className={campoCls}>
                {vehicles.map((v) => (
                  <option key={v.plate} value={v.plate}>{v.model} · placa {v.plate}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="hm-fl-km" className={rotuloCls}>Odômetro atual (km)</label>
                <input id="hm-fl-km" type="text" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} placeholder={kmAnterior ? `Mais que ${kmAnterior.toLocaleString('pt-BR')}` : 'Ex: 49150'} className={`${campoCls} font-mono`} />
                <p className="mt-1.5 text-xs text-slate-500">Último registro: {kmAnterior.toLocaleString('pt-BR')} km</p>
              </div>
              <div>
                <label htmlFor="hm-fl-litros" className={rotuloCls}>Litros abastecidos</label>
                <input id="hm-fl-litros" type="text" inputMode="decimal" value={litros} onChange={(e) => setLitros(e.target.value)} placeholder="Ex: 30,5" className={`${campoCls} font-mono`} />
              </div>
              <div>
                <label htmlFor="hm-fl-valor" className={rotuloCls}>Valor total (R$)</label>
                <input id="hm-fl-valor" type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex: 180,00" className={`${campoCls} font-mono`} />
              </div>
              <div>
                <label htmlFor="hm-fl-comb" className={rotuloCls}>Combustível</label>
                <select id="hm-fl-comb" value={combustivel} onChange={(e) => setCombustivel(e.target.value as FuelLog['fuelType'])} className={campoCls}>
                  <option value="GASOLINA">Gasolina</option>
                  <option value="ETANOL">Etanol</option>
                  <option value="DIESEL">Diesel</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="hm-fl-posto" className={rotuloCls}>Posto ou local</label>
              <input id="hm-fl-posto" type="text" value={posto} onChange={(e) => setPosto(e.target.value)} placeholder="Nome do posto" autoComplete="off" className={campoCls} />
            </div>

            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4" aria-live="polite">
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
                <Calculator className="h-4 w-4" aria-hidden="true" /> Eficiência desta recarga
              </p>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Consumo médio</p>
                  <p className="font-mono text-xl font-black tabular-nums text-slate-900">{calculavel ? `${dec(kmPorLitro)} km/L` : '—'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Custo por km</p>
                  <p className="font-mono text-xl font-black tabular-nums text-emerald-700">{calculavel ? `${brl(custoPorKm)}/km` : '—'}</p>
                </div>
              </div>
              {!calculavel && <p className="text-xs text-slate-500">Preencha odômetro, litros e valor para ver o cálculo.</p>}
              {consumoAlto && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" aria-hidden="true" />
                  Consumo bem acima do normal para este veículo ({dec(kmPorLitro)} km/L, a média dele é {dec(veiculo!.averageKmL)}). Vale checar calibragem e manutenção.
                </p>
              )}
            </div>

            {erro && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /> {erro}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" onClick={onClose} className={btnSecundario}>Cancelar</button>
              <button type="submit" disabled={enviando} className={btnPrimario}>
                {enviando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {enviando ? 'Salvando…' : 'Salvar abastecimento'}
              </button>
            </div>
          </form>
        )}

        <section aria-labelledby="hm-fl-hist" className="space-y-2 border-t border-slate-200 pt-4">
          <h4 id="hm-fl-hist" className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">Últimos abastecimentos</h4>
          {recentes.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum abastecimento registrado ainda.</p>
          ) : (
            <ul className="space-y-2">
              {recentes.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{log.vehiclePlate} · {log.gasStation}</p>
                    <p className="text-xs text-slate-500">{dec(log.liters)} L · {brl(log.totalCostR$ || 0)} · {new Date(log.timestamp).toLocaleDateString('pt-BR')}</p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-emerald-700">{dec(log.calculatedKmL)} km/L</p>
                    <p className="text-xs tabular-nums text-slate-500">{brl(log.calculatedCostPerKm)}/km</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ModalShell>
  );
};
