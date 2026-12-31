import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, BarChart3, ClipboardCheck, Package } from 'lucide-react';
import { Tooltip } from './Tooltip';
import { AnginPage } from './management/AnginPage';
import { ManagementEmptyState, ManagementHero } from './management/ManagementUI';
import { ReversePage } from './management/ReversePage';
import { StockPosPage } from './management/StockPosPage';

type ManagementPageId = 'Angin' | 'Estoque POS' | 'Reversas' | 'Inventário STONE';

const PAGES: Array<{ id: ManagementPageId; icon: React.ElementType }> = [
  { id: 'Angin', icon: BarChart3 },
  { id: 'Estoque POS', icon: Package },
  { id: 'Reversas', icon: ArrowLeftRight },
  { id: 'Inventário STONE', icon: ClipboardCheck },
];

export const ManagementModule: React.FC = () => {
  const [page, setPage] = useState<ManagementPageId>('Angin');

  return (
    <div data-st="management-shell" className="space-y-5 pb-10 xl:pl-[clamp(96px,7vw,136px)]">
      {typeof document !== 'undefined' &&
        createPortal(
          <aside
            data-st="admin-dock"
            aria-label="Páginas de Gestão"
            className="fixed left-6 top-[34vh] z-30 hidden w-[60px] flex-col items-center gap-2 rounded-full border border-white/80 bg-white/60 py-3 shadow-[0_18px_48px_rgba(30,40,30,.12)] backdrop-blur-2xl xl:flex"
          >
            {PAGES.map(({ id, icon: Icon }) => {
              const active = page === id;
              return (
                <Tooltip key={id} content={id}>
                  <button
                    type="button"
                    aria-label={id}
                    aria-current={active ? 'page' : undefined}
                    data-active={active}
                    onClick={() => setPage(id)}
                    className="hm-dock-button"
                  >
                    <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                  </button>
                </Tooltip>
              );
            })}
          </aside>,
          document.body,
        )}

      <nav
        aria-label="Páginas de Gestão"
        className="flex gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1.5 shadow-sm xl:hidden"
      >
        {PAGES.map(({ id, icon: Icon }) => {
          const active = page === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPage(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                active ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{id}</span>
            </button>
          );
        })}
      </nav>

      {page === 'Angin' ? (
        <AnginPage />
      ) : page === 'Estoque POS' ? (
        <StockPosPage />
      ) : page === 'Reversas' ? (
        <ReversePage />
      ) : (
        <div className="space-y-5">
          <ManagementHero
            eyebrow="Gestão · Relatórios"
            title={page}
            description="Conferência e acompanhamento do inventário oficial Stone por franquia."
            icon={ClipboardCheck}
          />
          <ManagementEmptyState
            icon={ClipboardCheck}
            title="Página em construção"
            description="O formato do relatório e os indicadores do Inventário STONE ainda serão definidos para liberar esta área."
          />
        </div>
      )}
    </div>
  );
};
