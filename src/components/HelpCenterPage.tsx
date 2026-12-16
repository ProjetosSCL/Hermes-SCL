import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  Building2,
  CircleHelp,
  ClipboardList,
  Package,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import type { UserAgent } from '../types';

type HelpView = 'AGENTE' | 'LIDER' | 'ADMIN' | 'INVENTARIO' | 'PERFORMANCE';

interface HelpCenterPageProps {
  currentUser: UserAgent;
  onGoToView: (view: HelpView) => void;
  onOpenMachineList: () => void;
  onOpenNotifications: () => void;
  onOpenReminders: () => void;
}

const quickLinkClass = 'group flex min-h-28 items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600';

const sclSystems = [
  { name: 'InStock SCL', description: 'Acesse o sistema de estoque InStock.', href: 'https://instock-scl.vercel.app/', Icon: Package, color: 'bg-lime-100 text-emerald-900' },
  { name: 'Audit SCL', description: 'Abra o sistema de auditorias SCL.', href: 'https://audit-scl.vercel.app/', Icon: ClipboardList, color: 'bg-sky-100 text-sky-900' },
  { name: 'Resultados', description: 'Consulte o sistema de resultados operacionais.', href: 'https://resultados-phi-nine.vercel.app/', Icon: BarChart3, color: 'bg-violet-100 text-violet-900' },
  { name: 'Flow SCL', description: 'Acesse o sistema de fluxos SCL.', href: 'https://flowscl.vercel.app/', Icon: ArrowRight, color: 'bg-orange-100 text-orange-900' },
  { name: 'Inventário POS', description: 'Consulte o inventário de maquininhas POS.', href: 'https://inventario-pos.lovable.app/', Icon: ShieldCheck, color: 'bg-emerald-100 text-emerald-900' },
];

export const HelpCenterPage: React.FC<HelpCenterPageProps> = ({
  currentUser,
  onGoToView,
  onOpenMachineList,
  onOpenNotifications,
  onOpenReminders,
}) => {
  const canManageInventory = currentUser.role === 'ADMIN' || currentUser.role === 'LIDER_FRANQUIA';
  const canManageFranchises = currentUser.role === 'ADMIN';

  const openView = (view: HelpView) => () => onGoToView(view);

  return (
    <section aria-labelledby="help-center-title" className="space-y-7 pb-8">
      <div data-st="hero" className="relative overflow-hidden rounded-[2rem] bg-emerald-950 px-6 py-8 text-white shadow-[0_20px_48px_rgba(0,45,25,.18)] sm:px-9 sm:py-10">
        <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-lime-300/15 blur-3xl" />
        <div className="relative flex max-w-3xl items-start gap-4">
          <span className="mt-1 grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-lime-300 text-emerald-950">
            <CircleHelp className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime-300">HERMES · SUPORTE</p>
            <h1 id="help-center-title" className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Central de ajuda</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-100 sm:text-base">
              Atalhos e orientações para encontrar os recursos do Hermes e seguir com a operação.
            </p>
          </div>
        </div>
      </div>

      <section aria-labelledby="help-shortcuts-title" className="space-y-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Acesso rápido</p>
          <h2 id="help-shortcuts-title" className="mt-1 text-xl font-black text-slate-900">O que você precisa fazer?</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <button type="button" onClick={onOpenMachineList} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-900"><ShieldCheck className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Localizar maquininhas</span><span className="mt-1 block text-xs leading-5 text-slate-500">Consulte o inventário de equipamentos e movimentos.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>

          {canManageInventory && <button type="button" onClick={openView('INVENTARIO')} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime-100 text-emerald-900"><Package className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Estoque e patrimônio</span><span className="mt-1 block text-xs leading-5 text-slate-500">Armário, oficina, máquinas e bens das franquias.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>}

          {canManageFranchises && <button type="button" onClick={openView('ADMIN')} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-900"><Building2 className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Franquias e equipe</span><span className="mt-1 block text-xs leading-5 text-slate-500">Acesse a central administrativa do Hermes.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>}

          <button type="button" onClick={openView('PERFORMANCE')} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-900"><BarChart3 className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Indicadores operacionais</span><span className="mt-1 block text-xs leading-5 text-slate-500">Consulte dashboards, histórico e performance.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>

          <a href="https://fleet-scl.vercel.app/veiculos" target="_blank" rel="noreferrer" className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900"><Truck className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Frota e veículos</span><span className="mt-1 block text-xs leading-5 text-slate-500">Abra a gestão da frota no Fleet SCL.</span></span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
          </a>

          <button type="button" onClick={onOpenNotifications} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-900"><ClipboardList className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Alertas e pendências</span><span className="mt-1 block text-xs leading-5 text-slate-500">Revise itens que precisam de atenção.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>

          <button type="button" onClick={onOpenReminders} className={quickLinkClass}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-900"><BookOpenCheck className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">Lembretes</span><span className="mt-1 block text-xs leading-5 text-slate-500">Veja os lembretes salvos na sua área.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </section>

      <section aria-labelledby="help-scl-systems-title" className="space-y-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Ecossistema SCL</p>
          <h2 id="help-scl-systems-title" className="mt-1 text-xl font-black text-slate-900">Outros sistemas SCL</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sclSystems.map(({ name, description, href, Icon, color }) => (
            <a key={href} href={href} target="_blank" rel="noreferrer" className={quickLinkClass}>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-bold text-slate-900">{name}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
            </a>
          ))}
        </div>
      </section>

      <section data-st="card" aria-labelledby="help-guides-title" className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-900"><BookOpenCheck className="h-5 w-5" /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Guias rápidos</p><h2 id="help-guides-title" className="mt-0.5 text-lg font-black text-slate-900">Dúvidas comuns</h2></div>
        </div>
        <div className="divide-y divide-slate-100">
          <details className="group py-4" open>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-slate-800 marker:hidden">Como consultar ou movimentar uma maquininha?<span className="text-lg text-emerald-800 transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Abra <button type="button" onClick={onOpenMachineList} className="font-semibold text-emerald-800 underline underline-offset-2">Maquininhas</button> no cabeçalho para pesquisar o equipamento. Para registrar uma transferência, use a ação de movimentação e confirme a origem e o destino antes de salvar.</p>
          </details>
          <details className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-slate-800 marker:hidden">Como registrar uma entrada ou saída no estoque?<span className="text-lg text-emerald-800 transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">No módulo <button type="button" disabled={!canManageInventory} onClick={openView('INVENTARIO')} className="font-semibold text-emerald-800 underline underline-offset-2 disabled:cursor-not-allowed disabled:text-slate-400">Estoque e patrimônio</button>, escolha Armário ou Oficina, selecione a franquia e registre a movimentação. Os saldos podem ser consultados por unidade e no consolidado do grupo.</p>
          </details>
          <details className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-slate-800 marker:hidden">Onde consulto os veículos e manutenções da frota?<span className="text-lg text-emerald-800 transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">A gestão de frota fica no Fleet SCL. <a href="https://fleet-scl.vercel.app/veiculos" target="_blank" rel="noreferrer" className="font-semibold text-emerald-800 underline underline-offset-2">Abrir a página de veículos</a>.</p>
          </details>
          <details className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-slate-800 marker:hidden">Onde encontro indicadores e relatórios?<span className="text-lg text-emerald-800 transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Abra <button type="button" onClick={openView('PERFORMANCE')} className="font-semibold text-emerald-800 underline underline-offset-2">Performance Operacional</button> no cabeçalho. As páginas disponíveis incluem dashboard, indicadores, histórico, rankings e relatórios.</p>
          </details>
          <details className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-slate-800 marker:hidden">Como pedir acesso a uma área que não aparece para mim?<span className="text-lg text-emerald-800 transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">As áreas exibidas dependem do seu perfil. Peça ao administrador do Hermes para revisar seu acesso e a franquia associada à sua conta.</p>
          </details>
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950">
        <Wrench className="mt-0.5 h-4 w-4 shrink-0" />
        <p><strong>Precisa de ajuda com um erro?</strong> Anote a tela, o que você estava fazendo e a mensagem exibida antes de acionar o administrador do sistema.</p>
      </div>
    </section>
  );
};
