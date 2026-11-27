import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Machine, UserAgent, SLATicket, FuelLog, Vehicle, Franchise } from '../types';
import { Award, ShieldCheck, Clock, Fuel, Users, Navigation, CheckCircle2, Inbox, Bell, X, Plus, Check, Trash2, CircleCheck, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Tooltip } from './Tooltip';

interface AdminReminder { id: string; title: string; dueAt: string; done: boolean }
type UtilityPanel = 'notifications' | 'reminders' | null;

interface LeaderDashboardProps {
  currentUser?: UserAgent;
  franchises: Franchise[];
  machines: Machine[];
  agents: UserAgent[];
  slaTickets: SLATicket[];
  fuelLogs: FuelLog[];
  vehicles: Vehicle[];
  onOpenMachineList: () => void;
  onOpenFleetFuel: () => void;
  activeUtility: UtilityPanel;
  onActiveUtilityChange: (utility: UtilityPanel) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const TIPO_CHAMADO: Record<SLATicket['type'], string> = {
  INSTALACAO: 'Instalação',
  TROCA_DE_MAQUINA: 'Troca de máquina',
  MANUTENCAO_URGENTE: 'Manutenção urgente',
  TREINAMENTO: 'Treinamento',
};
const PRIORIDADE: Record<SLATicket['priority'], { label: string; cls: string; peso: number }> = {
  ALTA: { label: 'Alta', cls: 'border-red-200 bg-red-50 text-red-700', peso: 0 },
  MEDIA: { label: 'Média', cls: 'border-amber-200 bg-amber-50 text-amber-700', peso: 1 },
  BAIXA: { label: 'Baixa', cls: 'border-slate-200 bg-slate-100 text-slate-600', peso: 2 },
};

type Grupo = 'campo' | 'pausa' | 'fora';
const grupoDoStatus = (s: UserAgent['status']): Grupo =>
  s === 'EM_JORNADA' ? 'campo' : s === 'PAUSADO' || s === 'EM_PAUSA' ? 'pausa' : 'fora';
const STATUS_AGENTE: Record<Grupo, { label: string; cls: string; dot: string }> = {
  campo: { label: 'Em campo', cls: 'border-emerald-300 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  pausa: { label: 'Em pausa', cls: 'border-amber-300 bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  fora: { label: 'Fora de serviço', cls: 'border-slate-300 bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
};

const pct = (done: number, target: number) => (target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0);

const KpiCard: React.FC<{ label: string; icon: React.ElementType; value: React.ReactNode; onClick: () => void; destination: string }> = ({
  label, icon: Icon, value, onClick, destination,
}) => (
  <motion.button type="button" onClick={onClick} aria-label={`${label}: ${destination}`} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} className="group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent bg-transparent px-1 py-2 text-left transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 sm:gap-3">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/60 text-[#003317] sm:h-14 sm:w-14">
      <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
    </span>
    <div className="min-w-0">
      <span className="block text-[10px] font-bold uppercase tracking-[0.08em] leading-tight text-white/65 sm:text-[11px]">{label}</span>
      <span className="mt-1 block text-2xl font-black leading-none tabular-nums tracking-tight text-white sm:text-3xl">{value}</span>
    </div>
  </motion.button>
);

export const LeaderDashboard: React.FC<LeaderDashboardProps> = ({
  currentUser,
  franchises,
  machines,
  agents,
  slaTickets,
  fuelLogs,
  vehicles,
  onOpenMachineList,
  onOpenFleetFuel,
  activeUtility,
  onActiveUtilityChange,
}) => {
  const reduce = !!useReducedMotion();
  // As barras "enchem" na primeira exibição.
  const [ready, setReady] = useState(reduce);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDueAt, setReminderDueAt] = useState('');
  const [reminders, setReminders] = useState<AdminReminder[]>(() => {
    try { return JSON.parse(localStorage.getItem('hermes-admin-reminders') ?? '[]') as AdminReminder[]; }
    catch { return []; }
  });
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    try { localStorage.setItem('hermes-admin-reminders', JSON.stringify(reminders)); } catch { /* Os lembretes seguem ativos durante a sessão. */ }
  }, [reminders]);

  useEffect(() => {
    if (!activeUtility) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onActiveUtilityChange(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeUtility, onActiveUtilityChange]);

  // ---- Máquinas ----
  const totalMachines = machines.length;
  const custodia = [
    { key: 'ESTOQUE', label: 'Estoque', n: machines.filter((m) => m.status === 'ESTOQUE').length, bar: 'bg-slate-400', dot: 'bg-slate-400' },
    { key: 'COM_AGENTE', label: 'Com agente', n: machines.filter((m) => m.status === 'COM_AGENTE').length, bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
    { key: 'PRODUCAO', label: 'Em produção', n: machines.filter((m) => m.status === 'PRODUCAO').length, bar: 'bg-emerald-800', dot: 'bg-emerald-800' },
    { key: 'MANUTENCAO', label: 'Manutenção', n: machines.filter((m) => m.status === 'MANUTENCAO').length, bar: 'bg-amber-500', dot: 'bg-amber-500' },
  ];
  const emEstoque = custodia[0].n;

  const irPara = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const notifications = [
    ...franchises.filter((franchise) => franchise.status === 'INATIVA').map((franchise) => ({ id: `franchise-${franchise.id}`, title: `${franchise.name} está inativa`, detail: franchise.cityRegion, kind: 'Franquia' })),
    ...machines.filter((machine) => machine.status === 'MANUTENCAO').map((machine) => ({ id: `maintenance-${machine.id}`, title: `Máquina ${machine.serialNumber} em manutenção`, detail: machine.currentCustodyName || machine.model, kind: 'Estoque' })),
    ...machines.filter((machine) => machine.connectivity === 'Off-line').map((machine) => ({ id: `offline-${machine.id}`, title: `Máquina ${machine.serialNumber} sem conexão`, detail: machine.lastCheckIn ? `Último sinal: ${new Date(machine.lastCheckIn).toLocaleString('pt-BR')}` : machine.model, kind: 'Estoque' })),
    ...machines.filter((machine) => machine.batteryLevel <= 20).map((machine) => ({ id: `battery-${machine.id}`, title: `Bateria baixa · ${machine.serialNumber}`, detail: `${machine.batteryLevel}% de carga`, kind: 'Estoque' })),
  ];

  const handleAddReminder = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = reminderTitle.trim();
    if (!title || !reminderDueAt) return;
    setReminders((items) => [{ id: crypto.randomUUID(), title, dueAt: reminderDueAt, done: false }, ...items]);
    setReminderTitle('');
    setReminderDueAt('');
  };

  // ---- Chamados ----
  const totalTickets = slaTickets.length;
  const concluidos = slaTickets.filter((t) => t.status === 'CONCLUIDO').length;
  const abertos = slaTickets
    .filter((t) => t.status === 'A_CAMINHO' || t.status === 'EM_ATENDIMENTO')
    .sort((a, b) => PRIORIDADE[a.priority].peso - PRIORIDADE[b.priority].peso);

  // ---- Frota: média real dos abastecimentos; sem eles, a média cadastrada dos veículos ----
  const kmlLogs = fuelLogs.map((l) => l.calculatedKmL).filter((v) => v > 0);
  const kmlVeic = vehicles.map((v) => v.averageKmL).filter((v) => v > 0);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const kml = kmlLogs.length ? avg(kmlLogs) : kmlVeic.length ? avg(kmlVeic) : null;
  // ---- Equipe ----
  const nCampo = agents.filter((a) => grupoDoStatus(a.status) === 'campo').length;

  const ranking = [...agents].sort(
    (a, b) =>
      pct(b.dailyGoal.completed, b.dailyGoal.target) - pct(a.dailyGoal.completed, a.dailyGoal.target) ||
      b.dailyGoal.completed - a.dailyGoal.completed
  );

  const enter = (i: number) => ({
    initial: reduce ? false : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay: i * 0.07, ease: EASE },
  });

  return (
    <div data-st="leader-dashboard" className="w-full space-y-6">
      {createPortal(<aside data-st="leader-dock" aria-label="Atalhos do painel do líder" className="fixed left-6 top-[34vh] z-30 hidden w-[60px] flex-col items-center gap-2 rounded-full border border-white/80 bg-white/60 py-3 shadow-[0_18px_48px_rgba(30,40,30,.12)] backdrop-blur-2xl xl:flex">
        <div className="flex flex-col items-center gap-1">
          <Tooltip content="Estoque"><button type="button" aria-label="Abrir inventário de estoque" onClick={onOpenMachineList} className="hm-dock-button"><ShieldCheck className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Chamados concluídos"><button type="button" aria-label="Ir para chamados em aberto" onClick={() => irPara('hm-abertos')} className="hm-dock-button"><Clock className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Consumo da frota"><button type="button" aria-label="Abrir abastecimento da frota" onClick={onOpenFleetFuel} className="hm-dock-button"><Fuel className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Equipe em campo"><button type="button" aria-label="Ir para ranking da equipe" onClick={() => irPara('hm-ranking')} className="hm-dock-button"><Users className="h-5 w-5" /></button></Tooltip>
        </div>
      </aside>, document.body)}

      {createPortal(<motion.div className={`fixed inset-0 z-[70] flex justify-end bg-slate-950/60 backdrop-blur-sm ${activeUtility ? '' : 'pointer-events-none'}`} initial={false} animate={{ opacity: activeUtility ? 1 : 0 }} onMouseDown={(event) => event.target === event.currentTarget && onActiveUtilityChange(null)}>
        <motion.aside role="dialog" aria-modal="true" aria-labelledby="hm-leader-utility-title" initial={false} animate={{ x: activeUtility ? 0 : 40 }} transition={{ duration: 0.24 }} className={`flex h-full w-full max-w-[440px] flex-col overflow-hidden border-l border-slate-200 bg-[#F8FAF7] shadow-2xl ${activeUtility ? 'visible' : 'invisible'}`}>
          <header className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white/65 p-5 sm:p-7">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Central de operações</p><h2 id="hm-leader-utility-title" className="mt-1 text-3xl tracking-tight text-slate-900">{activeUtility === 'notifications' ? 'Notificações' : 'Lembretes'}</h2><p className="mt-1 text-sm text-slate-600">{activeUtility === 'notifications' ? 'Alertas gerados pelos dados atuais do sistema.' : 'Organize os próximos acompanhamentos da equipe.'}</p></div>
            <button type="button" onClick={() => onActiveUtilityChange(null)} aria-label="Fechar painel" className="hm-dock-button shrink-0 border border-slate-300/70 bg-white/70"><X className="h-5 w-5" /></button>
          </header>
          {activeUtility === 'notifications' ? <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5 sm:p-7">
            {notifications.length === 0 ? <div className="flex min-h-[180px] flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm"><CircleCheck className="h-8 w-8 text-emerald-700" /><p className="mt-3 font-semibold text-slate-900">Tudo em dia</p><p className="mt-1 text-sm text-slate-600">Nenhum alerta precisa da sua atenção agora.</p></div> : notifications.map((notification) => <article key={notification.id} className="rounded-2xl border border-white/90 bg-white/70 p-4 shadow-sm"><div className="flex items-start gap-3"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" /><span><span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">{notification.kind}</span><span className="mt-1 block font-semibold text-slate-900">{notification.title}</span><span className="mt-1 block text-sm text-slate-600">{notification.detail}</span></span></div></article>)}
          </div> : <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
            <form onSubmit={handleAddReminder} className="mb-5 space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><label className="block text-xs font-semibold text-slate-700" htmlFor="hm-leader-reminder-title">Novo lembrete</label><input id="hm-leader-reminder-title" value={reminderTitle} onChange={(event) => setReminderTitle(event.target.value)} required maxLength={120} placeholder="Ex.: Revisar estoque da franquia" className="h-11 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" /><div className="flex gap-2"><input type="datetime-local" aria-label="Data e hora do lembrete" value={reminderDueAt} onChange={(event) => setReminderDueAt(event.target.value)} required className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" /><button type="submit" className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-emerald-900"><Plus className="h-4 w-4" />Adicionar</button></div></form>
            <div className="space-y-2">{reminders.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300/80 p-5 text-center text-sm text-slate-600">Seus lembretes aparecerão aqui.</p> : reminders.map((reminder) => <div key={reminder.id} className="flex items-start gap-3 rounded-2xl border border-white/90 bg-white/70 p-4 shadow-sm"><button type="button" aria-label={reminder.done ? 'Reabrir lembrete' : 'Concluir lembrete'} onClick={() => setReminders((items) => items.map((item) => item.id === reminder.id ? { ...item, done: !item.done } : item))} className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${reminder.done ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 text-transparent hover:border-emerald-700'}`}><Check className="h-3.5 w-3.5" /></button><div className="min-w-0 flex-1"><p className={`text-sm font-semibold ${reminder.done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{reminder.title}</p><p className="mt-1 text-xs text-slate-600">{new Date(reminder.dueAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p></div><button type="button" aria-label="Excluir lembrete" onClick={() => setReminders((items) => items.filter((item) => item.id !== reminder.id))} className="rounded-full p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></div>)}</div>
          </div>}
        </motion.aside>
      </motion.div>, document.body)}

      {/* Faixa de destaque no mesmo padrão do painel administrativo */}
      <motion.section id="hm-leader-top" data-st="hero" {...enter(0)} className="relative flex flex-col gap-6 overflow-hidden rounded-[28px] bg-[#003317] px-5 py-6 text-white shadow-[0_22px_54px_rgba(0,51,23,.18)] sm:px-7 sm:py-7 xl:min-h-[260px] xl:flex-row xl:items-center xl:justify-between xl:px-10 xl:py-8">
        <div className="relative z-10 min-w-0 xl:w-[40%] xl:max-w-[450px] xl:flex-none">
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#87FF4B]">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Hermes Operação
          </p>
          <h2 className="text-4xl font-black leading-[1.02] tracking-tight text-white sm:text-5xl">Visão geral da<br />operação</h2>
          <p className="mt-3 max-w-[420px] text-sm font-medium leading-relaxed text-[#C7E8C8]">{currentUser?.franchiseName ?? 'Franquia'} · Terminais, chamados, frota e equipe em um só lugar.</p>
          <button type="button" onClick={() => window.open('https://inventario-pos.lovable.app/', '_blank', 'noopener,noreferrer')} className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Ver inventário ({totalMachines})
          </button>
        </div>

      {/* Indicadores integrados ao banner */}
      <motion.div {...enter(1)} className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 xl:flex-1 xl:grid-cols-4 xl:gap-4">
        <KpiCard
          label="Estoque"
          icon={ShieldCheck}
          value={emEstoque}
          destination="abrir inventário de estoque"
          onClick={onOpenMachineList}
        />
        <KpiCard
          label="Chamados concluídos"
          icon={Clock}
          value={totalTickets > 0 ? `${Math.round((concluidos / totalTickets) * 100)}%` : '—'}
          destination="ver chamados em aberto"
          onClick={() => irPara('hm-abertos')}
        />
        <KpiCard
          label="Consumo da frota"
          icon={Fuel}
          value={
            kml === null ? (
              '—'
            ) : (
              <>
                {nf1.format(kml)} <span className="text-sm font-semibold tracking-normal text-slate-500">km/L</span>
              </>
            )
          }
          destination="abrir registro de abastecimento da frota"
          onClick={onOpenFleetFuel}
        />
        <KpiCard
          label="Equipe em campo"
          icon={Users}
          value={
            <>
              {nCampo} <span className="text-sm font-semibold tracking-normal text-slate-500">de {agents.length}</span>
            </>
          }
          destination="ver ranking da equipe"
          onClick={() => irPara('hm-ranking')}
        />
      </motion.div>
      </motion.section>

      {/* Máquinas por situação + chamados em aberto */}
      <motion.div {...enter(2)} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <section aria-labelledby="hm-panorama" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h3 id="hm-panorama" className="text-[15px] font-extrabold text-slate-900">Onde estão as máquinas</h3>
          <p className="mt-0.5 text-xs text-slate-500">Distribuição por situação de custódia.</p>

          {totalMachines === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
              Nenhuma máquina cadastrada ainda.
            </p>
          ) : (
            <>
              <div
                className="mt-5 flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100"
                role="img"
                aria-label={custodia.map((c) => `${c.label}: ${c.n}`).join(', ')}
              >
                {custodia.map((c) => (
                  <div
                    key={c.key}
                    className={`${c.bar} h-full transition-[width] duration-1000 ease-out motion-reduce:transition-none`}
                    style={{ width: ready ? `${(c.n / totalMachines) * 100}%` : '0%' }}
                  />
                ))}
              </div>

              <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                {custodia.map((c) => (
                  <li key={c.key}>
                    <p className="flex items-center gap-2 text-xs text-slate-500">
                      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${c.dot}`} />
                      {c.label}
                    </p>
                    <p className="mt-1 text-2xl font-black tabular-nums text-slate-900">{c.n}</p>
                    <p className="text-[11px] tabular-nums text-slate-400">{Math.round((c.n / totalMachines) * 100)}%</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section id="hm-abertos" aria-labelledby="hm-abertos-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="hm-abertos-heading" className="text-[15px] font-extrabold text-slate-900">Chamados em aberto</h3>
            <span className="text-xs tabular-nums text-slate-500">{abertos.length}</span>
          </div>

          {abertos.length === 0 ? (
            <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-sm text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Nenhum chamado em aberto.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {abertos.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex-shrink-0 rounded-lg bg-emerald-100 p-2 text-emerald-700">
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{t.merchantName}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {TIPO_CHAMADO[t.type]} · SLA {t.allocatedSlaMinutes} min
                      </p>
                    </div>
                  </div>
                  <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${PRIORIDADE[t.priority].cls}`}>
                    {PRIORIDADE[t.priority].label}
                  </span>
                </li>
              ))}
              {abertos.length > 5 && (
                <li className="pt-1 text-center text-xs text-slate-500">+ {abertos.length - 5} outros chamados</li>
              )}
            </ul>
          )}
        </section>
      </motion.div>

      {/* Ranking */}
      <motion.section {...enter(3)} id="hm-ranking" aria-labelledby="hm-ranking-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h3 id="hm-ranking-heading" className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
            <Award className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Ranking de produtividade
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Ordenado pelo percentual da meta diária.</p>
        </div>

        {ranking.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            Nenhum agente cadastrado ainda.
          </p>
        ) : (
          <ol className="space-y-2">
            {ranking.map((agent, idx) => {
              const p = pct(agent.dailyGoal.completed, agent.dailyGoal.target);
              const st = STATUS_AGENTE[grupoDoStatus(agent.status)];
              return (
                <li
                  key={agent.id}
                  className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition-colors hover:border-emerald-300 sm:grid-cols-[1.5rem_minmax(0,1.1fr)_minmax(0,1.4fr)_9rem] sm:gap-x-4"
                >
                  <span className="w-6 text-center font-mono text-base font-black tabular-nums text-emerald-700">{idx + 1}</span>

                  <div className="flex min-w-0 items-center gap-3">
                    <img src={agent.avatarUrl} alt="" className="h-9 w-9 flex-shrink-0 rounded-full object-cover ring-2 ring-emerald-500/30" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{agent.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{agent.franchiseName}</p>
                    </div>
                  </div>

                  <span className={`flex items-center gap-1.5 justify-self-end rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider sm:order-last ${st.cls}`}>
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    {st.label}
                  </span>

                  <div className="col-span-3 flex items-center gap-3 sm:col-span-1">
                    <div
                      className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"
                      role="progressbar"
                      aria-label={`Meta diária de ${agent.name}`}
                      aria-valuenow={p}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-[width] duration-1000 ease-out motion-reduce:transition-none"
                        style={{ width: ready ? `${p}%` : '0%' }}
                      />
                    </div>
                    <span className="w-24 flex-shrink-0 text-right text-xs tabular-nums text-slate-600">
                      <span className="font-bold text-slate-900">
                        {agent.dailyGoal.completed}/{agent.dailyGoal.target}
                      </span>{' '}
                      ({p}%)
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </motion.section>
    </div>
  );
};
