import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { decodeCsv } from '../../utils/angin';
import { CLOSED, Order, daysBetween, parseOrders, summarizeByFranchise } from '../../utils/reversas';

// Última importação, guardada neste navegador até o próximo relatório.
const STORAGE_KEY = 'hermes:reversas';

interface Saved { orders: Order[]; fileName: string; importedAt: string }

const readSaved = (): Saved => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved?.orders)) return saved;
  } catch {
    // Armazenamento bloqueado ou conteúdo inválido: começa vazio.
  }
  return { orders: [], fileName: '', importedAt: '' };
};

export const ReversePage: React.FC = () => {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [error, setError] = useState('');
  const { orders, fileName, importedAt } = saved;

  const load = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseOrders(decodeCsv(await file.arrayBuffer()));
      if (!parsed.length) throw new Error('O arquivo não tem ordens de movimentação.');
      const next = { orders: parsed, fileName: file.name, importedAt: new Date().toISOString() };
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

  // Os prazos são contados até a data da importação.
  const reference = new Date(importedAt).getTime();
  const franchises = summarizeByFranchise(orders, reference);
  const open = orders.filter((o) => !CLOSED.includes(o.status)).sort((a, b) => a.created - b.created);
  const statuses = [...new Set(orders.map((o) => o.status))];
  const table = 'w-full whitespace-nowrap text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2';
  const card = 'overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-800';

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Reversas</h1>
          <p className="text-sm text-slate-600">Cada franquia deve abrir uma ordem de movimentação a cada 7 dias.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Importar CSV
          <input type="file" accept=".csv" onChange={load} className="sr-only" />
        </label>
      </header>

      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {!orders.length && <p className={card}>Importe o relatório de reversas. Ele fica salvo neste navegador até a próxima importação.</p>}

      {orders.length > 0 && <>
        <p className="text-sm text-slate-600">{fileName} · importado em {new Date(importedAt).toLocaleString('pt-BR')}</p>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {statuses.map((s) => (
            <div key={s} className={card}><p className="text-xs font-semibold text-slate-500">{s}</p><p className="text-2xl font-semibold">{orders.filter((o) => o.status === s).length}</p></div>
          ))}
        </div>

        <section className={card}>
          <h2 className="font-semibold">Franquias</h2>
          <table className={table}>
            <thead><tr><th>Franquia</th><th>Dias desde a última OM</th><th>OMs abertas</th><th>Equipamentos em aberto</th><th>Rejeitadas</th><th>Com divergência</th><th>Total de OMs</th></tr></thead>
            <tbody>
              {franchises.map((f) => (
                <tr key={f.franchise} className="border-t border-slate-200">
                  <td>{f.franchise}</td>
                  <td className={`font-semibold ${f.sinceLast === null || f.sinceLast > 7 ? 'text-rose-600' : 'text-emerald-700'}`}>{f.sinceLast ?? 'Sem OM válida'}</td>
                  <td>{f.open}</td><td>{f.openUnits}</td><td>{f.rejected}</td><td>{f.divergent}</td><td>{f.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Ordens em aberto ({open.length})</h2>
          <table className={table}>
            <thead><tr><th>OM</th><th>Franquia</th><th>Status</th><th>Tipo</th><th>Quantidade</th><th>Dias desde a criação</th></tr></thead>
            <tbody>
              {open.map((o) => (
                <tr key={o.id} className="border-t border-slate-200">
                  <td>{o.id}</td><td>{o.franchise}</td><td>{o.status}</td><td>{o.type}</td><td>{o.quantity}</td><td className="font-semibold">{daysBetween(o.created, reference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>}
    </div>
  );
};
