import React, { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, CircleAlert, Clock3, ShieldAlert } from 'lucide-react';
import { decodeCsv } from '../../utils/angin';
import { CLOSED, Order, daysBetween, parseOrders, summarizeByFranchise } from '../../utils/reversas';
import {
  BAND_META,
  ManagementEmptyState,
  ManagementErrorAlert,
  ManagementFileMeta,
  ManagementFilterBar,
  ManagementHero,
  ManagementImportButton,
  ManagementSection,
  ManagementSummaryCard,
  StatusPill,
  TABLE_CLASS,
} from './ManagementUI';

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

const statusTone = (status: string): 'default' | 'late' | 'fined' => {
  if (status === 'REJEITADA' || status.includes('DIVERG')) return 'fined';
  if (!CLOSED.includes(status)) return 'late';
  return 'default';
};

const statusIcon = (status: string) => {
  if (status === 'REJEITADA') return ShieldAlert;
  if (status.includes('DIVERG')) return CircleAlert;
  if (CLOSED.includes(status)) return CheckCircle2;
  return Clock3;
};

export const ReversePage: React.FC = () => {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [error, setError] = useState('');
  const [franchiseFilter, setFranchiseFilter] = useState('Todas');
  const [search, setSearch] = useState('');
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
      setFranchiseFilter('Todas');
      setSearch('');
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

  const allFranchises = [...new Set<string>(orders.map((o) => o.franchise))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
  const filteredOrders = orders.filter((o) => {
    if (franchiseFilter !== 'Todas' && o.franchise !== franchiseFilter) return false;
    if (!normalizedSearch) return true;
    return `${o.id} ${o.franchise} ${o.status} ${o.type}`
      .toLocaleLowerCase('pt-BR')
      .includes(normalizedSearch);
  });

  // Os prazos são contados até a data da importação.
  const reference = new Date(importedAt).getTime();
  const franchises = summarizeByFranchise(filteredOrders, reference);
  const open = filteredOrders.filter((o) => !CLOSED.includes(o.status)).sort((a, b) => a.created - b.created);
  const statuses = [...new Set<string>(filteredOrders.map((o) => o.status))];

  return (
    <div className="space-y-5">
      <ManagementHero
        eyebrow="Gestão · Relatórios"
        title="Reversas"
        description="Acompanhamento de ordens de movimentação para o centro de distribuição. Prazo esperado: uma OM a cada 7 dias."
        icon={ArrowLeftRight}
        action={<ManagementImportButton onFile={load} />}
      />

      {error && <ManagementErrorAlert message={error} />}

      {!orders.length && (
        <ManagementEmptyState
          icon={ArrowLeftRight}
          title="Nenhum relatório de reversas importado"
          description="Importe o CSV de ordens de movimentação para verificar o prazo desde a última OM e acompanhar as ordens em aberto. O arquivo fica salvo neste navegador."
        />
      )}

      {orders.length > 0 && (
        <>
          <ManagementFileMeta fileName={fileName} importedAt={importedAt} />

          <ManagementFilterBar
            searchId="reversas-search"
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar por OM, franquia, status, tipo…"
            franchises={allFranchises}
            selectedFranchise={franchiseFilter}
            onFranchiseChange={setFranchiseFilter}
          />

          <section aria-label="Resumo de status das reversas" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {statuses.map((s) => {
              const count = filteredOrders.filter((o) => o.status === s).length;
              return (
                <ManagementSummaryCard
                  key={s}
                  label={s}
                  value={count}
                  note={`${filteredOrders.length ? Math.round((count / filteredOrders.length) * 100) : 0}% das OMs`}
                  icon={statusIcon(s)}
                  tone={statusTone(s)}
                />
              );
            })}
          </section>

          <ManagementSection
            title="Franquias"
            subtitle="Ordenadas pelo maior tempo desde a última OM válida (rejeitadas não entram na contagem)."
            badge={franchises.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>Franquia</th>
                    <th className="text-right">Dias desde a última OM</th>
                    <th className="text-right">OMs abertas</th>
                    <th className="text-right">Equipamentos em aberto</th>
                    <th className="text-right">Rejeitadas</th>
                    <th className="text-right">Com divergência</th>
                    <th className="text-right">Total de OMs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {franchises.map((f) => {
                    const late = f.sinceLast === null || f.sinceLast > 7;
                    return (
                      <tr key={f.franchise}>
                        <td className="font-semibold text-slate-900">{f.franchise}</td>
                        <td className="text-right">
                          {f.sinceLast === null ? (
                            <StatusPill label="Sem OM válida" tone="danger" />
                          ) : (
                            <span className={`font-bold tabular-nums ${late ? BAND_META.fined.text : BAND_META.onTime.text}`}>
                              {f.sinceLast}
                            </span>
                          )}
                        </td>
                        <td className={`text-right font-semibold tabular-nums ${f.open ? BAND_META.late.text : 'text-slate-400'}`}>{f.open}</td>
                        <td className="text-right tabular-nums">{f.openUnits}</td>
                        <td className={`text-right font-semibold tabular-nums ${f.rejected ? BAND_META.fined.text : 'text-slate-400'}`}>{f.rejected}</td>
                        <td className={`text-right font-semibold tabular-nums ${f.divergent ? BAND_META.severe.text : 'text-slate-400'}`}>{f.divergent}</td>
                        <td className="text-right font-bold tabular-nums text-slate-900">{f.total}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ManagementSection>

          <ManagementSection
            title="Ordens em aberto"
            subtitle="Ordens que ainda não estão fechadas, fechadas com divergência ou rejeitadas."
            badge={open.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>OM</th>
                    <th>Franquia</th>
                    <th>Status</th>
                    <th>Tipo</th>
                    <th className="text-right">Quantidade</th>
                    <th className="text-right">Dias desde a criação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {open.map((o) => {
                    const days = daysBetween(o.created, reference);
                    return (
                      <tr key={o.id}>
                        <td className="font-mono font-bold text-emerald-800">{o.id}</td>
                        <td className="font-medium text-slate-900">{o.franchise}</td>
                        <td><StatusPill label={o.status} tone="warn" /></td>
                        <td>{o.type}</td>
                        <td className="text-right tabular-nums">{o.quantity}</td>
                        <td className={`text-right font-bold tabular-nums ${days > 7 ? BAND_META.fined.text : BAND_META.onTime.text}`}>
                          {days}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ManagementSection>
        </>
      )}
    </div>
  );
};
