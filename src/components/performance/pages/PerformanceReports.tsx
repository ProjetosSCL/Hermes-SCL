import React, { useState } from "react";
import { AngelPerformanceSummary, FranchiseKPI, WorkfinityOS } from "../../../types/performance";
import { FileText, Download, Printer } from "lucide-react";

interface PerformanceReportsProps {
  angelSummaries: AngelPerformanceSummary[];
  franchisesKPIs: FranchiseKPI[];
  workfinityList: WorkfinityOS[];
}

type ReportType = "PRODUTIVIDADE" | "REMUNERACAO" | "KPI_FRANQUIAS";

const TIPOS: { id: ReportType; label: string }[] = [
  { id: "PRODUTIVIDADE", label: "Produtividade dos Angels" },
  { id: "REMUNERACAO", label: "Remuneração variável" },
  { id: "KPI_FRANQUIAS", label: "Franquias e rebates" },
];

const brl = (v: number | undefined) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dec = (v: number | undefined, casas = 2) => (v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
// CSV para Excel em português: ponto e vírgula como separador e vírgula decimal
const txt = (t: string) => `"${String(t ?? "").replace(/"/g, '""')}"`;
const csvNum = (v: number | undefined, casas = 2) => (v ?? 0).toFixed(casas).replace(".", ",");

const th = "whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-slate-500";
const td = "px-4 py-3.5";

export const PerformanceReports: React.FC<PerformanceReportsProps> = ({ angelSummaries, franchisesKPIs }) => {
  const [reportType, setReportType] = useState<ReportType>("PRODUTIVIDADE");
  const [selectedFranchiseFilter, setSelectedFranchiseFilter] = useState("TODAS");

  // O filtro vale para a tabela, para o CSV e para a impressão
  const todas = selectedFranchiseFilter === "TODAS";
  const angels = todas ? angelSummaries : angelSummaries.filter((a) => a.franchiseName === selectedFranchiseFilter);
  const franquias = todas ? franchisesKPIs : franchisesKPIs.filter((f) => f.franchiseName === selectedFranchiseFilter);
  const total = reportType === "KPI_FRANQUIAS" ? franquias.length : angels.length;

  const handleExportCSV = () => {
    let headers = "";
    let rows = "";

    if (reportType === "PRODUTIVIDADE") {
      headers = "Angel;Franquia;OS Hoje;OS Mês;Dias Trabalhados;Média Diária Real\n";
      rows = angels
        .map((a) => [txt(a.angelName), txt(a.franchiseName), a.dailyOsCount, a.monthlyOsCount, a.workedDaysCount, csvNum(a.realDailyAverage)].join(";"))
        .join("\n");
    } else if (reportType === "REMUNERACAO") {
      headers = "Angel;Franquia;OS Mês;Rebate Base;% Conquistado;Valor Final\n";
      rows = angels
        .map((a) => [txt(a.angelName), txt(a.franchiseName), a.monthlyOsCount, csvNum(a.individualRebateShare), `${csvNum((a.earnedPercentage || 0) * 100, 1)}%`, csvNum(a.finalValue)].join(";"))
        .join("\n");
    } else {
      headers = "Franquia;Cidade;Rebate Total;Rebate Menos Bônus;TMA Stone;TMA Ton;Ciclo\n";
      rows = franquias
        .map((f) => [txt(f.franchiseName), txt(f.city), csvNum(f.totalRebateGross), csvNum(f.netRebateBase), csvNum(f.TMAStone), csvNum(f.TMATon), csvNum(f.Ciclo)].join(";"))
        .join("\n");
    }

    // BOM no início: sem ele o Excel desmancha os acentos (Média, Mês, Bônus…)
    const blob = new Blob(["\uFEFF" + headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `HERMES_Relatorio_${reportType}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-700">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> HERMES Performance · Relatórios
          </p>
          <h2 className="text-2xl tracking-tight text-slate-900 sm:text-3xl">Relatórios e consolidação operacional</h2>
          <p className="mt-1.5 text-sm text-slate-500">Exporte os dados consolidados em CSV (abre direto no Excel) ou imprima para prestação de contas.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={total === 0}
            className="flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[44px] items-center gap-2 rounded-full border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Imprimir
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 overflow-x-auto px-1">
          <div role="tablist" aria-label="Tipo de relatório" className="inline-flex min-w-max gap-1 rounded-full bg-slate-100 p-1">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={reportType === t.id}
                onClick={() => setReportType(t.id)}
                className={`min-h-[40px] rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  reportType === t.id ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-3">
          <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Franquia</span>
          <select
            value={selectedFranchiseFilter}
            onChange={(e) => setSelectedFranchiseFilter(e.target.value)}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:text-sm lg:w-64"
          >
            <option value="TODAS">Todas as franquias</option>
            {franchisesKPIs.map((f) => (
              <option key={f.franchiseId} value={f.franchiseName}>
                {f.franchiseName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {total === 0 ? (
          <p className="px-4 py-14 text-center text-sm text-slate-500">
            {todas ? "Nenhum dado disponível para este relatório." : "Nenhum dado desta franquia neste relatório."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm text-slate-700">
              {reportType === "PRODUTIVIDADE" && (
                <>
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th scope="col" className={th}>Angel</th>
                      <th scope="col" className={th}>Franquia</th>
                      <th scope="col" className={`${th} text-right`}>OS hoje</th>
                      <th scope="col" className={`${th} text-right`}>OS mês</th>
                      <th scope="col" className={`${th} text-right`}>Dias trabalhados</th>
                      <th scope="col" className={`${th} text-right text-emerald-700`}>Média diária real</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {angels.map((a) => (
                      <tr key={a.angelId} className="transition-colors hover:bg-slate-50">
                        <td className={`${td} font-bold text-slate-900`}>{a.angelName}</td>
                        <td className={`${td} text-slate-600`}>{a.franchiseName}</td>
                        <td className={`${td} text-right font-mono tabular-nums`}>{a.dailyOsCount}</td>
                        <td className={`${td} text-right font-mono font-bold tabular-nums text-slate-900`}>{a.monthlyOsCount}</td>
                        <td className={`${td} text-right font-mono tabular-nums text-slate-600`}>{a.workedDaysCount}</td>
                        <td className={`${td} text-right font-mono font-black tabular-nums text-emerald-700`}>{dec(a.realDailyAverage)} OS/dia</td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}

              {reportType === "REMUNERACAO" && (
                <>
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th scope="col" className={th}>Angel</th>
                      <th scope="col" className={th}>Franquia</th>
                      <th scope="col" className={`${th} text-right`}>Rebate base gerado</th>
                      <th scope="col" className={`${th} text-right`}>% conquistado</th>
                      <th scope="col" className={`${th} text-right`}>Valor previsto</th>
                      <th scope="col" className={`${th} text-right text-emerald-700`}>Valor final</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {angels.map((a) => (
                      <tr key={a.angelId} className="transition-colors hover:bg-slate-50">
                        <td className={`${td} font-bold text-slate-900`}>{a.angelName}</td>
                        <td className={`${td} text-slate-600`}>{a.franchiseName}</td>
                        <td className={`${td} text-right font-mono tabular-nums`}>{brl(a.individualRebateShare)}</td>
                        <td className={`${td} text-right font-mono font-bold tabular-nums text-emerald-700`}>{dec((a.earnedPercentage || 0) * 100, 1)}%</td>
                        <td className={`${td} text-right font-mono tabular-nums text-slate-500`}>{brl(a.predictedValue)}</td>
                        <td className={`${td} text-right font-mono font-black tabular-nums text-emerald-700`}>{brl(a.finalValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}

              {reportType === "KPI_FRANQUIAS" && (
                <>
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th scope="col" className={th}>Franquia</th>
                      <th scope="col" className={th}>Cidade</th>
                      <th scope="col" className={`${th} text-right`}>Rebate bruto</th>
                      <th scope="col" className={`${th} text-right`}>Rebate menos bônus</th>
                      <th scope="col" className={`${th} text-right`}>TMA Stone</th>
                      <th scope="col" className={`${th} text-right`}>TMA Ton</th>
                      <th scope="col" className={`${th} text-right`}>Ciclo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {franquias.map((f) => {
                      const stone = f.TMAStone ?? 0;
                      const ton = f.TMATon ?? 0;
                      const ciclo = f.Ciclo ?? 0;
                      const ok = (v: number, meta: number) => (v <= meta ? "text-emerald-600" : "text-red-600");
                      return (
                        <tr key={f.franchiseId} className="transition-colors hover:bg-slate-50">
                          <td className={`${td} font-bold text-slate-900`}>{f.franchiseName}</td>
                          <td className={`${td} text-slate-600`}>{f.city}</td>
                          <td className={`${td} text-right font-mono tabular-nums`}>{brl(f.totalRebateGross)}</td>
                          <td className={`${td} text-right font-mono font-bold tabular-nums text-emerald-700`}>{brl(f.netRebateBase)}</td>
                          <td className={`${td} text-right font-mono font-bold tabular-nums ${ok(stone, f.TMAStoneTarget ?? 0.9)}`}>{dec(stone)}</td>
                          <td className={`${td} text-right font-mono font-bold tabular-nums ${ok(ton, f.TMATonTarget ?? 2.5)}`}>{dec(ton)}</td>
                          <td className={`${td} text-right font-mono font-bold tabular-nums ${ok(ciclo, f.CicloTarget ?? 0.9)}`}>{dec(ciclo)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
