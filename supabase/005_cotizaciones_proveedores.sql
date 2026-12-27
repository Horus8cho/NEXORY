-- V7: cotizaciones privadas. No modifica precios, stock público ni pedidos.
begin;
create table if not exists public.nexory_ofertas_proveedor (
 producto_id integer not null references public.nexory_productos(id) on delete cascade,
 distribuidora_id integer not null references public.nexory_distribuidoras(id) on delete restrict,
 sku_proveedor text not null default '' check (char_length(sku_proveedor)<=100),
 moneda text not null default 'UYU' check (moneda in ('UYU','USD')),
 costo_unitario numeric(12,2) check (costo_unitario between 0 and 100000000),
 stock_proveedor integer check (stock_proveedor between 0 and 1000000),
 estado text not null default 'referencia' check (estado in ('referencia','confirmada','inactiva')),
 fecha_cotizacion date,
 notas text not null default '' check (char_length(notas)<=1000),
 actualizado_at timestamptz not null default now(),
 check (estado <> 'confirmada' or (fecha_cotizacion is not null and costo_unitario is not null)),
 primary key(producto_id,distribuidora_id)
);
alter table public.nexory_ofertas_proveedor enable row level security;
revoke all on public.nexory_ofertas_proveedor from public, anon, authenticated;
grant select, insert, update on public.nexory_ofertas_proveedor to authenticated;
drop policy if exists ofertas_admin_select on public.nexory_ofertas_proveedor;
create policy ofertas_admin_select on public.nexory_ofertas_proveedor for select to authenticated
 using (exists (select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists ofertas_admin_insert on public.nexory_ofertas_proveedor;
create policy ofertas_admin_insert on public.nexory_ofertas_proveedor for insert to authenticated
 with check (exists (select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists ofertas_admin_update on public.nexory_ofertas_proveedor;
create policy ofertas_admin_update on public.nexory_ofertas_proveedor for update to authenticated
 using (exists (select 1 from public.nexory_admins a where a.user_id=(select auth.uid())))
 with check (exists (select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));

create or replace function nexory_internal.fecha_oferta_proveedor()
returns trigger language plpgsql set search_path = '' as $$
begin
 new.actualizado_at := now();
 return new;
end;
$$;
revoke all on function nexory_internal.fecha_oferta_proveedor() from public, anon, authenticated;
drop trigger if exists nexory_fecha_oferta on public.nexory_ofertas_proveedor;
create trigger nexory_fecha_oferta before insert or update on public.nexory_ofertas_proveedor
 for each row execute function nexory_internal.fecha_oferta_proveedor();

-- Importar solo el proveedor preferido existente como referencia, no confirmada.
insert into public.nexory_ofertas_proveedor
 (producto_id,distribuidora_id,sku_proveedor,moneda,costo_unitario,notas)
select producto_id,distribuidora_id,sku_proveedor,'UYU',costo_unitario,
 'Referencia importada del costo interno V5. Verificar con la distribuidora.'
from public.nexory_costos where distribuidora_id is not null
on conflict (producto_id,distribuidora_id) do nothing;
commit;
