import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { AnginItem, bandOf, decodeCsv, parseAngin } from '../../utils/angin';

// Última importação, guardada neste navegador até o próximo relatório.
const STORAGE_KEY = 'hermes:estoque-pos';
// O prazo de 7 dias vale só para estas situações.
const WITH_DEADLINE = ['RETIRADO', 'BAD'];
const TONE = { onTime: 'text-emerald-700', late: 'text-amber-600', severe: 'text-orange-600', fined: 'text-rose-600' };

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

const countBy = (items: AnginItem[], key: (item: AnginItem) => string) => {
  const map = new Map<string, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
  return [...map].sort((a, b) => b[1] - a[1]);
};

export const StockPosPage: React.FC = () => {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [error, setError] = useState('');
  const { items, fileName, importedAt } = saved;

  const load = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseAngin(decodeCsv(await file.arrayBuffer()));
      if (!parsed.length) throw new Error('O arquivo não tem equipamentos.');
      // Guarda só as colunas usadas na tela.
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

  const statuses = countBy(items, (i) => i.status);
  const franchises = countBy(items, (i) => i.franchise);
  const models = countBy(items.filter((i) => i.status === 'GOOD'), (i) => i.model);
  const overdue = items.filter((i) => WITH_DEADLINE.includes(i.status) && i.days > 7).sort((a, b) => b.days - a.days);
  const table = 'w-full whitespace-nowrap text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2';
  const card = 'overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-800';

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Estoque POS</h1>
          <p className="text-sm text-slate-600">Prazo de 7 dias apenas para Retirado e Bad.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Importar CSV
          <input type="file" accept=".csv" onChange={load} className="sr-only" />
        </label>
      </header>

      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {!items.length && <p className={card}>Importe o relatório de estoque. Ele fica salvo neste navegador até a próxima importação.</p>}

      {items.length > 0 && <>
        <p className="text-sm text-slate-600">{fileName} · importado em {new Date(importedAt).toLocaleString('pt-BR')}</p>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[['Total', items.length] as const, ...statuses].map(([name, total]) => (
            <div key={name} className={card}><p className="text-xs font-semibold text-slate-500">{name}</p><p className="text-2xl font-semibold">{total}</p></div>
          ))}
        </div>

        <section className={card}>
          <h2 className="font-semibold">Estoque por franquia</h2>
          <table className={table}>
            <thead><tr><th>Franquia</th>{statuses.map(([s]) => <th key={s}>{s}</th>)}<th>Total</th><th>Retirado/Bad fora do prazo</th></tr></thead>
            <tbody>
              {franchises.map(([name, total]) => (
                <tr key={name} className="border-t border-slate-200">
                  <td>{name}</td>
                  {statuses.map(([s]) => <td key={s}>{items.filter((i) => i.franchise === name && i.status === s).length}</td>)}
                  <td className="font-semibold">{total}</td>
                  <td className="font-semibold text-rose-600">{overdue.filter((i) => i.franchise === name).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Retirado e Bad fora do prazo ({overdue.length})</h2>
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

        <section className={card}>
          <h2 className="font-semibold">Equipamentos Good por modelo</h2>
          <table className={table}>
            <thead><tr><th>Modelo</th><th>Quantidade</th></tr></thead>
            <tbody>{models.map(([name, total]) => <tr key={name} className="border-t border-slate-200"><td>{name}</td><td>{total}</td></tr>)}</tbody>
          </table>
        </section>
      </>}
    </div>
  );
};
