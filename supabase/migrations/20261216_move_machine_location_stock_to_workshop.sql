begin;

-- O grupo ainda não cadastrou itens reais em Máquinas. Portanto, todos os saldos
-- desta localização são materiais de Oficina. Mantém track_armario como está:
-- itens que também pertençam ao Armário continuam lá.
update public.franchise_inventory_catalog catalog
set track_oficina = true,
    track_maquinas = false,
    updated_at = now()
where exists (
    select 1
    from public.uniform_inventory machine_stock
    where machine_stock.storage_location = 'MAQUINAS'
      and (
        machine_stock.catalog_item_id = catalog.id
        or (
          machine_stock.category = catalog.category
          and lower(trim(machine_stock.item)) = lower(trim(catalog.item))
          and lower(trim(machine_stock.size)) = lower(trim(catalog.size))
          and lower(trim(machine_stock.unit)) = lower(trim(catalog.unit))
        )
      )
  );

-- Garante um destino em Oficina para cada saldo que será migrado, inclusive
-- registros antigos que ainda não estejam associados ao catálogo.
insert into public.uniform_inventory (
  franchise_id, storage_location, category, item, size, unit,
  quantity_available, minimum_quantity, catalog_item_id
)
select source.franchise_id, 'OFICINA', source.category, source.item, source.size, source.unit,
       0, 0, source.catalog_item_id
from public.uniform_inventory source
where source.storage_location = 'MAQUINAS'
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
where source.storage_location = 'MAQUINAS'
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
  where storage_location = 'MAQUINAS'
  group by franchise_id, category, item, size, unit
) source_totals
where target.franchise_id = source_totals.franchise_id
  and target.storage_location = 'OFICINA'
  and target.category = source_totals.category
  and target.item = source_totals.item
  and target.size = source_totals.size
  and target.unit = source_totals.unit;

delete from public.uniform_inventory
where storage_location = 'MAQUINAS';

alter table public.uniform_inventory enable trigger uniform_inventory_movement_log;

commit;
