// Relatório "Angin": equipamentos retirados por franquia e dias parados na situação de estoque.
export interface AnginItem { franchise: string; status: string; model: string; serial: string; technician: string; days: number }
export interface AnginRanking { franchise: string; total: number; onTime: number; late: number; severe: number; fined: number; maxDays: number; score: number }

export const bandOf = (days: number) => (days > 30 ? 'fined' : days >= 15 ? 'severe' : days > 7 ? 'late' : 'onTime');

export const decodeCsv = (buffer: ArrayBuffer) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
};

export const parseRows = (text: string) => {
  const header = text.slice(0, text.indexOf('\n'));
  const sep = header.split(';').length > header.split(',').length ? ';' : header.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
};

export const parseAngin = (text: string): AnginItem[] => {
  const [header = [], ...rows] = parseRows(text.replace(/^\uFEFF/, ''));
  const col = (name: string) => {
    const i = header.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`Coluna "${name}" não encontrada no arquivo.`);
    return i;
  };
  const f = col('Prestador de Serviços'), s = col('Situação Estoque'), m = col('Modelo'),
    n = col('Número de Série'), t = col('Técnico'), d = col('Dias');
  return rows.filter((r) => r[f]?.trim()).map((r) => {
    const days = Number(r[d]);
    if (!r[d]?.trim() || !Number.isFinite(days)) throw new Error('Há linhas com a coluna "Dias" vazia ou inválida.');
    return {
      franchise: r[f].trim(), status: r[s], model: r[m], technician: r[t], days,
      serial: r[n].replace(/^="?|"$/g, ''),
    };
  });
};

export const rankFranchises = (items: AnginItem[]): AnginRanking[] => {
  const map = new Map<string, AnginRanking>();
  for (const item of items) {
    const r = map.get(item.franchise) ?? { franchise: item.franchise, total: 0, onTime: 0, late: 0, severe: 0, fined: 0, maxDays: 0, score: 0 };
    r.total++;
    r[bandOf(item.days)]++;
    r.maxDays = Math.max(r.maxDays, item.days);
    map.set(item.franchise, r);
  }
  return [...map.values()]
    .map((r) => ({ ...r, score: (r.onTime / r.total) * 100 }))
    .sort((a, b) => b.score - a.score || a.fined - b.fined || a.severe - b.severe || a.maxDays - b.maxDays);
};

export interface TechnicianRanking { technician: string; franchise: string; total: number; overdue: number; late: number; severe: number; fined: number; maxDays: number; avgDays: number }

export const rankTechnicians = (items: AnginItem[]): TechnicianRanking[] => {
  const map = new Map<string, TechnicianRanking>();
  for (const item of items) {
    if (!item.technician.trim()) continue;
    const key = `${item.technician}|${item.franchise}`;
    const r = map.get(key) ?? { technician: item.technician, franchise: item.franchise, total: 0, overdue: 0, late: 0, severe: 0, fined: 0, maxDays: 0, avgDays: 0 };
    r.avgDays = (r.avgDays * r.total + item.days) / (r.total + 1);
    r.total++;
    if (item.days > 7) r.overdue++;
    const band = bandOf(item.days);
    if (band !== 'onTime') r[band]++;
    r.maxDays = Math.max(r.maxDays, item.days);
    map.set(key, r);
  }
  return [...map.values()].sort((a, b) => b.overdue - a.overdue || b.maxDays - a.maxDays || b.avgDays - a.avgDays);
};
