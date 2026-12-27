-- NEXORY V5 — costos internos, alertas de inventario e historial de cambios.
-- Ejecutar una vez después de 002_panel_admin.sql. No importa/reemplaza catálogo,
-- no cambia las cuentas, no registra operaciones comerciales.
begin;

create table if not exists public.nexory_costos (
    producto_id integer primary key references public.nexory_productos(id) on delete cascade,
    distribuidora_id integer references public.nexory_distribuidoras(id) on delete set null,
    sku_proveedor text not null default '' check (char_length(sku_proveedor) <= 100),
    costo_unitario numeric(12,2) check (costo_unitario >= 0 and costo_unitario <= 100000000),
    stock_minimo integer not null default 5 check (stock_minimo between 0 and 1000000)
);
alter table public.nexory_costos enable row level security;
revoke all on public.nexory_costos from public, anon, authenticated;
grant select, insert, update on public.nexory_costos to authenticated;
drop policy if exists nexory_costos_admin_select on public.nexory_costos;
create policy nexory_costos_admin_select on public.nexory_costos for select to authenticated
    using (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));
drop policy if exists nexory_costos_admin_insert on public.nexory_costos;
create policy nexory_costos_admin_insert on public.nexory_costos for insert to authenticated
    with check (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));
drop policy if exists nexory_costos_admin_update on public.nexory_costos;
create policy nexory_costos_admin_update on public.nexory_costos for update to authenticated
    using (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())))
    with check (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));

create table if not exists public.nexory_historial_producto (
    id bigint generated always as identity primary key,
    producto_id integer not null references public.nexory_productos(id) on delete restrict,
    nombre_producto text not null,
    precio_anterior integer not null,
    precio_nuevo integer not null,
    descuento_anterior integer not null,
    descuento_nuevo integer not null,
    stock_anterior integer not null,
    stock_nuevo integer not null,
    actor_id uuid,
    fecha timestamptz not null default now()
);
create index if not exists nexory_historial_fecha_idx on public.nexory_historial_producto (fecha desc, id desc);
alter table public.nexory_historial_producto enable row level security;
revoke all on public.nexory_historial_producto from public, anon, authenticated;
grant select on public.nexory_historial_producto to authenticated;
revoke all on sequence public.nexory_historial_producto_id_seq from public, anon, authenticated;
drop policy if exists nexory_historial_admin_select on public.nexory_historial_producto;
create policy nexory_historial_admin_select on public.nexory_historial_producto for select to authenticated
    using (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));

-- El historial se escribe únicamente mediante el trigger, en la misma transacción
-- que el cambio real. Ningún usuario web (ni administrador) puede editarlo.
create schema if not exists nexory_internal;
revoke all on schema nexory_internal from public, anon, authenticated;
create or replace function nexory_internal.registrar_cambio_producto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if tg_op = 'UPDATE' and tg_table_schema = 'public' and tg_table_name = 'nexory_productos' then
        insert into public.nexory_historial_producto (
            producto_id, nombre_producto, precio_anterior, precio_nuevo,
            descuento_anterior, descuento_nuevo, stock_anterior, stock_nuevo, actor_id
        ) values (
            new.id, new.nombre, old.precio, new.precio,
            old.descuento, new.descuento, old.stock, new.stock, auth.uid()
        );
    end if;
    return new;
end;
$$;
revoke all on function nexory_internal.registrar_cambio_producto() from public, anon, authenticated;
drop trigger if exists nexory_historial_cambio_producto on public.nexory_productos;
create trigger nexory_historial_cambio_producto
after update of precio, descuento, stock on public.nexory_productos
for each row
when (
    old.precio is distinct from new.precio or
    old.descuento is distinct from new.descuento or
    old.stock is distinct from new.stock
)
execute function nexory_internal.registrar_cambio_producto();

commit;
