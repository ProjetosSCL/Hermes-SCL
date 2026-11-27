import React, { useState } from "react";
import {
  FranchiseKPI,
  AngelPerformanceSummary,
  WorkfinityOS,
  AIPerformanceInsight,
} from "../../../types/performance";
import {
  TrendingUp,
  Award,
  Building2,
  Target,
  Sparkles,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
  Zap,
  Trophy,
} from "lucide-react";
import { driveToDirectUrl } from "../../../utils/angelRegistrationHelper";

interface PerformanceDashboardProps {
  franchisesKPIs: FranchiseKPI[];
  angelSummaries: AngelPerformanceSummary[];
  workfinityList: WorkfinityOS[];
  insights: AIPerformanceInsight[];
  onNavigatePage: (pageId: string) => void;
}

const nInt = new Intl.NumberFormat("pt-BR");
const nBRL = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const hoje = new Date();
const ANO = hoje.getFullYear();
const MES = hoje.toLocaleDateString("pt-BR", { month: "long" });
const MES_LABEL = `${MES.charAt(0).toUpperCase()}${MES.slice(1)} de ${ANO}`;

type PeriodId = "HOJE" | "SEMANA" | "MES_ATUAL" | "ANO";
const PERIODS: { id: PeriodId; label: string; pick: (a: AngelPerformanceSummary) => number }[] = [
  { id: "HOJE", label: "Hoje", pick: (a) => a.dailyOsCount },
  { id: "SEMANA", label: "Esta semana", pick: (a) => a.weeklyOsCount },
  { id: "MES_ATUAL", label: `Mês atual (${MES_LABEL})`, pick: (a) => a.monthlyOsCount },
  { id: "ANO", label: `Ano de ${ANO}`, pick: (a) => a.yearlyOsCount },
];

const INSIGHT_TIPO: Record<AIPerformanceInsight["type"], { label: string; cls: string }> = {
  BEST_PERFORMER: { label: "Destaque", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  REBATE_LOSS: { label: "Perda de rebate", cls: "border-red-200 bg-red-50 text-red-700" },
  KPI_ALERT: { label: "Alerta de KPI", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  TREND: { label: "Tendência", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  SUGGESTION: { label: "Sugestão", cls: "border-slate-200 bg-slate-100 text-slate-700" },
};

const iniciais = (nome: string) =>
  nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

/** Foto do Angel; se não houver foto (ou falhar), mostra as iniciais. */
const AngelAvatar: React.FC<{ name: string; src?: string }> = ({ name, src }) => {
  const [failed, setFailed] = useState(false);
  const url = src ? driveToDirectUrl(src) : "";
  if (!url || failed) {
    return (
      <span
        aria-hidden="true"
        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-black text-emerald-800 ring-2 ring-emerald-500/20"
      >
        {iniciais(name)}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      onError={() => setFailed(true)}
      className="h-9 w-9 flex-shrink-0 rounded-full bg-slate-200 object-cover ring-2 ring-emerald-500/20"
    />
  );
};

const medalCls = (idx: number) =>
  idx === 0
    ? "bg-amber-400 text-amber-950"
    : idx === 1
    ? "bg-slate-300 text-slate-900"
    : idx === 2
    ? "bg-amber-700 text-white"
    : "bg-slate-200 text-slate-700";

const selectCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:text-sm";

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">{children}</p>
);

export const PerformanceDashboard: React.FC<PerformanceDashboardProps> = ({
  franchisesKPIs,
  angelSummaries,
  insights,
  onNavigatePage,
}) => {
  const [selectedFranchise, setSelectedFranchise] = useState<string>("TODAS");
  const [selectedAngel, setSelectedAngel] = useState<string>("TODOS");
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodId>("MES_ATUAL");

  const period = PERIODS.find((p) => p.id === selectedPeriod) ?? PERIODS[2];

  const filteredAngels = angelSummaries.filter((ag) => {
    if (selectedFranchise !== "TODAS" && ag.franchiseName !== selectedFranchise) return false;
    if (selectedAngel !== "TODOS" && ag.angelName !== selectedAngel) return false;
    return true;
  });

  const totalOsToday = filteredAngels.reduce((acc, ag) => acc + ag.dailyOsCount, 0);
  const totalOsMonth = filteredAngels.reduce((acc, ag) => acc + ag.monthlyOsCount, 0);
  const totalWorkedDays = Math.max(
    1,
    Math.round(filteredAngels.reduce((acc, ag) => acc + ag.workedDaysCount, 0) / Math.max(1, filteredAngels.length))
  );
  // Média diária considerando APENAS dias efetivamente trabalhados (nunca dividir por 30)
  const realDailyAvg = (totalOsMonth / totalWorkedDays).toFixed(1).replace(".", ",");

  const dailyGoalTotal = filteredAngels.length * 12;
  const monthlyGoalTotal = filteredAngels.length * 220;
  const pctDia = Math.round((totalOsToday / Math.max(1, dailyGoalTotal)) * 100);
  const pctMes = Math.round((totalOsMonth / Math.max(1, monthlyGoalTotal)) * 100);
  const angels100 = filteredAngels.filter((a) => a.TMAStoneMet && a.TMATonMet && a.CicloMet).length;
  const repasse = filteredAngels.reduce((acc, ag) => acc + ag.finalValue, 0);

  const topAngels = [...filteredAngels].sort((a, b) => period.pick(b) - period.pick(a));
  const topFranchises = [...franchisesKPIs].sort((a, b) => b.totalOSMonth - a.totalOSMonth);

  const kpiLabel = "text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500";
  const kpiCard = "flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
  const kpiNote = "mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500";

  return (
    <div className="space-y-6">
      {/* Título */}
      <div data-st="hero" className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-800/40 bg-emerald-900 p-6 text-white shadow-md md:flex-row md:items-center">
        <div className="min-w-0">
          <p className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-300">
            <Zap className="h-4 w-4" aria-hidden="true" />
            HERMES Performance
          </p>
          <h1 className="text-2xl tracking-tight sm:text-3xl">Dashboard executivo de produtividade</h1>
          <p className="mt-1.5 max-w-xl text-sm text-emerald-100/80">
            OS, produtividade de campo, metas de KPI e repasse das franquias SCL em um só lugar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigatePage("productiveness")}
            className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-black text-slate-950 shadow-md transition-all hover:bg-emerald-400 active:scale-[0.97]"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Final da Rota
          </button>
          <button
            type="button"
            onClick={() => onNavigatePage("ia_performance")}
            className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white transition-all hover:bg-white/20 active:scale-[0.97]"
          >
            <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Assistente IA
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div data-st="card" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="hm-f-fran" className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Franquia</label>
            <select id="hm-f-fran" value={selectedFranchise} onChange={(e) => setSelectedFranchise(e.target.value)} className={selectCls}>
              <option value="TODAS">Todas as franquias</option>
              {franchisesKPIs.map((f) => (
                <option key={f.franchiseId} value={f.franchiseName}>
                  {f.franchiseName} ({f.city})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hm-f-angel" className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Angel</label>
            <select id="hm-f-angel" value={selectedAngel} onChange={(e) => setSelectedAngel(e.target.value)} className={selectCls}>
              <option value="TODOS">Todos os Angels</option>
              {angelSummaries.map((ag) => (
                <option key={ag.angelId} value={ag.angelName}>
                  {ag.angelName} ({ag.franchiseName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hm-f-per" className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Período do ranking</label>
            <select id="hm-f-per" value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value as PeriodId)} className={selectCls}>
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
        </div>
        {(selectedFranchise !== "TODAS" || selectedAngel !== "TODOS") && (
          <button
            type="button"
            onClick={() => {
              setSelectedFranchise("TODAS");
              setSelectedAngel("TODOS");
            }}
            className="mt-3 text-sm font-bold text-emerald-700 hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div data-st="card" className={kpiCard}>
          <div className="flex items-center justify-between gap-2">
            <span className={kpiLabel}>OS do dia</span>
            <Calendar className="hidden h-4 w-4 text-emerald-600 sm:block" aria-hidden="true" />
          </div>
          <p className="text-3xl font-black leading-none tabular-nums tracking-tight text-slate-900">{nInt.format(totalOsToday)}</p>
          <div className={kpiNote}>
            <span>Meta: {nInt.format(dailyGoalTotal)}</span>
            <span className={`font-bold tabular-nums ${totalOsToday >= dailyGoalTotal && dailyGoalTotal > 0 ? "text-emerald-600" : "text-amber-600"}`}>{pctDia}%</span>
          </div>
        </div>

        <div data-st="card" className={kpiCard}>
          <div className="flex items-center justify-between gap-2">
            <span className={kpiLabel}>OS do mês</span>
            <TrendingUp className="hidden h-4 w-4 text-emerald-600 sm:block" aria-hidden="true" />
          </div>
          <p className="text-3xl font-black leading-none tabular-nums tracking-tight text-slate-900">{nInt.format(totalOsMonth)}</p>
          <div className={kpiNote}>
            <span>Meta: {nInt.format(monthlyGoalTotal)}</span>
            <span className="font-bold tabular-nums text-emerald-600">{pctMes}%</span>
          </div>
        </div>

        <div data-st="card" className={`${kpiCard} border-emerald-200 bg-emerald-50/40`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`${kpiLabel} text-emerald-800`}>Média diária real</span>
            <Target className="hidden h-4 w-4 text-emerald-600 sm:block" aria-hidden="true" />
          </div>
          <p className="text-3xl font-black leading-none tabular-nums tracking-tight text-emerald-950">
            {realDailyAvg} <span className="text-sm font-semibold tracking-normal text-emerald-700">OS/dia</span>
          </p>
          <div className="mt-auto border-t border-emerald-200/60 pt-2.5 text-[11px] text-emerald-900">
            Base: {totalWorkedDays} {totalWorkedDays === 1 ? "dia trabalhado" : "dias trabalhados"}, sem dividir por 30
          </div>
        </div>

        <div data-st="card" className={kpiCard}>
          <div className="flex items-center justify-between gap-2">
            <span className={kpiLabel}>Metas cumpridas</span>
            <CheckCircle2 className="hidden h-4 w-4 text-emerald-600 sm:block" aria-hidden="true" />
          </div>
          <p className="text-3xl font-black leading-none tabular-nums tracking-tight text-slate-900">
            {angels100} <span className="text-sm font-semibold tracking-normal text-slate-500">de {filteredAngels.length}</span>
          </p>
          <div className={kpiNote}>TMA Stone, TMA Ton e Ciclo em conformidade</div>
        </div>

        <div data-st="card" className={`${kpiCard} col-span-2 lg:col-span-1`}>
          <div className="flex items-center justify-between gap-2">
            <span className={kpiLabel}>Repasse de bônus previsto</span>
            <Award className="hidden h-4 w-4 text-emerald-600 sm:block" aria-hidden="true" />
          </div>
          <p className="text-3xl font-black leading-none tabular-nums tracking-tight text-emerald-700">
            <span className="mr-1 text-base font-bold">R$</span>
            {nBRL.format(repasse)}
          </p>
          <div className={kpiNote}>
            <span>Base rebate SCL</span>
            <button type="button" onClick={() => onNavigatePage("remuneration")} className="text-xs font-bold text-emerald-700 hover:underline">
              Ver extrato
            </button>
          </div>
        </div>
      </div>

      {/* Alertas */}
      <section data-st="card" aria-labelledby="hm-insights" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 id="hm-insights" className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Alertas e insights operacionais
          </h3>
          <button type="button" onClick={() => onNavigatePage("ia_performance")} className="flex flex-shrink-0 items-center gap-1 text-sm font-bold text-emerald-700 hover:underline">
            Abrir assistente <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {insights.length === 0 ? (
          <Empty>Nenhum alerta no momento.</Empty>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {insights.map((ins) => {
              const t = INSIGHT_TIPO[ins.type] ?? INSIGHT_TIPO.SUGGESTION;
              return (
                <li key={ins.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${t.cls}`}>{t.label}</span>
                    <span className="text-[11px] tabular-nums text-slate-500">
                      {new Date(ins.timestamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{ins.title}</h4>
                  <p className="text-xs leading-relaxed text-slate-600">{ins.message}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Rankings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section data-st="card" aria-labelledby="hm-rk-angels" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id="hm-rk-angels" className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
                <Award className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Produtividade dos Angels
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">OS concluídas · {period.label.toLowerCase()}</p>
            </div>
            <button type="button" onClick={() => onNavigatePage("rankings")} className="flex-shrink-0 text-sm font-bold text-emerald-700 hover:underline">
              Ranking geral
            </button>
          </div>

          {topAngels.length === 0 ? (
            <Empty>Nenhum dado de produtividade carregado.</Empty>
          ) : (
            <ol className="space-y-2">
              {topAngels.map((ag, idx) => (
                <li key={ag.angelId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 transition-colors hover:border-emerald-300">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-black tabular-nums ${medalCls(idx)}`}>{idx + 1}</span>
                    <AngelAvatar name={ag.angelName} src={ag.fotoUrl} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-slate-900">
                        <span className="truncate">{ag.angelName}</span>
                        {ag.isReverseLogisticsResp && (
                          <span className="flex-shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">Reversa</span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {ag.franchiseName} · {ag.workedDaysCount} dias trab.
                      </p>
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="text-base font-black tabular-nums text-slate-900">
                      {nInt.format(period.pick(ag))} <span className="text-[11px] font-medium text-slate-500">OS</span>
                    </p>
                    {selectedPeriod === "MES_ATUAL" && (
                      <p className="text-[11px] font-semibold tabular-nums text-emerald-700">{String(ag.realDailyAverage).replace(".", ",")} OS/dia</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section data-st="card" aria-labelledby="hm-rk-fran" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id="hm-rk-fran" className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
                <Building2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Franquias SCL
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">Volume mensal de OS e conformidade dos indicadores</p>
            </div>
            <button type="button" onClick={() => onNavigatePage("rankings")} className="flex-shrink-0 text-sm font-bold text-emerald-700 hover:underline">
              Ver todas
            </button>
          </div>

          {topFranchises.length === 0 ? (
            <Empty>Nenhuma franquia com dados carregados.</Empty>
          ) : (
            <ol className="space-y-2">
              {topFranchises.map((f, idx) => {
                const allMet = f.TMAStone <= f.TMAStoneTarget && f.TMATon <= f.TMATonTarget && f.Ciclo <= f.CicloTarget;
                return (
                  <li key={f.franchiseId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 transition-colors hover:border-emerald-300">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-black tabular-nums text-emerald-900">{idx + 1}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 sm:truncate">Franquia {f.franchiseName}</p>
                        <p className="flex items-center gap-1.5 truncate text-[11px] text-slate-500">
                          <span className="truncate">{f.city}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`flex-shrink-0 font-bold ${allMet ? "text-emerald-600" : "text-amber-600"}`}>{allMet ? "KPIs atingidos" : "Pendência de TMA"}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className="text-base font-black tabular-nums text-slate-900">
                        {nInt.format(f.totalOSMonth)} <span className="text-[11px] font-medium text-slate-500">OS</span>
                      </p>
                      <p className="text-[11px] font-semibold tabular-nums text-emerald-700">Rebate líquido: R$ {nInt.format(Math.round(f.netRebateBase))}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
};
