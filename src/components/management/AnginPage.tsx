import React, { useState } from 'react';
import { BarChart3, CheckCircle2, Clock3, ShieldAlert, TriangleAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AnginItem, bandOf, decodeCsv, parseAngin, rankFranchises, rankTechnicians } from '../../utils/angin';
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

const DelayChart = ({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle: string;
  data: { name: string; late: number; severe: number; fined: number }[];
}) => (
  <ManagementSection title={title} subtitle={subtitle} badge={data.length}>
    <div className="p-5">
      {!data.length ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
          Nenhum equipamento fora do prazo.
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={90 + data.length * 36}>
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(30,40,30,0.12)" />
            <XAxis type="number" allowDecimals={false} tick={{ fill: '#46564A', fontSize: 12 }} axisLine={{ stroke: 'rgba(30,40,30,0.16)' }} />
            <YAxis type="category" dataKey="name" width={165} interval={0} tick={{ fill: '#1E281E', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(0,70,30,0.06)' }}
              contentStyle={{
                borderRadius: 14,
                border: '1px solid rgba(30,40,30,0.12)',
                backgroundColor: '#FFFFFF',
                color: '#1E281E',
                boxShadow: '0 10px 28px rgba(0,51,23,0.12)',
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} formatter={(value) => <span style={{ color: '#2B332B' }}>{value}</span>} />
            <Bar dataKey="late" name="8–14 dias" stackId="d" fill="#D97706" isAnimationActive={false} />
            <Bar dataKey="severe" name="15–30 dias" stackId="d" fill="#EA580C" isAnimationActive={false} />
            <Bar dataKey="fined" name="Acima de 30 (multa)" stackId="d" fill="#DC2626" radius={[0, 6, 6, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  </ManagementSection>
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
  const [franchiseFilter, setFranchiseFilter] = useState('Todas');
  const [search, setSearch] = useState('');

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

  const ranking = rankFranchises(filteredItems);
  const technicians = rankTechnicians(filteredItems);
  const unassigned = filteredItems.filter((i) => !i.technician.trim());
  const overdue = filteredItems.filter((i) => i.days > 7).sort((a, b) => b.days - a.days);
  const onTimeCount = filteredItems.filter((i) => i.days <= 7).length;
  const lateAndSevereCount = filteredItems.filter((i) => i.days > 7 && i.days <= 30).length;
  const finedCount = filteredItems.filter((i) => i.days > 30).length;
  const onTimePct = filteredItems.length ? Math.floor((onTimeCount / filteredItems.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <ManagementHero
        eyebrow="Gestão · Relatórios"
        title="Angin"
        description="Comparativo de equipamentos retirados e Bad por franquia e técnico. Prazo de 7 dias por situação de estoque."
        icon={BarChart3}
        action={<ManagementImportButton onFile={load} />}
      />

      {error && <ManagementErrorAlert message={error} />}

      {!items.length && (
        <ManagementEmptyState
          icon={BarChart3}
          title="Nenhum relatório Angin importado"
          description="Importe o CSV do relatório Angin para visualizar gráficos, rankings e equipamentos fora do prazo. A última importação fica salva neste navegador."
        />
      )}

      {items.length > 0 && (
        <>
          <ManagementFileMeta fileName={fileName} importedAt={importedAt} />

          <ManagementFilterBar
            searchId="angin-search"
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar por franquia, técnico, modelo, série…"
            franchises={allFranchises}
            selectedFranchise={franchiseFilter}
            onFranchiseChange={setFranchiseFilter}
          />

          <section aria-label="Resumo do relatório Angin" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <ManagementSummaryCard label="Retirado e Bad" value={filteredItems.length} note={`${ranking.length} franquia(s)`} icon={BarChart3} />
            <ManagementSummaryCard
              label="No prazo (≤ 7d)"
              value={onTimeCount}
              note={`${onTimePct}% do total`}
              icon={CheckCircle2}
            />
            <ManagementSummaryCard
              label="Atraso (8–30d)"
              value={lateAndSevereCount}
              note="Requer acompanhamento"
              icon={Clock3}
              tone={lateAndSevereCount > 0 ? 'late' : 'default'}
            />
            <ManagementSummaryCard
              label="Acima de 30d (multa)"
              value={finedCount}
              note={finedCount > 0 ? 'Risco de multa' : 'Sem multas'}
              icon={finedCount > 0 ? ShieldAlert : TriangleAlert}
              tone={finedCount > 0 ? 'fined' : 'default'}
            />
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <DelayChart
              title="Franquias fora do prazo"
              subtitle="Equipamentos distribuídos por faixa de atraso."
              data={ranking
                .filter((r) => r.total > r.onTime)
                .sort((a, b) => (b.total - b.onTime) - (a.total - a.onTime))
                .map((r) => ({ name: shortFranchise(r.franchise), late: r.late, severe: r.severe, fined: r.fined }))}
            />
            <DelayChart
              title="Técnicos fora do prazo"
              subtitle="Volume de equipamentos atrasados por responsável."
              data={technicians
                .filter((r) => r.overdue > 0)
                .map((r) => ({ name: shortName(r.technician), late: r.late, severe: r.severe, fined: r.fined }))}
            />
          </div>

          <ManagementSection
            title="Ranking das franquias"
            subtitle="Ordenado por percentual no prazo e menor quantidade de atrasos graves."
            badge={ranking.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>#</th>
                    <th>Franquia</th>
                    <th className="text-right">No prazo</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">8–14 dias</th>
                    <th className="text-right">15–30 dias</th>
                    <th className="text-right">Acima de 30 (multa)</th>
                    <th className="text-right">Maior prazo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ranking.map((r, i) => (
                    <tr key={r.franchise}>
                      <td className="font-bold tabular-nums text-slate-500">{i + 1}</td>
                      <td className="font-semibold text-slate-900">{r.franchise}</td>
                      <td className={`text-right font-bold tabular-nums ${r.score >= 80 ? BAND_META.onTime.text : r.score >= 50 ? BAND_META.late.text : BAND_META.fined.text}`}>
                        {Math.floor(r.score)}%
                      </td>
                      <td className="text-right font-semibold tabular-nums">{r.total}</td>
                      <td className={`text-right font-semibold tabular-nums ${r.late ? BAND_META.late.text : 'text-slate-400'}`}>{r.late}</td>
                      <td className={`text-right font-semibold tabular-nums ${r.severe ? BAND_META.severe.text : 'text-slate-400'}`}>{r.severe}</td>
                      <td className={`text-right font-semibold tabular-nums ${r.fined ? BAND_META.fined.text : 'text-slate-400'}`}>{r.fined}</td>
                      <td className="text-right tabular-nums">{r.maxDays} dias</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ManagementSection>

          <ManagementSection
            title="Ranking de técnicos com mais atrasos"
            subtitle={`Sem técnico no relatório: ${unassigned.length} equipamentos, ${unassigned.filter((i) => i.days > 7).length} fora do prazo.`}
            badge={technicians.length}
          >
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th>#</th>
                    <th>Técnico</th>
                    <th>Franquia</th>
                    <th className="text-right">Acima de 7 dias</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Acima de 30</th>
                    <th className="text-right">Maior prazo</th>
                    <th className="text-right">Média de dias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {technicians.map((r, i) => (
                    <tr key={`${r.technician}|${r.franchise}`}>
                      <td className="font-bold tabular-nums text-slate-500">{i + 1}</td>
                      <td className="font-semibold text-slate-900">{r.technician}</td>
                      <td>{r.franchise}</td>
                      <td className={`text-right font-bold tabular-nums ${r.overdue ? BAND_META.late.text : 'text-slate-500'}`}>{r.overdue}</td>
                      <td className="text-right tabular-nums">{r.total}</td>
                      <td className={`text-right font-semibold tabular-nums ${r.fined ? BAND_META.fined.text : 'text-slate-400'}`}>{r.fined}</td>
                      <td className="text-right tabular-nums">{r.maxDays}</td>
                      <td className="text-right tabular-nums">{r.avgDays.toFixed(1).replace('.', ',')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ManagementSection>

          <ManagementSection
            title="Equipamentos fora do prazo"
            subtitle="Itens Retirado ou Bad parados há mais de 7 dias."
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
        </>
      )}
    </div>
  );
};
