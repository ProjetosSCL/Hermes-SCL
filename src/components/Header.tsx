import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { UserAgent } from '../types';
import { Briefcase,
  ShieldCheck, Code2, LayoutDashboard, Smartphone, Building2, Crown, LogOut, BarChart3, Menu, X, Check, Bell, Inbox, Settings, ChevronLeft, Sun, Moon, Package, CircleHelp,
} from 'lucide-react';
import { DeliveryLogo } from './DeliveryLogo';
import { definirTema, temaAtual, type Tema } from '../design-system/themeControls';

type ViewMode = 'AGENTE' | 'LIDER' | 'ADMIN' | 'GESTAO' | 'INVENTARIO' | 'PERFORMANCE';

interface HeaderProps {
  currentUser: UserAgent;
  viewMode: ViewMode;
  onToggleViewMode: (mode: ViewMode) => void;
  onOpenJsonInspector: () => void;
  onOpenMachineList: () => void;
  onOpenNotifications: () => void;
  onOpenReminders: () => void;
  onOpenHelp: () => void;
  notificationCount?: number;
  onLogout?: () => void;
}

const VIEWS: { mode: ViewMode; short: string; label: string; title: string; Icon: React.ElementType; highlight?: boolean }[] = [
  { mode: 'AGENTE', short: 'Agente', label: 'Agente em campo', title: 'Modo Agente em Campo', Icon: Smartphone },
  { mode: 'LIDER', short: 'Líder', label: 'Líder de franquia', title: 'Modo Líder de Franquia', Icon: LayoutDashboard },
  { mode: 'ADMIN', short: 'Admin', label: 'Administrador', title: 'Acesso de Administrador', Icon: Crown },
  { mode: 'GESTAO', short: 'Gestão', label: 'Gestão', title: 'Gestão de franquias', Icon: Briefcase },
  { mode: 'INVENTARIO', short: 'Estoque', label: 'Estoque e patrimônio', title: 'Estoque e patrimônio', Icon: Package },
  { mode: 'PERFORMANCE', short: 'Performance Operacional', label: 'Performance operacional', title: 'HERMES Performance Operacional', Icon: BarChart3, highlight: true },
];

const cargo = (u: UserAgent) =>
  u.jobTitle ||
  (u.role === 'ADMIN' ? 'Administrador Geral' : u.role === 'AGENTE_CAMPO' ? 'Agente de Campo' : u.role === 'TECNICO' ? 'Técnico de Campo' : 'Líder Regional');

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  viewMode,
  onToggleViewMode,
  onOpenJsonInspector,
  onOpenMachineList,
  onOpenNotifications,
  onOpenReminders,
  onOpenHelp,
  notificationCount = 0,
  onLogout,
}) => {
  const canAccessInventory = currentUser.role === 'ADMIN' || currentUser.role === 'LIDER_FRANQUIA';
  const availableViews = VIEWS.filter(({ mode }) =>
    (mode !== 'INVENTARIO' || canAccessInventory) && (mode !== 'GESTAO' || currentUser.role === 'ADMIN'));
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePage, setProfilePage] = useState<'menu' | 'settings'>('menu');
  const [theme, setTheme] = useState<Tema>(temaAtual);
  const menuRef = useRef<HTMLDivElement>(null);
  const desktopProfileRef = useRef<HTMLDivElement>(null);
  const mobileProfileRef = useRef<HTMLDivElement>(null);

  // Menu compacto: fecha com Esc e ao tocar fora.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setProfileOpen(false);
    const onDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      const inDesktopMenu = desktopProfileRef.current?.contains(target) ?? false;
      const inMobileMenu = mobileProfileRef.current?.contains(target) ?? false;
      if (!inDesktopMenu && !inMobileMenu) setProfileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [profileOpen]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (event.key === 'Escape') {
        setProfileOpen(false);
        setMenuOpen(false);
        return;
      }
      if (typing) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const search = document.getElementById('hm-admin-search') as HTMLInputElement | null;
        if (search) search.focus();
        else {
          setProfileOpen(true);
          setProfilePage('settings');
        }
      } else if (event.key === '?') {
        setProfileOpen(true);
        setProfilePage('settings');
      }
    };
    document.addEventListener('keydown', onShortcut);
    return () => document.removeEventListener('keydown', onShortcut);
  }, [onToggleViewMode]);

  const act = (fn: () => void) => () => {
    setMenuOpen(false);
    fn();
  };

  const menuItem =
    'flex w-full min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600';

  const themeChoices = [
    { id: 'vidro', label: 'Claro', Icon: Sun },
    { id: 'noite', label: 'Escuro', Icon: Moon },
  ] as const;
  const chooseTheme = (value: Tema) => {
    definirTema(value);
    setTheme(value);
  };

  const avatar = (
    <button type="button" onClick={() => { setMenuOpen(false); setProfilePage('menu'); setProfileOpen((open) => !open); }} aria-label="Abrir menu do perfil" aria-haspopup="menu" aria-expanded={profileOpen} className="relative flex-shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
      <img
        src={currentUser.avatarUrl}
        alt={currentUser.name}
        title={currentUser.name}
        className="h-9 w-9 rounded-full object-cover ring-2 ring-emerald-500/40 sm:h-10 sm:w-10"
      />
      <span
        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
          currentUser.status === 'EM_JORNADA' ? 'bg-emerald-500' : currentUser.status === 'PAUSADO' ? 'bg-amber-400' : 'bg-red-500'
        }`}
        title={`Status: ${currentUser.status}`}
      />
    </button>
  );

  const profileMenu = (
    <AnimatePresence>
    {profileOpen && <motion.div key="profile-menu" role="menu" data-st="profile-menu" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="absolute right-0 top-full z-[60] mt-3 w-[min(17.5rem,calc(100vw-2rem))] rounded-[1.25rem] border border-slate-200 bg-[#F8FAF7] p-2 shadow-[0_18px_44px_rgba(20,35,25,.2)]">
      {profilePage === 'menu' ? (
        <>
          <button role="menuitem" onClick={() => setProfilePage('settings')} className={menuItem}><Settings className="h-[18px] w-[18px] text-slate-600" />Configurações</button>
          <div className="my-2 h-px bg-slate-200" />
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Aparência</p>
          {themeChoices.map(({ id, label, Icon }) => <button key={id} role="menuitemradio" aria-checked={theme === id} onClick={() => chooseTheme(id)} className={`${menuItem} ${theme === id ? 'bg-emerald-50 text-emerald-950 hover:bg-emerald-100/80' : ''}`}><Icon className={`h-[18px] w-[18px] ${theme === id ? 'text-emerald-800' : 'text-slate-600'}`} /><span className="flex-1">{label}</span>{theme === id && <Check className="h-4 w-4 text-emerald-800" />}</button>)}
          {onLogout && <><div className="my-2 h-px bg-slate-200" /><button type="button" role="menuitem" onClick={() => { setProfileOpen(false); void onLogout(); }} className={`${menuItem} font-semibold text-rose-700 hover:bg-rose-50`}><LogOut className="h-[18px] w-[18px] text-rose-700" />Sair da conta</button></>}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 px-2 pb-2 pt-1">
            <button type="button" onClick={() => setProfilePage('menu')} aria-label="Voltar ao menu do perfil" className="grid h-8 w-8 place-items-center rounded-full text-slate-600 transition hover:bg-slate-200/70"><ChevronLeft className="h-4 w-4" /></button>
            <h3 className="text-sm font-semibold text-slate-900">Configurações</h3>
          </div>
          <div className="space-y-3 px-3 pb-3 pt-1 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Aparência</p>
              {themeChoices.map(({ id, label, Icon }) => <button key={id} aria-pressed={theme === id} onClick={() => chooseTheme(id)} className={`${menuItem} -mx-1 w-[calc(100%+0.5rem)]`}><Icon className={`h-[18px] w-[18px] ${theme === id ? 'text-emerald-700' : 'text-slate-500'}`} />{label}{theme === id && <Check className="ml-auto h-4 w-4 text-emerald-700" />}</button>)}
              <div className="my-2 h-px bg-slate-300/60" />
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Conta</p>
              <p className="font-medium text-slate-900">{currentUser.name}</p>
              <p className="text-xs text-slate-600">{cargo(currentUser)} · {currentUser.franchiseName}</p>
              <div className="my-2 h-px bg-slate-200" />
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Atalhos do teclado</p>
              <div className="space-y-2 pt-1">
              {[
                ['Ctrl / ⌘ + K', 'Focar a busca'],
                ['?', 'Abrir configurações'],
                ['Esc', 'Fechar menu'],
              ].map(([keys, description]) => <div key={keys} className="flex items-center justify-between gap-3"><span className="text-slate-600">{description}</span><kbd className="rounded-md border border-slate-300/70 bg-white/70 px-1.5 py-1 text-[11px] text-slate-700">{keys}</kbd></div>)}
              </div>
          </div>
        </>
      )}
    </motion.div>}
    </AnimatePresence>
  );

  return (
    <header data-st="header" className="relative z-40 w-full border-b border-slate-200 bg-white/90 px-4 py-3 shadow-sm backdrop-blur-xl">
      <div data-st="header-inner" className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        {/* Marca e franquia */}
        <div className="flex min-w-0 items-center gap-3">
          <DeliveryLogo size="md" />
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-base font-black tracking-tight text-slate-900 sm:text-lg">
              HERMES
              <span className="hidden rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800 sm:inline-block">
                SISTEMA LOGÍSTICO
              </span>
            </span>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              <Building2 className="h-3 w-3 flex-shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="max-w-[9.5rem] truncate sm:max-w-[16rem]">{currentUser.franchiseName}</span>
            </p>
          </div>
        </div>

        {/* ===== Telas largas (xl+): barra completa ===== */}
        <div className="hidden items-center gap-3 xl:flex">
          <div data-st="header-views" className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
            {availableViews.map(({ mode, short, title, Icon, highlight }) => (
              <motion.button
                key={mode}
                onClick={() => onToggleViewMode(mode)}
                aria-pressed={viewMode === mode}
                title={title}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                className={`relative isolate flex items-center gap-1.5 rounded-full px-3 py-2 font-semibold transition-colors ${
                  viewMode === mode
                    ? 'text-white'
                    : highlight
                    ? 'border border-emerald-200 bg-emerald-50/80 font-bold text-slate-700 hover:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {viewMode === mode && (
                  <motion.span
                    layoutId="hermes-active-view"
                    className="absolute inset-0 -z-10 rounded-full bg-emerald-800 shadow-sm"
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                  />
                )}
                <Icon className={`relative z-10 h-3.5 w-3.5 ${highlight && viewMode !== mode ? 'text-emerald-700' : ''}`} />
                <span className="relative z-10">{short}</span>
              </motion.button>
            ))}
          </div>

          <button onClick={onOpenHelp} data-st="header-iconbtn" title="Central de ajuda" aria-label="Abrir central de ajuda" className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 transition-all hover:-translate-y-0.5 hover:bg-white hover:text-emerald-800"><CircleHelp className="h-4 w-4" /></button>

          {(viewMode === 'ADMIN' || viewMode === 'LIDER' || viewMode === 'AGENTE' || viewMode === 'INVENTARIO') && <>
            <button onClick={onOpenReminders} data-st="header-iconbtn" title="Lembretes" aria-label="Abrir lembretes" className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 transition-all hover:-translate-y-0.5 hover:bg-white hover:text-emerald-800"><Inbox className="h-4 w-4" /></button>
            <button onClick={onOpenNotifications} data-st="header-iconbtn" title="Notificações" aria-label={`Abrir notificações${notificationCount ? ` (${notificationCount} pendentes)` : ''}`} className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 transition-all hover:-translate-y-0.5 hover:bg-white hover:text-emerald-800"><Bell className="h-4 w-4" />{notificationCount > 0 && <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-rose-500" />}</button>
          </>}

          {viewMode !== 'ADMIN' && viewMode !== 'LIDER' && viewMode !== 'AGENTE' && <>
          <button
            onClick={onOpenMachineList}
            data-st="header-iconbtn"
            title="Maquininhas"
            aria-label="Maquininhas"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition-all hover:bg-slate-200"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span data-st="header-label">Maquininhas</span>
          </button>

          <button
            onClick={onOpenJsonInspector}
            data-st="header-iconbtn"
            className="rounded-xl border border-slate-200 bg-slate-100 p-2 text-slate-500 transition-all hover:bg-slate-200 hover:text-emerald-600"
            title="Inspecionar Estrutura de Dados JSON"
            aria-label="Inspecionar estrutura de dados JSON"
          >
            <Code2 className="h-4 w-4" />
          </button>

          </>}

          <div ref={desktopProfileRef} data-st="header-user" className="relative flex items-center gap-2.5 border-l border-slate-200 pl-3">
            {avatar}
            <div data-st="header-user-text" className="flex flex-col justify-center text-left">
              <p className="max-w-[180px] truncate text-sm font-black leading-tight text-slate-900">{currentUser.name}</p>
              <p className="mt-0.5 max-w-[180px] truncate text-[10px] font-extrabold uppercase leading-none tracking-wider text-emerald-700">
                {cargo(currentUser)}
              </p>
            </div>
            {profileMenu}
          </div>
        </div>

        {/* ===== Celular e telas médias: avatar + menu ===== */}
        <div ref={menuRef} className="relative flex items-center gap-2 xl:hidden">
          <div className="hidden text-right md:block">
            <p className="max-w-[180px] truncate text-sm font-black leading-tight text-slate-900">{currentUser.name}</p>
            <p className="mt-0.5 max-w-[180px] truncate text-[10px] font-extrabold uppercase leading-none tracking-wider text-emerald-700">
              {cargo(currentUser)}
            </p>
          </div>
          <div ref={mobileProfileRef} className="relative">{avatar}{profileMenu}</div>
          <button
            onClick={() => { setProfileOpen(false); setMenuOpen((v) => !v); }}
            aria-expanded={menuOpen}
            aria-controls="hm-menu"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {menuOpen && (
            <div
              id="hm-menu"
              className="absolute right-0 top-full z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] rounded-[1.5rem] border border-slate-200 bg-white p-2 shadow-[0_16px_40px_rgba(30,40,30,0.16)]"
            >
              <div className="px-3 pb-2 pt-2 md:hidden">
                <p className="truncate text-sm font-black text-slate-900">{currentUser.name}</p>
                <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">{cargo(currentUser)}</p>
              </div>

              <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">Visão</p>
              {availableViews.map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  onClick={act(() => onToggleViewMode(mode))}
                  aria-pressed={viewMode === mode}
                  className={`${menuItem} ${viewMode === mode ? 'bg-emerald-50 text-emerald-800' : ''}`}
                >
                  <Icon className="h-4 w-4 flex-shrink-0 text-emerald-700" />
                  <span className="flex-1">{label}</span>
                  {viewMode === mode && <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />}
                </button>
              ))}

              <button onClick={act(onOpenHelp)} className={menuItem}><CircleHelp className="h-4 w-4 flex-shrink-0 text-emerald-700" /> Central de ajuda</button>

              <div className="my-2 h-px bg-slate-200" />

              {viewMode === 'ADMIN' && <>
                <button onClick={act(onOpenReminders)} className={menuItem}><Inbox className="h-4 w-4 flex-shrink-0 text-slate-600" /> Lembretes</button>
                <button onClick={act(onOpenNotifications)} className={menuItem}><Bell className="h-4 w-4 flex-shrink-0 text-slate-600" /> Notificações</button>
                <div className="my-2 h-px bg-slate-200" />
              </>}

              <button onClick={act(onOpenMachineList)} className={menuItem}>
                <ShieldCheck className="h-4 w-4 flex-shrink-0 text-emerald-700" />
                Maquininhas
              </button>
              <button onClick={act(onOpenJsonInspector)} className={menuItem}>
                <Code2 className="h-4 w-4 flex-shrink-0 text-slate-500" />
                Inspecionar dados (JSON)
              </button>

            </div>
          )}
        </div>
      </div>
    </header>
  );
};
