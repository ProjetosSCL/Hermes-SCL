-- Estoques por franquia para armário/oficina e patrimônio individualizado.

alter table public.uniform_inventory
  add column if not exists storage_location text not null default 'ARMARIO',
  add column if not exists unit text not null default 'un',
  add column if not exists minimum_quantity numeric(12,2) not null default 0 check (minimum_quantity >= 0);
alter table public.uniform_inventory
  alter column quantity_available type numeric(12,2) using quantity_available::numeric;

update public.uniform_inventory
set storage_location = case when category = 'MANUTENCAO_VEICULOS' then 'OFICINA' else 'ARMARIO' end;

alter table public.uniform_inventory
  drop constraint if exists uniform_inventory_storage_location_check;
alter table public.uniform_inventory
  add constraint uniform_inventory_storage_location_check check (storage_location in ('ARMARIO', 'OFICINA'));

drop index if exists public.uniform_inventory_franchise_category_item_size_uidx;
create unique index if not exists uniform_inventory_franchise_location_item_uidx
  on public.uniform_inventory(franchise_id, storage_location, category, item, size, unit);
create index if not exists uniform_inventory_location_idx
  on public.uniform_inventory(storage_location, franchise_id, item);

create table if not exists public.franchise_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.uniform_inventory(id) on delete cascade,
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  storage_location text not null check (storage_location in ('ARMARIO', 'OFICINA')),
  category text not null,
  item text not null,
  size text not null default '',
  unit text not null default 'un',
  movement_type text not null check (movement_type in ('ENTRADA', 'SAIDA', 'AJUSTE')),
  quantity_delta numeric(12,2) not null,
  balance_before numeric(12,2) not null,
  balance_after numeric(12,2) not null,
  note text not null default '',
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists franchise_inventory_movements_franchise_idx
  on public.franchise_inventory_movements(franchise_id, created_at desc);
create index if not exists franchise_inventory_movements_location_idx
  on public.franchise_inventory_movements(storage_location, created_at desc);

alter table public.franchise_inventory_movements enable row level security;
drop policy if exists "Relevant users view franchise stock movements" on public.franchise_inventory_movements;
create policy "Relevant users view franchise stock movements"
  on public.franchise_inventory_movements for select to authenticated using (
    exists (
      select 1 from public.profiles actor
      where actor.id = auth.uid()
        and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = franchise_inventory_movements.franchise_id))
    )
  );
grant select on public.franchise_inventory_movements to authenticated;

create or replace function public.log_franchise_inventory_movement()
returns trigger
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_before numeric(12,2) := 0;
  v_delta numeric(12,2);
  v_type text;
begin
  if tg_op = 'INSERT' then
    v_delta := new.quantity_available;
    v_type := coalesce(nullif(current_setting('app.inventory_movement_type', true), ''), 'ENTRADA');
  else
    v_before := old.quantity_available;
    v_delta := new.quantity_available - old.quantity_available;
    if v_delta = 0 then return new; end if;
    v_type := coalesce(nullif(current_setting('app.inventory_movement_type', true), ''), case when v_delta > 0 then 'ENTRADA' else 'SAIDA' end);
  end if;

  insert into public.franchise_inventory_movements (
    inventory_id, franchise_id, storage_location, category, item, size, unit,
    movement_type, quantity_delta, balance_before, balance_after, note, actor_id
  ) values (
    new.id, new.franchise_id, new.storage_location, new.category, new.item, new.size, new.unit,
    v_type, abs(v_delta), v_before, new.quantity_available,
    coalesce(nullif(current_setting('app.inventory_movement_note', true), ''), ''), auth.uid()
  );
  return new;
end;
$$;

drop trigger if exists uniform_inventory_movement_log on public.uniform_inventory;
create trigger uniform_inventory_movement_log
  after insert or update of quantity_available on public.uniform_inventory
  for each row execute function public.log_franchise_inventory_movement();

create or replace function public.record_franchise_inventory_movement(
  p_franchise_id uuid,
  p_location text,
  p_category text,
  p_item text,
  p_size text,
  p_unit text,
  p_minimum_quantity numeric,
  p_movement_type text,
  p_quantity numeric,
  p_note text default ''
) returns numeric
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_actor public.profiles%rowtype;
  v_inventory public.uniform_inventory%rowtype;
  v_quantity numeric(12,2);
begin
  select * into v_actor from public.profiles where id = auth.uid();
  if v_actor.id is null then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  if not (v_actor.role = 'ADMIN' or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = p_franchise_id)) then
    raise exception 'Sem permissão para movimentar o estoque desta franquia.' using errcode = '42501';
  end if;
  if p_franchise_id is null or p_location is null or p_location not in ('ARMARIO', 'OFICINA')
    or p_category is null or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')
    or (p_location = 'OFICINA' and p_category <> 'MANUTENCAO_VEICULOS')
    or (p_location = 'ARMARIO' and p_category = 'MANUTENCAO_VEICULOS')
    or (p_location = 'ARMARIO' and p_category = 'EQUIPAMENTOS' and lower(trim(coalesce(p_item, ''))) = 'pos')
    or length(trim(coalesce(p_item, ''))) = 0 or length(trim(coalesce(p_unit, ''))) = 0
    or (p_minimum_quantity is not null and p_minimum_quantity < 0) or p_quantity is null
    or (p_quantity < 0 or (p_quantity = 0 and p_movement_type <> 'AJUSTE'))
    or p_movement_type is null or p_movement_type not in ('ENTRADA', 'SAIDA', 'AJUSTE') then
    raise exception 'Confira o local, item, unidade e quantidade.' using errcode = '22023';
  end if;

  perform set_config('app.inventory_movement_type', p_movement_type, true);
  perform set_config('app.inventory_movement_note', trim(coalesce(p_note, '')), true);

  select * into v_inventory from public.uniform_inventory
  where franchise_id = p_franchise_id and storage_location = p_location and category = p_category
    and item = trim(p_item) and size = trim(coalesce(p_size, '')) and unit = trim(p_unit)
  for update;

  if v_inventory.id is null then
    if p_movement_type = 'AJUSTE' and p_quantity = 0 then raise exception 'Informe o primeiro saldo do item.' using errcode = '22023'; end if;
    if p_movement_type = 'SAIDA' then raise exception 'Este item ainda não tem saldo no estoque.' using errcode = 'P0001'; end if;
    v_quantity := case when p_movement_type = 'AJUSTE' then p_quantity else p_quantity end;
    insert into public.uniform_inventory (franchise_id, storage_location, category, item, size, unit, quantity_available, minimum_quantity)
    values (p_franchise_id, p_location, p_category, trim(p_item), trim(coalesce(p_size, '')), trim(p_unit), v_quantity, coalesce(p_minimum_quantity, 0))
    returning * into v_inventory;
  else
    if p_movement_type = 'SAIDA' and v_inventory.quantity_available < p_quantity then
      raise exception 'Saldo insuficiente. Disponível: %.', v_inventory.quantity_available using errcode = 'P0001';
    end if;
    v_quantity := case
      when p_movement_type = 'ENTRADA' then v_inventory.quantity_available + p_quantity
      when p_movement_type = 'SAIDA' then v_inventory.quantity_available - p_quantity
      else p_quantity
    end;
    update public.uniform_inventory set quantity_available = v_quantity,
      minimum_quantity = coalesce(p_minimum_quantity, minimum_quantity), updated_at = now()
    where id = v_inventory.id;
  end if;

  return v_quantity;
end;
$$;

-- Preserve the existing fardamento intake flow while targeting the new unique key.
create or replace function public.add_uniform_stock(
  p_franchise_id uuid, p_category text, p_item text, p_size text, p_quantity integer
) returns integer
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'ADMIN') then
    raise exception 'Apenas administradores podem adicionar itens ao estoque da operação.' using errcode = '42501';
  end if;
  return public.record_franchise_inventory_movement(
    p_franchise_id,
    case when p_category = 'MANUTENCAO_VEICULOS' then 'OFICINA' else 'ARMARIO' end,
    p_category, p_item, p_size, 'un', 0, 'ENTRADA', p_quantity, ''
  )::integer;
end;
$$;

create table if not exists public.franchise_assets (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  category text not null default 'OUTRO',
  name text not null check (length(trim(name)) > 0),
  asset_tag text,
  serial_number text,
  status text not null default 'EM_ESTOQUE' check (status in ('EM_ESTOQUE', 'EM_USO', 'MANUTENCAO', 'BAIXADO')),
  assigned_to uuid references public.profiles(id) on delete set null,
  location text not null default '',
  acquired_at date,
  notes text not null default '',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists franchise_assets_tag_unique
  on public.franchise_assets(franchise_id, asset_tag) where asset_tag is not null and length(trim(asset_tag)) > 0;
create index if not exists franchise_assets_franchise_idx on public.franchise_assets(franchise_id, status, name);

create table if not exists public.franchise_asset_movements (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.franchise_assets(id) on delete cascade,
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action text not null check (action in ('CADASTRO', 'ATUALIZACAO')),
  previous_status text,
  new_status text not null,
  previous_assignee uuid references public.profiles(id) on delete set null,
  new_assignee uuid references public.profiles(id) on delete set null,
  previous_data jsonb,
  current_data jsonb not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.franchise_assets enable row level security;
alter table public.franchise_asset_movements enable row level security;
drop policy if exists "Relevant users view franchise assets" on public.franchise_assets;
create policy "Relevant users view franchise assets" on public.franchise_assets
  for select to authenticated using (
    exists (select 1 from public.profiles actor where actor.id = auth.uid()
      and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = franchise_assets.franchise_id)))
  );
drop policy if exists "Franchise leaders manage own assets" on public.franchise_assets;
create policy "Franchise leaders manage own assets" on public.franchise_assets
  for all to authenticated using (
    exists (select 1 from public.profiles actor where actor.id = auth.uid()
      and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = franchise_assets.franchise_id)))
  ) with check (
    exists (select 1 from public.profiles actor where actor.id = auth.uid()
      and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = franchise_assets.franchise_id)))
    and (assigned_to is null or exists (select 1 from public.profiles assignee where assignee.id = assigned_to and assignee.franchise_id = franchise_assets.franchise_id))
  );
drop policy if exists "Relevant users view franchise asset movements" on public.franchise_asset_movements;
create policy "Relevant users view franchise asset movements" on public.franchise_asset_movements
  for select to authenticated using (
    exists (select 1 from public.profiles actor where actor.id = auth.uid()
      and (actor.role = 'ADMIN' or (actor.role = 'LIDER_FRANQUIA' and actor.franchise_id = franchise_asset_movements.franchise_id)))
  );
grant select, insert, update on public.franchise_assets to authenticated;
grant select on public.franchise_asset_movements to authenticated;

create or replace function public.prepare_franchise_asset()
returns trigger
language plpgsql security definer set search_path = public, auth
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.profiles p where p.id = new.assigned_to and p.franchise_id = new.franchise_id
  ) then
    raise exception 'O responsável precisa pertencer à mesma franquia do patrimônio.' using errcode = '22023';
  end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.created_by is null then new.created_by := auth.uid(); end if;
  end if;
  return new;
end;
$$;

create or replace function public.log_franchise_asset_movement()
returns trigger
language plpgsql security definer set search_path = public, auth
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.franchise_asset_movements(asset_id, franchise_id, actor_id, action, new_status, new_assignee, current_data, note)
    values (new.id, new.franchise_id, auth.uid(), 'CADASTRO', new.status, new.assigned_to, to_jsonb(new), new.notes);
  elsif (to_jsonb(old) - 'updated_at') is distinct from (to_jsonb(new) - 'updated_at') then
    insert into public.franchise_asset_movements(asset_id, franchise_id, actor_id, action, previous_status, new_status, previous_assignee, new_assignee, previous_data, current_data, note)
    values (new.id, new.franchise_id, auth.uid(), 'ATUALIZACAO', old.status, new.status, old.assigned_to, new.assigned_to, to_jsonb(old), to_jsonb(new), new.notes);
  end if;
  return null;
end;
$$;

drop trigger if exists franchise_asset_prepare on public.franchise_assets;
create trigger franchise_asset_prepare
  before insert or update on public.franchise_assets
  for each row execute function public.prepare_franchise_asset();
drop trigger if exists franchise_asset_movement_log on public.franchise_assets;
create trigger franchise_asset_movement_log
  after insert or update on public.franchise_assets
  for each row execute function public.log_franchise_asset_movement();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'franchise_inventory_movements') then
    alter publication supabase_realtime add table public.franchise_inventory_movements;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'franchise_assets') then
    alter publication supabase_realtime add table public.franchise_assets;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'franchise_asset_movements') then
    alter publication supabase_realtime add table public.franchise_asset_movements;
  end if;
end;
$$;

revoke all on function public.record_franchise_inventory_movement(uuid, text, text, text, text, text, numeric, text, numeric, text) from public, anon;
grant execute on function public.record_franchise_inventory_movement(uuid, text, text, text, text, text, numeric, text, numeric, text) to authenticated;
