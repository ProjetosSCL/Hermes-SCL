/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect } from 'react';
import { ManagementModule } from './components/ManagementModule';
import { Header } from './components/Header';
import { AgentJourneyCard } from './components/AgentJourneyCard';
import { AgentDashboardChrome } from './components/AgentDashboardChrome';
import { QuickActionsGrid } from './components/QuickActionsGrid';
import { MachineScannerModal } from './components/MachineScannerModal';
import { MachineManagementModal } from './components/MachineManagementModal';
import { SLATrackerModal } from './components/SLATrackerModal';
import { ChecklistModal } from './components/ChecklistModal';
import { FleetModal } from './components/FleetModal';
import { JsonViewerModal } from './components/JsonViewerModal';
import { LoginScreen } from './components/LoginScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { CustodyList } from './components/CustodyList';
import { PageSkeleton } from './components/Skeleton';
import { HelpCenterPage } from './components/HelpCenterPage';

import {
  Machine,
  MachineMovement,
  MachineStatus,
  UserAgent,
  Franchise,
  SLATicket,
  ChecklistRecord,
  FuelLog,
  Vehicle,
  SystemDataExport,
} from './types';
import { supabase } from './services/supabaseClient';
import * as api from './services/api';

import { ShieldCheck, ArrowRightLeft, Clock, MapPin, Fuel, FileCheck, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const HermesPerformanceModule = lazy(() =>
  import('./components/performance/HermesPerformanceModule').then((module) => ({ default: module.HermesPerformanceModule }))
);
const LeaderDashboard = lazy(() => import('./components/LeaderDashboard').then((module) => ({ default: module.LeaderDashboard })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const InventoryManagementModule = lazy(() => import('./components/InventoryManagementModule').then((module) => ({ default: module.InventoryManagementModule })));

export default function App() {
  // Authentication & User State — agora baseado na sessão real do Supabase Auth,
  // não mais em localStorage/lista local. `authChecked` evita mostrar a tela
  // de login por um instante antes de sabermos se já existe sessão salva.
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAgent | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'AGENTE' | 'LIDER' | 'ADMIN' | 'GESTAO' | 'INVENTARIO' | 'PERFORMANCE'>('AGENTE');
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const [franchises, setFranchises] = useState<Franchise[]>([]);
  const [agentsList, setAgentsList] = useState<UserAgent[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [movements, setMovements] = useState<MachineMovement[]>([]);
  const [slaTickets, setSlaTickets] = useState<SLATicket[]>([]);
  const [checklists, setChecklists] = useState<ChecklistRecord[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  const getRoleDefaultView = (role: UserAgent['role']) =>
    role === 'ADMIN' ? 'ADMIN' : role === 'LIDER_FRANQUIA' ? 'LIDER' : 'AGENTE';

  const restoreViewForUser = (profile: UserAgent) => {
    const defaultView = getRoleDefaultView(profile.role);
    if (profile.role !== 'ADMIN') return defaultView;

    try {
      const savedView = window.sessionStorage.getItem(`hermes:view:${profile.id}`);
      if (savedView && ['ADMIN', 'GESTAO', 'INVENTARIO', 'PERFORMANCE'].includes(savedView)) {
        return savedView as 'ADMIN' | 'GESTAO' | 'INVENTARIO' | 'PERFORMANCE';
      }
    } catch {
      // O navegador pode bloquear sessionStorage; nesse caso usamos a tela padrão.
    }
    return defaultView;
  };

  useEffect(() => {
    if (!currentUser) return;
    try {
      window.sessionStorage.setItem(`hermes:view:${currentUser.id}`, viewMode);
    } catch {
      // A navegação continua normalmente quando o armazenamento não está disponível.
    }
  }, [currentUser, viewMode]);

  // Carrega o perfil + todos os dados do banco assim que há uma sessão válida.
  const loadAllData = async (userId: string) => {
    setIsDataLoading(true);
    setLoadError(null);
    try {
      const profile = await api.fetchMyProfile(userId);
      setCurrentUser(profile);
      setViewMode(restoreViewForUser(profile));

      const [franchisesData, agentsData, machinesData, ticketsData, checklistsData, vehiclesData, fuelLogsData] =
        await Promise.all([
          api.fetchFranchises(),
          api.fetchAgents(),
          api.fetchMachines(),
          api.fetchSlaTickets(),
          api.fetchChecklists(),
          api.fetchVehicles(),
          api.fetchFuelLogs(),
        ]);

      setFranchises(franchisesData);
      setAgentsList(agentsData);
      setMachines(machinesData);
      setSlaTickets(ticketsData);
      setChecklists(checklistsData);
      setVehicles(vehiclesData);
      setFuelLogs(fuelLogsData);
    } catch (err: any) {
      console.error(err);
      setLoadError('Não foi possível carregar os dados do sistema. Verifique sua conexão e tente novamente.');
    } finally {
      setIsDataLoading(false);
    }
  };

  // Observa mudanças de sessão (login, logout, expiração de token).
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      setIsAuthenticated(!!session);
      setAuthChecked(true);
      if (session) loadAllData(session.user.id);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      setIsAuthenticated(!!session);
      if (session) {
        // TOKEN_REFRESHED ocorre periodicamente e não deve reiniciar a tela atual.
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') {
          loadAllData(session.user.id);
        }
      } else {
        setCurrentUser(null);
        setFranchises([]);
        setAgentsList([]);
        setMachines([]);
        setSlaTickets([]);
        setChecklists([]);
        setVehicles([]);
        setFuelLogs([]);
      }
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await api.signOut();
    } catch (error) {
      console.error('Falha ao encerrar a sessão no servidor; encerrando a sessão local.', error);
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch (localError) {
        console.error('Não foi possível limpar a sessão local do Supabase.', localError);
      }
    } finally {
      setIsAuthenticated(false);
      setCurrentUser(null);
      setIsDataLoading(false);
      setLoadError(null);
      setFranchises([]);
      setAgentsList([]);
      setMachines([]);
      setMovements([]);
      setSlaTickets([]);
      setChecklists([]);
      setVehicles([]);
      setFuelLogs([]);
      setAdminUtility(null);
    }
  };

  // Admin Handlers — cada um grava direto no Supabase e só atualiza a tela
  // com o que o banco confirmou ter salvo (evita a UI "mentir" se a
  // gravação falhar).
  const handleAddFranchise = async (
    newFranchiseData: Omit<Franchise, 'id' | 'activeAgentsCount' | 'machinesStockCount'>
  ) => {
    try {
      const created = await api.createFranchise(newFranchiseData);
      setFranchises((prev) => [created, ...prev]);
    } catch (err) {
      console.error(err);
      alert('Não foi possível criar a franquia. Tente novamente.');
    }
  };

  const handleUpdateFranchise = async (updatedFranchise: Franchise) => {
    try {
      const saved = await api.updateFranchise(updatedFranchise);
      setFranchises((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
    } catch (err) {
      console.error(err);
      alert('Não foi possível atualizar a franquia. Tente novamente.');
    }
  };

  const handleDeleteFranchise = async (id: string) => {
    try {
      await api.deleteFranchise(id);
      setFranchises((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      console.error(err);
      alert('Não foi possível excluir a franquia. Tente novamente.');
    }
  };

  // Criar um agente novo cria também um login dele — isso passa por uma
  // Edge Function no servidor (ver comentário em services/api.ts).
  const handleAddAgent = async (newAgentData: Omit<UserAgent, 'id' | 'status' | 'shiftPauseTotalSeconds'>) => {
    const franchise = franchises.find((f) => f.name === newAgentData.franchiseName);
    if (!franchise) {
      alert('Selecione uma franquia válida para o agente.');
      return;
    }
    try {
      const resultado = await api.inviteAgent({
        name: newAgentData.name,
        email: newAgentData.email,
        role: newAgentData.role,
        franchiseId: franchise.id,
        jobTitle: newAgentData.jobTitle,
        phone: newAgentData.phone,
      });
      const refreshed = await api.fetchAgents();
      setAgentsList(refreshed);
      alert(
        `Agente criado!\n\nE-mail: ${resultado.email}\nSenha provisória: ${resultado.temporaryPassword}\n\nEnvie essa senha para a pessoa por um canal seguro (ex: WhatsApp direto). Ela pode trocar a senha depois de entrar.`
      );
    } catch (err) {
      console.error(err);
      alert('Não foi possível criar o agente. Tente novamente.');
    }
  };

  const handleAddMachinesBulk = async (
    machinesToCreate: Array<Omit<Machine, 'id' | 'lastCheckIn'>>,
    franchiseId?: string
  ) => {
    try {
      const created = await api.createMachinesBulk(machinesToCreate, franchiseId);
      setMachines((prev) => [...created, ...prev]);
    } catch (err) {
      console.error(err);
      alert('Não foi possível cadastrar as máquinas. Tente novamente.');
    }
  };

  // Modals state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isMachineListOpen, setIsMachineListOpen] = useState(false);
  const [isSLATrackerOpen, setIsSLATrackerOpen] = useState(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [isFleetOpen, setIsFleetOpen] = useState(false);
  const [isJsonInspectorOpen, setIsJsonInspectorOpen] = useState(false);
  const [adminUtility, setAdminUtility] = useState<'notifications' | 'reminders' | null>(null);

  // Active SLA Ticket for Agent
  const activeTicket = currentUser
    ? slaTickets.find((t) => t.id === currentUser.currentTicketId && t.status !== 'CONCLUIDO') || slaTickets[1]
    : undefined;

  // Update Agent Journey Status — grava no banco para o Líder/Admin verem em tempo real.
  const handleUpdateAgentStatus = async (newStatus: 'EM_JORNADA' | 'PAUSADO' | 'FORA_DE_SERVICO') => {
    if (!currentUser) return;
    const shiftStart = newStatus === 'EM_JORNADA' && !currentUser.shiftStart ? new Date().toISOString() : currentUser.shiftStart;
    try {
      await api.updateAgentStatus(currentUser.id, newStatus, shiftStart);
      setCurrentUser((prev) => (prev ? { ...prev, status: newStatus, shiftStart } : prev));
    } catch (err) {
      console.error(err);
      alert('Não foi possível atualizar seu status. Tente novamente.');
    }
  };

  // Update Machine Custody and add Movement Log — agora grava no banco.
  // Cada clique gera UMA chave de idempotência; se o app reenviar a mesma
  // ação (ex: perda de sinal em campo), o banco recusa a duplicata sozinho.
  const handleUpdateMachineCustody = async (
    machineId: string,
    newCustodyId: string,
    newCustodyName: string,
    newStatus: MachineStatus,
    reason: MachineMovement['reason'],
    signatureUrl?: string
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const targetMachine = machines.find((m) => m.id === machineId);
    if (!targetMachine) return false;

    const idempotencyKey = api.newIdempotencyKey();
    try {
      const { machine: updatedMachine, movement } = await api.updateMachineCustody({
        machine: targetMachine,
        newCustodyId,
        newCustodyName,
        newStatus,
        reason,
        agentId: currentUser.id,
        agentName: currentUser.name,
        signatureUrl,
        idempotencyKey,
      });

      setMachines((prev) => prev.map((m) => (m.id === machineId ? updatedMachine : m)));
      setMovements((prev) => [movement, ...prev]);

      if (reason === 'Entrega Cliente') {
        await api.incrementDailyGoalCompleted(currentUser.id);
        setCurrentUser((prev) =>
          prev ? { ...prev, dailyGoal: { ...prev.dailyGoal, completed: prev.dailyGoal.completed + 1 } } : prev
        );
      }
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };

  // Complete SLA Ticket — idempotencyKey evita concluir o mesmo chamado 2x.
  const handleCompleteSLATicket = async (ticketId: string): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      await api.completeSlaTicket(ticketId, api.newIdempotencyKey());
      setSlaTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status: 'CONCLUIDO' as const } : t)));
      await api.incrementDailyGoalCompleted(currentUser.id);
      setCurrentUser((prev) =>
        prev ? { ...prev, dailyGoal: { ...prev.dailyGoal, completed: prev.dailyGoal.completed + 1 } } : prev
      );
    } catch (err) {
      console.error(err);
      return false;
    }
    return true;
  };

  // Save Checklist
  const handleSaveChecklist = async (record: ChecklistRecord): Promise<boolean> => {
    try {
      await api.saveChecklist(record, api.newIdempotencyKey());
      setChecklists((prev) => [record, ...prev]);
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };

  // Save Fuel Log
  const handleAddFuelLog = async (log: FuelLog): Promise<boolean> => {
    try {
      await api.addFuelLog(log, api.newIdempotencyKey());
      setFuelLogs((prev) => [log, ...prev]);
      setVehicles((prev) =>
        prev.map((v) => (v.plate === log.vehiclePlate ? { ...v, currentKm: log.currentKm, averageKmL: log.calculatedKmL } : v))
      );
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };

  // Raw JSON Export Data Structure
  const fullSystemData: SystemDataExport = {
    franchises,
    users: agentsList,
    machines,
    movements,
    slaTickets,
    checklists,
    fleetLogs: fuelLogs,
    vehicles,
  };

  // Ainda não sabemos se há sessão salva — evita "piscar" a tela de login.
  if (!authChecked) {
    return <LoadingScreen label="Verificando sua sessão" />;
  }

  if (!isAuthenticated) {
    return <LoginScreen onLoginSuccess={() => {}} />;
  }

  if (isDataLoading || !currentUser) {
    return (
      <LoadingScreen
        error={isDataLoading ? null : loadError}
        onRetry={() => {
          supabase.auth.getSession().then(({ data }) => {
            if (data.session) loadAllData(data.session.user.id);
          });
        }}
      />
    );
  }

  return (
    <div data-st="app-shell" className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-emerald-500 selection:text-white pb-10">
      {/* Header Bar */}
      <Header
        currentUser={currentUser}
        viewMode={viewMode}
        onToggleViewMode={(mode) => { setIsHelpOpen(false); setAdminUtility(null); setViewMode(mode); }}
        onOpenJsonInspector={() => setIsJsonInspectorOpen(true)}
        onOpenMachineList={() => setIsMachineListOpen(true)}
        onOpenNotifications={() => setAdminUtility('notifications')}
        onOpenReminders={() => setAdminUtility('reminders')}
        onOpenHelp={() => setIsHelpOpen(true)}
        notificationCount={
          franchises.filter((franchise) => franchise.status === 'INATIVA').length +
          machines.filter((machine) => machine.status === 'MANUTENCAO').length +
          machines.filter((machine) => machine.connectivity === 'Off-line').length +
          machines.filter((machine) => machine.batteryLevel <= 20).length
        }
        onLogout={handleLogout}
      />

      {/* Main Container */}
      <main data-st="workspace" className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <AnimatePresence mode="wait" initial={false}>
        {isHelpOpen ? (
          <motion.div
            key="help-center"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <HelpCenterPage
              currentUser={currentUser}
              onGoToView={(mode) => { setIsHelpOpen(false); setAdminUtility(null); setViewMode(mode); }}
              onOpenMachineList={() => { setIsHelpOpen(false); setIsMachineListOpen(true); }}
              onOpenNotifications={() => { setIsHelpOpen(false); setAdminUtility('notifications'); }}
              onOpenReminders={() => { setIsHelpOpen(false); setAdminUtility('reminders'); }}
            />
          </motion.div>
        ) : viewMode === 'AGENTE' ? (
          /* Visão Agente de Campo */
          <motion.div
            key="agente"
            initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <AgentDashboardChrome
              machines={machines.filter((machine) => machine.currentCustodyId === currentUser.id)}
              activeUtility={adminUtility}
              onActiveUtilityChange={setAdminUtility}
              onOpenScanner={() => setIsScannerOpen(true)}
              onOpenSLATracker={() => setIsSLATrackerOpen(true)}
              onOpenMachineList={() => window.open('https://inventario-pos.lovable.app/', '_blank', 'noopener,noreferrer')}
              onOpenFleetFuel={() => setIsFleetOpen(true)}
              onOpenChecklist={() => setIsChecklistOpen(true)}
            >
              <AgentJourneyCard
                agent={currentUser}
                activeTicket={activeTicket}
                onUpdateStatus={handleUpdateAgentStatus}
                onOpenSLATracker={() => setIsSLATrackerOpen(true)}
              />
              <QuickActionsGrid
                onOpenScanner={() => setIsScannerOpen(true)}
                onOpenSLATracker={() => setIsSLATrackerOpen(true)}
                onOpenFleetFuel={() => setIsFleetOpen(true)}
                onOpenChecklist={() => setIsChecklistOpen(true)}
              />
              <CustodyList
                machines={machines.filter((machine) => machine.currentCustodyId === currentUser.id)}
                totalMachines={machines.length}
                onSeeAll={() => window.open('https://inventario-pos.lovable.app/', '_blank', 'noopener,noreferrer')}
                onTransfer={() => setIsScannerOpen(true)}
              />
            </AgentDashboardChrome>
          </motion.div>
        ) : viewMode === 'LIDER' ? (
          /* Visão Líder de Franquia */
          <motion.div
            key="lider"
            initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<PageSkeleton label="Carregando a visão do líder" />}>
              <LeaderDashboard
                currentUser={currentUser}
                franchises={franchises}
                machines={machines}
                agents={agentsList}
                slaTickets={slaTickets}
                fuelLogs={fuelLogs}
                vehicles={vehicles}
                onOpenMachineList={() => setIsMachineListOpen(true)}
                onOpenFleetFuel={() => setIsFleetOpen(true)}
                activeUtility={adminUtility}
                onActiveUtilityChange={setAdminUtility}
              />
            </Suspense>
          </motion.div>
        ) : viewMode === 'ADMIN' ? (
          /* Visão Administrador Geral */
          <motion.div
            key="admin"
            initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<PageSkeleton label="Carregando a visão administrativa" />}>
              <AdminDashboard
                currentUser={currentUser}
                franchises={franchises}
                agents={agentsList}
                machines={machines}
                vehicles={vehicles}
                onAddFranchise={handleAddFranchise}
                onUpdateFranchise={handleUpdateFranchise}
                onDeleteFranchise={handleDeleteFranchise}
                onAddAgent={handleAddAgent}
                onAddMachinesBulk={handleAddMachinesBulk}
                onOpenMachineList={() => setIsMachineListOpen(true)}
                onOpenInventoryModule={() => setViewMode('INVENTARIO')}
                onOpenJsonInspector={() => setIsJsonInspectorOpen(true)}
                activeUtility={adminUtility}
                onActiveUtilityChange={setAdminUtility}
              />
            </Suspense>
          </motion.div>
        ) : viewMode === 'GESTAO' && currentUser.role === 'ADMIN' ? (
          <motion.div
            key="gestao"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <ManagementModule />
          </motion.div>
        ) : viewMode === 'INVENTARIO' ? (
          <motion.div
            key="inventory"
            initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<PageSkeleton label="Carregando estoque e patrimônio" />}>
              <InventoryManagementModule
                currentUser={currentUser}
                franchises={franchises}
                agents={agentsList}
                machines={machines}
                onOpenMachineList={() => setIsMachineListOpen(true)}
              />
            </Suspense>
          </motion.div>
        ) : (
          /* Módulo HERMES PERFORMANCE */
          <motion.div
            key="performance"
            initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<PageSkeleton label="Carregando o módulo de performance" />}>
              <HermesPerformanceModule />
            </Suspense>
          </motion.div>
        )}
        </AnimatePresence>
      </main>

      {/* All System Modals */}
      <MachineScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        machines={machines}
        currentUser={currentUser}
        agents={agentsList}
        onUpdateMachineCustody={handleUpdateMachineCustody}
      />

      <MachineManagementModal
        isOpen={isMachineListOpen}
        onClose={() => setIsMachineListOpen(false)}
        machines={machines}
        movements={movements}
        onOpenScanner={() => {
          setIsMachineListOpen(false);
          setIsScannerOpen(true);
        }}
      />

      <SLATrackerModal
        isOpen={isSLATrackerOpen}
        onClose={() => setIsSLATrackerOpen(false)}
        activeTicket={activeTicket}
        onCompleteTicket={handleCompleteSLATicket}
      />

      <ChecklistModal
        isOpen={isChecklistOpen}
        onClose={() => setIsChecklistOpen(false)}
        machines={machines}
        currentUser={currentUser}
        onSaveChecklist={handleSaveChecklist}
      />

      <FleetModal
        isOpen={isFleetOpen}
        onClose={() => setIsFleetOpen(false)}
        vehicles={vehicles}
        fuelLogs={fuelLogs}
        currentUser={currentUser}
        onAddFuelLog={handleAddFuelLog}
      />

      <JsonViewerModal
        isOpen={isJsonInspectorOpen}
        onClose={() => setIsJsonInspectorOpen(false)}
        data={fullSystemData}
      />
    </div>
  );
}
