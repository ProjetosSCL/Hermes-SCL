begin;

-- EPIs e vestuário Angel pertencem somente à Oficina, não ao estoque de máquinas
-- nem ao Armário. Atualizar o catálogo também cria os saldos de Oficina que faltam.
update public.franchise_inventory_catalog
set track_armario = false,
    track_oficina = true,
    track_maquinas = false,
    updated_at = now()
where category = 'EQUIPAMENTOS'
  and lower(trim(item)) in ('bota angel', 'calça angel', 'calca angel', 'capacete', 'jaqueta angel');

-- Garante um destino em Oficina para cada saldo que será migrado, inclusive
-- registros antigos que ainda não estejam associados ao catálogo.
insert into public.uniform_inventory (
  franchise_id, storage_location, category, item, size, unit,
  quantity_available, minimum_quantity, catalog_item_id
)
select source.franchise_id, 'OFICINA', source.category, source.item, source.size, source.unit,
       0, 0, source.catalog_item_id
from public.uniform_inventory source
where source.storage_location in ('ARMARIO', 'MAQUINAS')
  and source.category = 'EQUIPAMENTOS'
  and lower(trim(source.item)) in ('bota angel', 'calça angel', 'calca angel', 'capacete', 'jaqueta angel')
on conflict (franchise_id, storage_location, category, item, size, unit) do nothing;

-- Reaponta o histórico para o saldo de Oficina antes de remover os registros
-- antigos, preservando as movimentações e sua autoria.
update public.franchise_inventory_movements movement
set inventory_id = target.id,
    storage_location = 'OFICINA'
from public.uniform_inventory source
join public.uniform_inventory target
  on target.franchise_id = source.franchise_id
 and target.storage_location = 'OFICINA'
 and target.category = source.category
 and target.item = source.item
 and target.size = source.size
 and target.unit = source.unit
where source.storage_location in ('ARMARIO', 'MAQUINAS')
  and source.category = 'EQUIPAMENTOS'
  and lower(trim(source.item)) in ('bota angel', 'calça angel', 'calca angel', 'capacete', 'jaqueta angel')
  and movement.inventory_id = source.id;

-- A consolidação é uma migração de localização, não uma nova entrada/saída.
alter table public.uniform_inventory disable trigger uniform_inventory_movement_log;

update public.uniform_inventory target
set quantity_available = target.quantity_available + source_totals.quantity,
    minimum_quantity = greatest(target.minimum_quantity, source_totals.minimum),
    updated_at = now()
from (
  select franchise_id, category, item, size, unit,
         sum(quantity_available) as quantity,
         max(minimum_quantity) as minimum
  from public.uniform_inventory
  where storage_location in ('ARMARIO', 'MAQUINAS')
    and category = 'EQUIPAMENTOS'
    and lower(trim(item)) in ('bota angel', 'calça angel', 'calca angel', 'capacete', 'jaqueta angel')
  group by franchise_id, category, item, size, unit
) source_totals
where target.franchise_id = source_totals.franchise_id
  and target.storage_location = 'OFICINA'
  and target.category = source_totals.category
  and target.item = source_totals.item
  and target.size = source_totals.size
  and target.unit = source_totals.unit;

delete from public.uniform_inventory
where storage_location in ('ARMARIO', 'MAQUINAS')
  and category = 'EQUIPAMENTOS'
  and lower(trim(item)) in ('bota angel', 'calça angel', 'calca angel', 'capacete', 'jaqueta angel');

alter table public.uniform_inventory enable trigger uniform_inventory_movement_log;

commit;
