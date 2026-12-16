import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Toast, useToast } from './Toast';
import { Tooltip } from './Tooltip';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { 
  Building2, 
  ArrowLeft,
  Users, 
  Package, 
  PackageCheck,
  Truck,
  Plus, 
  Search, 
  CheckCircle2, 
  Building, 
  UserPlus, 
  MapPin, 
  Mail, 
  Target, 
  QrCode, 
  Sparkles,
  BarChart3,
  X,
  Trash2,
  Check,
  Smartphone,
  Pencil,
  Phone,
  UserCheck,
  FileText,
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  Filter,
  Shirt,
  Settings2,
  CircleCheck,
  User,
  PhoneCall,
  MessageSquare,
} from 'lucide-react';
import { Franchise, UserAgent, Machine, MachineModel, MachineStatus, Vehicle } from '../types';
import { AngelRegistration, initialAngelRegistrations } from '../data/angelRegistrationData';
import { addUniformStock, createUniformRequest, fetchAgentEquipment, fetchDailyProduction, fetchLatestDailyDay, fetchUniformInventory, fetchUniformRequests, fetchUniformWithdrawals, fulfillUniformRequest, subscribeUniformChanges, updateAgentUniformStatus } from '../services/api';
import type { AgentEquipment, InventoryCategory, UniformInventoryRow, UniformRequestRow, UniformWithdrawalRow } from '../services/api';
import { normalizeName } from '../utils/workfinityParser';

interface AdminReminder {
  id: string;
  title: string;
  dueAt: string;
  done: boolean;
}

interface AdminDashboardProps {
  currentUser?: UserAgent;
  franchises: Franchise[];
  agents: UserAgent[];
  machines: Machine[];
  vehicles: Vehicle[];
  onAddFranchise: (newFranchise: Omit<Franchise, 'id' | 'activeAgentsCount' | 'machinesStockCount'>) => void;
  onUpdateFranchise?: (updatedFranchise: Franchise) => void;
  onDeleteFranchise?: (id: string) => void;
  onAddAgent: (newAgent: Omit<UserAgent, 'id' | 'status' | 'shiftPauseTotalSeconds'>) => void;
  onAddMachinesBulk: (machinesToCreate: Array<Omit<Machine, 'id' | 'lastCheckIn'>>) => void;
  onSyncSheets?: (url?: string) => Promise<void>;
  onOpenMachineList: () => void;
  onOpenInventoryModule: () => void;
  onOpenJsonInspector: () => void;
  activeUtility: 'notifications' | 'reminders' | null;
  onActiveUtilityChange: (utility: 'notifications' | 'reminders' | null) => void;
}

const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  EQUIPAMENTOS: 'Acessórios e equipamentos',
  MANUTENCAO_VEICULOS: 'Manutenção de veículos',
  PATRIMONIO: 'Patrimônio',
};
const INVENTORY_ITEMS_BY_CATEGORY: Record<InventoryCategory, string[]> = {
  EQUIPAMENTOS: ['Carregador', 'Fonte', 'Cabo USB', 'Bateria', 'Outro item'],
  MANUTENCAO_VEICULOS: ['Pneu', 'Óleo', 'Kit de transmissão', 'Bateria automotiva', 'Filtro', 'Outro item'],
  PATRIMONIO: ['Mesa', 'Cadeira', 'Celular', 'Camisa polo', 'Jaqueta', 'Calça', 'Botas', 'Capacete', 'Colete refletivo', 'Luvas', 'Óculos de proteção', 'Protetor auricular', 'Capa de chuva', 'Outro item'],
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  franchises,
  agents,
  machines,
  vehicles,
  onAddFranchise,
  onUpdateFranchise,
  onDeleteFranchise,
  onAddAgent,
  onAddMachinesBulk,
  onSyncSheets,
  onOpenInventoryModule,
  activeUtility,
  onActiveUtilityChange,
}) => {
  const reduceMotion = !!useReducedMotion();
  const [activeTab, setActiveTab] = useState<'FRANQUIAS' | 'AGENTES' | 'ESTOQUE' | 'VEICULOS' | 'GREEN_ANGELS'>(() => {
    try {
      const savedTab = currentUser?.id
        ? window.sessionStorage.getItem(`hermes:admin-tab:${currentUser.id}`)
        : null;
      if (savedTab && ['FRANQUIAS', 'AGENTES', 'ESTOQUE', 'VEICULOS', 'GREEN_ANGELS'].includes(savedTab)) {
        return savedTab as 'FRANQUIAS' | 'AGENTES' | 'ESTOQUE' | 'VEICULOS' | 'GREEN_ANGELS';
      }
    } catch {
      // Usa a aba padrão se o armazenamento da sessão estiver bloqueado.
    }
    return 'FRANQUIAS';
  });

  useEffect(() => {
    if (!currentUser?.id) return;
    try {
      window.sessionStorage.setItem(`hermes:admin-tab:${currentUser.id}`, activeTab);
    } catch {
      // A navegação continua normalmente quando o armazenamento não está disponível.
    }
  }, [activeTab, currentUser?.id]);
  const [selectedFranchise, setSelectedFranchise] = useState<Franchise | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<UserAgent | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [dailyOSByAgent, setDailyOSByAgent] = useState<Record<string, number>>({});
  const [dailyOSReportDay, setDailyOSReportDay] = useState('');
  const [agentEquipment, setAgentEquipment] = useState<AgentEquipment[]>([]);
  const [uniformInventory, setUniformInventory] = useState<UniformInventoryRow[]>([]);
  const [uniformRequests, setUniformRequests] = useState<UniformRequestRow[]>([]);
  const [uniformWithdrawals, setUniformWithdrawals] = useState<UniformWithdrawalRow[]>([]);
  const [uniformStatusByAgent, setUniformStatusByAgent] = useState<Record<string, string>>({});
  const [uniformBusy, setUniformBusy] = useState(false);
  const [uniformLoadError, setUniformLoadError] = useState('');
  const [stockFranchiseId, setStockFranchiseId] = useState('');
  const [stockUniformItem, setStockUniformItem] = useState('Camisa polo');
  const [stockUniformCategory, setStockUniformCategory] = useState<InventoryCategory>('PATRIMONIO');
  const [stockUniformCustomItem, setStockUniformCustomItem] = useState('');
  const [stockUniformSize, setStockUniformSize] = useState('');
  const [stockUniformQuantity, setStockUniformQuantity] = useState('');
  const [equipmentQuantity, setEquipmentQuantity] = useState('1');
  const [equipmentItem, setEquipmentItem] = useState('Camisa polo');
  const [equipmentCustomItem, setEquipmentCustomItem] = useState('');
  const [equipmentSize, setEquipmentSize] = useState('');
  const [equipmentNote, setEquipmentNote] = useState('');
  const [equipmentLoadError, setEquipmentLoadError] = useState(false);

  const stockUniformResolvedItem = stockUniformItem === 'Outro item' ? stockUniformCustomItem.trim() : stockUniformItem;
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDueAt, setReminderDueAt] = useState('');
  const [reminders, setReminders] = useState<AdminReminder[]>(() => {
    try {
      const saved = localStorage.getItem('hermes-admin-reminders');
      return saved ? (JSON.parse(saved) as AdminReminder[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('hermes-admin-reminders', JSON.stringify(reminders));
    } catch {
      // Lembretes continuam disponíveis durante a sessão se o armazenamento estiver bloqueado.
    }
  }, [reminders]);

  const refreshUniformData = useCallback(async () => {
    const [inventory, requests, withdrawals] = await Promise.all([
      fetchUniformInventory(), fetchUniformRequests(), fetchUniformWithdrawals(),
    ]);
    setUniformInventory(inventory);
    setUniformRequests(requests);
    setUniformWithdrawals(withdrawals);
    setUniformLoadError('');
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadUniformData = async () => {
      try {
        await refreshUniformData();
        if (cancelled) return;
      } catch (error) {
        if (cancelled) return;
        setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível carregar o estoque de fardamentos.');
      }
    };
    void loadUniformData();
    const unsubscribe = subscribeUniformChanges(() => { void loadUniformData(); });
    return () => { cancelled = true; unsubscribe(); };
  }, [refreshUniformData]);

  useEffect(() => {
    if (activeTab !== 'AGENTES' && !selectedAgent) return;
    let cancelled = false;
    fetchAgentEquipment()
      .then((rows) => { if (!cancelled) { setAgentEquipment(rows); setEquipmentLoadError(false); } })
      .catch(() => { if (!cancelled) setEquipmentLoadError(true); });
    return () => { cancelled = true; };
  }, [activeTab, selectedAgent?.id]);

  useEffect(() => {
    if (!stockFranchiseId && franchises.length) setStockFranchiseId(franchises[0].id);
  }, [franchises, stockFranchiseId]);

  useEffect(() => {
    if (activeTab !== 'AGENTES' && !selectedAgent) return;
    let cancelled = false;
    const loadTodayProduction = async () => {
      try {
        const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        const reportDay = (await fetchLatestDailyDay().catch(() => null)) ?? today;
        const rows = await fetchDailyProduction(reportDay, reportDay);
        if (cancelled) return;
        const totals: Record<string, number> = {};
        const normalize = (value: string) => value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        rows.forEach((row) => {
          const keys = [row.agentId ? `id:${row.agentId}` : '', row.technicianName ? `name:${normalize(row.technicianName)}` : ''].filter(Boolean);
          keys.forEach((key) => { totals[key] = (totals[key] ?? 0) + row.osDone; });
        });
        setDailyOSByAgent(totals);
        setDailyOSReportDay(reportDay);
      } catch (error) {
        console.error('Não foi possível carregar as OS do último relatório X1 SCL para os cards de agentes.', error);
      }
    };
    void loadTodayProduction();
    const refresh = window.setInterval(() => void loadTodayProduction(), 60_000);
    return () => { cancelled = true; window.clearInterval(refresh); };
  }, [activeTab, selectedAgent?.id]);

  useEffect(() => {
    if (!activeUtility) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onActiveUtilityChange(null);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeUtility, onActiveUtilityChange]);

  const notifications = React.useMemo(() => [
    ...franchises.filter((franchise) => franchise.status === 'INATIVA').map((franchise) => ({
      id: `franchise-${franchise.id}`,
      title: `${franchise.name} está inativa`,
      detail: franchise.cityRegion,
      kind: 'Franquia',
      tab: 'FRANQUIAS' as const,
    })),
    ...machines.filter((machine) => machine.status === 'MANUTENCAO').map((machine) => ({
      id: `maintenance-${machine.id}`,
      title: `Máquina ${machine.serialNumber} em manutenção`,
      detail: machine.currentCustodyName || machine.model,
      kind: 'Estoque',
      tab: 'ESTOQUE' as const,
    })),
    ...machines.filter((machine) => machine.connectivity === 'Off-line').map((machine) => ({
      id: `offline-${machine.id}`,
      title: `Máquina ${machine.serialNumber} sem conexão`,
      detail: machine.lastCheckIn ? `Último sinal: ${new Date(machine.lastCheckIn).toLocaleString('pt-BR')}` : machine.model,
      kind: 'Estoque',
      tab: 'ESTOQUE' as const,
    })),
    ...machines.filter((machine) => machine.batteryLevel <= 20).map((machine) => ({
      id: `battery-${machine.id}`,
      title: `Bateria baixa · ${machine.serialNumber}`,
      detail: `${machine.batteryLevel}% de carga`,
      kind: 'Estoque',
      tab: 'ESTOQUE' as const,
    })),
  ], [franchises, machines]);
  
  // Green Angels Registration state
  const [angelRegistrations, setAngelRegistrations] = useState<AngelRegistration[]>(initialAngelRegistrations);
  const [isAngelModalOpen, setIsAngelModalOpen] = useState(false);
  const [editingAngel, setEditingAngel] = useState<AngelRegistration | null>(null);
  
  // Angel form state
  const [agName, setAgName] = useState('');
  const [agFranquia, setAgFranquia] = useState('');
  const [agWhatsapp, setAgWhatsapp] = useState('');
  const [agJaqueta, setAgJaqueta] = useState('');
  const [agCalca, setAgCalca] = useState('');
  const [agBotas, setAgBotas] = useState('');
  const [agCapacete, setAgCapacete] = useState('');
  const [agFotoUrl, setAgFotoUrl] = useState('');

  // Search query & Stock Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [franchiseRegionFilter, setFranchiseRegionFilter] = useState<'All' | 'CE' | 'MG' | 'PB' | 'RN'>('All');
  const [teamCategoryFilter, setTeamCategoryFilter] = useState<'All' | 'Comercial' | 'Green Angel' | 'Sócios' | 'Coordenadores' | 'Analistas'>('All');
  const [directoryView, setDirectoryView] = useState<'grid' | 'table'>('grid');
  const [stockStatusFilter, setStockStatusFilter] = useState<string>('TODOS');
  const [stockContractorFilter, setStockContractorFilter] = useState<string>('TODOS');
  const [stockProviderFilter, setStockProviderFilter] = useState<string>('TODOS');

  // Modals state
  const [isAddFranchiseOpen, setIsAddFranchiseOpen] = useState(false);
  const [isEditFranchiseOpen, setIsEditFranchiseOpen] = useState(false);
  const [editingFranchise, setEditingFranchise] = useState<Franchise | null>(null);
  const [isAddAgentOpen, setIsAddAgentOpen] = useState(false);
  const [isAddStockOpen, setIsAddStockOpen] = useState(false);
  const [isSyncSheetsOpen, setIsSyncSheetsOpen] = useState(false);
  const [customSheetUrl, setCustomSheetUrl] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  // Form states - Add Franchise
  const [fName, setFName] = useState('');
  const [fCity, setFCity] = useState('');
  const [fCode, setFCode] = useState('');
  const [fCnpj, setFCnpj] = useState('');

  // Form states - Edit Franchise
  const [eName, setEName] = useState('');
  const [eCity, setECity] = useState('');
  const [eCode, setECode] = useState('');
  const [eCnpj, setECnpj] = useState('');
  const [eStatus, setEStatus] = useState<'ATIVA' | 'INATIVA'>('ATIVA');
  const [eLeader, setELeader] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eNotes, setENotes] = useState('');
  const [eActiveAgentsCount, setEActiveAgentsCount] = useState(0);
  const [eMachinesStockCount, setEMachinesStockCount] = useState(0);

  // Open Edit Franchise Modal
  const handleOpenEditFranchise = (f: Franchise) => {
    setEditingFranchise(f);
    setEName(f.name);
    setECity(f.cityRegion);
    setECode(f.code);
    setECnpj(f.cnpj || '');
    setEStatus(f.status);
    setELeader(f.responsibleLeader || '');
    setEPhone(f.phone || '');
    setEAddress(f.address || '');
    setENotes(f.notes || '');
    setEActiveAgentsCount(f.activeAgentsCount);
    setEMachinesStockCount(f.machinesStockCount);
    setIsEditFranchiseOpen(true);
  };

  // Submit Edit Franchise
  const handleSaveEditedFranchise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFranchise || !eName.trim() || !eCity.trim()) return;

    const updated: Franchise = {
      ...editingFranchise,
      name: eName.trim(),
      cityRegion: eCity.trim(),
      code: eCode.trim() || editingFranchise.code,
      cnpj: eCnpj.trim() || undefined,
      status: eStatus,
      responsibleLeader: eLeader.trim() || undefined,
      phone: ePhone.trim() || undefined,
      address: eAddress.trim() || undefined,
      notes: eNotes.trim() || undefined,
      activeAgentsCount: Number(eActiveAgentsCount) || 0,
      machinesStockCount: Number(eMachinesStockCount) || 0,
    };

    if (onUpdateFranchise) {
      onUpdateFranchise(updated);
    }
    setIsEditFranchiseOpen(false);
    setEditingFranchise(null);
    showToast(`Franquia "${eName}" atualizada com sucesso!`);
  };

  // Form states - Agent
  const [aName, setAName] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aRole, setARole] = useState<'AGENTE_CAMPO' | 'LIDER_FRANQUIA' | 'TECNICO'>('AGENTE_CAMPO');
  const [aFranchise, setAFranchise] = useState('');
  const [aGoal, setAGoal] = useState(15);

  // Form states - Stock/Machines
  const [mModel, setMModel] = useState<MachineModel>('Stone Smart S920');
  const [mLote, setMLote] = useState(`LOTE-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
  const [mQuantity, setMQuantity] = useState(5);
  const [mCustomSerials, setMCustomSerials] = useState('');
  const [mCustody, setMCustody] = useState('');

  // Feedback toast
  const { toast, showToast: notify, dismiss: dismissToast } = useToast();
  const showToast = (msg: string) => notify('ok', msg);

  // Submit Franchise
  const handleCreateFranchise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || !fCity.trim()) return;

    onAddFranchise({
      name: fName.trim(),
      cityRegion: fCity.trim(),
      code: fCode.trim() || `FRAN-${Math.floor(100 + Math.random() * 900)}`,
      cnpj: fCnpj.trim() || '00.000.000/0001-00',
      status: 'ATIVA',
    });

    setFName('');
    setFCity('');
    setFCode('');
    setFCnpj('');
    setIsAddFranchiseOpen(false);
    showToast('Franquia cadastrada com sucesso!');
  };

  // Submit Agent
  const handleCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim() || !aEmail.trim()) return;

    const selectedFranchiseName = aFranchise || (franchises[0]?.name ?? 'Sertão, Cerrado e Litoral');

    onAddAgent({
      name: aName.trim(),
      email: aEmail.trim(),
      role: aRole,
      franchiseName: selectedFranchiseName,
      avatarUrl: `https://images.unsplash.com/photo-${1534528741775 + Math.floor(Math.random() * 1000)}?w=150&auto=format&fit=crop&q=80`,
      dailyGoal: {
        target: Number(aGoal) || 15,
        completed: 0,
      },
    });

    setAName('');
    setAEmail('');
    setIsAddAgentOpen(false);
    showToast(`Agente ${aName} cadastrado com sucesso!`);
  };

  // Submit Bulk Stock
  const handleCreateStock = (e: React.FormEvent) => {
    e.preventDefault();

    const targetCustodyName = mCustody || 'Estoque Central ' + (franchises[0]?.name ?? 'Hermes');
    const serialList: string[] = [];

    if (mCustomSerials.trim()) {
      const splitSerials = mCustomSerials.split('\n').map(s => s.trim()).filter(Boolean);
      serialList.push(...splitSerials);
    } else {
      for (let i = 0; i < mQuantity; i++) {
        const randNum = Math.floor(1000000 + Math.random() * 9000000);
        const letter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
        serialList.push(`STN-${randNum}-${letter}`);
      }
    }

    const createdMachines = serialList.map((sn) => ({
      serialNumber: sn,
      model: mModel,
      status: 'ESTOQUE' as MachineStatus,
      batteryLevel: 100,
      connectivity: '4G + Wi-Fi' as const,
      currentCustodyId: 'STOCK-CENTRAL',
      currentCustodyName: targetCustodyName,
      location: {
        lat: -15.7938,
        lng: -47.8827,
        address: 'Centro de Distribuição Hermes Logística',
      },
      lote: mLote,
    }));

    onAddMachinesBulk(createdMachines);

    setIsAddStockOpen(false);
    setMCustomSerials('');
    showToast(`${createdMachines.length} maquininhas adicionadas ao estoque!`);
  };

  // Drive thumbnail helper
  const driveToDirectUrl = (url?: string) => {
    if (!url) return '';
    const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/id=([a-zA-Z0-9_-]+)/);
    if (match) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w500`;
    }
    return url;
  };

  // Sincronização via Google Sheets foi desativada: os dados de Angels agora
  // devem vir do banco de dados (Fase 2 do backend), não de uma planilha
  // pública. Mantido como não-operação para não quebrar o botão existente.
  const handleSyncAngelRegistrations = async () => {
    alert('A sincronização por planilha foi desativada por segurança. Em breve isso virá do banco de dados.');
  };
  const handleOpenAddAngel = () => {
    setEditingAngel(null);
    setAgName('');
    setAgFranquia('CE - Limoeiro do Norte');
    setAgWhatsapp('');
    setAgJaqueta('G');
    setAgCalca('42');
    setAgBotas('41');
    setAgCapacete('60');
    setAgFotoUrl('');
    setIsAngelModalOpen(true);
  };

  const handleOpenEditAngel = (angel: AngelRegistration) => {
    setEditingAngel(angel);
    setAgName(angel.nome);
    setAgFranquia(angel.franquia);
    setAgWhatsapp(angel.whatsapp || '');
    setAgJaqueta(angel.jaqueta || '');
    setAgCalca(angel.calca || '');
    setAgBotas(angel.botas || '');
    setAgCapacete(angel.capacete || '');
    setAgFotoUrl(angel.fotoUrl || '');
    setIsAngelModalOpen(true);
  };

  const handleSaveAngel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agName.trim() || !agFranquia.trim()) return;

    let franKey = agFranquia.toUpperCase();
    if (franKey.includes('CAMARA') || franKey.includes('CÂMARA')) franKey = 'JOÃO CAMARA';
    else if (franKey.includes('LIMOEIRO')) franKey = 'LIMOEIRO DO NORTE';
    else if (franKey.includes('TRAIRI')) franKey = 'TRAIRI';
    else if (franKey.includes('APODI')) franKey = 'APODI';
    else if (franKey.includes('PARACATU')) franKey = 'PARACATU';
    else if (franKey.includes('MACAU')) franKey = 'MACAU';
    else if (franKey.includes('PATOS')) franKey = 'PATOS';
    else if (franKey.includes('PARELHAS')) franKey = 'PARELHAS';

    if (editingAngel) {
      setAngelRegistrations(prev => prev.map(a => a.id === editingAngel.id ? {
        ...a,
        nome: agName.trim(),
        franquia: agFranquia.trim(),
        franquiaKey: franKey,
        whatsapp: agWhatsapp.trim(),
        jaqueta: agJaqueta.trim(),
        calca: agCalca.trim(),
        botas: agBotas.trim(),
        capacete: agCapacete.trim(),
        fotoUrl: agFotoUrl.trim(),
      } : a));
      showToast(`Angel "${agName}" atualizado com sucesso!`);
    } else {
      const newAngel: AngelRegistration = {
        id: `ANGEL-REG-${Date.now()}`,
        nome: agName.trim(),
        franquia: agFranquia.trim(),
        franquiaKey: franKey,
        whatsapp: agWhatsapp.trim(),
        jaqueta: agJaqueta.trim(),
        calca: agCalca.trim(),
        botas: agBotas.trim(),
        capacete: agCapacete.trim(),
        fotoUrl: agFotoUrl.trim(),
      };
      setAngelRegistrations(prev => [newAngel, ...prev]);
      showToast(`Angel "${agName}" cadastrado com sucesso!`);
    }

    setIsAngelModalOpen(false);
  };

  const handleDeleteAngel = (id: string, name: string) => {
    if (confirm(`Deseja realmente remover o cadastro de "${name}"?`)) {
      setAngelRegistrations(prev => prev.filter(a => a.id !== id));
      showToast(`Angel "${name}" removido.`);
    }
  };

  // Filtered lists
  const matchesTeamCategory = (agent: UserAgent) => {
    if (teamCategoryFilter === 'All') return true;
    const title = (agent.jobTitle ?? '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (teamCategoryFilter === 'Comercial') return title.includes('comercial') || (agent.role === 'AGENTE_CAMPO' && !title.includes('angel'));
    if (teamCategoryFilter === 'Green Angel') return title.includes('angel');
    if (teamCategoryFilter === 'Sócios') return agent.role === 'LIDER_FRANQUIA' || title.includes('socio');
    if (teamCategoryFilter === 'Coordenadores') return title.includes('coordenador') || title.includes('coordenadora') || title.includes('coordenacao');
    return title.includes('analista');
  };

  const filteredFranchises = franchises.filter((f) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesQuery = !query || f.name.toLowerCase().includes(query) || f.cityRegion.toLowerCase().includes(query) || f.code.toLowerCase().includes(query);
    const regionTokens = `${f.cityRegion} ${f.address ?? ''}`.toUpperCase().split(/[^A-Z]+/);
    const matchesRegion = franchiseRegionFilter === 'All' || regionTokens.includes(franchiseRegionFilter);
    return matchesQuery && matchesRegion;
  });

  const getAgentsForFranchise = (franchise: Franchise) => {
    const normalizedFranchiseName = normalizeName(franchise.name);
    return agents.filter((agent) => agent.franchiseId
      ? agent.franchiseId === franchise.id
      : normalizeName(agent.franchiseName) === normalizedFranchiseName);
  };

  const filteredAgents = agents.filter((a) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesQuery = !query ||
      a.name.toLowerCase().includes(query) ||
      a.email.toLowerCase().includes(query) ||
      a.franchiseName.toLowerCase().includes(query);
    return matchesQuery && matchesTeamCategory(a);
  });

  const getAgentDailyOS = (agent: UserAgent) => {
    const normalizedName = agent.name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    return dailyOSByAgent[`id:${agent.id}`] ?? dailyOSByAgent[`name:${normalizedName}`] ?? 0;
  };

  const getAgentRoleLabel = (agent: UserAgent) => agent.jobTitle || (agent.role === 'AGENTE_CAMPO' ? 'Agente de Campo' : agent.role === 'LIDER_FRANQUIA' ? 'Líder / Sócio' : agent.role === 'ADMIN' ? 'Administrador' : 'Técnico');
  const agentStatusLabels: Record<UserAgent['status'], string> = {
    EM_JORNADA: 'Em jornada',
    PAUSADO: 'Pausado',
    EM_PAUSA: 'Em pausa',
    FORA_DE_SERVICO: 'Fora de serviço',
    FORA_JORNADA: 'Fora da jornada',
  };
  const getAgentStatusLabel = (agent: UserAgent) => agentStatusLabels[agent.status];

  // Dynamic options for Stock filters
  const uniqueContractors = React.useMemo(() => {
    const set = new Set<string>();
    machines.forEach((m) => {
      if (m.contratante) set.add(m.contratante);
    });
    return Array.from(set).sort();
  }, [machines]);

  const uniqueProviders = React.useMemo(() => {
    const set = new Set<string>();
    machines.forEach((m) => {
      if (m.prestadorServico) set.add(m.prestadorServico);
      else if (m.notes && m.notes.startsWith('Prestador: ')) {
        set.add(m.notes.replace('Prestador: ', ''));
      }
    });
    return Array.from(set).sort();
  }, [machines]);

  const filteredStock = machines.filter((m) => {
    const query = searchQuery.toLowerCase();
    const matchesQuery =
      !query ||
      m.serialNumber.toLowerCase().includes(query) ||
      m.model.toLowerCase().includes(query) ||
      m.currentCustodyName.toLowerCase().includes(query) ||
      m.lote.toLowerCase().includes(query) ||
      (m.prestadorServico && m.prestadorServico.toLowerCase().includes(query)) ||
      (m.contratante && m.contratante.toLowerCase().includes(query));

    const matchesStatus =
      stockStatusFilter === 'TODOS' ||
      m.status === stockStatusFilter ||
      m.rawStatus === stockStatusFilter;

    const matchesContractor =
      stockContractorFilter === 'TODOS' ||
      m.contratante === stockContractorFilter;

    const matchesProvider =
      stockProviderFilter === 'TODOS' ||
      m.prestadorServico === stockProviderFilter ||
      (m.notes && m.notes.includes(stockProviderFilter));

    return matchesQuery && matchesStatus && matchesContractor && matchesProvider;
  });

  const filteredVehicles = vehicles.filter((vehicle) => {
    const query = searchQuery.trim().toLocaleLowerCase('pt-BR');
    return !query || [vehicle.plate, vehicle.model, vehicle.assignedAgentName, vehicle.status].some((value) => value.toLocaleLowerCase('pt-BR').includes(query));
  });

  const handleAddReminder = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = reminderTitle.trim();
    if (!title || !reminderDueAt) return;
    setReminders((current) => [{ id: crypto.randomUUID(), title, dueAt: reminderDueAt, done: false }, ...current]);
    setReminderTitle('');
    setReminderDueAt('');
  };

  return (
    <div data-st="admin-dashboard" className="space-y-6 xl:space-y-5">
      <Toast toast={toast} onDismiss={dismissToast} />

      {createPortal(<aside data-st="admin-dock" aria-label="Atalhos da administração" className="fixed left-6 top-[34vh] z-30 hidden w-[60px] flex-col items-center gap-2 rounded-full border border-white/80 bg-white/60 py-3 shadow-[0_18px_48px_rgba(30,40,30,.12)] backdrop-blur-2xl xl:flex">
        <div className="flex flex-col items-center gap-1">
          <Tooltip content="Buscar"><button type="button" aria-label="Ir para busca" onClick={() => { setSelectedFranchise(null); setSelectedAgent(null); setActiveTab('FRANQUIAS'); window.setTimeout(() => document.getElementById('hm-admin-search')?.focus(), 0); }} className="hm-dock-button"><Search className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Criar"><button type="button" aria-label="Abrir menu de criação" aria-expanded={createMenuOpen} onClick={() => setCreateMenuOpen((open) => !open)} className="hm-dock-button"><Plus className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Franquias"><button type="button" aria-label="Mostrar franquias" onClick={() => { setSelectedFranchise(null); setSelectedAgent(null); setActiveTab('FRANQUIAS'); }} data-active={activeTab === 'FRANQUIAS' && !selectedFranchise} className="hm-dock-button"><Building2 className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Agentes"><button type="button" aria-label="Mostrar agentes" onClick={() => { setSelectedFranchise(null); setSelectedAgent(null); setActiveTab('AGENTES'); }} data-active={activeTab === 'AGENTES'} className="hm-dock-button"><Users className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Estoque"><button type="button" aria-label="Abrir módulo de estoque" onClick={() => { setSelectedFranchise(null); setSelectedAgent(null); onOpenInventoryModule(); }} className="hm-dock-button"><Package className="h-5 w-5" /></button></Tooltip>
          <Tooltip content="Veículos"><a href="https://fleet-scl.vercel.app/veiculos" aria-label="Abrir veículos no Fleet SCL" className="hm-dock-button"><Truck className="h-5 w-5" /></a></Tooltip>
        </div>
        <div className="mt-1 flex flex-col items-center gap-1 border-t border-slate-400/25 pt-2">
          <div className="my-1 h-px w-8 bg-slate-400/25" />
          <Tooltip content="Sincronizar dados"><button type="button" aria-label="Abrir sincronização" onClick={() => setIsSyncSheetsOpen(true)} className="hm-dock-button"><Settings2 className="h-5 w-5" /></button></Tooltip>
        </div>
      </aside>, document.body)}

      {createPortal(<AnimatePresence>
        {createMenuOpen && <>
          <motion.button type="button" aria-label="Fechar menu de criação" className="fixed inset-0 z-[39] cursor-default" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCreateMenuOpen(false)} />
          <motion.div role="menu" aria-label="Criar novo" initial={{ opacity: 0, scale: 0.96, x: -8 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.98, x: -6 }} transition={{ duration: 0.18 }} className="fixed left-[5.5rem] top-[calc(34vh+3.25rem)] z-40 w-64 rounded-[22px] border border-white/85 bg-[#F8FAF7]/95 p-2 shadow-[0_18px_48px_rgba(30,40,30,.18)] backdrop-blur-2xl">
            {[
              { label: 'Nova Franquia', Icon: Building2, onClick: () => setIsAddFranchiseOpen(true) },
              { label: 'Novo Agente', Icon: UserPlus, onClick: () => setIsAddAgentOpen(true) },
              { label: 'Adicionar Estoque', Icon: Package, onClick: () => setIsAddStockOpen(true) },
            ].map(({ label, Icon, onClick }) => <button key={label} type="button" role="menuitem" onClick={() => { setCreateMenuOpen(false); onClick(); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><Icon className="h-[18px] w-[18px] text-slate-600" />{label}</button>)}
          </motion.div>
        </>}
      </AnimatePresence>, document.body)}

      {createPortal(<AnimatePresence>
        {activeUtility && (
          <motion.div className="fixed inset-0 z-[70] flex justify-end bg-slate-950/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onActiveUtilityChange(null)}>
            <motion.aside role="dialog" aria-modal="true" aria-labelledby="hm-utility-title" initial={{ x: 32, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="flex h-full w-full max-w-[440px] flex-col overflow-hidden border-l border-slate-200 bg-[#F8FAF7] shadow-2xl">
              <header className="mb-0 flex flex-shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white/65 p-5 sm:p-7">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Central de operações</p>
                  <h2 id="hm-utility-title" className="mt-1 text-3xl tracking-tight text-slate-900">{activeUtility === 'notifications' ? 'Notificações' : 'Lembretes'}</h2>
                  <p className="mt-1 text-sm text-slate-600">{activeUtility === 'notifications' ? 'Alertas gerados pelos dados atuais do sistema.' : 'Organize os próximos acompanhamentos da equipe.'}</p>
                </div>
                <button type="button" onClick={() => onActiveUtilityChange(null)} aria-label="Fechar painel" className="hm-dock-button shrink-0 border border-slate-300/70 bg-white/70"><X className="h-5 w-5" /></button>
              </header>

              {activeUtility === 'notifications' ? (
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5 sm:p-7">
                  {notifications.length === 0 ? (
                    <div className="flex min-h-[180px] flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                      <CircleCheck className="mx-auto h-8 w-8 text-emerald-700" />
                      <p className="mt-3 font-semibold text-slate-900">Tudo em dia</p>
                      <p className="mt-1 text-sm text-slate-600">Nenhum alerta precisa da sua atenção agora.</p>
                    </div>
                  ) : notifications.map((notification) => (
                    <button key={notification.id} type="button" onClick={() => { setActiveTab(notification.tab); onActiveUtilityChange(null); }} className="group w-full rounded-2xl border border-white/90 bg-white/70 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                      <div className="flex items-start gap-3">
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">{notification.kind}</span>
                          <span className="mt-1 block font-semibold text-slate-900">{notification.title}</span>
                          <span className="mt-1 block text-sm text-slate-600">{notification.detail}</span>
                        </span>
                        <span className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-800">→</span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                  <form onSubmit={handleAddReminder} className="mb-5 space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                    <label className="block text-xs font-semibold text-slate-700" htmlFor="hm-reminder-title">Novo lembrete</label>
                    <input id="hm-reminder-title" value={reminderTitle} onChange={(event) => setReminderTitle(event.target.value)} required maxLength={120} placeholder="Ex.: Revisar estoque da franquia" className="h-11 w-full rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" />
                    <div className="flex gap-2">
                      <input type="datetime-local" aria-label="Data e hora do lembrete" value={reminderDueAt} onChange={(event) => setReminderDueAt(event.target.value)} required className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300/70 bg-white/80 px-3 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" />
                      <button type="submit" className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-emerald-900"><Plus className="h-4 w-4" />Adicionar</button>
                    </div>
                  </form>
                  <div className="min-h-0 space-y-2 overflow-y-auto">
                    {reminders.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300/80 p-5 text-center text-sm text-slate-600">Seus lembretes aparecerão aqui.</p> : reminders.map((reminder) => (
                      <div key={reminder.id} className="flex items-start gap-3 rounded-2xl border border-white/90 bg-white/70 p-4 shadow-sm">
                        <button type="button" aria-label={reminder.done ? 'Reabrir lembrete' : 'Concluir lembrete'} onClick={() => setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, done: !item.done } : item))} className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${reminder.done ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 text-transparent hover:border-emerald-700'}`}><Check className="h-3.5 w-3.5" /></button>
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-semibold ${reminder.done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{reminder.title}</p>
                          <p className="mt-1 text-xs text-slate-600">{new Date(reminder.dueAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
                        </div>
                        <button type="button" aria-label="Excluir lembrete" onClick={() => setReminders((current) => current.filter((item) => item.id !== reminder.id))} className="rounded-full p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                  </div>
                </>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}

      {selectedFranchise ? (
        <motion.section key={selectedFranchise.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32 }} className="space-y-6 pt-8 xl:pt-12">
          {(() => {
            const branchAgents = getAgentsForFranchise(selectedFranchise);
            const branchAgentIds = new Set(branchAgents.map((agent) => agent.id));
            const branchVehicles = vehicles.filter((vehicle) => branchAgentIds.has(vehicle.assignedAgentId));
            const branchMachines = machines.filter((machine) => branchAgentIds.has(machine.currentCustodyId));
            const branchInUse = branchMachines.filter((machine) => machine.status !== 'ESTOQUE').length;
            return <>
              <button type="button" onClick={() => setSelectedFranchise(null)} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/75 px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:text-emerald-900">
                <span aria-hidden="true">←</span> Voltar para franquias
              </button>

              <div className="space-y-6">
                <div className="relative overflow-hidden rounded-[28px] bg-[#003317] px-6 py-8 text-white shadow-[0_18px_48px_rgba(0,51,23,.16)] sm:px-9 sm:py-10">
                  <div className="absolute -right-14 -top-24 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl" />
                  <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-5">
                      <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-[24px] border border-white/20 bg-white/10 text-2xl font-bold text-lime-200 shadow-lg sm:h-24 sm:w-24">
                        {selectedFranchise.photoUrl ? <img src={selectedFranchise.photoUrl} alt={`Foto da franquia ${selectedFranchise.name}`} className="h-full w-full object-cover" /> : selectedFranchise.code.split('-')[0].slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-300">Visão da franquia · {selectedFranchise.code || 'Unidade'}</p>
                        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{selectedFranchise.name}</h1>
                        <p className="mt-2 flex items-center gap-2 text-sm text-emerald-100"><MapPin className="h-4 w-4" />{selectedFranchise.cityRegion || 'Região não informada'}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${selectedFranchise.status === 'ATIVA' ? 'bg-lime-300 text-emerald-950' : 'bg-white/15 text-white'}`}>{selectedFranchise.status}</span>
                      <button type="button" onClick={() => handleOpenEditFranchise(selectedFranchise)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20"><Pencil className="h-4 w-4" />Editar franquia</button>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {[
                      { label: 'Agentes', value: branchAgents.length, note: 'na equipe', Icon: Users },
                      { label: 'Estoque da franquia', value: selectedFranchise.machinesStockCount, note: 'máquinas disponíveis', Icon: PackageCheck },
                      { label: 'Máquinas em operação', value: branchInUse, note: 'sob custódia da equipe', Icon: Package },
                      { label: 'Veículos', value: branchVehicles.length, note: 'associados à equipe', Icon: Truck },
                    ].map(({ label, value, note, Icon }, index) => {
                      const destination: 'AGENTES' | 'VEICULOS' | 'ESTOQUE' = label === 'Agentes' ? 'AGENTES' : label === 'Veículos' ? 'VEICULOS' : 'ESTOQUE';
                      return <motion.button key={label} type="button" aria-label={`Abrir ${label.toLocaleLowerCase('pt-BR')} no sistema`} onClick={() => { setSearchQuery(label === 'Agentes' ? selectedFranchise.name : ''); setSelectedFranchise(null); setActiveTab(destination); window.scrollTo({ top: 0, behavior: 'smooth' }); }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} className="group relative rounded-2xl border border-slate-200/70 bg-white/75 p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:p-5">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Icon className="h-5 w-5" /></span>
                        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                        <p className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900">{value}</p>
                        <p className="mt-1 text-xs text-slate-500">{note}</p>
                      </motion.button>;
                    })}
                  </div>

                  <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
                    <section className="rounded-3xl border border-slate-200/70 bg-white/70 p-5 sm:p-6">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Equipe</p><h2 className="mt-1 text-xl font-bold text-slate-900">Agentes da franquia</h2></div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{branchAgents.length}</span>
                      </div>
                      {branchAgents.length ? <div className="divide-y divide-slate-100">
                        {branchAgents.map((agent) => <button key={agent.id} type="button" onClick={() => { setSelectedFranchise(null); setActiveTab('AGENTES'); setSelectedAgent(agent); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-emerald-50/60 first:pt-0 last:pb-0">
                          <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 text-sm font-bold text-emerald-900">{agent.avatarUrl ? <img src={agent.avatarUrl} alt="" className="h-full w-full object-cover" /> : agent.name.split(/\s+/).slice(0, 2).map((name) => name[0]).join('')}</div>
                          <div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-900">{agent.name}</p><p className="truncate text-sm text-slate-500">{agent.jobTitle || agent.role.replaceAll('_', ' ')}</p></div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">{agent.status === 'EM_JORNADA' ? 'Em jornada' : agent.status.replaceAll('_', ' ').toLowerCase()}</span>
                        </button>)}
                      </div> : <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Nenhum agente associado a esta franquia.</p>}
                    </section>

                    <div className="space-y-5">
                      <section className="rounded-3xl border border-slate-200/70 bg-white/70 p-5 sm:p-6">
                        <div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Frota</p><h2 className="mt-1 text-xl font-bold text-slate-900">Veículos</h2></div><Truck className="h-5 w-5 text-emerald-800" /></div>
                        {branchVehicles.length ? <div className="space-y-2">{branchVehicles.map((vehicle) => <div key={vehicle.plate} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3"><div className="min-w-0"><p className="font-bold tracking-wide text-slate-900">{vehicle.plate}</p><p className="truncate text-xs text-slate-500">{vehicle.model} · {vehicle.assignedAgentName}</p></div><span className="shrink-0 text-xs text-slate-600">{vehicle.currentKm.toLocaleString('pt-BR')} km</span></div>)}</div> : <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Nenhum veículo associado à equipe desta franquia.</p>}
                      </section>
                      <section className="rounded-3xl border border-slate-200/70 bg-white/70 p-5 sm:p-6">
                        <div className="mb-3 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Dados cadastrais</p><h2 className="mt-1 text-xl font-bold text-slate-900">Contato e endereço</h2></div><Building2 className="h-5 w-5 text-emerald-800" /></div>
                        <dl className="divide-y divide-slate-100 text-sm">
                          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Líder</dt><dd className="text-right font-medium text-slate-800">{selectedFranchise.responsibleLeader || 'Não informado'}</dd></div>
                          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Telefone</dt><dd className="text-right font-medium text-slate-800">{selectedFranchise.phone || 'Não informado'}</dd></div>
                          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">CNPJ</dt><dd className="text-right font-medium text-slate-800">{selectedFranchise.cnpj || 'Não informado'}</dd></div>
                          <div className="flex justify-between gap-4 py-3 last:pb-0"><dt className="text-slate-500">Endereço</dt><dd className="max-w-[70%] text-right font-medium text-slate-800">{selectedFranchise.address || selectedFranchise.cityRegion || 'Não informado'}</dd></div>
                        </dl>
                      </section>
                    </div>
                  </div>
                </div>
              </div>
            </>;
          })()}
        </motion.section>
      ) : selectedAgent ? (
        <motion.section key={`agent-profile-${selectedAgent.id}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32 }} className="space-y-6 pt-8 xl:pt-12">
          {(() => {
            const agent = agents.find((item) => item.id === selectedAgent.id) ?? selectedAgent;
            const assignedMachines = machines.filter((machine) => machine.currentCustodyId === agent.id);
            const assignedVehicles = vehicles.filter((vehicle) => vehicle.assignedAgentId === agent.id);
            const dailyOS = getAgentDailyOS(agent);
            const goal = Math.max(Number(agent.dailyGoal?.target) || 0, 0);
            const progress = goal > 0 ? Math.min((dailyOS / goal) * 100, 100) : 0;
            const relatedFranchise = franchises.find((franchise) => franchise.id === agent.franchiseId) ?? franchises.find((franchise) => normalizeName(franchise.name) === normalizeName(agent.franchiseName));
            const equipment = agentEquipment.find((row) => row.agentId === agent.id);
            const requestsForAgent = uniformRequests.filter((request) => request.agentId === agent.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const withdrawalsForAgent = uniformWithdrawals.filter((withdrawal) => withdrawal.agentId === agent.id);
            const requestFranchiseId = relatedFranchise?.id || agent.franchiseId || '';
            const equipmentResolvedItem = equipmentItem === 'Outro item' ? equipmentCustomItem.trim() : equipmentItem;
            const itemSizeAvailable = uniformInventory.find((entry) => entry.franchiseId === requestFranchiseId && entry.category === 'PATRIMONIO' && entry.item === equipmentResolvedItem && entry.size === equipmentSize.trim())?.quantityAvailable;
            const recentActivity = [
              ...requestsForAgent.map((request) => ({
                id: `request-${request.id}`,
                kind: 'Solicitação',
                title: `${request.item} solicitado`,
                detail: `${request.quantity} un.${request.size ? ` · Tam. ${request.size}` : ''}${request.note ? ` · ${request.note}` : ''}`,
                date: request.createdAt,
                status: request.status === 'ENTREGUE' ? 'Entregue' : request.status === 'CANCELADO' ? 'Cancelado' : 'Pendente',
              })),
              ...withdrawalsForAgent.map((withdrawal) => ({
                id: `withdrawal-${withdrawal.id}`,
                kind: 'Retirada',
                title: `${withdrawal.item} retirado`,
                detail: `${withdrawal.quantity} un.${withdrawal.size ? ` · Tam. ${withdrawal.size}` : ''}`,
                date: withdrawal.createdAt,
                status: 'Entregue',
              })),
            ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
            const withdrawnItemsCount = withdrawalsForAgent.reduce((sum, withdrawal) => sum + withdrawal.quantity, 0);
            return <>
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.72fr)]">
                <div className="space-y-5">
                  <div data-st="hero" className="flex min-h-40 items-center gap-4 rounded-[28px] bg-emerald-950 px-6 py-8 shadow-[0_18px_44px_rgba(0,40,20,.18)] sm:min-h-44 sm:py-9">
                    <button type="button" aria-label="Voltar para agentes" onClick={() => { setSelectedAgent(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white shadow-sm backdrop-blur-xl transition hover:bg-white/15"><ArrowLeft className="h-5 w-5" /></button>
                    <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[0.14em] text-lime-300">Equipe · {agent.franchiseName || relatedFranchise?.name || 'Hermes'}</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Informações do agente</h1><p className="mt-1 text-sm text-emerald-100/80">Dados pessoais, rotina e itens sob responsabilidade.</p></div>
                  </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { label: 'OS hoje', value: dailyOS, note: dailyOSReportDay ? new Date(`${dailyOSReportDay}T12:00:00`).toLocaleDateString('pt-BR') : 'X1 SCL', Icon: Target },
                        { label: 'Máquinas', value: assignedMachines.length, note: 'em posse', Icon: Package },
                        { label: 'Veículos', value: assignedVehicles.length, note: 'associados', Icon: Truck },
                        { label: 'Itens retirados', value: withdrawnItemsCount, note: 'unidades', Icon: Shirt },
                      ].map(({ label, value, note, Icon }, index) => <motion.div key={label} data-st="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }} className="min-w-0 rounded-2xl border border-white/70 bg-white/55 p-3 shadow-sm backdrop-blur-xl sm:p-4">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-900"><Icon className="h-4 w-4" /></span>
                        <p className="mt-3 truncate text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
                        <div className="mt-1 flex items-baseline gap-1.5"><p className="text-2xl font-extrabold tabular-nums text-slate-900">{value}</p><span className="truncate text-[10px] text-slate-500">{note}</span></div>
                        {label === 'OS hoje' && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><motion.div className="h-full rounded-full bg-lime-500" initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.7 }} /></div>}
                      </motion.div>)}
                </div>
                </div>
                  <aside data-st="card" className="rounded-[28px] border border-white/70 bg-white/55 p-5 text-center shadow-sm backdrop-blur-xl sm:p-6">
                    <div className="mb-5 flex items-center justify-between"><span className="grid h-11 w-11 place-items-center overflow-hidden rounded-full border border-white/80 bg-emerald-50 text-xs font-bold text-emerald-950 shadow-sm">{relatedFranchise?.photoUrl ? <img src={relatedFranchise.photoUrl} alt={`Foto da franquia ${relatedFranchise.name}`} className="h-full w-full object-cover" /> : <Building2 className="h-5 w-5 text-emerald-800" />}</span><span className="rounded-full border border-emerald-900/10 bg-white/65 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">{getAgentStatusLabel(agent)}</span></div>
                    <div className="relative mx-auto grid h-40 w-40 place-items-center rounded-full p-[6px] shadow-[0_12px_32px_rgba(0,40,20,.12)]" style={{ background: `conic-gradient(#b9f445 ${progress}%, rgba(17,50,32,.12) ${progress}% 100%)` }}>
                      <div className="relative grid h-full w-full place-items-center overflow-hidden rounded-full border-[5px] border-white/80 bg-emerald-50 text-3xl font-bold text-emerald-950"><span>{agent.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>{agent.avatarUrl && <img src={agent.avatarUrl} alt={`Foto de ${agent.name}`} onError={(event) => { (event.currentTarget as HTMLImageElement).style.display = 'none'; }} className="absolute inset-0 h-full w-full object-cover" />}</div>
                      <span className="absolute bottom-1 right-0 rounded-full bg-emerald-950 px-2.5 py-1 text-xs font-bold text-white">{goal ? `${Math.round(progress)}%` : `${dailyOS} OS`}</span>
                    </div>
                    <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">{agent.name}</h2><p className="mx-auto mt-1 max-w-xs text-sm text-slate-600">{getAgentRoleLabel(agent)}</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2"><span className="rounded-full border border-white/80 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-700">{relatedFranchise?.name || agent.franchiseName || 'Sem operação'}</span><span className="rounded-full border border-white/80 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-700">{assignedVehicles.length} {assignedVehicles.length === 1 ? 'veículo' : 'veículos'}</span></div>
                    <div className="mt-5 flex justify-center gap-2"><a href={`mailto:${agent.email}`} aria-label={`Enviar e-mail para ${agent.name}`} className="grid h-11 w-11 place-items-center rounded-full border border-slate-300/80 bg-white/65 text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50"><Mail className="h-4 w-4" /></a>{agent.phone && <a href={`tel:${agent.phone.replace(/[^\d+]/g, '')}`} aria-label={`Ligar para ${agent.name}`} className="grid h-11 w-11 place-items-center rounded-full border border-slate-300/80 bg-white/65 text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50"><PhoneCall className="h-4 w-4" /></a>}<button type="button" onClick={() => document.getElementById('agent-uniform-request')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} aria-label="Solicitar fardamento ou EPI" className="grid h-11 w-11 place-items-center rounded-full border border-slate-300/80 bg-white/65 text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50"><Plus className="h-4 w-4" /></button></div>
                  </aside>
              </div>

              <div className="block">
                  <section data-st="card" className="min-w-0 rounded-[28px] border border-white/70 bg-white/55 p-5 shadow-sm backdrop-blur-xl sm:p-6">
                    <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">Atividade</p><h2 className="mt-1 text-xl font-bold text-slate-900">Solicitações e retiradas</h2></div><span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-600">{requestsForAgent.length + withdrawalsForAgent.length} registros</span></div>
                    {recentActivity.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{recentActivity.map((activity, index) => <motion.article key={activity.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} className={`flex min-h-40 flex-col justify-between rounded-2xl border p-4 ${activity.kind === 'Retirada' ? 'border-emerald-900/10 bg-emerald-950 text-white' : 'border-white/80 bg-white/75 text-slate-900'}`}>
                      <div className="flex items-start justify-between gap-2"><div><p className={`text-xs font-semibold ${activity.kind === 'Retirada' ? 'text-emerald-200' : 'text-slate-500'}`}>{new Date(activity.date).toLocaleDateString('pt-BR')} · {activity.kind}</p><h3 className="mt-2 font-bold leading-snug">{activity.title}</h3></div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${activity.status === 'Pendente' ? 'bg-amber-100 text-amber-900' : activity.status === 'Cancelado' ? 'bg-slate-200 text-slate-700' : activity.kind === 'Retirada' ? 'bg-emerald-400/20 text-emerald-100' : 'bg-emerald-100 text-emerald-900'}`}>{activity.status}</span></div>
                      <p className={`mt-4 line-clamp-2 text-sm ${activity.kind === 'Retirada' ? 'text-emerald-100/80' : 'text-slate-600'}`}>{activity.detail}</p>
                    </motion.article>)}</div> : <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-slate-300/80 bg-white/30 p-6 text-center"><div><span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-emerald-50 text-emerald-900"><CircleCheck className="h-5 w-5" /></span><p className="mt-3 font-semibold text-slate-800">Nenhuma movimentação registrada</p><p className="mt-1 text-sm text-slate-500">Solicitações e entregas aparecerão aqui.</p></div></div>}
                  </section>
              </div>

              <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
                  <section data-st="card" className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Cadastro</p><h2 className="mt-1 text-xl font-bold text-slate-900">Informações pessoais</h2></div><User className="h-5 w-5 text-emerald-800" /></div>
                    <dl className="divide-y divide-slate-100 text-sm">
                      <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:gap-4"><dt className="text-slate-500">Nome completo</dt><dd className="font-medium text-slate-800 sm:text-right">{agent.name || 'Não informado'}</dd></div>
                      <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:gap-4"><dt className="text-slate-500">E-mail</dt><dd className="break-all font-medium text-slate-800 sm:text-right">{agent.email || 'Não informado'}</dd></div>
                      <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:gap-4"><dt className="text-slate-500">Telefone</dt><dd className="font-medium text-slate-800 sm:text-right">{agent.phone || 'Não informado'}</dd></div>
                      <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:gap-4"><dt className="text-slate-500">Endereço</dt><dd className="max-w-[72%] font-medium text-slate-800 sm:text-right">{agent.address || 'Não informado no cadastro'}</dd></div>
                      <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:gap-4"><dt className="text-slate-500">Função</dt><dd className="font-medium text-slate-800 sm:text-right">{getAgentRoleLabel(agent)}</dd></div>
                      <div className="flex flex-col justify-between gap-1 py-3 last:pb-0 sm:flex-row sm:gap-4"><dt className="text-slate-500">Franquia</dt><dd className="font-medium text-slate-800 sm:text-right">{relatedFranchise?.name || agent.franchiseName || 'Não vinculada'}</dd></div>
                    </dl>
                  </section>

                  <section data-st="card" className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Rotina</p><h2 className="mt-1 text-xl font-bold text-slate-900">Informações operacionais</h2></div><CheckCircle2 className="h-5 w-5 text-emerald-800" /></div>
                    <dl className="divide-y divide-slate-100 text-sm">
                      <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Situação</dt><dd className="text-right font-medium text-slate-800">{getAgentStatusLabel(agent)}</dd></div>
                      <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Início da jornada</dt><dd className="text-right font-medium text-slate-800">{agent.shiftStart ? new Date(agent.shiftStart).toLocaleString('pt-BR') : 'Não iniciado'}</dd></div>
                      <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">OS hoje / meta</dt><dd className="text-right font-bold text-slate-900">{dailyOS} / {goal}</dd></div>
                      <div className="flex justify-between gap-4 py-3 last:pb-0"><dt className="text-slate-500">Chamado atual</dt><dd className="text-right font-medium text-slate-800">{agent.currentTicketId || 'Nenhum chamado associado'}</dd></div>
                    </dl>
                  </section>

                  <section data-st="card" className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Custódia</p><h2 className="mt-1 text-xl font-bold text-slate-900">Máquinas em posse</h2></div><Package className="h-5 w-5 text-emerald-800" /></div>
                    {assignedMachines.length ? <div className="space-y-2">{assignedMachines.map((machine) => <div key={machine.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3"><div className="min-w-0"><p className="font-bold text-slate-900">{machine.serialNumber}</p><p className="truncate text-xs text-slate-500">{machine.model} · {machine.location.address || 'Localização não informada'}</p></div><div className="flex shrink-0 items-center gap-2"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">{machine.status.replaceAll('_', ' ')}</span><span className="text-xs text-slate-500">{machine.batteryLevel}% · {machine.connectivity}</span></div></div>)}</div> : <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Nenhuma máquina sob custódia.</p>}
                  </section>

                  <section data-st="card" className="rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Frota</p><h2 className="mt-1 text-xl font-bold text-slate-900">Veículos associados</h2></div><Truck className="h-5 w-5 text-emerald-800" /></div>
                    {assignedVehicles.length ? <div className="space-y-2">{assignedVehicles.map((vehicle) => <div key={vehicle.plate} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3"><div className="min-w-0"><p className="font-bold tracking-wide text-slate-900">{vehicle.plate}</p><p className="truncate text-xs text-slate-500">{vehicle.model} · {vehicle.status.replaceAll('_', ' ')}</p></div><span className="text-right text-xs font-medium text-slate-600">{vehicle.currentKm.toLocaleString('pt-BR')} km · {vehicle.averageKmL.toLocaleString('pt-BR')} km/l</span></div>)}</div> : <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Nenhum veículo associado.</p>}
                  </section>

                  <section data-st="card" className="space-y-5 rounded-3xl border border-slate-200/70 bg-white/75 p-5 shadow-sm xl:col-span-2 sm:p-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Patrimônio</p><h2 className="mt-1 text-xl font-bold text-slate-900">Fardamentos e itens de trabalho</h2><p className="mt-1 text-sm text-slate-600">Consulte os tamanhos cadastrados e registre pedidos de reposição para esta operação.</p></div>
                      <label className="flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-700">
                        <span>Status da farda</span>
                        <select value={uniformStatusByAgent[agent.id] || agent.uniformStatus || 'EM_USO'} onChange={async (event) => {
                          const nextStatus = event.target.value as NonNullable<UserAgent['uniformStatus']>;
                          try { await updateAgentUniformStatus(agent.id, nextStatus); setUniformStatusByAgent((current) => ({ ...current, [agent.id]: nextStatus })); }
                          catch (error) { setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível salvar o status da farda.'); }
                        }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15">
                          <option value="EM_USO">Em uso</option><option value="PRECISA_TROCAR">Precisa trocar</option><option value="SOLICITADA">Reposição solicitada</option><option value="ENTREGUE">Entregue</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-[.95fr_1.05fr]">
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-800">Tamanhos cadastrados</h3>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { label: 'Camisa polo', size: equipment?.polo || requestsForAgent.find((request) => request.item === 'Camisa polo')?.size || null },
                            { label: 'Jaqueta', size: equipment?.jaqueta || requestsForAgent.find((request) => request.item === 'Jaqueta')?.size },
                            { label: 'Calça', size: equipment?.calca || requestsForAgent.find((request) => request.item === 'Calça')?.size || requestsForAgent.find((request) => request.item === 'Calca')?.size },
                            { label: 'Botas', size: equipment?.botas || requestsForAgent.find((request) => request.item === 'Botas')?.size },
                            { label: 'Capacete', size: equipment?.capacete || requestsForAgent.find((request) => request.item === 'Capacete')?.size },
                          ].map(({ label, size }) => <div key={label} className="rounded-2xl bg-slate-50 p-3">
                            <p className="text-xs font-medium text-slate-500">{label}</p>
                            <p className="mt-1 font-bold text-slate-900">{size || 'Não informado'}</p>
                          </div>)}
                        </div>
                        {equipmentLoadError && <p role="status" className="text-xs text-amber-700">Não foi possível carregar os tamanhos cadastrados agora.</p>}
                        {!requestsForAgent.some((request) => request.item === 'Camisa polo' && request.size) && <p className="text-xs text-slate-500">O tamanho da camisa polo ainda não está cadastrado no sistema.</p>}
                      </div>

                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-800">Solicitar um item</h3>
                        <form onSubmit={async (event) => {
                          event.preventDefault();
                          if (!requestFranchiseId) { setUniformLoadError('Vincule este agente a uma operação antes de solicitar itens.'); return; }
                          setUniformBusy(true);
                          try {
                            await createUniformRequest({ franchiseId: requestFranchiseId, agentId: agent.id, category: 'PATRIMONIO', item: equipmentResolvedItem, size: equipmentSize, quantity: Math.max(1, Number(equipmentQuantity) || 1), note: equipmentNote });
                            await refreshUniformData();
                            setUniformStatusByAgent((current) => ({ ...current, [agent.id]: 'SOLICITADA' }));
                            setEquipmentNote('');
                            showToast(`Solicitação de ${equipmentResolvedItem.toLocaleLowerCase('pt-BR')} registrada.`);
                          } catch (error) { setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível registrar a solicitação.'); }
                          finally { setUniformBusy(false); }
                        }} className="space-y-3 rounded-2xl bg-slate-50 p-4">
                          <label className="block text-xs font-semibold text-slate-600">Item
                            <select value={equipmentItem} onChange={(event) => setEquipmentItem(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15">
                              <option>Camisa polo</option><option>Jaqueta</option><option>Calça</option><option>Botas</option><option>Capacete</option><option>Colete refletivo</option><option>Luvas</option><option>Óculos de proteção</option><option>Protetor auricular</option><option>Capa de chuva</option><option>Outro item</option>
                            </select>
                          </label>
                          {equipmentItem === 'Outro item' && <label className="block text-xs font-semibold text-slate-600">Descreva o item
                            <input value={equipmentCustomItem} onChange={(event) => setEquipmentCustomItem(event.target.value)} required maxLength={60} placeholder="Ex.: Mochila de ferramentas" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800" />
                          </label>}
                          <div className="grid gap-3 sm:grid-cols-[.65fr_.45fr_1.35fr]">
                            <label className="block text-xs font-semibold text-slate-600">Tamanho
                              <input value={equipmentSize} onChange={(event) => setEquipmentSize(event.target.value)} maxLength={24} placeholder="Ex.: M, 40, 42" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 placeholder:font-normal focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Qtd.
                              <input type="number" min="1" step="1" value={equipmentQuantity} onChange={(event) => setEquipmentQuantity(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Observação
                              <input value={equipmentNote} onChange={(event) => setEquipmentNote(event.target.value)} maxLength={180} placeholder="Ex.: Estou precisando de uma nova camisa polo." className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 placeholder:font-normal focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15" />
                            </label>
                          </div>
                          <p className="text-xs text-slate-500">Disponível na operação: <strong className="text-emerald-900">{itemSizeAvailable ?? 'sem saldo cadastrado'}</strong>{itemSizeAvailable === 0 ? ' · o pedido ficará aguardando reposição.' : ''}</p>
                          <button disabled={uniformBusy || !requestFranchiseId || !equipmentResolvedItem} type="submit" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />Registrar solicitação</button>
                        </form>
                      </div>
                    </div>

                    <div className="border-t border-slate-200/70 pt-4">
                      <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-800">Solicitações do agente</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{requestsForAgent.length}</span></div>
                      {requestsForAgent.length ? <div className="space-y-2">{requestsForAgent.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                        <div className="min-w-0"><p className="font-semibold text-slate-900">{request.item}{request.size ? ` · Tam. ${request.size}` : ''} · Qtd. {request.quantity}</p><p className="text-xs text-slate-500">{request.note || 'Sem observações'} · {new Date(request.createdAt).toLocaleDateString('pt-BR')}</p></div>
                        <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${request.status === 'ENTREGUE' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{request.status === 'ENTREGUE' ? 'Entregue' : request.status === 'CANCELADO' ? 'Cancelado' : 'Solicitado'}</span>{request.status === 'SOLICITADO' && <button type="button" disabled={uniformBusy} onClick={async () => { setUniformBusy(true); try { await fulfillUniformRequest(request.id); await refreshUniformData(); setUniformStatusByAgent((current) => ({ ...current, [agent.id]: 'ENTREGUE' })); showToast('Entrega registrada e estoque atualizado.'); } catch (error) { setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível concluir a entrega.'); } finally { setUniformBusy(false); } }} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:text-emerald-900 disabled:opacity-50">Registrar retirada</button>}</div>
                      </div>)}</div> : <p className="rounded-2xl border border-dashed border-slate-300/80 p-4 text-center text-sm text-slate-500">Nenhuma solicitação registrada para este agente.</p>}
                      <div className="mt-4"><h3 className="text-sm font-bold text-slate-800">Itens já retirados</h3>{withdrawalsForAgent.length ? <ul className="mt-2 space-y-1 text-sm text-slate-600">{withdrawalsForAgent.map((withdrawal) => <li key={withdrawal.id} className="flex justify-between gap-3"><span>{withdrawal.item}{withdrawal.size ? ` · Tam. ${withdrawal.size}` : ''} <span className="text-xs text-slate-400">· {new Date(withdrawal.createdAt).toLocaleDateString('pt-BR')}</span></span><strong className="text-slate-800">{withdrawal.quantity} un.</strong></li>)}</ul> : <p className="mt-2 text-xs text-slate-500">Nenhuma retirada registrada.</p>}</div>
                      {uniformLoadError && <p role="alert" className="mt-3 text-xs font-medium text-red-700">{uniformLoadError}</p>}
                      <p className="mt-3 text-[11px] text-slate-500">O saldo é baixado e atualizado para todos ao registrar a retirada.</p>
                    </div>
                  </section>
              </div>
            </>;
          })()}
        </motion.section>
      ) : (
        <>
      {/* Cabeçalho editorial e indicadores compactos */}
      <section data-st="overview-row" className="relative flex flex-col gap-6 overflow-hidden rounded-[28px] bg-[#003317] px-6 py-7 text-white shadow-[0_22px_54px_rgba(0,51,23,.16)] sm:px-8 sm:py-8 xl:flex-row xl:items-center xl:justify-between xl:translate-y-12">
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#87FF4B]">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Hermes Administração
          </p>
          <h2 className="text-4xl leading-[1.02] tracking-tight text-white sm:text-5xl">Central de<br />Franquias</h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#C7E8C8]">Acompanhe sua rede, equipe e operação em um só lugar.</p>
        </div>
        <div data-st="metric-grid" className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-4 xl:min-w-[660px] xl:grid-cols-4">
        {[
          { label: 'Franquias', value: franchises.filter((f) => f.status === 'ATIVA').length, of: franchises.length, note: 'ativas', Icon: Building2, tab: 'FRANQUIAS' as const },
          { label: 'Agentes', value: agents.length, note: '', Icon: Users, tab: 'AGENTES' as const },
          { label: 'Veículos', value: vehicles.length, note: 'cadastrados', Icon: Truck, tab: 'VEICULOS' as const },
          { label: 'Em estoque', value: machines.filter((m) => m.status === 'ESTOQUE').length, note: 'disponíveis', Icon: PackageCheck, tab: 'ESTOQUE' as const },
        ].map((k, index) => (
          <motion.button key={k.label} type="button" aria-label={`Abrir página de ${k.label.toLocaleLowerCase('pt-BR')}`} onClick={() => { setSelectedFranchise(null); setActiveTab(k.tab); window.scrollTo({ top: 0, behavior: 'smooth' }); }} data-st="metric" data-accent={index === 0 ? 'primary' : 'neutral'} initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45, delay: 0.08 + index * 0.09, ease: [0.22, 1, 0.36, 1] }} whileHover={{ y: -4, scale: 1.015, transition: { duration: 0.2 } }} whileTap={{ scale: 0.98 }} className="group relative flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl border border-white/60 bg-white/25 p-3 text-left shadow-sm transition-colors hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:border-0 sm:bg-transparent sm:p-2 sm:shadow-none sm:hover:bg-white/10">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white text-[#003317] sm:flex"><k.Icon className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/65 sm:text-[11px] sm:tracking-[0.08em]">{k.label}</p>
              <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.34, delay: 0.22 + index * 0.09 }} className="mt-1 text-2xl font-black leading-none tabular-nums tracking-tight text-white sm:text-3xl">
                {k.value}{k.of !== undefined && k.of !== k.value && <span className="ml-1.5 text-sm font-semibold tracking-normal text-white/60">de {k.of}</span>}
              </motion.p>
              <p className="mt-1 text-xs text-white/70">{k.note}</p>
            </div>
          </motion.button>
        ))}
        </div>
      </section>

      {/* Navegação da área e ferramentas */}
      <div className="xl:pt-24">
      <div data-st="admin-toolbar" className="flex flex-col gap-3 rounded-[26px] border border-white/55 bg-white/25 p-3 shadow-sm backdrop-blur-xl xl:flex-row xl:items-center xl:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0 xl:hidden">
          <div role="tablist" aria-label="Seções da administração" className="inline-flex min-w-max rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            {([
              { id: 'FRANQUIAS', label: 'Franquias', count: franchises.length, Icon: Building2 },
              { id: 'AGENTES', label: 'Agentes', count: agents.length, Icon: Users },
              { id: 'ESTOQUE', label: 'Estoque', count: machines.length, Icon: Package },
              { id: 'VEICULOS', label: 'Veículos', count: vehicles.length, Icon: Truck },
              { id: 'GREEN_ANGELS', label: 'Green Angels', count: angelRegistrations.length, Icon: Shirt },
            ] as const).map(({ id, label, count, Icon }) => {
              const on = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActiveTab(id)}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className={`relative isolate flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    on ? 'text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {on && <motion.span layoutId="hm-admin-tab-indicator" className="absolute inset-0 -z-10 rounded-full bg-emerald-600 shadow-sm" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}
                  <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                  <span className={`relative z-10 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${on ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative w-full xl:w-72">
          <label htmlFor="hm-admin-search" className="sr-only">Buscar</label>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="hm-admin-search"
            type="search"
            placeholder="Buscar por nome, região, NS…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-base text-slate-900 shadow-sm transition-[border-color,box-shadow] placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
          />
        </div>
        {activeTab === 'FRANQUIAS' && <div role="group" aria-label="Filtrar franquias por estado" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/90 bg-white/70 p-1 shadow-sm backdrop-blur-xl">
          {(['All', 'CE', 'MG', 'PB', 'RN'] as const).map((region) => (
            <button key={region} type="button" aria-pressed={franchiseRegionFilter === region} onClick={() => setFranchiseRegionFilter(region)} className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${franchiseRegionFilter === region ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}>
              {region}
            </button>
          ))}
        </div>}
        {activeTab === 'AGENTES' && <div role="group" aria-label="Filtrar agentes por função" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/90 bg-white/70 p-1 shadow-sm backdrop-blur-xl">
          {(['All', 'Comercial', 'Green Angel', 'Sócios', 'Coordenadores', 'Analistas'] as const).map((category) => (
            <button key={category} type="button" aria-pressed={teamCategoryFilter === category} onClick={() => setTeamCategoryFilter(category)} className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${teamCategoryFilter === category ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}>
              {category}
            </button>
          ))}
        </div>}
        {(activeTab === 'FRANQUIAS' || activeTab === 'AGENTES') && <div role="group" aria-label="Modo de visualização" className="inline-flex shrink-0 items-center rounded-full border border-white/90 bg-white/70 p-1 shadow-sm backdrop-blur-xl">
          <button type="button" aria-pressed={directoryView === 'grid'} onClick={() => setDirectoryView('grid')} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${directoryView === 'grid' ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>Grid</button>
          <button type="button" aria-pressed={directoryView === 'table'} onClick={() => setDirectoryView('table')} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${directoryView === 'table' ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>Tabela</button>
        </div>}
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'AGENTES' && [
            { label: 'Novo agente', Icon: UserPlus, onClick: () => setIsAddAgentOpen(true) },
          ].map(({ label, Icon, onClick }) => <button key={label} type="button" onClick={onClick} className="flex min-h-[42px] items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-700"><Icon className="h-4 w-4" />{label}</button>)}
          {activeTab === 'FRANQUIAS' && <button type="button" onClick={() => setIsAddFranchiseOpen(true)} className="flex min-h-[42px] items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-700"><Plus className="h-4 w-4" />Nova franquia</button>}
        </div>
      </div>
      </div>

      {/* TAB 1: FRANQUIAS */}
      {activeTab === 'FRANQUIAS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900">Franquias registradas ({filteredFranchises.length})</h3>
          </div>
          {directoryView === 'grid' ? (
          <div data-st="franchise-grid" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredFranchises.map((f, index) => (
              <motion.div
                key={f.id}
                data-st="franchise-card"
                role="button"
                tabIndex={0}
                aria-label={`Abrir detalhes da franquia ${f.name}`}
                onClick={() => setSelectedFranchise(f)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedFranchise(f);
                  }
                }}
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4, delay: Math.min(index * 0.055, 0.33), ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="flex min-h-[350px] cursor-pointer flex-col justify-between space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:p-6"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-4">
                      <div data-st="franchise-avatar" className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/80 bg-emerald-100 text-emerald-900 shadow-sm sm:h-[72px] sm:w-[72px]">
                        {f.photoUrl ? (
                          <img src={f.photoUrl} alt={`Foto da franquia ${f.name}`} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-sm font-semibold tracking-tight">{f.code.split('-')[0].slice(0, 2)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xl font-bold leading-snug text-slate-900">{f.name}</h4>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    {f.responsibleLeader && (
                      <div className="flex min-w-0 items-center gap-3">
                        {(() => {
                          const leaderName = normalizeName(f.responsibleLeader ?? '');
                          const leaderParts = leaderName.split(' ').filter(Boolean);
                          const leader = agents.find((agent) => normalizeName(agent.name) === leaderName) ?? (() => {
                            const first = leaderParts[0] ?? '';
                            const last = leaderParts[leaderParts.length - 1] ?? '';
                            const similar = agents.filter((agent) => {
                              const nameParts = normalizeName(agent.name).split(' ').filter(Boolean);
                              const firstName = nameParts[0] ?? '';
                              return first.length >= 3 && firstName.slice(0, 3) === first.slice(0, 3) && nameParts[nameParts.length - 1] === last;
                            });
                            return similar.length === 1 ? similar[0] : undefined;
                          })();
                          return <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-emerald-100 bg-emerald-50 text-emerald-800">
                            {leader?.avatarUrl ? <img src={leader.avatarUrl} alt={`Foto de ${f.responsibleLeader}`} className="h-full w-full object-cover" /> : <UserCheck className="h-4 w-4" />}
                          </span>;
                        })()}
                        <div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">Líder</span><strong className="block truncate text-sm font-semibold text-slate-900">{f.responsibleLeader}</strong></div>
                      </div>
                    )}

                    {f.phone && (
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-800"><Phone className="h-4 w-4" /></span>
                        <div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">Telefone</span><strong className="block text-sm font-semibold text-slate-900">{f.phone}</strong></div>
                      </div>
                    )}

                    {f.notes && (
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs italic leading-relaxed text-slate-600">
                        "{f.notes}"
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  {f.address && (
                    <div className="mb-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-700">Endereço:</span> {f.address}
                    </div>
                  )}
                  <div data-st="franchise-stats" className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
                    <div className="rounded-2xl bg-slate-50 px-3 py-3 text-center">
                      <span className="block text-[11px] font-bold tracking-wide text-slate-500">AGENTES</span>
                      <span className="mt-1 block text-base font-extrabold text-slate-900">{getAgentsForFranchise(f).length}</span>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-3 py-3 text-center">
                      <span className="block text-[11px] font-bold tracking-wide text-slate-500">ESTOQUE POS</span>
                      <span className="mt-1 block text-base font-extrabold text-emerald-800">{f.machinesStockCount} Máqs</span>
                    </div>
                  </div>

                </div>
              </motion.div>
            ))}
            {filteredFranchises.length === 0 && (
              <motion.div data-st="empty-state" role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="col-span-full flex flex-col items-center rounded-[28px] border border-dashed border-slate-300/80 bg-white/45 px-6 py-12 text-center shadow-sm">
                <span className="grid h-14 w-14 place-items-center rounded-full border border-white bg-white/80 text-emerald-800 shadow-sm"><Building2 className="h-6 w-6" /></span>
                <h4 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">{franchises.length ? 'Nenhuma franquia encontrada' : 'Sua rede começa aqui'}</h4>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-600">{franchises.length ? 'Ajuste a busca ou selecione All para ver todas as franquias.' : 'Cadastre a primeira franquia para acompanhar equipe e estoque neste espaço.'}</p>
                <button type="button" onClick={() => franchises.length ? (setSearchQuery(''), setFranchiseRegionFilter('All')) : setIsAddFranchiseOpen(true)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
                  {franchises.length ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {franchises.length ? 'Limpar busca' : 'Cadastrar franquia'}
                </button>
              </motion.div>
            )}
          </div>
          ) : (
            <div data-st="franchise-table" className="overflow-x-auto rounded-3xl border border-white/80 bg-white/60 shadow-sm backdrop-blur-xl">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-slate-200/80 bg-white/40 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-4">Franquia</th>
                    <th scope="col" className="px-5 py-4">Região</th>
                    <th scope="col" className="px-5 py-4">Responsável</th>
                    <th scope="col" className="px-5 py-4">Contato</th>
                    <th scope="col" className="px-5 py-4">Agentes</th>
                    <th scope="col" className="px-5 py-4">Estoque POS</th>
                    <th scope="col" className="px-5 py-4">Status</th>
                    <th scope="col" className="px-5 py-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70">
                  {filteredFranchises.map((f) => (
                    <tr key={f.id} className="transition-colors hover:bg-white/60">
                      <td className="px-5 py-4">
                        <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">{f.code}</span>
                        <span className="mt-0.5 block font-semibold text-slate-900">{f.name}</span>
                      </td>
                      <td className="px-5 py-4 text-slate-700">{f.cityRegion}</td>
                      <td className="px-5 py-4 text-slate-700">{f.responsibleLeader || '—'}</td>
                      <td className="px-5 py-4 text-slate-700">{f.phone || '—'}</td>
                      <td className="px-5 py-4 font-semibold text-slate-800">{getAgentsForFranchise(f).length}</td>
                      <td className="px-5 py-4 font-semibold text-emerald-800">{f.machinesStockCount}</td>
                      <td className="px-5 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${f.status === 'ATIVA' ? 'border-emerald-200 bg-emerald-100 text-emerald-800' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>{f.status}</span></td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => handleOpenEditFranchise(f)} aria-label={`Editar ${f.name}`} className="grid h-9 w-9 place-items-center rounded-full border border-slate-300/70 text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"><Pencil className="h-4 w-4" /></button>
                          {onDeleteFranchise && <button type="button" onClick={() => { if (confirm(`Deseja remover a franquia "${f.name}"?`)) { onDeleteFranchise(f.id); showToast(`Franquia "${f.name}" removida.`); } }} aria-label={`Remover ${f.name}`} className="grid h-9 w-9 place-items-center rounded-full text-red-500 transition hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredFranchises.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-slate-600">Nenhuma franquia encontrada.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AGENTES */}
      {activeTab === 'AGENTES' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900">Agentes e Líderes Registrados ({filteredAgents.length})</h3>
          </div>

          {directoryView === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredAgents.map((ag, index) => {
              const normalizedName = ag.name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
              const nameParts = ag.name.trim().split(/\s+/).filter(Boolean);
              const agentDisplayName = nameParts.length > 1 ? `${nameParts[0]} ${nameParts[1]}` : (nameParts[0] ?? ag.name);
              const agentRoleLabel = ag.jobTitle || (ag.role === 'AGENTE_CAMPO' ? 'Agente de Campo' : ag.role === 'LIDER_FRANQUIA' ? 'Líder / Sócio' : ag.role === 'ADMIN' ? 'Administrador' : 'Técnico');
              const normalizedRole = agentRoleLabel.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const roleTone = normalizedRole.includes('angel')
                ? 'border-emerald-200 bg-emerald-100/80 text-emerald-900'
                : normalizedRole.includes('comercial')
                  ? 'border-sky-200 bg-sky-100/80 text-sky-900'
                  : normalizedRole.includes('socio') || normalizedRole.includes('sócio') || normalizedRole.includes('lider')
                    ? 'border-violet-200 bg-violet-100/80 text-violet-900'
                    : normalizedRole.includes('coordenador') || normalizedRole.includes('coordenacao')
                      ? 'border-amber-200 bg-amber-100/80 text-amber-900'
                      : normalizedRole.includes('analista')
                        ? 'border-indigo-200 bg-indigo-100/80 text-indigo-900'
                        : 'border-slate-300/80 bg-white/65 text-slate-800';
              const todayOS = dailyOSByAgent[`id:${ag.id}`] ?? dailyOSByAgent[`name:${normalizedName}`] ?? 0;
              const dailyTarget = Math.max(Number(ag.dailyGoal.target) || 0, 0);
              const progress = dailyTarget > 0 ? Math.min((todayOS / dailyTarget) * 100, 100) : (todayOS > 0 ? 100 : 0);
              const custodyMachines = machines.filter((machine) => machine.currentCustodyId === ag.id).length;
              const agentFranchise = franchises.find((franchise) => franchise.id === ag.franchiseId)
                ?? franchises.find((franchise) => normalizeName(franchise.name) === normalizeName(ag.franchiseName));
              return (
              <motion.article
                key={ag.id}
                data-st="agent-card"
                role="button"
                tabIndex={0}
                aria-label={`Abrir perfil de ${ag.name}`}
                onClick={() => { setSelectedAgent(ag); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setSelectedAgent(ag); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}
                initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4, delay: Math.min(index * 0.045, 0.3), ease: [0.22, 1, 0.36, 1] }}
                whileHover={reduceMotion ? undefined : { y: -4, transition: { duration: 0.2 } }}
                className="group flex min-h-[390px] cursor-pointer flex-col justify-between gap-6 rounded-[26px] border border-white/90 bg-white/55 px-5 py-7 shadow-[0_16px_42px_rgba(20,40,28,.08)] backdrop-blur-xl transition-all hover:border-emerald-300/80 hover:bg-white/70 hover:shadow-[0_22px_48px_rgba(20,40,28,.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="relative grid h-16 w-16 flex-shrink-0 place-items-center overflow-hidden rounded-full border border-white/90 bg-sky-100 text-slate-900 shadow-sm">
                      <span className="text-sm font-bold">{nameParts.slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
                      {ag.avatarUrl && <img src={ag.avatarUrl} alt={agentDisplayName} onError={(event) => { (event.currentTarget as HTMLImageElement).style.display = 'none'; }} className="absolute inset-0 h-full w-full object-cover" />}
                    </div>
                    <div title={agentFranchise?.name || ag.franchiseName || 'Franquia não vinculada'} aria-label={`Franquia: ${agentFranchise?.name || ag.franchiseName || 'não vinculada'}`} className="grid h-7 w-7 flex-shrink-0 place-items-center overflow-hidden rounded-full border border-white/80 bg-emerald-100 text-emerald-900 shadow-sm">
                      {agentFranchise?.photoUrl ? <img src={agentFranchise.photoUrl} alt={`Foto da franquia ${agentFranchise.name}`} className="h-full w-full object-cover" /> : <Building2 className="h-4 w-4" />}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h4 className="truncate text-lg font-bold leading-tight tracking-tight text-slate-900">{agentDisplayName}</h4>
                    <p className="mt-1 truncate text-xs text-slate-600">{ag.email}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-[20px] bg-slate-900/[0.055] p-4 text-xs">
                    <div className="min-w-0 border-r border-slate-300/70 pr-2">
                      <span className="block text-[10px] font-semibold text-slate-600">Franquia</span>
                      <span className="block truncate text-sm font-bold tracking-tight text-slate-900" title={ag.franchiseName}>{ag.franchiseName || agentFranchise?.name || 'Sem franquia'}</span>
                    </div>
                    <div className="min-w-0 pl-1">
                      <span className="block text-[10px] font-semibold text-slate-600">Máquinas sob sua posse</span>
                      <span className="text-base font-bold tracking-tight text-slate-900">{custodyMachines}</span>
                    </div>
                  </div>

                  <div aria-label={`${todayOS} de ${dailyTarget} OS concluídas no dia`}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-600">OS feitas no dia</span>
                      <span className="text-base font-bold tabular-nums text-slate-900">{todayOS}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-300/70">
                      <motion.div className="h-full rounded-full bg-lime-500" initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.75, delay: Math.min(index * 0.045, 0.3), ease: [0.22, 1, 0.36, 1] }} />
                    </div>
                    <p className="mt-1.5 text-right text-[10px] font-medium text-slate-500">X1 SCL · {new Date(`${dailyOSReportDay}T12:00:00`).toLocaleDateString('pt-BR')}</p>
                  </div>

                  <div className="flex min-w-0 items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                    <span className={`max-w-[65%] truncate rounded-full border px-3 py-1.5 text-xs font-semibold ${roleTone}`}>
                      {agentRoleLabel}
                    </span>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      <a href={`mailto:${ag.email}`} onClick={(event) => event.stopPropagation()} aria-label={`Enviar e-mail para ${ag.name}`} className="grid h-9 w-9 place-items-center rounded-full border border-slate-300/80 text-slate-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50"><Mail className="h-4 w-4" /></a>
                      {ag.phone && <a href={`tel:${ag.phone.replace(/[^\d+]/g, '')}`} onClick={(event) => event.stopPropagation()} aria-label={`Ligar para ${ag.name}`} className="grid h-9 w-9 place-items-center rounded-full border border-slate-300/80 text-slate-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50"><PhoneCall className="h-4 w-4" /></a>}
                    </div>
                  </div>
                </div>
              </motion.article>
              );
            })}
            {filteredAgents.length === 0 && (
              <motion.div data-st="empty-state" role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="col-span-full flex flex-col items-center rounded-[28px] border border-dashed border-slate-300/80 bg-white/45 px-6 py-12 text-center shadow-sm">
                <span className="grid h-14 w-14 place-items-center rounded-full border border-white bg-white/80 text-emerald-800 shadow-sm"><Users className="h-6 w-6" /></span>
                <h4 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">{agents.length ? 'Nenhum agente encontrado' : 'Equipe ainda não cadastrada'}</h4>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-600">{agents.length ? 'Ajuste a busca ou selecione All para ver toda a equipe.' : 'Cadastre a equipe para organizar a operação e acompanhar as metas.'}</p>
                <button type="button" onClick={() => { if (agents.length) { setSearchQuery(''); setTeamCategoryFilter('All'); } else { setIsAddAgentOpen(true); } }} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
                  {agents.length ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {agents.length ? 'Limpar busca' : 'Cadastrar agente'}
                </button>
              </motion.div>
            )}
          </div>
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-white/80 bg-white/60 shadow-sm backdrop-blur-xl">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="border-b border-slate-200/80 bg-white/40 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-4">Agente</th>
                    <th scope="col" className="px-5 py-4">Função</th>
                    <th scope="col" className="px-5 py-4">E-mail</th>
                    <th scope="col" className="px-5 py-4">Franquia</th>
                    <th scope="col" className="px-5 py-4">Contato</th>
                    <th scope="col" className="px-5 py-4">Meta diária</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70">
                  {filteredAgents.map((ag) => (
                    <tr key={ag.id} tabIndex={0} aria-label={`Abrir perfil de ${ag.name}`} onClick={() => { setSelectedAgent(ag); window.scrollTo({ top: 0, behavior: 'smooth' }); }} onKeyDown={(event) => { if (event.key === 'Enter') { setSelectedAgent(ag); window.scrollTo({ top: 0, behavior: 'smooth' }); } }} className="cursor-pointer transition-colors hover:bg-white/60 focus-visible:outline-none focus-visible:bg-emerald-50">
                      <td className="px-5 py-4 font-semibold text-slate-900">{ag.name}</td>
                      <td className="px-5 py-4 text-slate-700">{ag.jobTitle || (ag.role === 'AGENTE_CAMPO' ? 'Agente de Campo' : ag.role === 'LIDER_FRANQUIA' ? 'Líder / Sócio' : ag.role === 'ADMIN' ? 'Administrador' : 'Técnico')}</td>
                      <td className="px-5 py-4 text-slate-700">{ag.email}</td>
                      <td className="px-5 py-4 text-slate-700">{ag.franchiseName}</td>
                      <td className="px-5 py-4 text-slate-700">{ag.phone || '—'}</td>
                      <td className="px-5 py-4 font-semibold text-emerald-800">{ag.dailyGoal.target} atendimentos</td>
                    </tr>
                  ))}
                  {filteredAgents.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-600">Nenhum agente encontrado para esses filtros.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ESTOQUE DE MÁQUINAS */}
      {activeTab === 'ESTOQUE' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Estoque de Máquinas e Custódias</h3>
              <p className="text-xs text-slate-500">
                Mostrando <strong className="text-emerald-700">{filteredStock.length}</strong> de {machines.length} máquinas em estoque
              </p>
            </div>
            <button
              onClick={() => setIsAddStockOpen(true)}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
            >
              <Package className="w-4 h-4" />
              <span>+ Adicionar Carga de Estoque</span>
            </button>
          </div>

          {/* BARRA DE FILTROS DO ESTOQUE */}
          <div className="p-3.5 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-slate-800">Filtros do Estoque:</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* 1. FILTRO DE STATUS */}
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-600">Status:</label>
                <select
                  value={stockStatusFilter}
                  onChange={(e) => setStockStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 focus:outline-none focus:border-emerald-500 shadow-xs"
                >
                  <option value="TODOS">Todos os Status ({machines.length})</option>
                  <option value="ESTOQUE">Estoque Disponível</option>
                  <option value="COM_AGENTE">Com Agente</option>
                  <option value="PRODUCAO">Em Produção (Cliente)</option>
                  <option value="MANUTENCAO">Manutenção / Defeito</option>
                </select>
              </div>

              {/* 2. FILTRO DE CONTRATANTE */}
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-600">Contratante:</label>
                <select
                  value={stockContractorFilter}
                  onChange={(e) => setStockContractorFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 focus:outline-none focus:border-emerald-500 max-w-[180px] shadow-xs"
                >
                  <option value="TODOS">Todos Contratantes</option>
                  {uniqueContractors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. FILTRO DE PRESTADOR DE SERVIÇOS */}
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-600">Prestador de Serviços:</label>
                <select
                  value={stockProviderFilter}
                  onChange={(e) => setStockProviderFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 focus:outline-none focus:border-emerald-500 max-w-[220px] shadow-xs"
                >
                  <option value="TODOS">Todos Prestadores ({uniqueProviders.length})</option>
                  {uniqueProviders.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* BOTÃO RESET DE FILTROS */}
              {(stockStatusFilter !== 'TODOS' || stockContractorFilter !== 'TODOS' || stockProviderFilter !== 'TODOS') && (
                <button
                  onClick={() => {
                    setStockStatusFilter('TODOS');
                    setStockContractorFilter('TODOS');
                    setStockProviderFilter('TODOS');
                  }}
                  className="text-red-600 hover:text-red-800 font-bold underline text-[11px] px-2 py-1 transition-all"
                >
                  Limpar Filtros
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5">Número de Série (NS)</th>
                    <th className="p-3.5">Modelo</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Contratante</th>
                    <th className="p-3.5">Prestador de Serviços</th>
                    <th className="p-3.5">Custodiante Atual</th>
                    <th className="p-3.5">Lote</th>
                    <th className="p-3.5 text-center">Bateria</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500 font-medium">
                        Nenhuma máquina encontrada com os filtros de status, contratante e prestador selecionados.
                      </td>
                    </tr>
                  ) : (
                    filteredStock.slice(0, 300).map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-mono font-bold text-emerald-700">{m.serialNumber}</td>
                        <td className="p-3.5 font-bold">{m.model}</td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                            m.status === 'ESTOQUE' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                            m.status === 'COM_AGENTE' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                            m.status === 'PRODUCAO' ? 'bg-teal-100 text-teal-800 border border-teal-200' :
                            'bg-red-100 text-red-800 border border-red-200'
                          }`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-700 font-medium">{m.contratante || 'STONE PAGAMENTOS'}</td>
                        <td className="p-3.5 font-semibold text-slate-800">
                          {m.prestadorServico || m.notes?.replace('Prestador: ', '') || 'Base Franquia'}
                        </td>
                        <td className="p-3.5 text-slate-700 font-medium">{m.currentCustodyName}</td>
                        <td className="p-3.5 font-mono text-slate-500">{m.lote}</td>
                        <td className="p-3.5 text-center font-mono font-bold text-emerald-600">{m.batteryLevel}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {filteredStock.length > 300 && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-xs text-slate-500 font-bold">
                  Exibindo as primeiras 300 máquinas de {filteredStock.length} encontradas. Use a busca ou filtros acima para refinar sua pesquisa.
                </div>
              )}
            </div>
          </div>

          <section className="space-y-4 rounded-3xl border border-emerald-900/10 bg-white/75 p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Estoque operacional</p>
                <h3 className="text-xl font-extrabold text-slate-900">Saldo e retiradas por operação</h3>
                <p className="mt-1 text-sm text-slate-600">Equipamentos, manutenção de veículos e patrimônio em grupos separados.</p>
              </div>
              <label className="text-xs font-semibold text-slate-600">Operação
                <select value={stockFranchiseId} onChange={(event) => setStockFranchiseId(event.target.value)} className="mt-1 block h-10 min-w-52 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800">
                  {franchises.map((franchise) => <option key={franchise.id} value={franchise.id}>{franchise.name}</option>)}
                </select>
              </label>
            </div>

            {uniformLoadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{uniformLoadError} Se as tabelas de uniformes ainda não existem no banco, aplique a migration `20261124_uniform_inventory_by_franchise.sql` no Supabase.</p>}

            <form onSubmit={async (event) => {
              event.preventDefault();
              const quantity = Number(stockUniformQuantity);
              if (!stockFranchiseId || !stockUniformResolvedItem || !Number.isInteger(quantity) || quantity < 1) return;
              setUniformBusy(true);
              try {
                await addUniformStock({ franchiseId: stockFranchiseId, category: stockUniformCategory, item: stockUniformResolvedItem, size: stockUniformSize, quantity });
                await refreshUniformData();
                setStockUniformQuantity('');
                setStockUniformSize('');
                setStockUniformCustomItem('');
                showToast('Estoque de fardamentos atualizado.');
              } catch (error) { setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível adicionar ao estoque.'); }
              finally { setUniformBusy(false); }
            }} className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-[1.2fr_.8fr_.6fr_auto] sm:items-end">
              <label className="text-xs font-semibold text-slate-600">Grupo do estoque
                <select value={stockUniformCategory} onChange={(event) => { const category = event.target.value as InventoryCategory; setStockUniformCategory(category); setStockUniformItem(INVENTORY_ITEMS_BY_CATEGORY[category][0]); }} className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800">
                  <option value="EQUIPAMENTOS">Acessórios e equipamentos</option><option value="MANUTENCAO_VEICULOS">Manutenção de veículos</option><option value="PATRIMONIO">Patrimônio</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">Item
                <select value={stockUniformItem} onChange={(event) => setStockUniformItem(event.target.value)} className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800">
                  {INVENTORY_ITEMS_BY_CATEGORY[stockUniformCategory].map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              {stockUniformItem === 'Outro item' && <label className="text-xs font-semibold text-slate-600">Descreva o item
                <input required maxLength={60} value={stockUniformCustomItem} onChange={(event) => setStockUniformCustomItem(event.target.value)} placeholder="Ex.: Mochila de ferramentas" className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800" />
              </label>}
              <label className="text-xs font-semibold text-slate-600">Tamanho
                <input value={stockUniformSize} onChange={(event) => setStockUniformSize(event.target.value)} maxLength={24} placeholder="Ex.: M, 40" className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Quantidade recebida
                <input type="number" min="1" step="1" required value={stockUniformQuantity} onChange={(event) => setStockUniformQuantity(event.target.value)} className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800" />
              </label>
              <button type="submit" disabled={uniformBusy || !stockFranchiseId || !stockUniformResolvedItem} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-emerald-800 px-5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-50"><Plus className="h-4 w-4" />Adicionar ao estoque</button>
            </form>

            {(() => {
              const operationInventory = uniformInventory.filter((entry) => entry.franchiseId === stockFranchiseId);
              const operationWithdrawals = uniformWithdrawals.filter((entry) => entry.franchiseId === stockFranchiseId);
              const withdrawalTotals = new Map<string, number>();
              operationWithdrawals.forEach((entry) => withdrawalTotals.set(entry.agentId, (withdrawalTotals.get(entry.agentId) ?? 0) + entry.quantity));
              const pendingRequests = uniformRequests.filter((request) => request.franchiseId === stockFranchiseId && request.status === 'SOLICITADO');
              return <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {operationInventory.length ? operationInventory.map((entry) => {
                    const taken = operationWithdrawals.filter((withdrawal) => withdrawal.category === entry.category && withdrawal.item === entry.item && withdrawal.size === entry.size).reduce((sum, withdrawal) => sum + withdrawal.quantity, 0);
                    return <article key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">{INVENTORY_CATEGORY_LABELS[entry.category]}</p><p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{entry.item}{entry.size ? ` · Tam. ${entry.size}` : ''}</p>
                      <div className="mt-3 flex items-end justify-between gap-2"><div><p className="text-xs text-slate-500">Disponíveis</p><p className="text-3xl font-extrabold tabular-nums text-emerald-900">{entry.quantityAvailable}</p></div><div className="text-right"><p className="text-xs text-slate-500">Retiradas</p><p className="text-lg font-bold tabular-nums text-slate-800">{taken}</p></div></div>
                      <p className="mt-1 text-xs text-slate-500">Recebidas nesta operação: <strong className="text-slate-700">{entry.quantityAvailable + taken}</strong></p>
                      <p className="mt-2 text-[11px] text-slate-400">Atualizado {new Date(entry.updatedAt).toLocaleString('pt-BR')}</p>
                    </article>;
                  }) : <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 sm:col-span-2 xl:col-span-4">Nenhum fardamento cadastrado no estoque desta operação.</p>}
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center justify-between"><h4 className="font-bold text-slate-900">Retiradas por agente</h4><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">{operationWithdrawals.reduce((sum, entry) => sum + entry.quantity, 0)} itens</span></div>
                    {withdrawalTotals.size ? <div className="max-h-64 space-y-2 overflow-auto">{Array.from(withdrawalTotals.entries()).sort((a, b) => b[1] - a[1]).map(([agentId, quantity]) => {
                      const agent = agents.find((person) => person.id === agentId);
                      const entries = operationWithdrawals.filter((withdrawal) => withdrawal.agentId === agentId);
                      const itemTotals = new Map<string, number>();
                      entries.forEach((entry) => {
                        const key = JSON.stringify([entry.category, entry.item, entry.size]);
                        itemTotals.set(key, (itemTotals.get(key) ?? 0) + entry.quantity);
                      });
                      return <div key={agentId} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{agent?.name || 'Agente não encontrado'}</p><p className="truncate text-xs text-slate-500">{Array.from(itemTotals.entries()).map(([key, total]) => { const [category, item, size] = JSON.parse(key) as [InventoryCategory, string, string]; return `${INVENTORY_CATEGORY_LABELS[category]} · ${item}${size ? ` (${size})` : ''}: ${total}`; }).join(' · ')}</p></div><strong className="shrink-0 text-lg tabular-nums text-slate-900">{quantity}</strong></div>;
                    })}</div> : <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Ainda não há retiradas nesta operação.</p>}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex items-center justify-between"><h4 className="font-bold text-slate-900">Pedidos aguardando retirada</h4><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">{pendingRequests.length}</span></div>
                    {pendingRequests.length ? <div className="max-h-64 space-y-2 overflow-auto">{pendingRequests.map((request) => {
                      const agent = agents.find((person) => person.id === request.agentId);
                      const available = operationInventory.find((entry) => entry.category === request.category && entry.item === request.item && entry.size === request.size)?.quantityAvailable ?? 0;
                      return <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2"><div><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">{INVENTORY_CATEGORY_LABELS[request.category]}</p><p className="text-sm font-semibold text-slate-800">{agent?.name || 'Agente'} · {request.item}{request.size ? ` (${request.size})` : ''}</p><p className="text-xs text-slate-500">Solicitou {request.quantity} · Disponível: {available}</p></div><button type="button" disabled={uniformBusy || available < request.quantity} onClick={async () => { setUniformBusy(true); try { await fulfillUniformRequest(request.id); await refreshUniformData(); showToast(`Retirada registrada para ${agent?.name || 'o agente'}; saldo atualizado.`); } catch (error) { setUniformLoadError(error instanceof Error ? error.message : 'Não foi possível registrar a retirada.'); } finally { setUniformBusy(false); } }} className="rounded-full bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Registrar retirada</button></div>;
                    })}</div> : <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Nenhum pedido pendente para esta operação.</p>}
                  </div>
                </div>
              </>;
            })()}
          </section>
        </div>
      )}

      {/* TAB 4: CADASTRO GREEN ANGELS */}
      {activeTab === 'VEICULOS' && (
        <section aria-labelledby="vehicles-heading" className="space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Frota</p>
              <h3 id="vehicles-heading" className="text-2xl font-black tracking-tight text-slate-900">Veículos</h3>
              <p className="mt-1 text-sm text-slate-600">{filteredVehicles.length} de {vehicles.length} veículos cadastrados</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-700">
              <span className="rounded-full border border-white/80 bg-white/65 px-3 py-1.5">{vehicles.filter((vehicle) => vehicle.status === 'EM_USO').length} em uso</span>
              <span className="rounded-full border border-white/80 bg-white/65 px-3 py-1.5">{vehicles.filter((vehicle) => vehicle.status === 'DISPONIVEL').length} disponíveis</span>
              <span className="rounded-full border border-white/80 bg-white/65 px-3 py-1.5">{vehicles.filter((vehicle) => vehicle.status === 'MANUTENCAO').length} em manutenção</span>
            </div>
          </div>
          {filteredVehicles.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredVehicles.map((vehicle) => (
                <article key={vehicle.plate} className="rounded-[24px] border border-white/80 bg-white/70 p-5 shadow-sm backdrop-blur-xl">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-900"><Truck className="h-5 w-5" /></span>
                      <div className="min-w-0"><p className="font-mono text-sm font-black tracking-wider text-slate-900">{vehicle.plate}</p><p className="truncate text-sm text-slate-600">{vehicle.model}</p></div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${vehicle.status === 'EM_USO' ? 'bg-emerald-100 text-emerald-900' : vehicle.status === 'DISPONIVEL' ? 'bg-lime-100 text-lime-900' : 'bg-amber-100 text-amber-900'}`}>{vehicle.status.replace('_', ' ')}</span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-slate-100/80 p-3">
                    <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Agente</p><p className="mt-1 truncate text-sm font-bold text-slate-800">{vehicle.assignedAgentName || 'Sem agente'}</p></div>
                    <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Quilometragem</p><p className="mt-1 text-sm font-bold tabular-nums text-slate-800">{vehicle.currentKm.toLocaleString('pt-BR')} km</p></div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">Média: {vehicle.averageKmL.toLocaleString('pt-BR')} km/L</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/50 px-6 py-14 text-center text-sm text-slate-600">{vehicles.length ? 'Nenhum veículo corresponde à busca.' : 'Nenhum veículo cadastrado no sistema.'}</div>
          )}
        </section>
      )}

      {/* TAB 5: CADASTRO GREEN ANGELS */}
      {activeTab === 'GREEN_ANGELS' && (
        <div className="space-y-4">
          {/* Google Sheets Live Sync Banner for Green Angels */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-100 rounded-xl text-emerald-800 flex-shrink-0">
                <Shirt className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-emerald-950 text-sm">
                    Cadastro Oficial de Green Angels ({angelRegistrations.length} Registrados)
                  </span>
                  <span className="bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full font-extrabold text-[10px] uppercase">
                    Google Sheets Sync
                  </span>
                </div>
                <p className="text-emerald-800 text-[11px] mt-0.5">
                  Cadastros de Green Angels (WhatsApp, equipamentos/tamanhos de uniforme e foto de perfil).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                onClick={handleSyncAngelRegistrations}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold transition-all shadow-sm disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sincronizar Planilha</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 p-3.5 rounded-2xl shadow-2xs flex items-center gap-3">
              <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-bold block uppercase">Green Angels Cadastrados</span>
                <span className="text-lg font-black text-slate-900">{angelRegistrations.length}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-3.5 rounded-2xl shadow-2xs flex items-center gap-3">
              <div className="p-2.5 bg-blue-100 text-blue-800 rounded-xl">
                <Building className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-bold block uppercase">Franquias Atendidas</span>
                <span className="text-lg font-black text-slate-900">
                  {new Set(angelRegistrations.map(a => a.franquiaKey)).size} Regiões
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-3.5 rounded-2xl shadow-2xs flex items-center gap-3">
              <div className="p-2.5 bg-purple-100 text-purple-800 rounded-xl">
                <Shirt className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-bold block uppercase">Uniformes Mapeados</span>
                <span className="text-lg font-black text-slate-900">
                  {angelRegistrations.filter(a => a.jaqueta || a.calca || a.botas || a.capacete).length} Kits
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-3.5 rounded-2xl shadow-2xs flex items-center gap-3">
              <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-bold block uppercase">WhatsApp Conectado</span>
                <span className="text-lg font-black text-slate-900">
                  {angelRegistrations.filter(a => a.whatsapp).length} Contatos
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Shirt className="w-4 h-4 text-emerald-600" />
              <span>Lista de Green Angels ({angelRegistrations.length})</span>
            </h3>

            <button
              onClick={handleOpenAddAngel}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cadastrar Green Angel</span>
            </button>
          </div>

          {/* Angels Grid Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {angelRegistrations
              .filter(a =>
                a.nome.toLowerCase().includes(searchQuery.toLowerCase()) ||
                a.franquia.toLowerCase().includes(searchQuery.toLowerCase()) ||
                a.whatsapp.includes(searchQuery)
              )
              .map((angel) => {
                const directPhoto = driveToDirectUrl(angel.fotoUrl);
                const cleanPhone = angel.whatsapp ? angel.whatsapp.replace(/\D/g, '') : '';
                const waUrl = cleanPhone ? `https://wa.me/55${cleanPhone}` : null;

                return (
                  <div
                    key={angel.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs hover:border-emerald-300 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <img
                          src={directPhoto || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'}
                          alt={angel.nome}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80';
                          }}
                          className="w-14 h-14 rounded-full object-cover ring-2 ring-emerald-500/20 shadow-xs flex-shrink-0 bg-slate-100"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="px-2 py-0.5 text-[9px] font-extrabold uppercase rounded border inline-block bg-emerald-50 text-emerald-800 border-emerald-200">
                            🟢 Green Angel
                          </span>
                          <h4 className="text-sm font-black text-slate-900 mt-0.5 leading-snug line-clamp-2">
                            {angel.nome}
                          </h4>
                          <div className="flex items-center gap-1 text-xs font-bold text-slate-600 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                            <span className="truncate">{angel.franquia}</span>
                          </div>
                        </div>
                      </div>

                      {/* WhatsApp contact pill */}
                      {angel.whatsapp && (
                        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">WhatsApp:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold font-mono text-slate-800">{angel.whatsapp}</span>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg transition-colors flex items-center gap-1 text-[10px] font-extrabold"
                                title="Abrir conversa no WhatsApp"
                              >
                                <MessageSquare className="w-3 h-3 text-emerald-700" />
                                <span>Conversar</span>
                              </a>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Uniform Sizes Grid */}
                      <div className="mt-3 p-2.5 bg-slate-50 border border-slate-100 rounded-xl space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-black text-slate-700 border-b border-slate-200 pb-1">
                          <span className="flex items-center gap-1">
                            <Shirt className="w-3.5 h-3.5 text-emerald-600" />
                            Kit Uniforme & Equipamentos
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-0.5">
                          <div className="bg-white p-1.5 rounded-lg border border-slate-200 flex justify-between">
                            <span className="text-slate-500">Jaqueta:</span>
                            <span className="font-extrabold text-slate-900">{angel.jaqueta || '-'}</span>
                          </div>
                          <div className="bg-white p-1.5 rounded-lg border border-slate-200 flex justify-between">
                            <span className="text-slate-500">Calça:</span>
                            <span className="font-extrabold text-slate-900">{angel.calca || '-'}</span>
                          </div>
                          <div className="bg-white p-1.5 rounded-lg border border-slate-200 flex justify-between">
                            <span className="text-slate-500">Botas:</span>
                            <span className="font-extrabold text-slate-900">{angel.botas || '-'}</span>
                          </div>
                          <div className="bg-white p-1.5 rounded-lg border border-slate-200 flex justify-between">
                            <span className="text-slate-500">Capacete:</span>
                            <span className="font-extrabold text-slate-900">{angel.capacete || '-'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => handleOpenEditAngel(angel)}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-200 py-1.5 rounded-xl font-bold text-xs transition-all"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar Cadastro</span>
                      </button>
                      <button
                        onClick={() => handleDeleteAngel(angel.id, angel.nome)}
                        className="p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-xl transition-colors border border-transparent hover:border-red-200"
                        title="Remover Angel"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}
        </>
      )}

      {/* MODAL 1: ADD FRANQUIAS */}
      {createPortal(<AnimatePresence>
      {isAddFranchiseOpen && <motion.div key="add-franchise-modal" className="hm-admin-form-backdrop fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[3px] sm:p-6" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22 }}>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 24, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.97, y: 12, filter: 'blur(4px)' }}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 28, mass: 0.8 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="hm-add-franchise-title"
            className="hm-admin-form-modal flex max-h-[min(90dvh,48rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/90 bg-[#F8FAF7] text-slate-900 shadow-[0_28px_90px_rgba(20,35,25,.28)]"
          >
            <div className="flex flex-shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/70 px-6 py-5">
              <div className="flex items-center gap-2.5 text-slate-900">
                <motion.div initial={reduceMotion ? false : { scale: 0.7, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={reduceMotion ? { duration: 0 } : { delay: 0.08, type: 'spring', stiffness: 420, damping: 18 }} className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <Building className="w-5 h-5" />
                </motion.div>
                <div>
                  <h3 id="hm-add-franchise-title" className="text-lg font-bold tracking-tight">Cadastrar Nova Franquia</h3>
                  <p className="text-xs text-slate-500">Expanda a rede Hermes para novas regiões</p>
                </div>
              </div>
              <motion.button
                onClick={() => setIsAddFranchiseOpen(false)}
                whileHover={reduceMotion ? undefined : { rotate: 90, scale: 1.06 }} whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                aria-label="Fechar cadastro de franquia"
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <motion.form onSubmit={handleCreateFranchise} initial={reduceMotion ? 'show' : 'hidden'} animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: reduceMotion ? 0 : 0.065, delayChildren: reduceMotion ? 0 : 0.12 } } }} className="space-y-5 overflow-y-auto p-6 text-sm">
              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }}>
                <label className="block font-bold text-slate-700 mb-1">Nome da Franquia *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Sertão, Cerrado e Litoral"
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }}>
                <label className="block font-bold text-slate-700 mb-1">Região / Cidade de Atuação *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Goiânia, Brasília & Entorno"
                  value={fCity}
                  onChange={(e) => setFCity(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }} className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Código da Franquia</label>
                  <input
                    type="text"
                    placeholder="Ex: FRAN-SCL"
                    value={fCode}
                    onChange={(e) => setFCode(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">CNPJ (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ex: 12.345.678/0001-90"
                    value={fCnpj}
                    onChange={(e) => setFCnpj(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }} className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <motion.button
                  type="button"
                  onClick={() => setIsAddFranchiseOpen(false)}
                  whileHover={reduceMotion ? undefined : { y: -1 }} whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancelar
                </motion.button>
                <motion.button
                  type="submit"
                  whileHover={reduceMotion ? undefined : { y: -1, scale: 1.015 }} whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md"
                >
                  Salvar Franquia
                </motion.button>
              </motion.div>
            </motion.form>
          </motion.div>
        </motion.div>}
      </AnimatePresence>, document.body)}

      {/* MODAL 2: ADD AGENTES */}
      {createPortal(<AnimatePresence>
      {isAddAgentOpen && <motion.div key="add-agent-modal" className="hm-admin-form-backdrop fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[3px] sm:p-6" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22 }}>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 24, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.97, y: 12, filter: 'blur(4px)' }}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 28, mass: 0.8 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="hm-add-agent-title"
            className="hm-admin-form-modal flex max-h-[min(90dvh,48rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/90 bg-[#F8FAF7] text-slate-900 shadow-[0_28px_90px_rgba(20,35,25,.28)]"
          >
            <div className="flex flex-shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/70 px-6 py-5">
              <div className="flex items-center gap-2.5 text-slate-900">
                <motion.div initial={reduceMotion ? false : { scale: 0.7, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={reduceMotion ? { duration: 0 } : { delay: 0.08, type: 'spring', stiffness: 420, damping: 18 }} className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <UserPlus className="w-5 h-5" />
                </motion.div>
                <div>
                  <h3 id="hm-add-agent-title" className="text-lg font-bold tracking-tight">Cadastrar Novo Agente</h3>
                  <p className="text-xs text-slate-500">Crie novos acessos para a equipe de campo ou liderança</p>
                </div>
              </div>
              <motion.button
                onClick={() => setIsAddAgentOpen(false)}
                whileHover={reduceMotion ? undefined : { rotate: 90, scale: 1.06 }} whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                aria-label="Fechar cadastro de agente"
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <motion.form onSubmit={handleCreateAgent} initial={reduceMotion ? 'show' : 'hidden'} animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: reduceMotion ? 0 : 0.065, delayChildren: reduceMotion ? 0 : 0.12 } } }} className="space-y-5 overflow-y-auto p-6 text-sm">
              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }}>
                <label className="block font-bold text-slate-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Lucas Ferreira"
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }}>
                <label className="block font-bold text-slate-700 mb-1">E-mail de Acesso *</label>
                <input
                  type="email"
                  required
                  placeholder="Ex: lucas.ferreira@hermeslog.com.br"
                  value={aEmail}
                  onChange={(e) => setAEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }} className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cargo *</label>
                  <select
                    value={aRole}
                    onChange={(e) => setARole(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="AGENTE_CAMPO">Agente de Campo</option>
                    <option value="LIDER_FRANQUIA">Líder de Franquia</option>
                    <option value="TECNICO">Técnico em Laboratório</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Meta Diária (Serviços)</label>
                  <input
                    type="number"
                    min="1"
                    value={aGoal}
                    onChange={(e) => setAGoal(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }}>
                <label className="block font-bold text-slate-700 mb-1">Franquia Vinculada *</label>
                <select
                  value={aFranchise}
                  onChange={(e) => setAFranchise(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                >
                  {franchises.map((fr) => (
                    <option key={fr.id} value={fr.name}>
                      {fr.name} ({fr.cityRegion})
                    </option>
                  ))}
                </select>
              </motion.div>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } } }} className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <motion.button
                  type="button"
                  onClick={() => setIsAddAgentOpen(false)}
                  whileHover={reduceMotion ? undefined : { y: -1 }} whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancelar
                </motion.button>
                <motion.button
                  type="submit"
                  whileHover={reduceMotion ? undefined : { y: -1, scale: 1.015 }} whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md"
                >
                  Confirmar Cadastro
                </motion.button>
              </motion.div>
            </motion.form>
          </motion.div>
        </motion.div>}
      </AnimatePresence>, document.body)}

      {/* MODAL 3: ADD ESTOQUE MÁQUINAS */}
      {isAddStockOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-900">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Carga de Estoque de Maquininhas</h3>
                  <p className="text-xs text-slate-500">Adicione lote de novas máquinas POS no inventário Hermes</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddStockOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStock} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Modelo *</label>
                  <select
                    value={mModel}
                    onChange={(e) => setMModel(e.target.value as MachineModel)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Stone Smart S920">Stone Smart S920</option>
                    <option value="Stone T3 Pro">Stone T3 Pro</option>
                    <option value="Stone Mini POS">Stone Mini POS</option>
                    <option value="Stone A8 Android">Stone A8 Android</option>
                    <option value="Stone Ton T2">Stone Ton T2</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Lote</label>
                  <input
                    type="text"
                    value={mLote}
                    onChange={(e) => setMLote(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Franquia / Depósito Inicial</label>
                <select
                  value={mCustody}
                  onChange={(e) => setMCustody(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                >
                  {franchises.map((fr) => (
                    <option key={fr.id} value={`Estoque Central Franquia - ${fr.name}`}>
                      Estoque Central Franquia - {fr.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Quantidade Automática</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={mQuantity}
                  onChange={(e) => setMQuantity(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Gerará números de série automáticos únicos no formato STN-XXXXXXX.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ou Colar NS Personalizados (um por linha)</label>
                <textarea
                  rows={3}
                  placeholder="STN-9900100-A&#10;STN-9900101-B"
                  value={mCustomSerials}
                  onChange={(e) => setMCustomSerials(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddStockOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md"
                >
                  Confirmar Entrada no Estoque
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL 4: EDIT FRANQUIAS */}
      {isEditFranchiseOpen && editingFranchise && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2.5 text-slate-900">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Editar Franquia</h3>
                  <p className="text-xs text-slate-500">Atualize dados, contatos, líderes e status da unidade</p>
                </div>
              </div>
              <button
                onClick={() => setIsEditFranchiseOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedFranchise} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome da Franquia *</label>
                <input
                  type="text"
                  required
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Região / Cidade de Atuação *</label>
                <input
                  type="text"
                  required
                  value={eCity}
                  onChange={(e) => setECity(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Código da Franquia</label>
                  <input
                    type="text"
                    value={eCode}
                    onChange={(e) => setECode(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">CNPJ</label>
                  <input
                    type="text"
                    value={eCnpj}
                    onChange={(e) => setECnpj(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status de Operação</label>
                  <select
                    value={eStatus}
                    onChange={(e) => setEStatus(e.target.value as 'ATIVA' | 'INATIVA')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-bold"
                  >
                    <option value="ATIVA">ATIVA (Em Operação)</option>
                    <option value="INATIVA">INATIVA (Suspensa)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Líder / Gerente Responsável</label>
                  <input
                    type="text"
                    placeholder="Ex: Carlos Eduardo"
                    value={eLeader}
                    onChange={(e) => setELeader(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Telefone de Contato</label>
                  <input
                    type="text"
                    placeholder="(11) 98888-7777"
                    value={ePhone}
                    onChange={(e) => setEPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Endereço da Sede</label>
                  <input
                    type="text"
                    placeholder="Av. Paulista, 1000 - São Paulo"
                    value={eAddress}
                    onChange={(e) => setEAddress(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Qtd. Agentes Ativos</label>
                  <input
                    type="number"
                    min="0"
                    value={eActiveAgentsCount}
                    onChange={(e) => setEActiveAgentsCount(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-xl p-2 text-slate-900 focus:outline-none focus:border-emerald-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Estoque Maquininhas POS</label>
                  <input
                    type="number"
                    min="0"
                    value={eMachinesStockCount}
                    onChange={(e) => setEMachinesStockCount(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-xl p-2 text-slate-900 focus:outline-none focus:border-emerald-500 font-bold text-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Observações Internas / Anotações</label>
                <textarea
                  rows={2}
                  placeholder="Informações adicionais da regional..."
                  value={eNotes}
                  onChange={(e) => setENotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditFranchiseOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL 5: GOOGLE SHEETS SYNC */}
      {isSyncSheetsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-900">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Sincronizar com Google Sheets</h3>
                  <p className="text-xs text-slate-500">Importe dados atualizados das suas franquias diretamente do Sheets</p>
                </div>
              </div>
              <button
                onClick={() => setIsSyncSheetsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onSyncSheets) return;
                setIsSyncing(true);
                try {
                  await onSyncSheets(customSheetUrl);
                  setIsSyncSheetsOpen(false);
                  showToast('Franquias sincronizadas com sucesso da planilha Google Sheets!');
                } catch (err: any) {
                  alert(`Erro ao sincronizar: ${err.message || err}`);
                } finally {
                  setIsSyncing(false);
                }
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">URL da Planilha do Google Sheets *</label>
                <input
                  type="url"
                  required
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={customSheetUrl}
                  onChange={(e) => setCustomSheetUrl(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Certifique-se de que a planilha possui permissão de leitura pública ou link de visualização ativo.
                </p>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                <div className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Sincronização Tripla Ativa: Franquias, Agentes & Estoque de Máquinas</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  • <strong>Aba 1 (Franquias):</strong> Estrutura das 8 Franquias Regionais.<br/>
                  • <strong>Aba 2 (Agentes):</strong> Equipe de Campo, Líderes e Administradores.<br/>
                  • <strong>Aba 3 (Estoque de Máquinas):</strong> Máquinas POS sincronizadas ao vivo.
                </p>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
                Esta sincronização por planilha foi desativada. Os dados agora vêm diretamente do banco de dados do sistema.
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                <a
                  href={customSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir no navegador</span>
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSyncSheetsOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSyncing}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-extrabold shadow-md flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Sincronizando...' : 'Confirmar Sincronização'}</span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL: EDIT / ADD GREEN ANGEL */}
      {isAngelModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-900">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <Shirt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {editingAngel ? 'Editar Cadastro de Green Angel' : 'Cadastrar Novo Green Angel'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Informações pessoais, WhatsApp e tamanhos de equipamentos de uniforme
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAngelModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAngel} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome Completo do Green Angel *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Pedro Lucas Aguiar da Silva"
                  value={agName}
                  onChange={(e) => setAgName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Franquia / Estado *</label>
                  <select
                    value={agFranquia}
                    onChange={(e) => setAgFranquia(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 font-semibold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="RN - João Câmara">RN - João Câmara</option>
                    <option value="CE - Limoeiro do Norte">CE - Limoeiro do Norte</option>
                    <option value="CE - Trairi">CE - Trairi</option>
                    <option value="RN - Apodi">RN - Apodi</option>
                    <option value="MG - Paracatu">MG - Paracatu</option>
                    <option value="RN - Macau">RN - Macau</option>
                    <option value="PB - Patos">PB - Patos</option>
                    <option value="RN - Parelhas">RN - Parelhas</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">WhatsApp / Telefone</label>
                  <input
                    type="text"
                    placeholder="Ex: 84 98116-3724"
                    value={agWhatsapp}
                    onChange={(e) => setAgWhatsapp(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Uniform Kit Sizes */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Shirt className="w-4 h-4 text-emerald-600" />
                  Equipamentos / Tamanho de Uniforme
                </span>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold mb-1">Jaqueta</label>
                    <input
                      type="text"
                      placeholder="G"
                      value={agJaqueta}
                      onChange={(e) => setAgJaqueta(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2 text-center text-slate-900 font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold mb-1">Calça</label>
                    <input
                      type="text"
                      placeholder="42"
                      value={agCalca}
                      onChange={(e) => setAgCalca(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2 text-center text-slate-900 font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold mb-1">Botas</label>
                    <input
                      type="text"
                      placeholder="41"
                      value={agBotas}
                      onChange={(e) => setAgBotas(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2 text-center text-slate-900 font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold mb-1">Capacete</label>
                    <input
                      type="text"
                      placeholder="60"
                      value={agCapacete}
                      onChange={(e) => setAgCapacete(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2 text-center text-slate-900 font-bold uppercase"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">URL da Foto de Perfil (Google Drive / Link)</label>
                <input
                  type="url"
                  placeholder="https://drive.google.com/file/d/..."
                  value={agFotoUrl}
                  onChange={(e) => setAgFotoUrl(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAngelModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingAngel ? 'Salvar Alterações' : 'Cadastrar Angel'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};
