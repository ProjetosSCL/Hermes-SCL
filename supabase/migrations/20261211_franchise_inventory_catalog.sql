-- Catálogo geral de estoque: o cadastro do item é independente do saldo por franquia.
create table if not exists public.franchise_inventory_catalog (
  id uuid primary key default gen_random_uuid(),
  item text not null check (length(trim(item)) > 0),
  category text not null check (category in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')),
  size text not null default '',
  unit text not null default 'un',
  track_armario boolean not null default true,
  track_oficina boolean not null default false,
  track_maquinas boolean not null default false,
  active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  catalog_key text generated always as (
    lower(trim(item)) || '|' || category || '|' || lower(trim(size)) || '|' || lower(trim(unit))
  ) stored
);
create unique index if not exists franchise_inventory_catalog_key_uidx
  on public.franchise_inventory_catalog(catalog_key);

alter table public.uniform_inventory
  add column if not exists catalog_item_id uuid references public.franchise_inventory_catalog(id) on delete set null;
alter table public.uniform_inventory drop constraint if exists uniform_inventory_storage_location_check;
alter table public.uniform_inventory add constraint uniform_inventory_storage_location_check
  check (storage_location in ('ARMARIO', 'OFICINA', 'MAQUINAS'));
alter table public.franchise_inventory_movements drop constraint if exists franchise_inventory_movements_storage_location_check;
alter table public.franchise_inventory_movements add constraint franchise_inventory_movements_storage_location_check
  check (storage_location in ('ARMARIO', 'OFICINA', 'MAQUINAS'));
create index if not exists uniform_inventory_catalog_item_idx
  on public.uniform_inventory(catalog_item_id, franchise_id, storage_location);

alter table public.franchise_inventory_catalog enable row level security;
drop policy if exists "Authenticated users view inventory catalog" on public.franchise_inventory_catalog;
create policy "Authenticated users view inventory catalog"
  on public.franchise_inventory_catalog for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid())
  );
drop policy if exists "Admins manage inventory catalog" on public.franchise_inventory_catalog;
create policy "Admins manage inventory catalog"
  on public.franchise_inventory_catalog for all to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN')
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN')
  );
grant select on public.franchise_inventory_catalog to authenticated;
grant insert, update, delete on public.franchise_inventory_catalog to authenticated;

create or replace function public.log_franchise_inventory_movement()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  v_before numeric(12,2) := 0; v_delta numeric(12,2); v_type text;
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
  if v_delta = 0 then return new; end if;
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

-- Vincula os saldos já existentes ao catálogo e cria os itens do catálogo a
-- partir dos registros legados para manter os cadastros atuais funcionando.
insert into public.franchise_inventory_catalog(item, category, size, unit, track_armario, track_oficina, track_maquinas)
select min(item), category, min(coalesce(size, '')), min(coalesce(unit, 'un')),
       bool_or(storage_location = 'ARMARIO'), bool_or(storage_location = 'OFICINA'), bool_or(storage_location = 'MAQUINAS')
from public.uniform_inventory
group by lower(trim(item)), category, lower(trim(coalesce(size, ''))), lower(trim(coalesce(unit, 'un')))
on conflict (catalog_key) do update set
  track_armario = public.franchise_inventory_catalog.track_armario or excluded.track_armario,
  track_oficina = public.franchise_inventory_catalog.track_oficina or excluded.track_oficina,
  track_maquinas = public.franchise_inventory_catalog.track_maquinas or excluded.track_maquinas;

update public.uniform_inventory ui set catalog_item_id = cat.id
from public.franchise_inventory_catalog cat
where ui.catalog_item_id is null
  and cat.catalog_key = lower(trim(ui.item)) || '|' || ui.category || '|' || lower(trim(coalesce(ui.size, ''))) || '|' || lower(trim(coalesce(ui.unit, 'un')));

create or replace function public.seed_catalog_item_balances()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  insert into public.uniform_inventory(franchise_id, storage_location, category, item, size, unit, quantity_available, minimum_quantity, catalog_item_id)
  select f.id, loc.location, new.category, new.item, new.size, new.unit, 0, 0, new.id
  from public.franchises f
  cross join lateral (values ('ARMARIO'::text, new.track_armario), ('OFICINA'::text, new.track_oficina), ('MAQUINAS'::text, new.track_maquinas)) loc(location, enabled)
  where loc.enabled
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists franchise_inventory_catalog_seed_balances on public.franchise_inventory_catalog;
create trigger franchise_inventory_catalog_seed_balances
  after insert or update of track_armario, track_oficina, track_maquinas on public.franchise_inventory_catalog
  for each row execute function public.seed_catalog_item_balances();

create or replace function public.seed_catalog_for_new_franchise()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  insert into public.uniform_inventory(franchise_id, storage_location, category, item, size, unit, quantity_available, minimum_quantity, catalog_item_id)
  select new.id, loc.location, c.category, c.item, c.size, c.unit, 0, 0, c.id
  from public.franchise_inventory_catalog c
  cross join lateral (values ('ARMARIO'::text, c.track_armario), ('OFICINA'::text, c.track_oficina), ('MAQUINAS'::text, c.track_maquinas)) loc(location, enabled)
  where c.active and loc.enabled
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists franchise_seed_inventory_catalog on public.franchises;
create trigger franchise_seed_inventory_catalog after insert on public.franchises
  for each row execute function public.seed_catalog_for_new_franchise();

-- Também cria saldo zero para os itens importados sem quantidade definida.
insert into public.uniform_inventory(franchise_id, storage_location, category, item, size, unit, quantity_available, minimum_quantity, catalog_item_id)
select f.id, loc.location, c.category, c.item, c.size, c.unit, 0, 0, c.id
from public.franchise_inventory_catalog c
cross join public.franchises f
cross join lateral (values ('ARMARIO'::text, c.track_armario), ('OFICINA'::text, c.track_oficina), ('MAQUINAS'::text, c.track_maquinas)) loc(location, enabled)
where c.active and loc.enabled
on conflict do nothing;

-- Não gera movimentos artificiais ao criar saldos zerados do catálogo.
create or replace function public.log_franchise_inventory_movement()
returns trigger language plpgsql security definer set search_path = public, auth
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
  if v_delta = 0 then return new; end if;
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

create or replace function public.record_franchise_inventory_movement(
  p_franchise_id uuid, p_location text, p_category text, p_item text, p_size text, p_unit text,
  p_minimum_quantity numeric, p_movement_type text, p_quantity numeric, p_note text default ''
) returns numeric language plpgsql security definer set search_path = public, auth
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
  if p_franchise_id is null or p_location not in ('ARMARIO', 'OFICINA', 'MAQUINAS')
    or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')
    or length(trim(coalesce(p_item, ''))) = 0 or length(trim(coalesce(p_unit, ''))) = 0
    or (p_minimum_quantity is not null and p_minimum_quantity < 0) or p_quantity is null
    or p_quantity < 0 or (p_quantity = 0 and p_movement_type <> 'AJUSTE')
    or p_movement_type not in ('ENTRADA', 'SAIDA', 'AJUSTE') then
    raise exception 'Confira o local, item, unidade e quantidade.' using errcode = '22023';
  end if;
  perform set_config('app.inventory_movement_type', p_movement_type, true);
  perform set_config('app.inventory_movement_note', trim(coalesce(p_note, '')), true);
  select * into v_inventory from public.uniform_inventory
  where franchise_id = p_franchise_id and storage_location = p_location and category = p_category
    and item = trim(p_item) and size = trim(coalesce(p_size, '')) and unit = trim(p_unit) for update;
  if v_inventory.id is null then
    if p_movement_type = 'AJUSTE' and p_quantity = 0 then raise exception 'Informe o primeiro saldo do item.' using errcode = '22023'; end if;
    if p_movement_type = 'SAIDA' then raise exception 'Este item ainda não tem saldo no estoque.' using errcode = 'P0001'; end if;
    v_quantity := p_quantity;
    insert into public.uniform_inventory(franchise_id, storage_location, category, item, size, unit, quantity_available, minimum_quantity)
    values (p_franchise_id, p_location, p_category, trim(p_item), trim(coalesce(p_size, '')), trim(p_unit), v_quantity, coalesce(p_minimum_quantity, 0));
  else
    if p_movement_type = 'SAIDA' and v_inventory.quantity_available < p_quantity then
      raise exception 'Saldo insuficiente. Disponível: %.', v_inventory.quantity_available using errcode = 'P0001';
    end if;
    v_quantity := case when p_movement_type = 'ENTRADA' then v_inventory.quantity_available + p_quantity
      when p_movement_type = 'SAIDA' then v_inventory.quantity_available - p_quantity else p_quantity end;
    update public.uniform_inventory set quantity_available = v_quantity,
      minimum_quantity = coalesce(p_minimum_quantity, minimum_quantity), updated_at = now() where id = v_inventory.id;
  end if;
  return v_quantity;
end;
$$;

create or replace function public.update_franchise_inventory_item(
  p_inventory_id uuid, p_location text, p_category text, p_item text, p_size text, p_unit text,
  p_minimum_quantity numeric, p_quantity numeric, p_note text default ''
) returns void language plpgsql security definer set search_path = public, auth
as $$
declare v_actor public.profiles%rowtype; v_inventory public.uniform_inventory%rowtype;
begin
  select * into v_actor from public.profiles where id = auth.uid();
  if v_actor.id is null then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  select * into v_inventory from public.uniform_inventory where id = p_inventory_id for update;
  if v_inventory.id is null then raise exception 'Este item não existe mais no estoque.' using errcode = 'P0002'; end if;
  if not (v_actor.role = 'ADMIN' or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = v_inventory.franchise_id)) then
    raise exception 'Sem permissão para editar o estoque desta franquia.' using errcode = '42501';
  end if;
  if p_location not in ('ARMARIO', 'OFICINA', 'MAQUINAS')
    or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')
    or length(trim(coalesce(p_item, ''))) = 0 or length(trim(coalesce(p_unit, ''))) = 0
    or p_quantity is null or p_quantity < 0 or p_minimum_quantity is null or p_minimum_quantity < 0 then
    raise exception 'Confira o local, categoria, item, unidade e quantidades.' using errcode = '22023';
  end if;
  if v_inventory.catalog_item_id is not null and p_location <> v_inventory.storage_location then
    raise exception 'A área deste item é definida no catálogo geral.' using errcode = '22023';
  end if;
  if exists (select 1 from public.uniform_inventory other where other.id <> p_inventory_id
    and other.franchise_id = v_inventory.franchise_id and other.storage_location = p_location
    and other.category = p_category and other.item = trim(p_item) and other.size = trim(coalesce(p_size, '')) and other.unit = trim(p_unit)) then
    raise exception 'Já existe um item com esses dados nesta franquia.' using errcode = '23505';
  end if;
  perform set_config('app.inventory_movement_type', 'AJUSTE', true);
  perform set_config('app.inventory_movement_note', coalesce(nullif(trim(p_note), ''), 'Correção de cadastro pelo módulo de estoque'), true);
  if v_inventory.catalog_item_id is not null then
    update public.franchise_inventory_catalog set item = trim(p_item), category = p_category,
      size = trim(coalesce(p_size, '')), unit = trim(p_unit), updated_at = now()
    where id = v_inventory.catalog_item_id;
    update public.uniform_inventory set item = trim(p_item), category = p_category,
      size = trim(coalesce(p_size, '')), unit = trim(p_unit), updated_at = now()
    where catalog_item_id = v_inventory.catalog_item_id;
  end if;
  update public.uniform_inventory set storage_location = p_location, category = p_category, item = trim(p_item),
    size = trim(coalesce(p_size, '')), unit = trim(p_unit), minimum_quantity = p_minimum_quantity,
    quantity_available = p_quantity, updated_at = now() where id = p_inventory_id;
end;
$$;

revoke all on function public.record_franchise_inventory_movement(uuid, text, text, text, text, text, numeric, text, numeric, text) from public, anon;
grant execute on function public.record_franchise_inventory_movement(uuid, text, text, text, text, text, numeric, text, numeric, text) to authenticated;
revoke all on function public.update_franchise_inventory_item(uuid, text, text, text, text, text, numeric, numeric, text) from public, anon;
grant execute on function public.update_franchise_inventory_item(uuid, text, text, text, text, text, numeric, numeric, text) to authenticated;
