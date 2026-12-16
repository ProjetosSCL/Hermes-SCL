import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Boxes, Building2, Check, CircleAlert,
  ClipboardList, Clock3, Laptop, LayoutGrid, List, LoaderCircle, Package, Pencil, Plus, Search, Smartphone,
  Upload, Wrench, X,
} from 'lucide-react';
import type { Franchise, Machine, UserAgent } from '../types';
import { getInventoryItemImage } from '../data/inventoryItemImages';
import {
  createFranchiseAsset, fetchFranchiseAssets, fetchFranchiseAssetMovements, fetchFranchiseInventoryCatalog,
  fetchFranchiseInventoryMovements, fetchUniformInventory, importFranchiseInventoryCatalog, recordFranchiseInventoryMovement,
  subscribeFranchiseInventoryChanges, updateFranchiseAsset, updateFranchiseInventoryItem,
} from '../services/api';
import type {
  FranchiseAsset, FranchiseAssetMovement, FranchiseAssetStatus, FranchiseInventoryCatalogItem, FranchiseInventoryMovement,
  InventoryCategory, UniformInventoryRow,
} from '../services/api';

type Section = 'MAQUINAS' | 'ARMARIO' | 'OFICINA' | 'PATRIMONIO';
type MovementKind = 'ENTRADA' | 'SAIDA' | 'AJUSTE';
type InventoryRow = {
  key: string;
  category: InventoryCategory;
  item: string;
  size: string;
  unit: string;
  quantity: number;
  minimum: number;
  atRisk: number;
  franchises: Array<{ id: string; inventoryId: string; name: string; quantity: number; minimum: number }>;
};

interface InventoryManagementModuleProps {
  currentUser: UserAgent;
  franchises: Franchise[];
  agents: UserAgent[];
  machines: Machine[];
  onOpenMachineList: () => void;
}

const SECTION_LIST: Array<{ id: Section; label: string; icon: React.ElementType }> = [
  { id: 'MAQUINAS', label: 'Máquinas', icon: Package },
  { id: 'ARMARIO', label: 'Armário', icon: Archive },
  { id: 'OFICINA', label: 'Oficina', icon: Wrench },
  { id: 'PATRIMONIO', label: 'Patrimônio', icon: Laptop },
];

const categoryName: Record<InventoryCategory, string> = {
  EQUIPAMENTOS: 'Equipamentos',
  MANUTENCAO_VEICULOS: 'Peças e manutenção',
  PATRIMONIO: 'Uso geral e fardamento',
};

const getStockItemImage = (item: string) => {
  const catalogImage = getInventoryItemImage(item);
  if (catalogImage) return { src: catalogImage, alt: `Foto de ${item}` };

  const normalizedItem = item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
  if (normalizedItem === 'camisa polo stone 2026') {
    return { src: '/images/inventory/camisa-polo-stone-transparent.png', alt: 'Camisa polo verde Stone' };
  }
  return null;
};

const assetStatusName: Record<FranchiseAssetStatus, string> = {
  EM_ESTOQUE: 'Em estoque',
  EM_USO: 'Em uso',
  MANUTENCAO: 'Em manutenção',
  BAIXADO: 'Baixado',
};

const movementName: Record<MovementKind, string> = {
  ENTRADA: 'Entrada',
  SAIDA: 'Saída',
  AJUSTE: 'Ajuste de saldo',
};

const inputClass = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';
const labelClass = 'mb-1.5 block text-xs font-bold text-slate-600';

export const InventoryManagementModule: React.FC<InventoryManagementModuleProps> = ({
  currentUser, franchises, agents, machines, onOpenMachineList,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';
  const [section, setSection] = useState<Section>('MAQUINAS');
  const [franchiseFilter, setFranchiseFilter] = useState(isAdmin ? 'TODAS' : currentUser.franchiseId ?? '');
  const [stock, setStock] = useState<UniformInventoryRow[]>([]);
  const [catalog, setCatalog] = useState<FranchiseInventoryCatalogItem[]>([]);
  const [stockMovements, setStockMovements] = useState<FranchiseInventoryMovement[]>([]);
  const [assets, setAssets] = useState<FranchiseAsset[]>([]);
  const [assetMovements, setAssetMovements] = useState<FranchiseAssetMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('TODAS');
  const [directoryView, setDirectoryView] = useState<'grid' | 'table'>('grid');
  const [showStockForm, setShowStockForm] = useState(false);
  const [editingStock, setEditingStock] = useState<UniformInventoryRow | null>(null);
  const [editingAsset, setEditingAsset] = useState<FranchiseAsset | null>(null);
  const [showAssetForm, setShowAssetForm] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const visibleFranchises = useMemo(
    () => (isAdmin ? franchises : franchises.filter((franchise) => franchise.id === currentUser.franchiseId)),
    [currentUser.franchiseId, franchises, isAdmin],
  );
  const selectedFranchise = visibleFranchises.find((franchise) => franchise.id === franchiseFilter);
  const isGroupView = isAdmin && franchiseFilter === 'TODAS';

  const reload = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      fetchUniformInventory(), fetchFranchiseInventoryMovements(), fetchFranchiseAssets(), fetchFranchiseAssetMovements(), fetchFranchiseInventoryCatalog(),
    ]);
    if (results[0].status === 'fulfilled') setStock(results[0].value);
    if (results[1].status === 'fulfilled') setStockMovements(results[1].value);
    if (results[2].status === 'fulfilled') setAssets(results[2].value);
    if (results[3].status === 'fulfilled') setAssetMovements(results[3].value);
    if (results[4].status === 'fulfilled') setCatalog(results[4].value);
    const failed = results.find((result) => result.status === 'rejected');
    setError(failed?.status === 'rejected'
      ? 'Não foi possível carregar todos os dados. Confira se a migração do módulo já foi aplicada no Supabase e tente novamente.'
      : '');
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => subscribeFranchiseInventoryChanges(() => { void reload(); }), [reload]);
  useEffect(() => {
    if (!isAdmin && currentUser.franchiseId) setFranchiseFilter(currentUser.franchiseId);
  }, [currentUser.franchiseId, isAdmin]);

  const machineFranchiseId = (machine: Machine) => machine.franchiseId
    ?? agents.find((agent) => agent.id === machine.currentCustodyId)?.franchiseId;
  const scopedMachines = useMemo(() => machines.filter((machine) =>
    (isGroupView || machineFranchiseId(machine) === franchiseFilter)
    && `${machine.serialNumber} ${machine.model} ${machine.currentCustodyName}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')),
  ), [agents, franchiseFilter, isGroupView, machines, search]);

  const stockLocation = section === 'OFICINA' ? 'OFICINA' : section === 'MAQUINAS' ? 'MAQUINAS' : 'ARMARIO';
  const scopedStock = useMemo(() => stock.filter((row) =>
    row.location === stockLocation
    && (isGroupView || row.franchiseId === franchiseFilter)
    && `${row.item} ${row.size} ${categoryName[row.category]}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')),
  ), [franchiseFilter, isGroupView, search, stock, stockLocation]);

  const aggregatedStock = useMemo(() => {
    const grouped = new Map<string, InventoryRow>();
    scopedStock.forEach((row) => {
      const key = `${row.category}|${row.item.toLocaleLowerCase('pt-BR')}|${row.size}|${row.unit}`;
      const franchise = franchises.find((entry) => entry.id === row.franchiseId);
      const current = grouped.get(key) ?? {
        key, category: row.category, item: row.item, size: row.size, unit: row.unit,
        quantity: 0, minimum: 0, atRisk: 0, franchises: [],
      };
      current.quantity += row.quantityAvailable;
      current.minimum += row.minimumQuantity;
      if (row.quantityAvailable < row.minimumQuantity) current.atRisk += 1;
      current.franchises.push({ id: row.franchiseId, inventoryId: row.id, name: franchise?.name ?? 'Franquia', quantity: row.quantityAvailable, minimum: row.minimumQuantity });
      grouped.set(key, current);
    });
    return [...grouped.values()].sort((a, b) => a.item.localeCompare(b.item, 'pt-BR'));
  }, [franchises, scopedStock]);

  const scopedAssets = useMemo(() => assets.filter((asset) =>
    (isGroupView || asset.franchiseId === franchiseFilter)
    && `${asset.name} ${asset.category} ${asset.assetTag} ${asset.serialNumber}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')),
  ), [assets, franchiseFilter, isGroupView, search]);

  const categoryOptions = useMemo(() => {
    const labels = new Set<string>();
    if (section === 'PATRIMONIO') {
      catalog.forEach((item) => labels.add(categoryName[item.category]));
      assets.filter((asset) => isGroupView || asset.franchiseId === franchiseFilter).forEach((asset) => labels.add(asset.category));
    } else {
      stock.filter((row) => row.location === stockLocation && (isGroupView || row.franchiseId === franchiseFilter))
        .forEach((row) => labels.add(categoryName[row.category]));
    }
    return [...labels].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [assets, catalog, franchiseFilter, isGroupView, section, stock, stockLocation]);
  const filteredAggregatedStock = useMemo(() => aggregatedStock.filter((row) => categoryFilter === 'TODAS' || categoryName[row.category] === categoryFilter), [aggregatedStock, categoryFilter]);
  const filteredAssets = useMemo(() => scopedAssets.filter((asset) => categoryFilter === 'TODAS' || asset.category === categoryFilter), [categoryFilter, scopedAssets]);
  const filteredCatalog = useMemo(() => catalog.filter((item) =>
    `${item.item} ${item.category}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))
    && (categoryFilter === 'TODAS' || categoryName[item.category] === categoryFilter),
  ), [catalog, categoryFilter, search]);

  const scopedStockMovements = useMemo(() => stockMovements.filter((movement) =>
    movement.location === stockLocation && (isGroupView || movement.franchiseId === franchiseFilter),
  ), [franchiseFilter, isGroupView, stockLocation, stockMovements]);
  const scopedAssetMovements = useMemo(() => assetMovements.filter((movement) =>
    isGroupView || movement.franchiseId === franchiseFilter,
  ), [assetMovements, franchiseFilter, isGroupView]);

  const handleStockMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const franchiseId = String(form.get('franchiseId') || (isGroupView ? '' : franchiseFilter));
    const movementType = String(form.get('movementType')) as MovementKind;
    const quantity = Number(form.get('quantity'));
    const category = String(form.get('category')) as InventoryCategory;
    if (!franchiseId || !Number.isFinite(quantity) || quantity < 0 || (movementType !== 'AJUSTE' && quantity < 1)) {
      setError('Selecione a franquia e informe uma quantidade válida.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await recordFranchiseInventoryMovement({
        franchiseId, location: stockLocation, category,
        item: String(form.get('item') || ''), size: String(form.get('size') || ''),
        unit: String(form.get('unit') || 'un'),
        minimumQuantity: String(form.get('minimumQuantity') || '').trim() ? Number(form.get('minimumQuantity')) : null,
        movementType, quantity, note: String(form.get('note') || ''),
      });
      setShowStockForm(false);
      setNotice(`${movementName[movementType]} registrada em ${stockLocation === 'ARMARIO' ? 'Armário' : stockLocation === 'OFICINA' ? 'Oficina' : 'Máquinas'}.`);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível registrar a movimentação.');
    } finally { setSaving(false); }
  };

  const handleStockEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingStock) return;
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get('quantity'));
    const minimumQuantity = Number(form.get('minimumQuantity'));
    if (!Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(minimumQuantity) || minimumQuantity < 0) {
      setError('Informe um saldo e um estoque mínimo iguais ou maiores que zero.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateFranchiseInventoryItem({
        inventoryId: editingStock.id,
        location: String(form.get('location')) as 'ARMARIO' | 'OFICINA',
        category: String(form.get('category')) as InventoryCategory,
        item: String(form.get('item') || ''),
        size: String(form.get('size') || ''),
        unit: String(form.get('unit') || ''),
        minimumQuantity,
        quantity,
        note: String(form.get('note') || ''),
      });
      setEditingStock(null);
      setNotice('Cadastro do item corrigido.');
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível corrigir o item.');
    } finally { setSaving(false); }
  };

  const handleAssetSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const franchiseId = String(form.get('franchiseId') || (isGroupView ? '' : franchiseFilter));
    const input = {
      franchiseId,
      category: String(form.get('category') || 'OUTRO'),
      name: String(form.get('name') || ''),
      assetTag: String(form.get('assetTag') || ''),
      serialNumber: String(form.get('serialNumber') || ''),
      status: String(form.get('status') || 'EM_ESTOQUE') as FranchiseAssetStatus,
      assignedTo: String(form.get('assignedTo') || '') || null,
      location: String(form.get('location') || ''),
      acquiredAt: String(form.get('acquiredAt') || ''),
      notes: String(form.get('notes') || ''),
    };
    if (!input.franchiseId || !input.name.trim()) { setError('Selecione a franquia e informe o nome do bem.'); return; }
    setSaving(true);
    setError('');
    try {
      if (editingAsset) await updateFranchiseAsset(editingAsset.id, input);
      else await createFranchiseAsset(input);
      setShowAssetForm(false);
      setEditingAsset(null);
      setNotice(editingAsset ? 'Patrimônio atualizado.' : 'Bem cadastrado no patrimônio.');
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar o patrimônio.');
    } finally { setSaving(false); }
  };

  const totalMachineCount = scopedMachines.length;
  const stockCount = scopedStock.length;
  const lowStockCount = aggregatedStock.filter((row) => row.atRisk > 0).length;
  const inUseAssets = scopedAssets.filter((asset) => asset.status === 'EM_USO').length;
  const groupLabel = isGroupView ? 'Grupo SCL' : selectedFranchise?.name ?? currentUser.franchiseName;

  return (
    <div data-st="inventory-shell" className="space-y-5 pb-10">
      <section data-st="hero" className="relative overflow-hidden rounded-[28px] bg-[#123b2e] px-5 py-6 text-white shadow-xl shadow-emerald-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-1 -top-11 h-48 w-48 rounded-full border border-white/10" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="mb-3 flex items-center gap-2 text-xs font-bold text-emerald-200"><Boxes className="h-4 w-4" /> CONTROLE POR FRANQUIA</p>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Estoque e patrimônio</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/80">Acompanhe máquinas, Armário, Oficina e bens de cada unidade. No consolidado, os saldos continuam separados por franquia.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-52">
              <label htmlFor="inventory-franchise" className="mb-1.5 block text-xs font-semibold text-emerald-100">Unidade</label>
              {isAdmin ? (
                <select id="inventory-franchise" value={franchiseFilter} onChange={(event) => { setFranchiseFilter(event.target.value); setCategoryFilter('TODAS'); }} className="min-h-11 w-full rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-emerald-200">
                  <option value="TODAS" className="text-slate-900">Grupo SCL · todas as franquias</option>
                  {visibleFranchises.map((franchise) => <option className="text-slate-900" key={franchise.id} value={franchise.id}>{franchise.name}</option>)}
                </select>
              ) : (
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-semibold"><Building2 className="h-4 w-4 text-emerald-200" />{currentUser.franchiseName}</div>
              )}
            </div>
          </div>
        </div>
      </section>

      <nav data-st="inventory-nav" aria-label="Áreas de estoque e patrimônio" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {SECTION_LIST.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" title={label} aria-label={label} onClick={() => { setSection(id); setSearch(''); setCategoryFilter('TODAS'); }} aria-current={section === id ? 'page' : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${section === id ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
            <Icon className="h-4 w-4" /><span>{label}</span>
          </button>
        ))}
      </nav>

      <div data-st="admin-toolbar" className="flex flex-col gap-3 rounded-[26px] border border-white/70 bg-white/75 p-3 shadow-sm xl:flex-row xl:items-center xl:justify-between">
        <div className="relative w-full xl:w-72">
          <label htmlFor="inventory-search" className="sr-only">Buscar no estoque</label>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input id="inventory-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por item, categoria ou série..." className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" />
        </div>
        <div role="group" aria-label="Filtrar por categoria" className="flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-full border border-white/90 bg-white/70 p-1 shadow-sm">
          {['TODAS', ...categoryOptions].map((category) => <button key={category} type="button" aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(category)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${categoryFilter === category ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}>{category === 'TODAS' ? 'Todas' : category}</button>)}
        </div>
        <div role="group" aria-label="Modo de visualização" className="inline-flex shrink-0 items-center rounded-full border border-white/90 bg-white/70 p-1 shadow-sm">
          <button type="button" aria-label="Visualizar em grade" aria-pressed={directoryView === 'grid'} onClick={() => setDirectoryView('grid')} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${directoryView === 'grid' ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><LayoutGrid className="h-4 w-4" />Grid</button>
          <button type="button" aria-label="Visualizar em tabela" aria-pressed={directoryView === 'table'} onClick={() => setDirectoryView('table')} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${directoryView === 'table' ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><List className="h-4 w-4" />Tabela</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && <button type="button" onClick={() => setShowImport(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"><Upload className="h-4 w-4" />Importar catálogo</button>}
          {section === 'PATRIMONIO' ? <button type="button" onClick={() => { setEditingAsset(null); setShowAssetForm(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-800 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900"><Plus className="h-4 w-4" />Cadastrar bem</button> : <button type="button" onClick={() => setShowStockForm(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-800 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900"><Plus className="h-4 w-4" />Registrar movimentação</button>}
        </div>
      </div>

      {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"><span className="flex items-center gap-2"><Check className="h-4 w-4" />{notice}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice('')}><X className="h-4 w-4" /></button></div>}
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"><span className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{error}</span><button type="button" onClick={() => void reload()} className="min-h-9 rounded-lg border border-amber-300 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100">Tentar novamente</button></div>}

      <section aria-label="Resumo do estoque" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard label={section === 'MAQUINAS' ? 'Máquinas na unidade' : section === 'PATRIMONIO' ? 'Bens cadastrados' : 'Saldos por franquia'} value={loading ? '—' : section === 'MAQUINAS' ? totalMachineCount : section === 'PATRIMONIO' ? scopedAssets.length : stockCount} note={groupLabel} icon={section === 'OFICINA' ? Wrench : section === 'PATRIMONIO' ? Laptop : Package} />
        <SummaryCard label={section === 'PATRIMONIO' ? 'Em uso' : 'Franquias com saldo'} value={loading ? '—' : section === 'PATRIMONIO' ? inUseAssets : new Set(scopedStock.filter((row) => row.quantityAvailable > 0).map((row) => row.franchiseId)).size} note={isGroupView ? 'Visão consolidada' : 'Unidade selecionada'} icon={section === 'PATRIMONIO' ? Smartphone : Building2} />
        <SummaryCard label={section === 'MAQUINAS' ? 'Em manutenção' : section === 'PATRIMONIO' ? 'Em manutenção' : 'Abaixo do mínimo'} value={loading ? '—' : section === 'MAQUINAS' ? scopedMachines.filter((machine) => machine.status === 'MANUTENCAO').length : section === 'PATRIMONIO' ? scopedAssets.filter((asset) => asset.status === 'MANUTENCAO').length : lowStockCount} note={section === 'MAQUINAS' ? 'Máquinas POS' : 'Por item e franquia'} icon={section === 'MAQUINAS' || section === 'PATRIMONIO' ? Wrench : CircleAlert} />
      </section>

      {section === 'MAQUINAS' && <section data-st="card" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-lg font-extrabold text-slate-900">Máquinas POS</h2><p className="mt-1 text-sm text-slate-500">Controle por número de série e custódia. O total do grupo mostra a franquia de cada máquina.</p></div>
          {isAdmin && <button type="button" onClick={onOpenMachineList} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50"><ClipboardList className="h-4 w-4" />Abrir custódias</button>}
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">Número de série</th><th className="px-5 py-3 font-bold">Modelo</th><th className="px-5 py-3 font-bold">Franquia</th><th className="px-5 py-3 font-bold">Custódia</th><th className="px-5 py-3 font-bold">Situação</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? <LoadingRow columns={5} /> : scopedMachines.slice(0, 100).map((machine) => <tr key={machine.id} className="hover:bg-slate-50/70">
              <td className="whitespace-nowrap px-5 py-3.5 font-mono font-bold text-emerald-800">{machine.serialNumber || '—'}</td>
              <td className="px-5 py-3.5 font-semibold text-slate-800">{machine.model}</td>
              <td className="px-5 py-3.5 text-slate-600">{franchises.find((franchise) => franchise.id === machineFranchiseId(machine))?.name ?? '—'}</td>
              <td className="px-5 py-3.5 text-slate-600">{machine.currentCustodyName || 'Estoque'}</td>
              <td className="px-5 py-3.5"><StatusPill label={machine.status === 'ESTOQUE' ? 'Em estoque' : machine.status === 'COM_AGENTE' ? 'Com agente' : machine.status === 'PRODUCAO' ? 'Em produção' : 'Manutenção'} /></td>
            </tr>)}
            {!loading && scopedMachines.length === 0 && <EmptyRow columns={5} message="Nenhuma máquina encontrada nesta unidade." />}
          </tbody>
        </table></div>
        {scopedMachines.length > 100 && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Exibindo 100 de {scopedMachines.length} máquinas. Use a busca para localizar uma série.</p>}
      </section>}

      {(section === 'ARMARIO' || section === 'OFICINA' || section === 'MAQUINAS') && <>
        <section data-st="card" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-lg font-extrabold text-slate-900">{section === 'ARMARIO' ? 'Armário da franquia' : section === 'OFICINA' ? 'Oficina da franquia' : 'Estoque de máquinas'}</h2><p className="mt-1 text-sm text-slate-500">{isGroupView ? 'Saldos somados do grupo, com a posição de cada franquia disponível em cada item.' : `Saldo e movimentações de ${section === 'ARMARIO' ? 'Armário' : section === 'OFICINA' ? 'Oficina' : 'Máquinas'} de ${groupLabel}.`}</p></div>
          </div>
          {loading ? <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5" aria-label="Carregando itens do estoque">{Array.from({ length: 4 }, (_, index) => <div key={index} className="overflow-hidden rounded-2xl border border-slate-200"><div className="aspect-[4/3] animate-pulse bg-slate-100" /><div className="space-y-3 p-4"><div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" /><div className="h-5 w-2/3 animate-pulse rounded bg-slate-100" /><div className="h-10 animate-pulse rounded bg-slate-50" /></div></div>)}</div> : directoryView === 'table' ? (
            <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">Item</th><th className="px-5 py-3 font-bold">Categoria</th><th className="px-5 py-3 font-bold">Tamanho</th><th className="px-5 py-3 text-right font-bold">Saldo</th><th className="px-5 py-3 text-right font-bold">Mínimo</th><th className="px-5 py-3 font-bold">Franquias e saldos</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{filteredAggregatedStock.map((row) => <tr key={row.key} className="hover:bg-slate-50/70">
                <td className="px-5 py-3.5 font-bold text-slate-900">{row.item}</td><td className="px-5 py-3.5 text-slate-600">{categoryName[row.category]}</td><td className="px-5 py-3.5 text-slate-600">{row.size || '—'}</td>
                <td className="px-5 py-3.5 text-right font-extrabold tabular-nums text-slate-900">{row.quantity} {row.unit}</td><td className="px-5 py-3.5 text-right tabular-nums text-slate-600">{row.minimum} {row.unit}</td>
                <td className="px-5 py-3.5"><div className="flex flex-wrap gap-x-3 gap-y-1">{row.franchises.map((entry) => <span key={entry.id} className="whitespace-nowrap text-xs text-slate-600">{entry.name}: <b className="text-slate-800">{entry.quantity} {row.unit}</b><button type="button" onClick={() => setEditingStock(stock.find((item) => item.id === entry.inventoryId) ?? null)} className="ml-1 rounded p-1 text-emerald-800 hover:bg-emerald-50" aria-label={`Editar ${row.item} em ${entry.name}`}><Pencil className="h-3 w-3" /></button></span>)}</div></td>
              </tr>)}{filteredAggregatedStock.length === 0 && <EmptyRow columns={6} message="Nenhum item corresponde aos filtros selecionados." />}</tbody>
            </table></div>
          ) : filteredAggregatedStock.length ? (
            <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5">
              {filteredAggregatedStock.map((row) => {
                const image = getStockItemImage(row.item);
                return <article key={row.key} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#f4f6f2]">
                    {image ? <img src={image.src} alt={image.alt} loading="lazy" decoding="async" className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.025]" /> : (
                      <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white to-emerald-50">
                        <span className="grid h-20 w-20 place-items-center rounded-3xl border border-emerald-900/10 bg-white text-emerald-900 shadow-sm"><Package className="h-9 w-9" /></span>
                      </div>
                    )}
                    <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-bold shadow-sm ${row.atRisk ? 'bg-amber-100 text-amber-900' : 'bg-white/95 text-emerald-900'}`}>{row.atRisk ? 'Abaixo do mínimo' : 'Em estoque'}</span>
                  </div>
                  <div className="space-y-4 p-4">
                    <div className="flex min-h-[3.4rem] items-start justify-between gap-2">
                      <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800">{categoryName[row.category]}</p>
                      <h3 className="mt-1 text-base font-extrabold leading-tight text-slate-900">{row.item}</h3>
                      {row.size && <p className="mt-1 text-xs font-medium text-slate-500">Tamanho · {row.size}</p>}
                      </div>
                      {!isGroupView && row.franchises[0] && <button type="button" onClick={() => setEditingStock(stock.find((entry) => entry.id === row.franchises[0].inventoryId) ?? null)} aria-label={`Corrigir ${row.item}`} title="Corrigir item" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"><Pencil className="h-3.5 w-3.5" />Editar</button>}
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                      <div><p className="text-[11px] font-semibold text-slate-500">Saldo</p><p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">{row.quantity}<span className="ml-1 text-xs font-semibold text-slate-500">{row.unit}</span></p></div>
                      <div className="text-right"><p className="text-[11px] font-semibold text-slate-500">Mínimo</p><p className="mt-0.5 text-xl font-bold tabular-nums text-slate-700">{row.minimum}<span className="ml-1 text-xs font-semibold text-slate-500">{row.unit}</span></p></div>
                    </div>
                    {isGroupView && row.franchises.length > 0 && <div className="space-y-1.5 border-t border-slate-100 pt-3">
                      {row.franchises.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-slate-600">{entry.name}</span><div className="flex shrink-0 items-center gap-2"><span className="font-bold tabular-nums text-slate-800">{entry.quantity} {row.unit}</span><button type="button" onClick={() => setEditingStock(stock.find((item) => item.id === entry.inventoryId) ?? null)} aria-label={`Corrigir ${row.item} na franquia ${entry.name}`} title={`Editar estoque de ${entry.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-900"><Pencil className="h-3.5 w-3.5" /></button></div></div>)}
                    </div>}
                    {isGroupView && row.atRisk > 0 && <p className="text-xs font-semibold text-amber-800">{row.atRisk} franquia(s) abaixo do mínimo</p>}
                  </div>
                </article>;
              })}
            </div>
          ) : <div className="px-5 py-14 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-800"><Package className="h-7 w-7" /></span><p className="mt-4 text-sm font-bold text-slate-800">Ainda não há itens registrados nesta área.</p><p className="mt-1 text-sm text-slate-500">Importe o catálogo geral para criar os itens com saldo inicial zero.</p></div>}
        </section>
        <MovementHistory movements={scopedStockMovements} franchises={franchises} agents={agents} loading={loading} />
      </>}

      {section === 'PATRIMONIO' && <>
        <section data-st="card" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-extrabold text-slate-900">Catálogo geral do grupo</h2><p className="mt-1 text-sm text-slate-500">Cadastre cada descrição uma vez. Os saldos começam zerados e são preenchidos dentro de cada franquia; o total do grupo é a soma desses saldos.</p></div></div>
          {directoryView === 'table' ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">Item</th><th className="px-5 py-3 font-bold">Categoria</th><th className="px-5 py-3 font-bold">Áreas</th><th className="px-5 py-3 text-right font-bold">Saldo geral</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{loading ? <LoadingRow columns={4} /> : filteredCatalog.map((item) => {
              const itemRows = stock.filter((row) => row.catalogItemId === item.id && (isGroupView || row.franchiseId === franchiseFilter));
              const quantity = itemRows.reduce((sum, row) => sum + row.quantityAvailable, 0);
              return <tr key={item.id} className="hover:bg-slate-50/70"><td className="px-5 py-3.5"><p className="font-bold text-slate-900">{item.item}{item.size ? ` · ${item.size}` : ''}</p><p className="mt-0.5 text-xs text-slate-500">Unidade: {item.unit}</p></td><td className="px-5 py-3.5 text-slate-600">{categoryName[item.category]}</td><td className="px-5 py-3.5 text-slate-600">{[item.trackArmario && 'Armário', item.trackOficina && 'Oficina', item.trackMaquinas && 'Máquinas'].filter(Boolean).join(' · ')}</td><td className="px-5 py-3.5 text-right font-extrabold tabular-nums text-slate-900">{quantity} {item.unit}</td></tr>;
            })}{!loading && filteredCatalog.length === 0 && <EmptyRow columns={4} message={catalog.length ? 'Nenhum item corresponde aos filtros selecionados.' : 'O catálogo está vazio. Importe uma planilha com nome, categoria e áreas de uso.'} />}</tbody>
          </table></div> : <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5">{loading ? Array.from({ length: 4 }, (_, index) => <div key={index} className="h-44 animate-pulse rounded-2xl bg-slate-100" />) : filteredCatalog.map((item) => {
            const quantity = stock.filter((row) => row.catalogItemId === item.id && (isGroupView || row.franchiseId === franchiseFilter)).reduce((sum, row) => sum + row.quantityAvailable, 0);
            return <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Package className="h-5 w-5" /></span><p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-emerald-800">{categoryName[item.category]}</p><h3 className="mt-1 font-extrabold text-slate-900">{item.item}{item.size ? ` · ${item.size}` : ''}</h3><p className="mt-1 text-xs text-slate-500">{[item.trackArmario && 'Armário', item.trackOficina && 'Oficina', item.trackMaquinas && 'Máquinas'].filter(Boolean).join(' · ')}</p><div className="mt-4 border-t border-slate-100 pt-3"><span className="text-xs text-slate-500">Saldo geral</span><p className="text-xl font-black tabular-nums text-slate-900">{quantity} {item.unit}</p></div></article>;
          })}{!loading && filteredCatalog.length === 0 && <div className="col-span-full p-10 text-center text-sm text-slate-500">{catalog.length ? 'Nenhum item corresponde aos filtros selecionados.' : 'O catálogo está vazio. Importe uma planilha para começar.'}</div>}</div>}
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Para preencher ou corrigir quantidades, abra Máquinas, Armário ou Oficina e selecione a franquia no topo.</p>
        </section>
        <section data-st="card" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-extrabold text-slate-900">Bens individuais</h2><p className="mt-1 text-sm text-slate-500">Use para itens que precisam de responsável, etiqueta ou número de série. Os saldos por franquia ficam no catálogo geral acima.</p></div></div>
          {directoryView === 'table' ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">Bem</th><th className="px-5 py-3 font-bold">Identificação</th><th className="px-5 py-3 font-bold">Franquia e local</th><th className="px-5 py-3 font-bold">Responsável</th><th className="px-5 py-3 font-bold">Situação</th><th className="px-5 py-3" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <LoadingRow columns={6} /> : filteredAssets.map((asset) => <tr key={asset.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3.5"><p className="font-bold text-slate-900">{asset.name}</p><p className="mt-0.5 text-xs text-slate-500">{asset.category}</p></td>
                <td className="px-5 py-3.5 text-slate-600">{asset.assetTag || asset.serialNumber || '—'}</td>
                <td className="px-5 py-3.5 text-slate-600">{franchises.find((franchise) => franchise.id === asset.franchiseId)?.name ?? '—'}{asset.location ? ` · ${asset.location}` : ''}</td>
                <td className="px-5 py-3.5 text-slate-600">{agents.find((agent) => agent.id === asset.assignedTo)?.name ?? '—'}</td>
                <td className="px-5 py-3.5"><StatusPill label={assetStatusName[asset.status]} /></td>
                <td className="px-5 py-3.5 text-right"><button type="button" onClick={() => { setEditingAsset(asset); setShowAssetForm(true); }} className="rounded-lg px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50">Editar</button></td>
              </tr>)}
              {!loading && filteredAssets.length === 0 && <EmptyRow columns={6} message="Nenhum bem corresponde aos filtros selecionados." />}
            </tbody>
          </table></div> : <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5">{loading ? Array.from({ length: 4 }, (_, index) => <div key={index} className="h-44 animate-pulse rounded-2xl bg-slate-100" />) : filteredAssets.map((asset) => <article key={asset.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Laptop className="h-5 w-5" /></span><StatusPill label={assetStatusName[asset.status]} /></div><p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-emerald-800">{asset.category}</p><h3 className="mt-1 font-extrabold text-slate-900">{asset.name}</h3><p className="mt-1 text-xs text-slate-500">{asset.assetTag || asset.serialNumber || 'Sem etiqueta'}</p><p className="mt-3 text-sm text-slate-600">{franchises.find((franchise) => franchise.id === asset.franchiseId)?.name ?? '—'}{asset.location ? ` · ${asset.location}` : ''}</p><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3"><span className="truncate text-xs text-slate-500">{agents.find((agent) => agent.id === asset.assignedTo)?.name ?? 'Sem responsável'}</span><button type="button" onClick={() => { setEditingAsset(asset); setShowAssetForm(true); }} className="rounded-lg px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50">Editar</button></div></article>)}{!loading && filteredAssets.length === 0 && <div className="col-span-full p-10 text-center text-sm text-slate-500">Nenhum bem corresponde aos filtros selecionados.</div>}</div>}
        </section>
        <AssetMovementHistory movements={scopedAssetMovements} assets={assets} franchises={franchises} loading={loading} />
      </>}

      {showStockForm && <StockMovementModal
        location={stockLocation}
        catalog={catalog}
        franchises={visibleFranchises}
        franchiseId={isGroupView ? '' : franchiseFilter}
        canChooseFranchise={isGroupView}
        saving={saving}
        onClose={() => setShowStockForm(false)}
        onSubmit={handleStockMovement}
      />}
      {showImport && <InventoryImportModal
        saving={saving} onClose={() => setShowImport(false)}
        onImport={async (rows) => {
          setSaving(true); setError('');
          try {
            const count = await importFranchiseInventoryCatalog(rows);
            setShowImport(false); setNotice(`${count} item(ns) adicionado(s) ao catálogo geral. Os saldos das franquias começaram em zero.`); await reload();
          } catch (caught) { setError(caught instanceof Error ? caught.message : 'Não foi possível importar o catálogo. Confira se a migração já foi aplicada no Supabase.'); }
          finally { setSaving(false); }
        }}
      />}
      {showAssetForm && <AssetModal
        asset={editingAsset}
        franchises={visibleFranchises}
        agents={agents}
        franchiseId={isGroupView ? (editingAsset?.franchiseId ?? '') : franchiseFilter}
        canChooseFranchise={isGroupView}
        saving={saving}
        onClose={() => { setShowAssetForm(false); setEditingAsset(null); }}
        onSubmit={handleAssetSave}
      />}
      {editingStock && <StockEditModal
        key={editingStock.id}
        row={editingStock}
        franchiseName={franchises.find((franchise) => franchise.id === editingStock.franchiseId)?.name ?? 'Franquia'}
        saving={saving}
        onClose={() => setEditingStock(null)}
        onSubmit={handleStockEdit}
      />}
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: number | string; note: string; icon: React.ElementType }> = ({ label, value, note, icon: Icon }) => (
  <article data-st="card" className="flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-3xl font-black tabular-nums tracking-tight text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div>
    <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Icon className="h-5 w-5" /></span>
  </article>
);

const StatusPill: React.FC<{ label: string }> = ({ label }) => <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700">{label}</span>;

const EmptyRow: React.FC<{ columns: number; message: string }> = ({ columns, message }) => <tr><td colSpan={columns} className="px-5 py-12 text-center text-sm text-slate-500">{message}</td></tr>;

const LoadingRow: React.FC<{ columns: number }> = ({ columns }) => <tr><td colSpan={columns} className="px-5 py-12 text-center text-sm text-slate-500"><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />Carregando registros...</td></tr>;

const MovementHistory: React.FC<{ movements: FranchiseInventoryMovement[]; franchises: Franchise[]; agents: UserAgent[]; loading: boolean }> = ({ movements, franchises, agents, loading }) => (
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="border-b border-slate-100 p-5"><h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><Clock3 className="h-4 w-4 text-emerald-700" />Movimentações recentes</h2><p className="mt-1 text-sm text-slate-500">Entradas e saídas registradas no estoque.</p></div>
    <div className="divide-y divide-slate-100">{loading ? <p className="px-5 py-8 text-sm text-slate-500">Carregando...</p> : movements.slice(0, 8).map((movement) => <div key={movement.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${movement.movementType === 'SAIDA' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{movement.movementType === 'SAIDA' ? <ArrowUpFromLine className="h-4 w-4" /> : movement.movementType === 'AJUSTE' ? <ArrowLeftRight className="h-4 w-4" /> : <ArrowDownToLine className="h-4 w-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{movement.item}{movement.size ? ` · ${movement.size}` : ''}</p><p className="text-xs text-slate-500">{franchises.find((franchise) => franchise.id === movement.franchiseId)?.name ?? 'Franquia'}{movement.actorId ? ` · ${agents.find((agent) => agent.id === movement.actorId)?.name ?? 'Equipe'}` : ''}{movement.note ? ` · ${movement.note}` : ''}</p></div></div>
      <div className="ml-auto text-right"><p className={`text-sm font-extrabold tabular-nums ${movement.movementType === 'SAIDA' ? 'text-amber-700' : 'text-emerald-800'}`}>{movement.movementType === 'SAIDA' ? '−' : movement.movementType === 'ENTRADA' ? '+' : '↔'}{movement.quantityDelta} {movement.unit}</p><time className="text-xs text-slate-500">{new Date(movement.createdAt).toLocaleString('pt-BR')}</time></div>
    </div>)}{!loading && movements.length === 0 && <p className="px-5 py-8 text-sm text-slate-500">As movimentações aparecerão aqui.</p>}</div>
  </section>
);

const AssetMovementHistory: React.FC<{ movements: FranchiseAssetMovement[]; assets: FranchiseAsset[]; franchises: Franchise[]; loading: boolean }> = ({ movements, assets, franchises, loading }) => (
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="border-b border-slate-100 p-5"><h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><Clock3 className="h-4 w-4 text-emerald-700" />Histórico do patrimônio</h2><p className="mt-1 text-sm text-slate-500">Cadastros, responsáveis e mudanças de situação.</p></div>
    <div className="divide-y divide-slate-100">{loading ? <p className="px-5 py-8 text-sm text-slate-500">Carregando...</p> : movements.slice(0, 6).map((movement) => <div key={movement.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><div><p className="text-sm font-bold text-slate-800">{assets.find((asset) => asset.id === movement.assetId)?.name ?? 'Bem'} · {movement.action === 'CADASTRO' ? 'cadastrado' : 'atualizado'}</p><p className="text-xs text-slate-500">{franchises.find((franchise) => franchise.id === movement.franchiseId)?.name ?? 'Franquia'} · {movement.note || assetStatusName[movement.newStatus]}</p></div><time className="text-xs text-slate-500">{new Date(movement.createdAt).toLocaleString('pt-BR')}</time></div>)}{!loading && movements.length === 0 && <p className="px-5 py-8 text-sm text-slate-500">O histórico aparecerá após cadastrar ou atualizar um bem.</p>}</div>
  </section>
);

const ModalShell: React.FC<{ title: string; subtitle: string; onClose: () => void; children: React.ReactNode }> = ({ title, subtitle, onClose, children }) => (
  <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
      <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-7"><div><h2 id="inventory-modal-title" className="text-lg font-extrabold text-slate-900">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div><button type="button" onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></header>
      {children}
    </section>
  </div>
);

const StockMovementModal: React.FC<{
  location: 'ARMARIO' | 'OFICINA' | 'MAQUINAS'; catalog: FranchiseInventoryCatalogItem[]; franchises: Franchise[]; franchiseId: string; canChooseFranchise: boolean;
  saving: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}> = ({ location, catalog, franchises, franchiseId, canChooseFranchise, saving, onClose, onSubmit }) => {
  const availableItems = catalog.filter((item) => location === 'ARMARIO' ? item.trackArmario : location === 'OFICINA' ? item.trackOficina : item.trackMaquinas);
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [category, setCategory] = useState<InventoryCategory>(location === 'OFICINA' ? 'MANUTENCAO_VEICULOS' : location === 'MAQUINAS' ? 'EQUIPAMENTOS' : 'PATRIMONIO');
  const selectedItem = availableItems.find((item) => item.id === selectedCatalogId);
  return (
  <ModalShell title={`Movimentar ${location === 'ARMARIO' ? 'Armário' : location === 'OFICINA' ? 'Oficina' : 'Máquinas'}`} subtitle="Registre entrada, saída ou ajuste para uma franquia." onClose={onClose}>
    <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
      {canChooseFranchise && <Field label="Franquia"><select required name="franchiseId" defaultValue="" className={inputClass}><option value="" disabled>Selecione uma franquia</option>{franchises.map((franchise) => <option key={franchise.id} value={franchise.id}>{franchise.name}</option>)}</select></Field>}
      {!canChooseFranchise && <input type="hidden" name="franchiseId" value={franchiseId} />}
      <Field label="Movimentação"><select name="movementType" className={inputClass}><option value="ENTRADA">Entrada</option><option value="SAIDA">Saída</option><option value="AJUSTE">Ajustar saldo</option></select></Field>
      <Field label="Item"><select required value={selectedCatalogId} onChange={(event) => { setSelectedCatalogId(event.target.value); setCategory(availableItems.find((item) => item.id === event.target.value)?.category ?? category); }} className={inputClass}><option value="" disabled>Selecione do catálogo</option>{availableItems.map((item) => <option key={item.id} value={item.id}>{item.item}{item.size ? ` · ${item.size}` : ''}</option>)}</select></Field>
      <input type="hidden" name="item" value={selectedItem?.item ?? ''} />
      <input type="hidden" name="size" value={selectedItem?.size ?? ''} />
      <input type="hidden" name="category" value={category} />
      <Field label="Quantidade"><input required name="quantity" type="number" min="0" step="0.01" defaultValue="1" className={inputClass} /></Field>
      <Field label="Unidade"><select name="unit" className={inputClass}><option value="un">Unidade</option><option value="par">Par</option><option value="L">Litro</option><option value="kg">Quilograma</option><option value="jogo">Jogo/kit</option></select></Field>
      <Field label="Tamanho ou especificação"><input value={selectedItem?.size ?? ''} readOnly className={`${inputClass} bg-slate-50`} placeholder="Definido no catálogo" /></Field>
      <Field label="Estoque mínimo"><input name="minimumQuantity" type="number" min="0" step="0.01" placeholder="Manter o atual" className={inputClass} /></Field>
      <div className="sm:col-span-2"><Field label="Observação"><input name="note" placeholder="Ex.: troca de óleo da moto placa ABC1D23" className={inputClass} /></Field></div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" onClick={onClose} className="min-h-10 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button><button disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}Salvar movimentação</button></div>
    </form>
  </ModalShell>
  );
};

const StockEditModal: React.FC<{
  row: UniformInventoryRow;
  franchiseName: string;
  saving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}> = ({ row, franchiseName, saving, onClose, onSubmit }) => {
  const [location, setLocation] = useState(row.location);
  const [category, setCategory] = useState<InventoryCategory>(row.category);
  const updateLocation = (nextLocation: 'ARMARIO' | 'OFICINA' | 'MAQUINAS') => setLocation(nextLocation);

  return <ModalShell title="Corrigir item" subtitle={`${franchiseName} · ajuste o cadastro ou o saldo`} onClose={onClose}>
    <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
      <Field label="Nome do item"><input required name="item" maxLength={160} defaultValue={row.item} className={inputClass} /></Field>
      <Field label="Local"><select name="location" value={location} onChange={(event) => updateLocation(event.target.value as 'ARMARIO' | 'OFICINA' | 'MAQUINAS')} className={inputClass}><option value="ARMARIO">Armário</option><option value="OFICINA">Oficina</option><option value="MAQUINAS">Máquinas</option></select></Field>
      <Field label="Categoria"><select name="category" value={category} onChange={(event) => setCategory(event.target.value as InventoryCategory)} className={inputClass}><option value="PATRIMONIO">Uso geral e fardamento</option><option value="EQUIPAMENTOS">Equipamentos e acessórios</option><option value="MANUTENCAO_VEICULOS">Peças e manutenção</option></select></Field>
      <Field label="Tamanho ou especificação"><input name="size" maxLength={80} defaultValue={row.size} placeholder="Sem especificação" className={inputClass} /></Field>
      <Field label="Unidade"><input required name="unit" maxLength={16} defaultValue={row.unit} placeholder="Ex.: un, par, L" className={inputClass} /></Field>
      <Field label="Estoque mínimo"><input required name="minimumQuantity" type="number" min="0" step="0.01" defaultValue={row.minimumQuantity} className={inputClass} /></Field>
      <Field label="Saldo atual"><input required name="quantity" type="number" min="0" step="0.01" defaultValue={row.quantityAvailable} className={inputClass} /></Field>
      <div className="rounded-xl bg-emerald-50 px-3.5 py-3 text-xs leading-5 text-emerald-950 sm:col-span-2">Se você alterar o saldo, a correção ficará registrada no histórico do estoque.</div>
      <div className="sm:col-span-2"><Field label="Motivo da correção"><input name="note" maxLength={300} placeholder="Ex.: nome digitado incorretamente" className={inputClass} /></Field></div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" onClick={onClose} className="min-h-10 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button><button disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}Salvar correção</button></div>
    </form>
  </ModalShell>;
};

const AssetModal: React.FC<{
  asset: FranchiseAsset | null; franchises: Franchise[]; agents: UserAgent[]; franchiseId: string; canChooseFranchise: boolean;
  saving: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}> = ({ asset, franchises, agents, franchiseId, canChooseFranchise, saving, onClose, onSubmit }) => {
  const defaultFranchise = asset?.franchiseId ?? franchiseId;
  const [chosenFranchise, setChosenFranchise] = useState(defaultFranchise);
  const people = agents.filter((agent) => agent.franchiseId === chosenFranchise);
  return <ModalShell title={asset ? 'Editar patrimônio' : 'Cadastrar patrimônio'} subtitle="Registre um bem individual e quem está responsável por ele." onClose={onClose}>
    <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
      <Field label="Nome do bem"><input required name="name" defaultValue={asset?.name ?? ''} placeholder="Ex.: Notebook Lenovo" className={inputClass} /></Field>
      <Field label="Tipo"><select name="category" defaultValue={asset?.category ?? 'INFORMATICA'} className={inputClass}><option value="INFORMATICA">Informática</option><option value="CELULAR">Celular</option><option value="MOBILIARIO">Mobiliário</option><option value="FARDAMENTO">Fardamento</option><option value="OUTRO">Outro</option></select></Field>
      {canChooseFranchise ? <Field label="Franquia"><select required name="franchiseId" value={chosenFranchise} onChange={(event) => setChosenFranchise(event.target.value)} className={inputClass}><option value="" disabled>Selecione</option>{franchises.map((franchise) => <option key={franchise.id} value={franchise.id}>{franchise.name}</option>)}</select></Field> : <input type="hidden" name="franchiseId" value={defaultFranchise} />}
      <Field label="Situação"><select name="status" defaultValue={asset?.status ?? 'EM_ESTOQUE'} className={inputClass}>{Object.entries(assetStatusName).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></Field>
      <Field label="Etiqueta patrimonial"><input name="assetTag" defaultValue={asset?.assetTag ?? ''} placeholder="Opcional" className={inputClass} /></Field>
      <Field label="Número de série"><input name="serialNumber" defaultValue={asset?.serialNumber ?? ''} placeholder="Opcional" className={inputClass} /></Field>
      <Field label="Responsável"><select name="assignedTo" defaultValue={asset?.assignedTo ?? ''} className={inputClass}><option value="">Sem responsável</option>{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
      <Field label="Localização"><input name="location" defaultValue={asset?.location ?? ''} placeholder="Ex.: Escritório, sala 2" className={inputClass} /></Field>
      <Field label="Data de aquisição"><input name="acquiredAt" type="date" defaultValue={asset?.acquiredAt ?? ''} className={inputClass} /></Field>
      <div className="sm:col-span-2"><Field label="Observações"><textarea name="notes" rows={2} defaultValue={asset?.notes ?? ''} className={`${inputClass} py-2.5`} /></Field></div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" onClick={onClose} className="min-h-10 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button><button disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}{asset ? 'Salvar alterações' : 'Cadastrar bem'}</button></div>
    </form>
  </ModalShell>;
};

type CatalogImportRow = {
  rowNumber: number; item: string; category: InventoryCategory; size: string; unit: string;
  trackArmario: boolean; trackOficina: boolean; trackMaquinas: boolean; issue: string;
};

const normalizeHeader = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const InventoryImportModal: React.FC<{
  saving: boolean; onClose: () => void; onImport: (rows: CatalogImportRow[]) => Promise<void>;
}> = ({ saving, onClose, onImport }) => {
  const [rows, setRows] = useState<CatalogImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const getField = (source: Record<string, unknown>, aliases: string[]) => {
    const wanted = aliases.map(normalizeHeader);
    const key = Object.keys(source).find((candidate) => wanted.some((alias) => normalizeHeader(candidate) === alias || normalizeHeader(candidate).startsWith(alias)));
    return key ? source[key] : '';
  };
  const yes = (value: unknown) => ['sim', 's', 'yes', '1', 'true', 'x'].includes(normalizeHeader(value));
  const parseFile = async (file?: File) => {
    if (!file) return;
    setParseError(''); setRows([]); setFileName(file.name);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      const parsedRows = data.map((source, index): CatalogImportRow => {
        const item = String(getField(source, ['Item', 'Produto', 'Nome', 'Descrição', 'Bem']) ?? '').trim();
        const rawCategory = normalizeHeader(getField(source, ['Categoria', 'Tipo']));
        const category: InventoryCategory = rawCategory.includes('peca') || rawCategory.includes('oficina') || rawCategory.includes('oleo') || rawCategory.includes('lubrific')
          ? 'MANUTENCAO_VEICULOS' : rawCategory.includes('equip') || rawCategory.includes('maquina') || rawCategory.includes('acessor') || rawCategory.includes('veiculo')
            ? 'EQUIPAMENTOS' : 'PATRIMONIO';
        const trackArmario = yes(getField(source, ['Armário?', 'Armário', 'Incluir Armário']));
        const trackOficina = yes(getField(source, ['Oficina?', 'Oficina', 'Incluir Oficina']));
        const trackMaquinas = yes(getField(source, ['Máquinas?', 'Máquinas', 'Maquinas', 'Incluir Máquinas']));
        const hasAreaColumns = Object.keys(source).some((key) => ['armario', 'oficina', 'maquinas'].some((prefix) => normalizeHeader(key).startsWith(prefix)));
        const legacyArmario = rawCategory.includes('manut') || rawCategory.includes('peca') || rawCategory.includes('oficina') || rawCategory.includes('veiculo') ? false : true;
        const issue = !item ? 'Informe o nome do item.' : !rawCategory ? 'Informe a categoria.'
          : hasAreaColumns && !trackArmario && !trackOficina && !trackMaquinas ? 'Marque pelo menos uma área onde o item é utilizado.'
            : '';
        return {
          rowNumber: index + 2, item, category, size: String(getField(source, ['Tamanho', 'Grade']) ?? '').trim(),
          unit: String(getField(source, ['Unidade', 'Medida']) ?? '').trim() || 'un',
          trackArmario: hasAreaColumns ? trackArmario : legacyArmario,
          trackOficina: hasAreaColumns ? trackOficina : !legacyArmario, trackMaquinas, issue,
        };
      }).filter((row) => row.item || row.issue);
      const deduplicated = new Map<string, CatalogImportRow>();
      parsedRows.forEach((row) => {
        const key = `${normalizeHeader(row.item)}|${row.category}|${normalizeHeader(row.size)}|${normalizeHeader(row.unit)}`;
        const existing = deduplicated.get(key);
        if (!existing) deduplicated.set(key, row);
        else {
          existing.trackArmario ||= row.trackArmario;
          existing.trackOficina ||= row.trackOficina;
          existing.trackMaquinas ||= row.trackMaquinas;
          if (row.issue && !existing.issue) existing.issue = row.issue;
        }
      });
      const parsed = [...deduplicated.values()];
      if (!data.length) setParseError('A primeira aba está vazia ou não contém uma linha de cabeçalho.');
      else if (!parsed.length) setParseError('Nenhum item foi encontrado na planilha.');
      else setRows(parsed);
    } catch { setParseError('Não consegui ler esse arquivo. Use Excel (.xlsx/.xls) ou CSV.'); }
  };
  const validRows = rows.filter((row) => !row.issue);
  return <ModalShell title="Importar catálogo geral" subtitle="Cadastre a descrição e categoria de cada item uma única vez. Os saldos começam em zero para as franquias." onClose={onClose}>
    <div className="space-y-4 p-5 sm:p-7">
      <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50 px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-100"><Upload className="h-4 w-4" />{fileName || 'Escolher Excel ou CSV'}<input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(event) => void parseFile(event.target.files?.[0])} /></label>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs leading-relaxed text-slate-500">Informe nome, categoria e as áreas de uso; não precisa preencher franquia nem quantidade. Depois cada unidade atualiza seu saldo.</p><a href="/templates/modelo-catalogo-itens.xlsx" download className="shrink-0 text-xs font-bold text-emerald-800 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-950">Baixar planilha modelo</a></div>
      {parseError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{parseError}</p>}
      {rows.length > 0 && <div className="max-h-72 overflow-auto rounded-xl border border-slate-200"><table className="w-full min-w-[620px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-600"><tr><th className="p-2.5">Linha</th><th className="p-2.5">Item</th><th className="p-2.5">Categoria</th><th className="p-2.5">Áreas</th><th className="p-2.5">Validação</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.rowNumber} className={row.issue ? 'bg-amber-50' : ''}><td className="p-2.5">{row.rowNumber}</td><td className="max-w-48 truncate p-2.5 font-semibold">{row.item || '—'}</td><td className="p-2.5">{categoryName[row.category]}</td><td className="p-2.5">{[row.trackArmario && 'Armário', row.trackOficina && 'Oficina', row.trackMaquinas && 'Máquinas'].filter(Boolean).join(', ') || '—'}</td><td className="p-2.5">{row.issue || 'Pronto'}</td></tr>)}</tbody></table></div>}
      {rows.length > 0 && <p className="text-sm font-semibold text-slate-700">{validRows.length} linha(s) pronta(s){rows.length - validRows.length ? ` · ${rows.length - validRows.length} com erro (serão ignoradas)` : ''}.</p>}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} className="min-h-10 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button><button type="button" disabled={saving || !validRows.length} onClick={() => void onImport(validRows)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}Importar {validRows.length || ''} linha(s)</button></div>
    </div>
  </ModalShell>;
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
