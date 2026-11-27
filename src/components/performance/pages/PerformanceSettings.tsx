import React, { useEffect, useState } from "react";
import { PageSkeleton } from "../../Skeleton";
import { Sliders, Save, CheckCircle2, ShieldCheck, Database, Loader2, RefreshCw, AlertTriangle, Lock } from "lucide-react";
import * as api from "../../../services/api";
import { supabase } from "../../../services/supabaseClient";

/**
 * Parâmetros globais: metas padrão de TMA/Ciclo, dedução do pool de bônus e valor do Camisa 10.
 * Os valores vêm do banco (compensation_settings) e valem para Indicadores, Rankings e Remuneração.
 * Só Admin altera. Os demais campos das regras (percentuais por indicador, "menor é melhor")
 * são preservados como estão e continuam sendo editados em Remuneração Variável.
 */

type Campo = "tmaStone" | "tmaTon" | "ciclo" | "deducao" | "camisa10";
type Valores = Record<Campo, string>;

const fmt = (n: number) => String(n).replace(".", ",");
const paraValores = (s: api.CompensationSettings): Valores => ({
  tmaStone: fmt(s.tmaStoneTarget),
  tmaTon: fmt(s.tmaTonTarget),
  ciclo: fmt(s.cicloTarget),
  deducao: fmt(s.rebateDeductionPct),
  camisa10: fmt(s.camisa10BonusAmount),
});
const num = (t: string): number | null => {
  const v = parseFloat(t.trim().replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? v : null;
};

const Campo: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  sufixo?: string;
  prefixo?: string;
  ajuda?: string;
  invalido?: boolean;
}> = ({ id, label, value, onChange, disabled, sufixo, prefixo, ajuda, invalido }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-slate-800">
      {label}
    </label>
    <div className="relative">
      {prefixo && <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">{prefixo}</span>}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        disabled={disabled}
        aria-invalid={invalido || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`h-12 w-full rounded-xl border bg-slate-50 font-mono text-base font-bold tabular-nums text-slate-900 transition-[border-color,box-shadow] focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-60 ${prefixo ? "pl-11" : "pl-4"} ${sufixo ? "pr-12" : "pr-4"} ${invalido ? "border-red-400" : "border-slate-200"}`}
      />
      {sufixo && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">{sufixo}</span>}
    </div>
    {ajuda && <p className="mt-1.5 text-xs text-slate-500">{ajuda}</p>}
  </div>
);

export const PerformanceSettings: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [base, setBase] = useState<api.CompensationSettings | null>(null);
  const [v, setV] = useState<Valores | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);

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
        const s = await api.fetchCompensationSettings();
        if (cancelado) return;
        setIsAdmin(admin);
        setBase(s);
        setV(paraValores(s));
      } catch (e) {
        console.error(e);
        if (!cancelado) setErro("Não foi possível carregar os parâmetros.");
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
      <PageSkeleton label="Carregando parâmetros" />
    );
  if (erro || !base || !v)
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-10 text-center">
        <p className="text-sm text-red-700">{erro ?? "Não foi possível carregar os parâmetros."}</p>
        <button
          type="button"
          onClick={() => setTentativa((n) => n + 1)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-bold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Tentar de novo
        </button>
      </div>
    );

  const original = paraValores(base);
  const mudou = (Object.keys(v) as Campo[]).some((k) => v[k] !== original[k]);
  const nums = { tmaStone: num(v.tmaStone), tmaTon: num(v.tmaTon), ciclo: num(v.ciclo), deducao: num(v.deducao), camisa10: num(v.camisa10) };
  const invalido = (k: Campo) => nums[k] === null || (k === "deducao" && (nums[k] as number) > 100);
  const temErro = (Object.keys(v) as Campo[]).some(invalido);
  const set = (k: Campo) => (t: string) => {
    setAviso(null);
    setV({ ...v, [k]: t });
  };
  const sinal = (menorMelhor: boolean) => (menorMelhor ? "≤" : "≥");

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || temErro || !mudou) return;
    setSalvando(true);
    setAviso(null);
    try {
      const novo: api.CompensationSettings = {
        ...base,
        tmaStoneTarget: nums.tmaStone as number,
        tmaTonTarget: nums.tmaTon as number,
        cicloTarget: nums.ciclo as number,
        rebateDeductionPct: nums.deducao as number,
        camisa10BonusAmount: nums.camisa10 as number,
      };
      await api.updateCompensationSettings(novo);
      setBase(novo);
      setV(paraValores(novo));
      setAviso({ tipo: "ok", texto: "Parâmetros salvos." });
    } catch (err) {
      console.error(err);
      setAviso({ tipo: "err", texto: "Não foi possível salvar. Confira se você é Admin e tente de novo." });
    } finally {
      setSalvando(false);
    }
  };

  const cartao = "space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
  const titulo = "flex items-center gap-2 border-b border-slate-100 pb-3 text-[15px] font-extrabold text-slate-900";

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-700">
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" /> HERMES Performance · Configurações
        </p>
        <h2 className="text-2xl tracking-tight text-slate-900 sm:text-3xl">Parâmetros globais da operação</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Metas padrão de TMA e Ciclo, dedução do pool de bônus e valor do Camisa 10. Valem para Indicadores, Rankings e Remuneração.
        </p>
      </div>

      {!isAdmin && (
        <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-600">
          <Lock className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          Somente administradores podem alterar os parâmetros. Você pode consultar os valores atuais.
        </p>
      )}

      <form onSubmit={salvar} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
        <section className={cartao} aria-labelledby="hm-cfg-metas">
          <h3 id="hm-cfg-metas" className={titulo}>
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Metas padrão das franquias
          </h3>
          <Campo id="hm-cfg-stone" label={`Meta TMA Stone (${sinal(base.tmaStoneLowerIsBetter)})`} value={v.tmaStone} onChange={set("tmaStone")} disabled={!isAdmin} sufixo="h" invalido={invalido("tmaStone")} />
          <Campo id="hm-cfg-ton" label={`Meta TMA Ton (${sinal(base.tmaTonLowerIsBetter)})`} value={v.tmaTon} onChange={set("tmaTon")} disabled={!isAdmin} sufixo="h" invalido={invalido("tmaTon")} />
          <Campo id="hm-cfg-ciclo" label={`Meta Ciclo de Triagem (${sinal(base.cicloLowerIsBetter)})`} value={v.ciclo} onChange={set("ciclo")} disabled={!isAdmin} sufixo="h" invalido={invalido("ciclo")} />
        </section>

        <section className={cartao} aria-labelledby="hm-cfg-regras">
          <h3 id="hm-cfg-regras" className={titulo}>
            <Database className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Repasse e rebate SCL
          </h3>
          <Campo
            id="hm-cfg-deducao"
            label="Dedução do pool de bônus sobre o rebate bruto"
            value={v.deducao}
            onChange={set("deducao")}
            disabled={!isAdmin}
            sufixo="%"
            invalido={invalido("deducao")}
            ajuda="Rebate líquido = rebate bruto menos esse percentual. Valor de referência: 10%."
          />
          <Campo
            id="hm-cfg-c10"
            label="Bônus Camisa 10 por cliente credenciado"
            value={v.camisa10}
            onChange={set("camisa10")}
            disabled={!isAdmin}
            prefixo="R$"
            invalido={invalido("camisa10")}
            ajuda="Valor de referência: R$ 30,00 por cliente."
          />
        </section>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between md:col-span-2">
          <div className="min-h-[24px] text-sm" aria-live="polite">
            {aviso ? (
              <span className={`flex items-center gap-1.5 font-bold ${aviso.tipo === "ok" ? "text-emerald-700" : "text-red-700"}`}>
                {aviso.tipo === "ok" ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                {aviso.texto}
              </span>
            ) : temErro ? (
              <span className="flex items-center gap-1.5 text-red-700">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Use apenas números (a dedução vai de 0 a 100).
              </span>
            ) : mudou ? (
              <span className="text-slate-600">Há alterações ainda não salvas.</span>
            ) : (
              <span className="text-slate-400">Nenhuma alteração.</span>
            )}
          </div>

          {isAdmin && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {mudou && (
                <button
                  type="button"
                  onClick={() => {
                    setV(paraValores(base));
                    setAviso(null);
                  }}
                  className="min-h-[44px] rounded-full px-5 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  Descartar
                </button>
              )}
              <button
                type="submit"
                disabled={salvando || !mudou || temErro}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-emerald-600 px-7 text-sm font-black text-white shadow-sm transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                {salvando ? "Salvando…" : "Salvar parâmetros"}
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
