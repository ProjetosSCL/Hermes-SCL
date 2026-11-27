import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CircleCheck, FileCheck, ShieldCheck, Trash2, X, Clock, QrCode, Navigation, Fuel, Plus } from 'lucide-react';
import { Machine } from '../types';
import { Tooltip } from './Tooltip';

type UtilityPanel = 'notifications' | 'reminders' | null;
interface Reminder { id: string; title: string; dueAt: string; done: boolean }

interface AgentDashboardChromeProps {
  children: React.ReactNode;
  machines: Machine[];
  activeUtility: UtilityPanel;
  onActiveUtilityChange: (utility: UtilityPanel) => void;
  onOpenScanner: () => void;
  onOpenSLATracker: () => void;
  onOpenMachineList: () => void;
  onOpenFleetFuel: () => void;
  onOpenChecklist: () => void;
}

export const AgentDashboardChrome: React.FC<AgentDashboardChromeProps> = ({
  children,
  machines,
  activeUtility,
  onActiveUtilityChange,
  onOpenScanner,
  onOpenSLATracker,
  onOpenMachineList,
  onOpenFleetFuel,
  onOpenChecklist,
}) => {
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [reminders, setReminders] = useState<Reminder[]>(() => {
    try { return JSON.parse(localStorage.getItem('hermes-admin-reminders') ?? '[]') as Reminder[]; }
    catch { return []; }
  });

  useEffect(() => {
    try { localStorage.setItem('hermes-admin-reminders', JSON.stringify(reminders)); } catch { /* Mantém os lembretes disponíveis durante a sessão. */ }
  }, [reminders]);

  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const alerts = machines.flatMap((machine) => [
    ...(machine.status === 'MANUTENCAO' ? [{ id: `maintenance-${machine.id}`, title: `Máquina ${machine.serialNumber} em manutenção`, detail: machine.model }] : []),
    ...(machine.connectivity === 'Off-line' ? [{ id: `offline-${machine.id}`, title: `Máquina ${machine.serialNumber} sem conexão`, detail: machine.lastCheckIn ? `Último sinal: ${new Date(machine.lastCheckIn).toLocaleString('pt-BR')}` : machine.model }] : []),
    ...(machine.batteryLevel <= 20 ? [{ id: `battery-${machine.id}`, title: `Bateria baixa · ${machine.serialNumber}`, detail: `${machine.batteryLevel}% de carga` }] : []),
  ]);

  const addReminder = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !dueAt) return;
    setReminders((items) => [{ id: crypto.randomUUID(), title: title.trim(), dueAt, done: false }, ...items]);
    setTitle('');
    setDueAt('');
  };

  return <div data-st="agent-dashboard" className="w-full space-y-6">
    {createPortal(<aside data-st="agent-dock" aria-label="Atalhos do agente" className="fixed left-6 top-[34vh] z-30 hidden w-[60px] flex-col items-center gap-2 rounded-full border border-white/80 bg-white/60 py-3 shadow-[0_18px_48px_rgba(30,40,30,.12)] backdrop-blur-2xl xl:flex">
      <div className="flex flex-col items-center gap-1">
        <Tooltip content="Visão geral"><button type="button" aria-label="Ir para visão geral" onClick={() => goTo('hm-agent-top')} className="hm-dock-button"><Clock className="h-5 w-5" /></button></Tooltip>
        <Tooltip content="Escanear máquina"><button type="button" aria-label="Escanear máquina" onClick={onOpenScanner} className="hm-dock-button"><QrCode className="h-5 w-5" /></button></Tooltip>
        <Tooltip content="Iniciar rota / SLA"><button type="button" aria-label="Iniciar rota ou SLA" onClick={onOpenSLATracker} className="hm-dock-button"><Navigation className="h-5 w-5" /></button></Tooltip>
        <Tooltip content="Abastecimento"><button type="button" aria-label="Abrir abastecimento" onClick={onOpenFleetFuel} className="hm-dock-button"><Fuel className="h-5 w-5" /></button></Tooltip>
        <Tooltip content="Checklist"><button type="button" aria-label="Abrir checklist operacional" onClick={onOpenChecklist} className="hm-dock-button"><FileCheck className="h-5 w-5" /></button></Tooltip>
        <Tooltip content="Inventário"><button type="button" aria-label="Abrir inventário" onClick={onOpenMachineList} className="hm-dock-button"><ShieldCheck className="h-5 w-5" /></button></Tooltip>
      </div>
    </aside>, document.body)}

    {createPortal(<AnimatePresence>
      {activeUtility && <motion.div className="fixed inset-0 z-[70] flex justify-end bg-slate-950/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onActiveUtilityChange(null)}>
        <motion.aside role="dialog" aria-modal="true" aria-labelledby="hm-agent-utility-title" initial={{ x: 32, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="flex h-full w-full max-w-[440px] flex-col overflow-hidden border-l border-slate-200 bg-[#F8FAF7] shadow-2xl">
          <header className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white/65 p-5 sm:p-7">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Central de operações</p><h2 id="hm-agent-utility-title" className="mt-1 text-3xl tracking-tight text-slate-900">{activeUtility === 'notifications' ? 'Notificações' : 'Lembretes'}</h2><p className="mt-1 text-sm text-slate-600">{activeUtility === 'notifications' ? 'Alertas das máquinas sob sua custódia.' : 'Organize seus próximos acompanhamentos.'}</p></div>
            <button type="button" onClick={() => onActiveUtilityChange(null)} aria-label="Fechar painel" className="hm-dock-button shrink-0 border border-slate-300/70 bg-white/70"><X className="h-5 w-5" /></button>
          </header>
          {activeUtility === 'notifications' ? <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5 sm:p-7">
            {alerts.length === 0 ? <div className="flex min-h-[180px] flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm"><CircleCheck className="h-8 w-8 text-emerald-700" /><p className="mt-3 font-semibold text-slate-900">Tudo em dia</p><p className="mt-1 text-sm text-slate-600">Nenhum alerta precisa da sua atenção agora.</p></div> : alerts.map((alert) => <article key={alert.id} className="rounded-2xl border border-white/90 bg-white/70 p-4 shadow-sm"><div className="flex items-start gap-3"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" /><span><span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Máquina</span><span className="mt-1 block font-semibold text-slate-900">{alert.title}</span><span className="mt-1 block text-sm text-slate-600">{alert.detail}</span></span></div></article>)}
          </div> : <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
            <form onSubmit={addReminder} className="mb-5 space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><label className="block text-xs font-semibold text-slate-700" htmlFor="hm-agent-reminder-title">Novo lembrete</label><input id="hm-agent-reminder-title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} placeholder="Ex.: Revisar máquina do cliente" className="h-11 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" /><div className="flex gap-2"><input type="datetime-local" aria-label="Data e hora do lembrete" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" /><button type="submit" className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-emerald-900"><Plus className="h-4 w-4" />Adicionar</button></div></form>
            <div className="space-y-2">{reminders.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300/80 p-5 text-center text-sm text-slate-600">Seus lembretes aparecerão aqui.</p> : reminders.map((reminder) => <div key={reminder.id} className="flex items-start gap-3 rounded-2xl border border-white/90 bg-white/70 p-4 shadow-sm"><button type="button" aria-label={reminder.done ? 'Reabrir lembrete' : 'Concluir lembrete'} onClick={() => setReminders((items) => items.map((item) => item.id === reminder.id ? { ...item, done: !item.done } : item))} className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${reminder.done ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 text-transparent hover:border-emerald-700'}`}><Check className="h-3.5 w-3.5" /></button><div className="min-w-0 flex-1"><p className={`text-sm font-semibold ${reminder.done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{reminder.title}</p><p className="mt-1 text-xs text-slate-600">{new Date(reminder.dueAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p></div><button type="button" aria-label="Excluir lembrete" onClick={() => setReminders((items) => items.filter((item) => item.id !== reminder.id))} className="rounded-full p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></div>)}</div>
          </div>}
        </motion.aside>
      </motion.div>}
    </AnimatePresence>, document.body)}

    <div id="hm-agent-top" className="space-y-6">{children}</div>
  </div>;
};
