-- NEXORY V3: datos privados del cliente. Ejecutar desde SQL Editor.
-- No registra pagos, no crea pedidos comerciales y no cambia usuarios Auth.
begin;

create table if not exists public.nexory_direcciones (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    alias text not null check (char_length(trim(alias)) between 1 and 60),
    destinatario text not null check (char_length(trim(destinatario)) between 2 and 100),
    calle text not null check (char_length(trim(calle)) between 3 and 200),
    localidad text not null check (char_length(trim(localidad)) between 2 and 100),
    departamento text not null check (departamento in ('Artigas','Canelones','Cerro Largo','Colonia','Durazno','Flores','Florida','Lavalleja','Maldonado','Montevideo','Paysandú','Río Negro','Rivera','Rocha','Salto','San José','Soriano','Tacuarembó','Treinta y Tres')),
    codigo_postal text not null default '' check (char_length(codigo_postal) <= 12),
    created_at timestamptz not null default now()
);
create index if not exists nexory_direcciones_user_idx on public.nexory_direcciones(user_id);

create table if not exists public.nexory_favoritos (
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    producto_id integer not null check (producto_id > 0),
    created_at timestamptz not null default now(),
    primary key (user_id, producto_id)
);

create table if not exists public.nexory_pedidos_demo (
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    numero text not null check (char_length(numero) between 4 and 60),
    detalle jsonb not null check (jsonb_typeof(detalle) = 'object' and octet_length(detalle::text) <= 60000),
    created_at timestamptz not null default now(),
    primary key (user_id, numero)
);
comment on table public.nexory_pedidos_demo is 'Historial de simulaciones. Datos controlados por el cliente; nunca usar como órdenes comerciales o comprobantes de pago.';

alter table public.nexory_direcciones enable row level security;
alter table public.nexory_favoritos enable row level security;
alter table public.nexory_pedidos_demo enable row level security;

revoke all on public.nexory_direcciones, public.nexory_favoritos, public.nexory_pedidos_demo from public, anon, authenticated;
grant select, insert, update, delete on public.nexory_direcciones to authenticated;
grant select, insert, delete on public.nexory_favoritos to authenticated;
grant select, insert on public.nexory_pedidos_demo to authenticated;

-- Permisos independientes por operación; sin acceso de invitados.
drop policy if exists nexory_dir_select on public.nexory_direcciones;
create policy nexory_dir_select on public.nexory_direcciones for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists nexory_dir_insert on public.nexory_direcciones;
create policy nexory_dir_insert on public.nexory_direcciones for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists nexory_dir_update on public.nexory_direcciones;
create policy nexory_dir_update on public.nexory_direcciones for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists nexory_dir_delete on public.nexory_direcciones;
create policy nexory_dir_delete on public.nexory_direcciones for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists nexory_fav_select on public.nexory_favoritos;
create policy nexory_fav_select on public.nexory_favoritos for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists nexory_fav_insert on public.nexory_favoritos;
create policy nexory_fav_insert on public.nexory_favoritos for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists nexory_fav_delete on public.nexory_favoritos;
create policy nexory_fav_delete on public.nexory_favoritos for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists nexory_demo_select on public.nexory_pedidos_demo;
create policy nexory_demo_select on public.nexory_pedidos_demo for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists nexory_demo_insert on public.nexory_pedidos_demo;
create policy nexory_demo_insert on public.nexory_pedidos_demo for insert to authenticated with check ((select auth.uid()) = user_id);

commit;
