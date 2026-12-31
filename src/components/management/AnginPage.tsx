import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AnginItem, bandOf, decodeCsv, parseAngin, rankFranchises, rankTechnicians } from '../../utils/angin';

const TONE = { onTime: 'text-emerald-700', late: 'text-amber-600', severe: 'text-orange-600', fined: 'text-rose-600' };

// Última importação, guardada neste navegador até o próximo relatório.
const STORAGE_KEY = 'hermes:angin';

interface Saved { items: AnginItem[]; fileName: string; importedAt: string }

const readSaved = (): Saved => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved?.items)) return saved;
  } catch {
    // Armazenamento bloqueado ou conteúdo inválido: começa vazio.
  }
  return { items: [], fileName: '', importedAt: '' };
};

const DelayChart = ({ title, data }: { title: string; data: { name: string; late: number; severe: number; fined: number }[] }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-800">
    <h2 className="font-semibold">{title}</h2>
    {!data.length ? <p className="mt-2 text-sm">Nenhum equipamento fora do prazo.</p> : (
      <ResponsiveContainer width="100%" height={90 + data.length * 36}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={170} interval={0} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          <Bar dataKey="late" name="8–14 dias" stackId="d" fill="#f59e0b" isAnimationActive={false} />
          <Bar dataKey="severe" name="15–30 dias" stackId="d" fill="#ea580c" isAnimationActive={false} />
          <Bar dataKey="fined" name="Acima de 30 (multa)" stackId="d" fill="#e11d48" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    )}
  </section>
);

// "Jose Rivan Teixeira Da Silva" -> "Jose Silva", para caber no eixo.
const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : name;
};

const shortFranchise = (name: string) => name.replace(/ FRANQUIA$/, '');

export const AnginPage: React.FC = () => {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const { items, fileName, importedAt } = saved;
  const [error, setError] = useState('');

  const load = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseAngin(decodeCsv(await file.arrayBuffer()))
        .filter((i) => i.status === 'RETIRADO' || i.status === 'BAD');
      if (!parsed.length) throw new Error('O arquivo não tem equipamentos.');
      const next = { items: parsed, fileName: file.name, importedAt: new Date().toISOString() };
      setSaved(next);
      setError('');
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        setError('O relatório foi lido, mas o navegador não permitiu salvá-lo.');
      }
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
          <h1 className="text-xl font-semibold text-slate-900">Angin</h1>
          <p className="text-sm text-slate-600">Equipamentos retirados. Prazo: 7 dias por situação de estoque.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Importar CSV
          <input type="file" accept=".csv" onChange={load} className="sr-only" />
        </label>
      </header>

      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {!items.length && <p className={card}>Importe o relatório Angin para ver o ranking. Ele fica salvo neste navegador até a próxima importação.</p>}

      {items.length > 0 && <>
        <p className="text-sm text-slate-600">{fileName} · importado em {new Date(importedAt).toLocaleString('pt-BR')}</p>
        <div className="grid gap-4 xl:grid-cols-2">
          <DelayChart
            title="Franquias com mais equipamentos fora do prazo"
            data={ranking.filter((r) => r.total > r.onTime).sort((a, b) => (b.total - b.onTime) - (a.total - a.onTime))
              .map((r) => ({ name: shortFranchise(r.franchise), late: r.late, severe: r.severe, fined: r.fined }))}
          />
          <DelayChart
            title="Técnicos com mais equipamentos fora do prazo"
            data={technicians.filter((r) => r.overdue > 0)
              .map((r) => ({ name: shortName(r.technician), late: r.late, severe: r.severe, fined: r.fined }))}
          />
        </div>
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
