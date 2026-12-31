import { parseRows } from './angin';

export interface Order { id: string; type: string; status: string; franchise: string; quantity: number; created: number }

// Situações que encerram a ordem de movimentação.
export const CLOSED = ['FECHADA', 'FECHADA C/ DIVERGENCIA', 'REJEITADA'];

const parseDate = (value: string) => {
  const [, d, m, y] = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/) ?? [];
  if (!y) throw new Error(`Data de criação inválida: "${value}".`);
  return new Date(Number(y), Number(m) - 1, Number(d)).getTime();
};

export const parseOrders = (text: string): Order[] => {
  const [header = [], ...rows] = parseRows(text.replace(/^\uFEFF/, ''));
  const col = (name: string) => {
    const i = header.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`Coluna "${name}" não encontrada no arquivo.`);
    return i;
  };
  const id = col('Id OM'), type = col('Tipo Transferência'), status = col('Status'),
    origin = col('Origem'), quantity = col('Quantidade'), created = col('Data de Criação');
  return rows.filter((r) => r[id]?.trim()).map((r) => ({
    id: r[id].replace(/^="?|"$/g, ''), type: r[type], status: r[status], franchise: r[origin],
    quantity: Number(r[quantity]) || 0, created: parseDate(r[created]),
  }));
};

export const daysBetween = (from: number, to: number) => Math.max(0, Math.floor((to - from) / 86_400_000));

export const summarizeByFranchise = (orders: Order[], reference: number) =>
  [...new Set(orders.map((o) => o.franchise))].map((franchise) => {
    const own = orders.filter((o) => o.franchise === franchise);
    const valid = own.filter((o) => o.status !== 'REJEITADA');
    const open = own.filter((o) => !CLOSED.includes(o.status));
    return {
      franchise,
      total: own.length,
      open: open.length,
      openUnits: open.reduce((sum, o) => sum + o.quantity, 0),
      rejected: own.length - valid.length,
      divergent: own.filter((o) => o.status.includes('DIVERG')).length,
      sinceLast: valid.length ? daysBetween(Math.max(...valid.map((o) => o.created)), reference) : null,
    };
  }).sort((a, b) => (b.sinceLast ?? Infinity) - (a.sinceLast ?? Infinity) || b.open - a.open);
