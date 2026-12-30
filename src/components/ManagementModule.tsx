import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { AnginItem, bandOf, decodeCsv, parseAngin, rankFranchises, rankTechnicians } from '../utils/angin';

const TONE = { onTime: 'text-emerald-700', late: 'text-amber-600', severe: 'text-orange-600', fined: 'text-rose-600' };

export const ManagementModule: React.FC = () => {
  const [items, setItems] = useState<AnginItem[]>([]);
  const [error, setError] = useState('');

  const load = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseAngin(decodeCsv(await file.arrayBuffer()));
      if (!parsed.length) throw new Error('O arquivo não tem equipamentos.');
      setItems(parsed);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
    }
  };

  const ranking = rankFranchises(items);
  const technicians = rankTechnicians(items);
  const unassigned = items.filter((i) => !i.technician.trim());
  const overdue = items.filter((i) => i.days > 7).sort((a, b) => b.days - a.days);
  const table = 'w-full whitespace-nowrap text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2';
  const card = 'overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-800';

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Gestão · Angin</h1>
          <p className="text-sm text-slate-600">Equipamentos retirados. Prazo: 7 dias por situação de estoque.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Importar CSV
          <input type="file" accept=".csv" onChange={load} className="sr-only" />
        </label>
      </header>

      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {!items.length && <p className={card}>Importe o relatório Angin para ver o ranking. O arquivo é lido apenas neste navegador.</p>}

      {items.length > 0 && <>
        <section className={card}>
          <h2 className="font-semibold">Ranking das franquias</h2>
          <table className={table}>
            <thead><tr><th>#</th><th>Franquia</th><th>No prazo</th><th>Total</th><th>8–14 dias</th><th>15–30 dias</th><th>Acima de 30 (multa)</th><th>Maior prazo</th></tr></thead>
            <tbody>
              {ranking.map((r, i) => (
                <tr key={r.franchise} className="border-t border-slate-200">
                  <td>{i + 1}</td><td>{r.franchise}</td><td className="font-semibold">{Math.floor(r.score)}%</td><td>{r.total}</td>
                  <td className={TONE.late}>{r.late}</td><td className={TONE.severe}>{r.severe}</td><td className={TONE.fined}>{r.fined}</td><td>{r.maxDays} dias</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Ranking de técnicos com mais atrasos</h2>
          <p className="text-sm text-slate-600">
            Sem técnico no relatório: {unassigned.length} equipamentos, {unassigned.filter((i) => i.days > 7).length} fora do prazo.
          </p>
          <table className={table}>
            <thead><tr><th>#</th><th>Técnico</th><th>Franquia</th><th>Acima de 7 dias</th><th>Total</th><th>Acima de 30</th><th>Maior prazo</th><th>Média de dias</th></tr></thead>
            <tbody>
              {technicians.map((r, i) => (
                <tr key={`${r.technician}|${r.franchise}`} className="border-t border-slate-200">
                  <td>{i + 1}</td><td>{r.technician}</td><td>{r.franchise}</td><td className="font-semibold">{r.overdue}</td><td>{r.total}</td>
                  <td className={TONE.fined}>{r.fined}</td><td>{r.maxDays}</td><td>{r.avgDays.toFixed(1).replace('.', ',')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Equipamentos fora do prazo ({overdue.length})</h2>
          <table className={table}>
            <thead><tr><th>Dias</th><th>Franquia</th><th>Situação</th><th>Modelo</th><th>Série</th><th>Técnico</th></tr></thead>
            <tbody>
              {overdue.map((i) => (
                <tr key={i.serial} className="border-t border-slate-200">
                  <td className={`font-semibold ${TONE[bandOf(i.days)]}`}>{i.days}</td><td>{i.franchise}</td><td>{i.status}</td><td>{i.model}</td><td>{i.serial}</td><td>{i.technician || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>}
    </div>
  );
};
