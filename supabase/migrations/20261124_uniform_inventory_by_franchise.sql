-- Inventory by operation, split into equipment, vehicle maintenance, and assets.
-- Apply once to the Hermes Supabase project before using the inventory controls.

alter table public.profiles
  add column if not exists uniform_status text not null default 'EM_USO'
  check (uniform_status in ('EM_USO', 'PRECISA_TROCAR', 'SOLICITADA', 'ENTREGUE'));

alter table public.agent_equipment
  add column if not exists polo text;

create table if not exists public.uniform_inventory (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  category text not null default 'PATRIMONIO' check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')),
  item text not null check (length(trim(item)) > 0),
  size text not null default '',
  quantity_available integer not null default 0 check (quantity_available >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.uniform_requests (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  agent_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'PATRIMONIO' check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')),
  item text not null check (length(trim(item)) > 0),
  size text not null default '',
  quantity integer not null check (quantity > 0),
  note text not null default '',
  status text not null default 'SOLICITADO' check (status in ('SOLICITADO', 'ENTREGUE', 'CANCELADO')),
  requested_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  fulfilled_by uuid references auth.users(id),
  fulfilled_at timestamptz
);

create table if not exists public.uniform_withdrawals (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  agent_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'PATRIMONIO' check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')),
  item text not null,
  size text not null default '',
  quantity integer not null check (quantity > 0),
  request_id uuid unique references public.uniform_requests(id),
  withdrawn_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- Keep the category fields and uniqueness rule compatible if the earlier
-- uniform-only version of this migration was installed in a development DB.
alter table public.uniform_inventory
  add column if not exists category text not null default 'PATRIMONIO'
  check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO'));
alter table public.uniform_requests
  add column if not exists category text not null default 'PATRIMONIO'
  check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO'));
alter table public.uniform_withdrawals
  add column if not exists category text not null default 'PATRIMONIO'
  check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO'));

alter table public.uniform_inventory
  drop constraint if exists uniform_inventory_franchise_id_item_size_key;
create unique index if not exists uniform_inventory_franchise_category_item_size_uidx
  on public.uniform_inventory(franchise_id, category, item, size);

create index if not exists uniform_inventory_franchise_idx on public.uniform_inventory(franchise_id, category);
create index if not exists uniform_requests_agent_idx on public.uniform_requests(agent_id, created_at desc);
create index if not exists uniform_withdrawals_agent_idx on public.uniform_withdrawals(agent_id, created_at desc);

alter table public.uniform_inventory enable row level security;
alter table public.uniform_requests enable row level security;
alter table public.uniform_withdrawals enable row level security;

drop policy if exists "Signed in users can view uniform inventory" on public.uniform_inventory;
drop policy if exists "Admins manage uniform inventory" on public.uniform_inventory;
drop policy if exists "Users view relevant uniform requests" on public.uniform_requests;
drop policy if exists "Users view relevant uniform withdrawals" on public.uniform_withdrawals;

create policy "Signed in users can view uniform inventory"
  on public.uniform_inventory for select to authenticated using (
    exists (
      select 1 from public.profiles actor
      where actor.id = auth.uid()
        and (actor.role = 'ADMIN' or actor.franchise_id = uniform_inventory.franchise_id)
    )
  );
create policy "Admins manage uniform inventory"
  on public.uniform_inventory for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));

create policy "Users view relevant uniform requests"
  on public.uniform_requests for select to authenticated using (
    agent_id = auth.uid()
    or exists (
      select 1 from public.profiles actor
      where actor.id = auth.uid()
        and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = uniform_requests.franchise_id))
    )
  );
create policy "Users view relevant uniform withdrawals"
  on public.uniform_withdrawals for select to authenticated using (
    agent_id = auth.uid()
    or exists (
      select 1 from public.profiles actor
      where actor.id = auth.uid()
        and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = uniform_withdrawals.franchise_id))
    )
  );

grant select on public.uniform_inventory, public.uniform_requests, public.uniform_withdrawals to authenticated;

create or replace function public.add_uniform_stock(
  p_franchise_id uuid,
  p_category text,
  p_item text,
  p_size text,
  p_quantity integer
) returns integer
language plpgsql security definer set search_path = public, auth
as $$
declare v_available integer;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'ADMIN') then
    raise exception 'Apenas administradores podem adicionar itens ao estoque da operação.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or length(trim(coalesce(p_item, ''))) = 0
    or p_category is null or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO') then
    raise exception 'Informe grupo, item e quantidade válida.' using errcode = '22023';
  end if;
  insert into public.uniform_inventory (franchise_id, category, item, size, quantity_available)
  values (p_franchise_id, p_category, trim(p_item), trim(coalesce(p_size, '')), p_quantity)
  on conflict (franchise_id, category, item, size) do update
    set quantity_available = public.uniform_inventory.quantity_available + excluded.quantity_available,
        updated_at = now()
  returning quantity_available into v_available;
  return v_available;
end;
$$;

create or replace function public.create_uniform_request(
  p_franchise_id uuid,
  p_agent_id uuid,
  p_category text,
  p_item text,
  p_size text,
  p_quantity integer,
  p_note text default ''
) returns uuid
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_request_id uuid;
  v_actor public.profiles%rowtype;
  v_agent public.profiles%rowtype;
begin
  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_agent from public.profiles where id = p_agent_id;
  if v_actor.id is null or v_agent.id is null then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  if v_agent.franchise_id is distinct from p_franchise_id then raise exception 'O agente não pertence a esta operação.' using errcode = '22023'; end if;
  if not (v_actor.role = 'ADMIN' or v_actor.id = p_agent_id or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = p_franchise_id)) then
    raise exception 'Sem permissão para solicitar item para este agente.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or length(trim(coalesce(p_item, ''))) = 0
    or p_category is null or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO') then
    raise exception 'Informe grupo, item e quantidade válida.' using errcode = '22023';
  end if;
  insert into public.uniform_requests (franchise_id, agent_id, category, item, size, quantity, note, requested_by)
  values (p_franchise_id, p_agent_id, p_category, trim(p_item), trim(coalesce(p_size, '')), p_quantity, trim(coalesce(p_note, '')), auth.uid())
  returning id into v_request_id;
  if p_category = 'PATRIMONIO' and lower(trim(p_item)) in ('camisa polo', 'jaqueta', 'calça', 'calca') then
    update public.profiles set uniform_status = 'SOLICITADA' where id = p_agent_id;
  end if;
  return v_request_id;
end;
$$;

create or replace function public.fulfill_uniform_request(p_request_id uuid)
returns void
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_request public.uniform_requests%rowtype;
  v_actor public.profiles%rowtype;
  v_agent public.profiles%rowtype;
  v_inventory public.uniform_inventory%rowtype;
begin
  select * into v_request from public.uniform_requests where id = p_request_id for update;
  if v_request.id is null then raise exception 'Solicitação não encontrada.' using errcode = 'P0002'; end if;
  if v_request.status <> 'SOLICITADO' then raise exception 'Esta solicitação já foi atendida ou cancelada.' using errcode = '22023'; end if;
  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_agent from public.profiles where id = v_request.agent_id;
  if not (v_actor.role = 'ADMIN' or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = v_request.franchise_id)) then
    raise exception 'Sem permissão para entregar este item.' using errcode = '42501';
  end if;
  select * into v_inventory from public.uniform_inventory
    where franchise_id = v_request.franchise_id and category = v_request.category and item = v_request.item and size = v_request.size
    for update;
  if v_inventory.id is null then raise exception 'Não há este item/tamanho no estoque da operação.' using errcode = 'P0001'; end if;
  if v_inventory.quantity_available < v_request.quantity then raise exception 'Estoque insuficiente. Disponível: %.', v_inventory.quantity_available using errcode = 'P0001'; end if;
  update public.uniform_inventory
    set quantity_available = quantity_available - v_request.quantity, updated_at = now()
    where id = v_inventory.id;
  insert into public.uniform_withdrawals (franchise_id, agent_id, category, item, size, quantity, request_id, withdrawn_by)
  values (v_request.franchise_id, v_request.agent_id, v_request.category, v_request.item, v_request.size, v_request.quantity, v_request.id, auth.uid());
  update public.uniform_requests set status = 'ENTREGUE', fulfilled_by = auth.uid(), fulfilled_at = now() where id = v_request.id;
  if v_request.category = 'PATRIMONIO' and lower(trim(v_request.item)) in ('camisa polo', 'jaqueta', 'calça', 'calca') then
    update public.profiles set uniform_status = 'ENTREGUE' where id = v_request.agent_id;
  end if;
end;
$$;

create or replace function public.set_agent_uniform_status(p_agent_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_actor public.profiles%rowtype;
  v_agent public.profiles%rowtype;
begin
  if p_status not in ('EM_USO', 'PRECISA_TROCAR', 'SOLICITADA', 'ENTREGUE') then raise exception 'Status inválido.' using errcode = '22023'; end if;
  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_agent from public.profiles where id = p_agent_id;
  if not (v_actor.role = 'ADMIN' or v_actor.id = p_agent_id or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = v_agent.franchise_id)) then
    raise exception 'Sem permissão para alterar o status da farda.' using errcode = '42501';
  end if;
  update public.profiles set uniform_status = p_status where id = p_agent_id;
end;
$$;

revoke all on function public.add_uniform_stock(uuid, text, text, text, integer) from public, anon;
revoke all on function public.create_uniform_request(uuid, uuid, text, text, text, integer, text) from public, anon;
revoke all on function public.fulfill_uniform_request(uuid) from public, anon;
revoke all on function public.set_agent_uniform_status(uuid, text) from public, anon;
grant execute on function public.add_uniform_stock(uuid, text, text, text, integer) to authenticated;
grant execute on function public.create_uniform_request(uuid, uuid, text, text, text, integer, text) to authenticated;
grant execute on function public.fulfill_uniform_request(uuid) to authenticated;
grant execute on function public.set_agent_uniform_status(uuid, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'uniform_inventory') then
    alter publication supabase_realtime add table public.uniform_inventory;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'uniform_requests') then
    alter publication supabase_realtime add table public.uniform_requests;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'uniform_withdrawals') then
    alter publication supabase_realtime add table public.uniform_withdrawals;
  end if;
end;
$$;
