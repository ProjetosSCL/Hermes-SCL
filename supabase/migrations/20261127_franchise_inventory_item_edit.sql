-- Permite corrigir dados dos itens e saldos sem simular uma entrada/saída.
create or replace function public.update_franchise_inventory_item(
  p_inventory_id uuid,
  p_location text,
  p_category text,
  p_item text,
  p_size text,
  p_unit text,
  p_minimum_quantity numeric,
  p_quantity numeric,
  p_note text default ''
) returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_actor public.profiles%rowtype;
  v_inventory public.uniform_inventory%rowtype;
begin
  select * into v_actor from public.profiles where id = auth.uid();
  if v_actor.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0002';
  end if;

  select * into v_inventory
  from public.uniform_inventory
  where id = p_inventory_id
  for update;
  if v_inventory.id is null then
    raise exception 'Este item não existe mais no estoque.' using errcode = 'P0002';
  end if;

  if not (v_actor.role = 'ADMIN' or (v_actor.role = 'LIDER_FRANQUIA' and v_actor.franchise_id = v_inventory.franchise_id)) then
    raise exception 'Sem permissão para editar o estoque desta franquia.' using errcode = '42501';
  end if;

  if p_location is null or p_location not in ('ARMARIO', 'OFICINA')
    or p_category is null or p_category not in ('EQUIPAMENTOS', 'MANUTENCAO_VEICULOS', 'PATRIMONIO')
    or (p_location = 'OFICINA' and p_category <> 'MANUTENCAO_VEICULOS')
    or (p_location = 'ARMARIO' and p_category = 'MANUTENCAO_VEICULOS')
    or (p_location = 'ARMARIO' and p_category = 'EQUIPAMENTOS' and lower(trim(coalesce(p_item, ''))) = 'pos')
    or length(trim(coalesce(p_item, ''))) = 0
    or length(trim(coalesce(p_unit, ''))) = 0
    or p_quantity is null or p_quantity < 0
    or p_minimum_quantity is null or p_minimum_quantity < 0 then
    raise exception 'Confira o local, categoria, item, unidade e quantidades.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.uniform_inventory other
    where other.id <> p_inventory_id
      and other.franchise_id = v_inventory.franchise_id
      and other.storage_location = p_location
      and other.category = p_category
      and other.item = trim(p_item)
      and other.size = trim(coalesce(p_size, ''))
      and other.unit = trim(p_unit)
  ) then
    raise exception 'Já existe um item com esses dados nesta franquia.' using errcode = '23505';
  end if;

  perform set_config('app.inventory_movement_type', 'AJUSTE', true);
  perform set_config('app.inventory_movement_note', coalesce(nullif(trim(p_note), ''), 'Correção de cadastro pelo módulo de estoque'), true);

  update public.uniform_inventory
  set storage_location = p_location,
      category = p_category,
      item = trim(p_item),
      size = trim(coalesce(p_size, '')),
      unit = trim(p_unit),
      minimum_quantity = p_minimum_quantity,
      quantity_available = p_quantity,
      updated_at = now()
  where id = p_inventory_id;
end;
$$;

revoke all on function public.update_franchise_inventory_item(uuid, text, text, text, text, text, numeric, numeric, text) from public;
grant execute on function public.update_franchise_inventory_item(uuid, text, text, text, text, text, numeric, numeric, text) to authenticated;
