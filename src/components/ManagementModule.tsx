import React, { useState } from 'react';
import { AnginPage } from './management/AnginPage';
import { ReversePage } from './management/ReversePage';
import { StockPosPage } from './management/StockPosPage';

const PAGES = ['Angin', 'Estoque POS', 'Reversas', 'Inventário STONE'] as const;

export const ManagementModule: React.FC = () => {
  const [page, setPage] = useState<(typeof PAGES)[number]>('Angin');

  return (
    <div className="space-y-4">
      <nav aria-label="Páginas de Gestão" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1">
        {PAGES.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setPage(name)}
            aria-current={page === name ? 'page' : undefined}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold ${page === name ? 'bg-emerald-800 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
          >
            {name}
          </button>
        ))}
      </nav>

      {page === 'Angin' ? <AnginPage /> : page === 'Estoque POS' ? <StockPosPage /> : page === 'Reversas' ? <ReversePage /> : (
        <section className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
          <h1 className="text-xl font-semibold text-slate-900">{page}</h1>
          <p className="mt-2 text-sm text-slate-600">Página em construção.</p>
        </section>
      )}
    </div>
  );
};
