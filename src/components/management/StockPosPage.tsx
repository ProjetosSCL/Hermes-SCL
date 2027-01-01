import React, { useState } from 'react';
import { Boxes, CheckCircle2, CircleAlert, Package, ShieldAlert } from 'lucide-react';
import { AnginItem, bandOf, decodeCsv, parseAngin } from '../../utils/angin';
import {
  BAND_META,
  BandPill,
  ManagementEmptyState,
  ManagementErrorAlert,
  ManagementFileMeta,
  ManagementFilterBar,
  ManagementHero,
  ManagementImportButton,
  ManagementSection,
  ManagementSummaryCard,
  TABLE_CLASS,
} from './ManagementUI';

// Última importação, guardada neste navegador até o próximo relatório.
const STORAGE_KEY = 'hermes:estoque-pos';
// O prazo de 7 dias vale só para estas situações.
const WITH_DEADLINE = ['RETIRADO', 'BAD'];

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

const statusTone = (status: string): 'default' | 'late' | 'fined' =>
  status === 'BAD' ? 'fined' : status === 'RETIRADO' ? 'late' : 'default';

const statusIcon = (status: string) =>
  status === 'BAD' ? ShieldAlert : status === 'RETIRADO' ? CircleAlert : status === 'GOOD' ? CheckCircle2 : Package;

export const StockPosPage: React.FC = () => {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [error, setError] = useState('');
  const [franchiseFilter, setFranchiseFilter] = useState('Todas');
  const [search, setSearch] = useState('');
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

  const allFranchises = [...new Set<string>(items.map((i) => i.franchise))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
  const filteredItems = items.filter((i) => {
    if (franchiseFilter !== 'Todas' && i.franchise !== franchiseFilter) return false;
    if (!normalizedSearch) return true;
    return `${i.franchise} ${i.technician} ${i.model} ${i.serial} ${i.status}`
      .toLocaleLowerCase('pt-BR')
      .includes(normalizedSearch);
  });

  const statuses = countBy(filteredItems, (i) => i.status);
  const franchises = countBy(filteredItems, (i) => i.franchise);
  const models = countBy(filteredItems.filter((i) => i.status === 'GOOD'), (i) => i.model);
  const overdue = filteredItems.filter((i) => WITH_DEADLINE.includes(i.status) && i.days > 7).sort((a, b) => b.days - a.days);

  return (
    <div className="space-y-5">
      <ManagementHero
        eyebrow="Gestão · Relatórios"
        title="Estoque POS"
        description="Visão geral do estoque por situação e franquia. O prazo de 7 dias se aplica apenas a Retirado e Bad."
        icon={Package}
        action={<ManagementImportButton onFile={load} />}
      />

      {error && <ManagementErrorAlert message={error} />}

      {!items.length && (
        <ManagementEmptyState
          icon={Package}
          title="Nenhum relatório de estoque importado"
          description="Importe o CSV de estoque POS para acompanhar saldos por franquia, modelos Good e itens Retirado/Bad fora do prazo. O arquivo fica salvo neste navegador."
        />
      )}

      {items.length > 0 && (
        <>
          <ManagementFileMeta fileName={fileName} importedAt={importedAt} />

          <ManagementFilterBar
            searchId="stock-pos-search"
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar por franquia, modelo, série, técnico…"
            franchises={allFranchises}
            selectedFranchise={franchiseFilter}
            onFranchiseChange={setFranchiseFilter}
          />

          <section aria-label="Resumo do estoque POS" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <ManagementSummaryCard label="Total de equipamentos" value={filteredItems.length} note={`${franchises.length} franquia(s)`} icon={Boxes} />
            {statuses.map(([name, total]) => (
              <ManagementSummaryCard
                key={name}
                label={name}
                value={total}
                note={`${filteredItems.length ? Math.round((total / filteredItems.length) * 100) : 0}% do estoque`}
                icon={statusIcon(name)}
                tone={statusTone(name)}
              />
            ))}
          </section>

          <ManagementSection
            title="Estoque por franquia"
            subtitle="Distribuição por situação de estoque e itens com prazo vencido."
            badge={franchises.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>Franquia</th>
                    {statuses.map(([s]) => (
                      <th key={s} className="text-right">{s}</th>
                    ))}
                    <th className="text-right">Total</th>
                    <th className="text-right">Retirado/Bad fora do prazo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {franchises.map(([name, total]) => {
                    const franchiseOverdue = overdue.filter((i) => i.franchise === name).length;
                    return (
                      <tr key={name}>
                        <td className="font-semibold text-slate-900">{name}</td>
                        {statuses.map(([s]) => (
                          <td key={s} className="text-right tabular-nums">
                            {filteredItems.filter((i) => i.franchise === name && i.status === s).length}
                          </td>
                        ))}
                        <td className="text-right font-bold tabular-nums text-slate-900">{total}</td>
                        <td className={`text-right font-bold tabular-nums ${franchiseOverdue ? BAND_META.fined.text : 'text-slate-400'}`}>
                          {franchiseOverdue}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ManagementSection>

          <ManagementSection
            title="Retirado e Bad fora do prazo"
            subtitle="Equipamentos com mais de 7 dias pendentes de triagem ou movimentação."
            badge={overdue.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>Dias</th>
                    <th>Faixa</th>
                    <th>Franquia</th>
                    <th>Situação</th>
                    <th>Modelo</th>
                    <th>Série</th>
                    <th>Técnico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overdue.map((i, idx) => {
                    const band = bandOf(i.days);
                    return (
                      <tr key={`${i.serial}-${idx}`}>
                        <td className={`font-bold tabular-nums ${BAND_META[band].text}`}>{i.days}</td>
                        <td><BandPill band={band} /></td>
                        <td className="font-medium text-slate-900">{i.franchise}</td>
                        <td>{i.status}</td>
                        <td>{i.model}</td>
                        <td className="font-mono font-bold text-emerald-800">{i.serial || '—'}</td>
                        <td>{i.technician || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ManagementSection>

          <ManagementSection
            title="Equipamentos Good por modelo"
            subtitle="Quantidade disponível para reutilização em cada modelo."
            badge={models.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>Modelo</th>
                    <th className="text-right">Quantidade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {models.map(([name, total]) => (
                    <tr key={name}>
                      <td className="font-semibold text-slate-900">{name}</td>
                      <td className="text-right font-bold tabular-nums text-slate-900">{total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ManagementSection>
        </>
      )}
    </div>
  );
};
