import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Boxes, Building2, Check, CircleAlert,
  ClipboardList, Clock3, Laptop, LoaderCircle, Package, Plus, Search, Smartphone,
  Wrench, X,
} from 'lucide-react';
import type { Franchise, Machine, UserAgent } from '../types';
import {
  createFranchiseAsset, fetchFranchiseAssets, fetchFranchiseAssetMovements,
  fetchFranchiseInventoryMovements, fetchUniformInventory, recordFranchiseInventoryMovement,
  subscribeFranchiseInventoryChanges, updateFranchiseAsset,
} from '../services/api';
import type {
  FranchiseAsset, FranchiseAssetMovement, FranchiseAssetStatus, FranchiseInventoryMovement,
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
  franchises: Array<{ id: string; name: string; quantity: number; minimum: number }>;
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
  const normalizedItem = item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  if (normalizedItem.includes('camis') || normalizedItem.includes('polo')) {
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
  const [stockMovements, setStockMovements] = useState<FranchiseInventoryMovement[]>([]);
  const [assets, setAssets] = useState<FranchiseAsset[]>([]);
  const [assetMovements, setAssetMovements] = useState<FranchiseAssetMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [showStockForm, setShowStockForm] = useState(false);
  const [editingAsset, setEditingAsset] = useState<FranchiseAsset | null>(null);
  const [showAssetForm, setShowAssetForm] = useState(false);

  const visibleFranchises = useMemo(
    () => (isAdmin ? franchises : franchises.filter((franchise) => franchise.id === currentUser.franchiseId)),
    [currentUser.franchiseId, franchises, isAdmin],
  );
  const selectedFranchise = visibleFranchises.find((franchise) => franchise.id === franchiseFilter);
  const isGroupView = isAdmin && franchiseFilter === 'TODAS';

  const reload = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      fetchUniformInventory(), fetchFranchiseInventoryMovements(), fetchFranchiseAssets(), fetchFranchiseAssetMovements(),
    ]);
    if (results[0].status === 'fulfilled') setStock(results[0].value);
    if (results[1].status === 'fulfilled') setStockMovements(results[1].value);
    if (results[2].status === 'fulfilled') setAssets(results[2].value);
    if (results[3].status === 'fulfilled') setAssetMovements(results[3].value);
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

  const stockLocation = section === 'OFICINA' ? 'OFICINA' : 'ARMARIO';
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
      current.franchises.push({ id: row.franchiseId, name: franchise?.name ?? 'Franquia', quantity: row.quantityAvailable, minimum: row.minimumQuantity });
      grouped.set(key, current);
    });
    return [...grouped.values()].sort((a, b) => a.item.localeCompare(b.item, 'pt-BR'));
  }, [franchises, scopedStock]);

  const scopedAssets = useMemo(() => assets.filter((asset) =>
    (isGroupView || asset.franchiseId === franchiseFilter)
    && `${asset.name} ${asset.category} ${asset.assetTag} ${asset.serialNumber}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')),
  ), [assets, franchiseFilter, isGroupView, search]);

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
      setNotice(`${movementName[movementType]} registrada no ${stockLocation === 'ARMARIO' ? 'Armário' : 'Oficina'}.`);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível registrar a movimentação.');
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
    <div className="space-y-5 pb-10">
      <section className="relative overflow-hidden rounded-[28px] bg-[#123b2e] px-5 py-6 text-white shadow-xl shadow-emerald-950/10 sm:px-8 sm:py-8">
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
                <select id="inventory-franchise" value={franchiseFilter} onChange={(event) => setFranchiseFilter(event.target.value)} className="min-h-11 w-full rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-emerald-200">
                  <option value="TODAS" className="text-slate-900">Grupo SCL · todas as franquias</option>
                  {visibleFranchises.map((franchise) => <option className="text-slate-900" key={franchise.id} value={franchise.id}>{franchise.name}</option>)}
                </select>
              ) : (
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-semibold"><Building2 className="h-4 w-4 text-emerald-200" />{currentUser.franchiseName}</div>
              )}
            </div>
            <div className="relative min-w-52">
              <label htmlFor="inventory-search" className="mb-1.5 block text-xs font-semibold text-emerald-100">Buscar item</label>
              <Search className="absolute bottom-3 left-3 h-4 w-4 text-emerald-100/70" />
              <input id="inventory-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nome, etiqueta ou série" className="min-h-11 w-full rounded-xl border border-white/20 bg-white/10 pl-9 pr-3 text-sm text-white outline-none placeholder:text-emerald-100/60 focus:ring-2 focus:ring-emerald-200" />
            </div>
          </div>
        </div>
      </section>

      <nav aria-label="Áreas de estoque e patrimônio" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {SECTION_LIST.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => { setSection(id); setSearch(''); }} aria-current={section === id ? 'page' : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${section === id ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </nav>

      {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"><span className="flex items-center gap-2"><Check className="h-4 w-4" />{notice}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice('')}><X className="h-4 w-4" /></button></div>}
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"><span className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{error}</span><button type="button" onClick={() => void reload()} className="min-h-9 rounded-lg border border-amber-300 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100">Tentar novamente</button></div>}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard label={section === 'MAQUINAS' ? 'Máquinas na unidade' : section === 'PATRIMONIO' ? 'Bens cadastrados' : 'Saldos por franquia'} value={loading ? '—' : section === 'MAQUINAS' ? totalMachineCount : section === 'PATRIMONIO' ? scopedAssets.length : stockCount} note={groupLabel} icon={section === 'OFICINA' ? Wrench : section === 'PATRIMONIO' ? Laptop : Package} />
        <SummaryCard label={section === 'PATRIMONIO' ? 'Em uso' : 'Franquias com saldo'} value={loading ? '—' : section === 'PATRIMONIO' ? inUseAssets : new Set(scopedStock.filter((row) => row.quantityAvailable > 0).map((row) => row.franchiseId)).size} note={isGroupView ? 'Visão consolidada' : 'Unidade selecionada'} icon={section === 'PATRIMONIO' ? Smartphone : Building2} />
        <SummaryCard label={section === 'MAQUINAS' ? 'Em manutenção' : section === 'PATRIMONIO' ? 'Em manutenção' : 'Abaixo do mínimo'} value={loading ? '—' : section === 'MAQUINAS' ? scopedMachines.filter((machine) => machine.status === 'MANUTENCAO').length : section === 'PATRIMONIO' ? scopedAssets.filter((asset) => asset.status === 'MANUTENCAO').length : lowStockCount} note={section === 'MAQUINAS' ? 'Máquinas POS' : 'Por item e franquia'} icon={section === 'MAQUINAS' || section === 'PATRIMONIO' ? Wrench : CircleAlert} />
      </section>

      {section === 'MAQUINAS' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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

      {(section === 'ARMARIO' || section === 'OFICINA') && <>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-lg font-extrabold text-slate-900">{section === 'ARMARIO' ? 'Armário da franquia' : 'Oficina da franquia'}</h2><p className="mt-1 text-sm text-slate-500">{isGroupView ? 'Saldos somados do grupo, com a posição de cada franquia disponível em cada item.' : `Saldo e movimentações do ${section === 'ARMARIO' ? 'Armário' : 'estoque da Oficina'} de ${groupLabel}.`}</p></div>
            <button type="button" onClick={() => setShowStockForm(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800"><Plus className="h-4 w-4" />Registrar movimentação</button>
          </div>
          {loading ? <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5" aria-label="Carregando itens do estoque">{Array.from({ length: 4 }, (_, index) => <div key={index} className="overflow-hidden rounded-2xl border border-slate-200"><div className="aspect-[4/3] animate-pulse bg-slate-100" /><div className="space-y-3 p-4"><div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" /><div className="h-5 w-2/3 animate-pulse rounded bg-slate-100" /><div className="h-10 animate-pulse rounded bg-slate-50" /></div></div>)}</div> : aggregatedStock.length ? (
            <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-5">
              {aggregatedStock.map((row) => {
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
                    <div className="min-h-[3.4rem]">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800">{categoryName[row.category]}</p>
                      <h3 className="mt-1 text-base font-extrabold leading-tight text-slate-900">{row.item}</h3>
                      {row.size && <p className="mt-1 text-xs font-medium text-slate-500">Tamanho · {row.size}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                      <div><p className="text-[11px] font-semibold text-slate-500">Saldo</p><p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">{row.quantity}<span className="ml-1 text-xs font-semibold text-slate-500">{row.unit}</span></p></div>
                      <div className="text-right"><p className="text-[11px] font-semibold text-slate-500">Mínimo</p><p className="mt-0.5 text-xl font-bold tabular-nums text-slate-700">{row.minimum}<span className="ml-1 text-xs font-semibold text-slate-500">{row.unit}</span></p></div>
                    </div>
                    {isGroupView && row.franchises.length > 0 && <div className="space-y-1.5 border-t border-slate-100 pt-3">
                      {row.franchises.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-slate-600">{entry.name}</span><span className="shrink-0 font-bold tabular-nums text-slate-800">{entry.quantity} {row.unit}</span></div>)}
                    </div>}
                    {isGroupView && row.atRisk > 0 && <p className="text-xs font-semibold text-amber-800">{row.atRisk} franquia(s) abaixo do mínimo</p>}
                  </div>
                </article>;
              })}
            </div>
          ) : <div className="px-5 py-14 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-800"><Package className="h-7 w-7" /></span><p className="mt-4 text-sm font-bold text-slate-800">Ainda não há itens registrados nesta área.</p><p className="mt-1 text-sm text-slate-500">Registre a primeira movimentação para montar o catálogo da franquia.</p></div>}
        </section>
        <MovementHistory movements={scopedStockMovements} franchises={franchises} agents={agents} loading={loading} />
      </>}

      {section === 'PATRIMONIO' && <>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-lg font-extrabold text-slate-900">Bens da franquia</h2><p className="mt-1 text-sm text-slate-500">Cada bem tem cadastro e histórico próprios. No consolidado, os registros continuam ligados à unidade de origem.</p></div>
            <button type="button" onClick={() => { setEditingAsset(null); setShowAssetForm(true); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800"><Plus className="h-4 w-4" />Cadastrar bem</button>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">Bem</th><th className="px-5 py-3 font-bold">Identificação</th><th className="px-5 py-3 font-bold">Franquia e local</th><th className="px-5 py-3 font-bold">Responsável</th><th className="px-5 py-3 font-bold">Situação</th><th className="px-5 py-3" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <LoadingRow columns={6} /> : scopedAssets.map((asset) => <tr key={asset.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3.5"><p className="font-bold text-slate-900">{asset.name}</p><p className="mt-0.5 text-xs text-slate-500">{asset.category}</p></td>
                <td className="px-5 py-3.5 text-slate-600">{asset.assetTag || asset.serialNumber || '—'}</td>
                <td className="px-5 py-3.5 text-slate-600">{franchises.find((franchise) => franchise.id === asset.franchiseId)?.name ?? '—'}{asset.location ? ` · ${asset.location}` : ''}</td>
                <td className="px-5 py-3.5 text-slate-600">{agents.find((agent) => agent.id === asset.assignedTo)?.name ?? '—'}</td>
                <td className="px-5 py-3.5"><StatusPill label={assetStatusName[asset.status]} /></td>
                <td className="px-5 py-3.5 text-right"><button type="button" onClick={() => { setEditingAsset(asset); setShowAssetForm(true); }} className="rounded-lg px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50">Editar</button></td>
              </tr>)}
              {!loading && scopedAssets.length === 0 && <EmptyRow columns={6} message="Nenhum bem cadastrado nesta unidade." />}
            </tbody>
          </table></div>
        </section>
        <AssetMovementHistory movements={scopedAssetMovements} assets={assets} franchises={franchises} loading={loading} />
      </>}

      {showStockForm && <StockMovementModal
        location={stockLocation}
        franchises={visibleFranchises}
        franchiseId={isGroupView ? '' : franchiseFilter}
        canChooseFranchise={isGroupView}
        saving={saving}
        onClose={() => setShowStockForm(false)}
        onSubmit={handleStockMovement}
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
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: number | string; note: string; icon: React.ElementType }> = ({ label, value, note, icon: Icon }) => (
  <article className="flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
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
  location: 'ARMARIO' | 'OFICINA'; franchises: Franchise[]; franchiseId: string; canChooseFranchise: boolean;
  saving: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}> = ({ location, franchises, franchiseId, canChooseFranchise, saving, onClose, onSubmit }) => (
  <ModalShell title={`Movimentar ${location === 'ARMARIO' ? 'Armário' : 'Oficina'}`} subtitle="Registre entrada, saída ou ajuste para uma franquia." onClose={onClose}>
    <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
      {canChooseFranchise && <Field label="Franquia"><select required name="franchiseId" defaultValue="" className={inputClass}><option value="" disabled>Selecione uma franquia</option>{franchises.map((franchise) => <option key={franchise.id} value={franchise.id}>{franchise.name}</option>)}</select></Field>}
      {!canChooseFranchise && <input type="hidden" name="franchiseId" value={franchiseId} />}
      <Field label="Movimentação"><select name="movementType" className={inputClass}><option value="ENTRADA">Entrada</option><option value="SAIDA">Saída</option><option value="AJUSTE">Ajustar saldo</option></select></Field>
      <Field label="Item"><input required name="item" placeholder={location === 'OFICINA' ? 'Ex.: Óleo para moto' : 'Ex.: Camisa polo'} className={inputClass} /></Field>
      <Field label="Categoria"><select name="category" className={inputClass} defaultValue={location === 'OFICINA' ? 'MANUTENCAO_VEICULOS' : 'PATRIMONIO'}>{location === 'OFICINA' ? <option value="MANUTENCAO_VEICULOS">Peças e manutenção</option> : <><option value="PATRIMONIO">Uso geral e fardamento</option><option value="EQUIPAMENTOS">Equipamentos e acessórios</option></>}</select></Field>
      <Field label="Quantidade"><input required name="quantity" type="number" min="0" step="0.01" defaultValue="1" className={inputClass} /></Field>
      <Field label="Unidade"><select name="unit" className={inputClass}><option value="un">Unidade</option><option value="par">Par</option><option value="L">Litro</option><option value="kg">Quilograma</option><option value="jogo">Jogo/kit</option></select></Field>
      <Field label="Tamanho ou especificação"><input name="size" placeholder="Opcional" className={inputClass} /></Field>
      <Field label="Estoque mínimo"><input name="minimumQuantity" type="number" min="0" step="0.01" placeholder="Manter o atual" className={inputClass} /></Field>
      <div className="sm:col-span-2"><Field label="Observação"><input name="note" placeholder="Ex.: troca de óleo da moto placa ABC1D23" className={inputClass} /></Field></div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" onClick={onClose} className="min-h-10 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button><button disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}Salvar movimentação</button></div>
    </form>
  </ModalShell>
);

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

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
