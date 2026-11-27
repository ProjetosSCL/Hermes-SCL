import React, { useEffect, useState } from "react";
import { PageSkeleton } from "../../Skeleton";
import { Target, Calendar, CheckCircle2, XCircle, Clock, Filter, Search, Pencil, Building2, Loader2, RefreshCw } from "lucide-react";
import * as api from "../../../services/api";
import { supabase } from "../../../services/supabaseClient";
import { Franchise, UserAgent } from "../../../types";

/**
 * Indicadores de Performance das Franquias (mês fechado).
 * TMA Stone, TMA TON e Ciclo de cada franquia são herdados por todos os Angels dela no cálculo da
 * remuneração variável. Esta tela só consulta: os números são lançados em
 * Remuneração Variável → Franquias & Rebate (um único lugar de lançamento).
 */

/** O cadastro às vezes guarda "RN - JOÃO CÂMARA" no campo da UF: aqui sempre sai só "RN". */
const ufDe = (regiao?: string): string => {
  const m = /^\s*([A-Za-z]{2})(?=\s*[-–/]|\s*$)/.exec(regiao ?? "");
  return m ? m[1].toUpperCase() : regiao ?? "";
};

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const dec = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const horas = (v: number | null) => (v === null ? "—" : dec(v, 2));
const inteiro = (v: number) => v.toLocaleString("pt-BR");
const bate = (v: number | null, meta: number, menorMelhor: boolean): boolean | null => (v === null ? null : menorMelhor ? v <= meta : v >= meta);
const ehAngel = (a: UserAgent) => (a.jobTitle || "").toLowerCase().includes("angel");
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Situacao = "CONFORME" | "RESSALVA" | "PENDENTE";
type Filtro = "TODAS" | Situacao;

const PersonAvatar: React.FC<{ name: string; url?: string; size?: number }> = ({ name, url, size = 18 }) => {
  const [quebrada, setQuebrada] = useState(false);
  useEffect(() => setQuebrada(false), [url]);
  const dim = { width: size, height: size };
  if (url && !quebrada) return <img src={url} alt="" style={dim} onError={() => setQuebrada(true)} className="rounded-full object-cover border border-emerald-300 bg-white flex-shrink-0" />;
  return (
    <div aria-hidden="true" style={{ ...dim, fontSize: Math.max(7, Math.round(size * 0.4)) }} className="rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center font-black flex-shrink-0">
      {name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
    </div>
  );
};

const FranchiseAvatar: React.FC<{ name: string; url?: string; size?: number }> = ({ name, url, size = 28 }) => {
  const [quebrada, setQuebrada] = useState(false);
  useEffect(() => setQuebrada(false), [url]);
  const dim = { width: size, height: size };
  if (url && !quebrada) return <img src={url} alt="" style={dim} onError={() => setQuebrada(true)} className="rounded-full object-cover border border-slate-200 bg-white flex-shrink-0" />;
  return (
    <div aria-hidden="true" style={{ ...dim, fontSize: Math.max(8, Math.round(size * 0.34)) }} className="rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center font-black flex-shrink-0">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
};

export const PerformanceIndicators: React.FC<{ onEditar?: () => void }> = ({ onEditar }) => {
  const agora = new Date();
  const mesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [franchises, setFranchises] = useState<Franchise[]>([]);
  const [agents, setAgents] = useState<UserAgent[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<api.FranchiseHistoryRow[]>([]);
  const [settings, setSettings] = useState<api.CompensationSettings | null>(null);
  const [reversa, setReversa] = useState<Record<string, boolean> | null>(null);
  const [ano, setAno] = useState(mesAnterior.getFullYear());
  const [mes, setMes] = useState(mesAnterior.getMonth() + 1);
  const [filtro, setFiltro] = useState<Filtro>("TODAS");
  const [busca, setBusca] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelado = false;
    setLoading(true);
    setErro(null);
    (async () => {
      try {
        let admin = false;
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          try {
            admin = (await api.fetchMyProfile(data.user.id)).role === "ADMIN";
          } catch {
            admin = false;
          }
        }
        const [f, a, ph, hist, st, rev] = await Promise.all([
          api.fetchFranchises(),
          api.fetchAgents(),
          api.fetchFranchisePhotos().catch(() => ({} as Record<string, string>)),
          api.fetchFranchiseHistory(),
          api.fetchCompensationSettings(),
          api.fetchReverseFlags().catch(() => null as Record<string, boolean> | null),
        ]);
        if (cancelado) return;
        setIsAdmin(admin);
        setFranchises(f);
        setAgents(a);
        setPhotos(ph);
        setRows(hist);
        setSettings(st);
        setReversa(rev);
      } catch (e) {
        console.error(e);
        if (!cancelado) setErro("Não foi possível carregar os indicadores.");
      } finally {
        if (!cancelado) setLoading(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [tentativa]);

  if (loading)
    return (
      <PageSkeleton label="Carregando indicadores" />
    );
  if (erro || !settings)
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-10 text-center">
        <p className="text-sm text-red-700">{erro ?? "Não foi possível carregar as regras e metas."}</p>
        <button
          type="button"
          onClick={() => setTentativa((n) => n + 1)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-bold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Tentar de novo
        </button>
      </div>
    );

  const s = settings;
  const anos = [agora.getFullYear() - 1, agora.getFullYear(), agora.getFullYear() + 1];
  const ehMesAnterior = ano === mesAnterior.getFullYear() && mes === mesAnterior.getMonth() + 1;
  const periodo = `${MESES[mes - 1]} de ${ano}`;
  const franquias = [...franchises].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const metaTxt = `≤${dec(s.tmaStoneTarget, 2)}h | ≤${dec(s.tmaTonTarget, 2)}h | ≤${dec(s.cicloTarget, 2)}h`;

  // percentual que cada Angel herda: mesma regra do cálculo oficial (calculate_angel_variable_pct)
  const pctAngel = (h: { s: boolean | null; t: boolean | null; c: boolean | null }, faz: boolean) =>
    faz
      ? (h.s ? s.pctTmaStoneReversa : 0) + (h.t ? s.pctTmaTonReversa : 0) + (h.c ? s.pctCicloReversa : 0)
      : (h.s ? s.pctTmaStoneNormal : 0) + (h.t ? s.pctTmaTonNormal : 0);
  const maxAngel = (faz: boolean) => (faz ? s.pctTmaStoneReversa + s.pctTmaTonReversa + s.pctCicloReversa : s.pctTmaStoneNormal + s.pctTmaTonNormal);

  const cartoes = franquias.map((f) => {
    const ind = rows.find((r) => r.franchiseId === f.id && r.year === ano && r.month === mes) ?? null;
    const angels = agents.filter((a) => a.franchiseName === f.name && ehAngel(a)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const precisaCiclo = reversa ? angels.some((a) => reversa[a.id]) : true;
    const h = {
      s: ind ? bate(ind.tmaStone, s.tmaStoneTarget, s.tmaStoneLowerIsBetter) : null,
      t: ind ? bate(ind.tmaTon, s.tmaTonTarget, s.tmaTonLowerIsBetter) : null,
      c: ind ? bate(ind.ciclo, s.cicloTarget, s.cicloLowerIsBetter) : null,
    };
    const aplicaveis = [h.s, h.t, ...(precisaCiclo || h.c !== null ? [h.c] : [])];
    const faltando = !ind || h.s === null || h.t === null || (precisaCiclo && h.c === null);
    const situacao: Situacao = faltando ? "PENDENTE" : aplicaveis.every((x) => x === true) ? "CONFORME" : "RESSALVA";
    return { f, ind, angels, precisaCiclo, h, situacao, atingidas: aplicaveis.filter((x) => x === true).length, total: aplicaveis.length };
  });

  const nConformes = cartoes.filter((c) => c.situacao === "CONFORME").length;
  const nRessalva = cartoes.filter((c) => c.situacao === "RESSALVA").length;
  const nPendentes = cartoes.filter((c) => c.situacao === "PENDENTE").length;
  const mediaDe = (xs: (number | null)[]) => {
    const ok = xs.filter((x): x is number => x !== null);
    return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
  };
  const mStone = mediaDe(cartoes.map((c) => c.ind?.tmaStone ?? null));
  const mTon = mediaDe(cartoes.map((c) => c.ind?.tmaTon ?? null));
  const mCiclo = mediaDe(cartoes.map((c) => c.ind?.ciclo ?? null));
  const buscaN = semAcento(busca.trim());
  const visiveis = cartoes
    .filter((c) => filtro === "TODAS" || c.situacao === filtro)
    .filter((c) => !buscaN || semAcento(`${c.f.name} ${c.f.cityRegion}`).includes(buscaN));

  const corMedia = (v: number | null, meta: number, menor: boolean) => (v === null ? "text-slate-500" : bate(v, meta, menor) ? "text-emerald-600" : "text-red-600");

  const linha = (rotulo: string, meta: number, menor: boolean, valor: number | null, ok: boolean | null, nota: string, naoSeAplica = false) => {
    const neutro = naoSeAplica || ok === null;
    return (
      <div className={`rounded-xl border px-3.5 py-3 ${neutro ? "border-slate-200 bg-slate-50" : ok ? "border-emerald-200 bg-emerald-50/60" : "border-red-200 bg-red-50/60"}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900">{rotulo}</p>
            <p className="text-[11px] text-slate-500">
              Meta {menor ? "≤" : "≥"} {dec(meta, 2)} h
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2.5">
            <p className="font-mono text-xl font-black tabular-nums text-slate-900">
              {horas(valor)}
              <span className="ml-1 text-[11px] font-bold text-slate-400">h</span>
            </p>
            {naoSeAplica ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">N/A</span>
            ) : ok === null ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">Sem dado</span>
            ) : ok ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-label="Atingido" />
            ) : (
              <XCircle className="h-5 w-5 text-red-600" aria-label="Não atingido" />
            )}
          </div>
        </div>
        {nota && <p className="mt-1.5 text-[11px] text-slate-500">{nota}</p>}
      </div>
    );
  };

  const chipSituacao = (c: (typeof cartoes)[number]) =>
    c.situacao === "CONFORME" ? (
      <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">100% conforme</span>
    ) : c.situacao === "RESSALVA" ? (
      <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-800">Com ressalva</span>
    ) : (
      <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-600">{c.ind ? "Dados pendentes" : "Sem lançamento"}</span>
    );

  const selCls = "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:text-sm";
  const kpiCard = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
  const kpiLabel = "flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500";

  return (
    <div className="space-y-6">
      {/* Título e mês de referência */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <p className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-700">
            <span className="flex items-center gap-1.5"><Target className="h-3.5 w-3.5" aria-hidden="true" /> HERMES Performance · Indicadores</span>
            <span className="flex items-center gap-1.5 text-amber-700"><Calendar className="h-3.5 w-3.5" aria-hidden="true" /> {ehMesAnterior ? "Mês anterior, competência fechada" : "Consulta de competência"}</span>
          </p>
          <h2 className="text-2xl tracking-tight text-slate-900 sm:text-3xl">
            Indicadores das franquias <span className="text-emerald-700">({periodo})</span>
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            TMA Stone, TMA Ton e Ciclo de Triagem de cada franquia são herdados por todos os Angels dela na Remuneração Variável. Esta tela é só de consulta: para lançar ou corrigir, use{" "}
            <b className="text-slate-700">Remuneração Variável → Franquias &amp; Rebate</b>.
          </p>
        </div>

        <div className="w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:w-80 lg:flex-shrink-0">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Mês fechado</span>
              <select aria-label="Mês" value={mes} onChange={(e) => setMes(Number(e.target.value))} className={selCls}>
                {MESES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Ano</span>
              <select aria-label="Ano" value={ano} onChange={(e) => setAno(Number(e.target.value))} className={selCls}>
                {anos.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Metas padrão: <span className="font-mono font-bold text-emerald-700">{metaTxt}</span>
          </p>
        </div>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className={`${kpiCard} col-span-2 xl:col-span-1`}>
          <p className={kpiLabel}>100% conformes <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" /></p>
          <p className="mt-2 text-3xl font-black leading-none tabular-nums tracking-tight text-emerald-600">
            {nConformes} <span className="text-sm font-semibold tracking-normal text-slate-500">de {cartoes.length} ({cartoes.length ? Math.round((nConformes / cartoes.length) * 100) : 0}%)</span>
          </p>
          <p className="mt-2 text-xs text-slate-500">Franquias que bateram todas as metas</p>
        </div>
        {(
          [
            ["Média TMA Stone", mStone, s.tmaStoneTarget, s.tmaStoneLowerIsBetter],
            ["Média TMA Ton", mTon, s.tmaTonTarget, s.tmaTonLowerIsBetter],
            ["Média Ciclo", mCiclo, s.cicloTarget, s.cicloLowerIsBetter],
          ] as const
        ).map(([rotulo, v, meta, menor]) => (
          <div key={rotulo} className={kpiCard}>
            <p className={kpiLabel}>{rotulo} <Clock className="hidden h-4 w-4 text-slate-400 sm:block" aria-hidden="true" /></p>
            <p className={`mt-2 text-3xl font-black leading-none tabular-nums tracking-tight ${corMedia(v, meta, menor)}`}>{v === null ? "—" : `${dec(v, 2)}h`}</p>
            <p className="mt-2 text-xs text-slate-500">Meta global: {menor ? "≤" : "≥"} {dec(meta, 2)}h</p>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500"><Filter className="h-3.5 w-3.5" aria-hidden="true" /> Situação</span>
          {(
            [
              ["TODAS", `Todas (${cartoes.length})`, "bg-slate-900 text-white border-slate-900", "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"],
              ["CONFORME", `100% conformes (${nConformes})`, "bg-emerald-600 text-white border-emerald-600", "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"],
              ["RESSALVA", `Com ressalva (${nRessalva})`, "bg-amber-500 text-white border-amber-500", "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"],
              ...(nPendentes > 0 ? [["PENDENTE", `Pendentes (${nPendentes})`, "bg-slate-600 text-white border-slate-600", "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"] as const] : []),
            ] as ReadonlyArray<readonly [Filtro, string, string, string]>
          ).map(([id, rotulo, ativo, inativo]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              aria-pressed={filtro === id}
              className={`min-h-[40px] rounded-full border px-4 text-xs font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${filtro === id ? ativo : inativo}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            aria-label="Buscar franquia"
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar franquia ou cidade…"
            className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:text-sm"
          />
        </div>
      </div>

      {visiveis.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">Nenhuma franquia encontrada com esse filtro.</p>
      )}

      {/* Franquias */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visiveis.map((c) => {
          const borda = c.situacao === "CONFORME" ? "border-emerald-300" : c.situacao === "RESSALVA" ? "border-amber-300" : "border-slate-200";
          return (
            <article key={c.f.id} data-franquia={c.f.name} className={`space-y-4 rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${borda}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <FranchiseAvatar name={c.f.name} url={photos[c.f.id]} size={40} />
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-black leading-tight text-slate-900">Franquia {c.f.name}</h3>
                    <p className="text-[11px] text-slate-500">{c.f.name}/{ufDe(c.f.cityRegion)}</p>
                  </div>
                </div>
                {isAdmin && onEditar && (
                  <button
                    type="button"
                    aria-label={`Editar indicadores de ${c.f.name}`}
                    title="Editar em Remuneração Variável"
                    onClick={onEditar}
                    className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                {chipSituacao(c)}
                <span className="text-xs text-slate-500">
                  Metas atingidas: <b className="tabular-nums text-slate-800">{c.ind ? `${c.atingidas}/${c.total}` : "—"}</b>
                </span>
              </div>

              <div className="space-y-2">
                {linha("TMA Stone", s.tmaStoneTarget, s.tmaStoneLowerIsBetter, c.ind?.tmaStone ?? null, c.h.s, c.h.s ? `Vale ${dec(s.pctTmaStoneReversa, 1)}% (reversa) · ${dec(s.pctTmaStoneNormal, 1)}% (campo)` : c.h.s === false ? "Sem bônus neste indicador" : "")}
                {linha("TMA Ton", s.tmaTonTarget, s.tmaTonLowerIsBetter, c.ind?.tmaTon ?? null, c.h.t, c.h.t ? `Vale ${dec(s.pctTmaTonReversa, 1)}% (reversa) · ${dec(s.pctTmaTonNormal, 1)}% (campo)` : c.h.t === false ? "Sem bônus neste indicador" : "")}
                {linha("Ciclo de Triagem", s.cicloTarget, s.cicloLowerIsBetter, c.ind?.ciclo ?? null, c.h.c, c.h.c ? `Vale ${dec(s.pctCicloReversa, 1)}% (só reversa)` : c.h.c === false ? "Sem bônus neste indicador" : "", !c.precisaCiclo && c.h.c === null)}
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" /> Angels que herdaram estes KPIs ({c.angels.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {c.angels.length === 0 && <span className="text-xs text-slate-400">Nenhum Green Angel cadastrado nesta franquia.</span>}
                  {c.angels.map((a) => {
                    const faz = reversa ? !!reversa[a.id] : null;
                    const pct = c.ind && faz !== null && c.h.s !== null && c.h.t !== null ? pctAngel(c.h, faz) : null;
                    return (
                      <span
                        key={a.id}
                        title={faz === null ? a.name : `${a.name}: ${faz ? "faz" : "não faz"} logística reversa (máximo ${dec(maxAngel(faz), 1)}%)`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-1 pr-2.5 text-xs font-bold text-slate-700"
                      >
                        <PersonAvatar name={a.name} url={a.avatarUrl} size={22} />
                        {a.name}
                        <span className={pct === null ? "text-slate-400" : "text-emerald-700"}>{pct === null ? "—" : `+${dec(pct, 1)}%`}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <p className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>Total de OS no mês</span>
                <b className="tabular-nums text-slate-800">{c.ind && c.ind.totalServiceOrders > 0 ? inteiro(c.ind.totalServiceOrders) : "—"}</b>
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
};
