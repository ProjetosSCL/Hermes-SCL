import React, { useRef } from 'react';
import { CircleAlert, FileSpreadsheet, Search, Upload } from 'lucide-react';

export type DelayBand = 'onTime' | 'late' | 'severe' | 'fined';

// Cores com contraste garantido tanto nos cartões brancos (Vidro) quanto verde-claro (Noite).
export const BAND_META: Record<DelayBand, { label: string; text: string; pill: string }> = {
  onTime: {
    label: 'No prazo',
    text: 'text-[#006419]',
    pill: 'border-[#007D00]/25 bg-[#DDFFE3] text-[#00461E]',
  },
  late: {
    label: '8–14 dias',
    text: 'text-[#92400E]',
    pill: 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]',
  },
  severe: {
    label: '15–30 dias',
    text: 'text-[#9A3412]',
    pill: 'border-[#EA580C]/30 bg-[#FFEDD5] text-[#9A3412]',
  },
  fined: {
    label: 'Multa (>30d)',
    text: 'text-[#991B1B]',
    pill: 'border-[#DC2626]/30 bg-[#FEE2E2] text-[#991B1B]',
  },
};

export const BandPill: React.FC<{ band: DelayBand; label?: string }> = ({ band, label }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${BAND_META[band].pill}`}>
    {label ?? BAND_META[band].label}
  </span>
);

export const StatusPill: React.FC<{ label: string; tone?: 'neutral' | 'ok' | 'warn' | 'danger' }> = ({
  label,
  tone = 'neutral',
}) => {
  const toneClass =
    tone === 'ok'
      ? BAND_META.onTime.pill
      : tone === 'warn'
        ? BAND_META.late.pill
        : tone === 'danger'
          ? BAND_META.fined.pill
          : 'border-slate-200 bg-slate-50 text-slate-700';
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${toneClass}`}>
      {label}
    </span>
  );
};

export const ManagementHero: React.FC<{
  eyebrow: string;
  title: string;
  description: string;
  icon: React.ElementType;
  action?: React.ReactNode;
}> = ({ eyebrow, title, description, icon: Icon, action }) => (
  <section
    data-st="hero"
    className="relative overflow-hidden rounded-[28px] bg-[#003317] px-5 py-6 text-white shadow-xl shadow-emerald-950/10 sm:px-8 sm:py-8"
  >
    <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" aria-hidden="true" />
    <div className="pointer-events-none absolute -right-1 -top-11 h-48 w-48 rounded-full border border-white/10" aria-hidden="true" />
    <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-2xl">
        <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#87FF4B]">
          <Icon className="h-4 w-4" aria-hidden="true" />
          {eyebrow}
        </p>
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[#C7E8C8]">{description}</p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-3">{action}</div>}
    </div>
  </section>
);

export const ManagementImportButton: React.FC<{
  label?: string;
  onFile: (event: React.ChangeEvent<HTMLInputElement>) => void;
}> = ({ label = 'Importar CSV', onFile }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-emerald-500 px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#003317]"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      <input ref={inputRef} type="file" accept=".csv" onChange={onFile} className="sr-only" tabIndex={-1} aria-hidden="true" />
    </>
  );
};

export const ManagementSummaryCard: React.FC<{
  label: string;
  value: number | string;
  note?: string;
  icon: React.ElementType;
  tone?: 'default' | 'late' | 'severe' | 'fined';
}> = ({ label, value, note, icon: Icon, tone = 'default' }) => {
  const valueClass =
    tone === 'fined'
      ? BAND_META.fined.text
      : tone === 'severe'
        ? BAND_META.severe.text
        : tone === 'late'
          ? BAND_META.late.text
          : 'text-slate-900';

  const iconClass =
    tone === 'fined'
      ? 'bg-[#FEE2E2] text-[#991B1B]'
      : tone === 'severe'
        ? 'bg-[#FFEDD5] text-[#9A3412]'
        : tone === 'late'
          ? 'bg-[#FEF3C7] text-[#92400E]'
          : 'bg-[#DDFFE3] text-[#00461E]';

  return (
    <article
      data-st="card"
      className="flex min-w-0 items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-slate-500">{label}</p>
        <p className={`mt-1 text-3xl font-black tabular-nums tracking-tight ${valueClass}`}>{value}</p>
        {note && <p className="mt-1 truncate text-xs text-slate-500">{note}</p>}
      </div>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
    </article>
  );
};

export const ManagementSection: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string | number;
  children: React.ReactNode;
}> = ({ title, subtitle, badge, children }) => (
  <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
          <span>{title}</span>
          {badge !== undefined && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-sans text-xs font-bold tabular-nums text-slate-600">
              {badge}
            </span>
          )}
        </h2>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </section>
);

export const ManagementEmptyState: React.FC<{
  icon: React.ElementType;
  title: string;
  description: string;
}> = ({ icon: Icon, title, description }) => (
  <section
    data-st="card"
    className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm"
  >
    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#DDFFE3] text-[#00461E]">
      <Icon className="h-7 w-7" aria-hidden="true" />
    </span>
    <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
    <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">{description}</p>
  </section>
);

export const ManagementErrorAlert: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="alert"
    className="flex items-start gap-2.5 rounded-2xl border border-[#DC2626]/30 bg-[#FEE2E2] px-4 py-3 text-sm font-medium text-[#991B1B]"
  >
    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

export const ManagementFileMeta: React.FC<{ fileName: string; importedAt: string }> = ({ fileName, importedAt }) => (
  <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
    <span className="truncate font-semibold text-slate-800">{fileName}</span>
    <span aria-hidden="true">·</span>
    <span>Importado em {new Date(importedAt).toLocaleString('pt-BR')}</span>
  </div>
);

const SMALL_WORDS = new Set(['de', 'do', 'da', 'dos', 'das', 'e']);

const CITY_DISPLAY_OVERRIDES: Record<string, string> = {
  'limoeiro do norte': 'Limoeiro',
  'joao camara': 'João Câmara',
  'joão câmara': 'João Câmara',
};

const toTitleCase = (value: string) =>
  value
    .toLocaleLowerCase('pt-BR')
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word)
        ? word
        : word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1),
    )
    .join(' ');

export const shortFranchiseLabel = (name: string) => {
  const cleaned = name
    .replace(/\s+FRANQUIA$/i, '')
    .replace(/^FRANQUIA\s+/i, '')
    .replace(/^[A-Z]{2}\s*[-–/]\s*/i, '')
    .trim();
  const normalized = cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
  return CITY_DISPLAY_OVERRIDES[normalized] ?? (toTitleCase(cleaned) || name);
};

export const ManagementFilterBar: React.FC<{
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  franchises: string[];
  selectedFranchise: string;
  onFranchiseChange: (value: string) => void;
  searchId: string;
}> = ({
  search,
  onSearchChange,
  searchPlaceholder,
  franchises,
  selectedFranchise,
  onFranchiseChange,
  searchId,
}) => (
  <div className="flex flex-col gap-3 xl:grid xl:grid-cols-[18rem_minmax(0,1fr)_18rem] xl:items-center">
    <div className="relative w-full xl:w-72">
      <label htmlFor={searchId} className="sr-only">
        {searchPlaceholder}
      </label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        id={searchId}
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm transition-[border-color,box-shadow] placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
      />
    </div>

    <div className="flex justify-center xl:min-w-0">
      <div
        role="group"
        aria-label="Filtrar por franquia"
        className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/90 bg-white/90 p-1 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {['Todas', ...franchises].map((franchise) => {
          const active = selectedFranchise === franchise;
          return (
            <button
              key={franchise}
              type="button"
              aria-pressed={active}
              onClick={() => onFranchiseChange(franchise)}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                active ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {franchise === 'Todas' ? 'Todas' : shortFranchiseLabel(franchise)}
            </button>
          );
        })}
      </div>
    </div>

    <div className="hidden xl:block" aria-hidden="true" />
  </div>
);

export const TABLE_CLASS =
  'w-full min-w-[680px] text-left text-sm text-slate-700 [&_th]:whitespace-nowrap [&_th]:px-5 [&_th]:py-3 [&_th]:font-bold [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-slate-50/70 [&_td]:whitespace-nowrap [&_td]:px-5 [&_td]:py-3.5';
