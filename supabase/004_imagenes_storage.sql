-- NEXORY V6: imágenes públicas del catálogo, escritura solo para administradores.
-- Ejecutar después de 003. Conserva las rutas originales de todo el catálogo.
begin;

-- Bucket dedicado exclusivamente a imágenes autorizadas de productos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nexory-productos', 'nexory-productos', true, 1048576, array['image/webp'])
on conflict (id) do nothing;

-- Si ya existía un bucket con ese nombre y otra configuración, detenerse.
do $$
begin
    if not exists (
        select 1 from storage.buckets where id = 'nexory-productos' and public is true
        and name = 'nexory-productos'
        and file_size_limit = 1048576 and allowed_mime_types = array['image/webp']::text[]
    ) then
        raise exception 'El bucket nexory-productos existe con otra configuración. Revisalo en Storage antes de continuar.';
    end if;
end $$;

-- Solo administradores pueden subir objetos nuevos o listarlos. La descarga
-- por URL pública funciona sin iniciar sesión. No se sobrescriben ni borran
-- archivos desde el panel. Las restricciones se limitan a este bucket.
drop policy if exists nexory_media_admin_insert on storage.objects;
create policy nexory_media_admin_insert on storage.objects for insert to authenticated
with check (bucket_id = 'nexory-productos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));
drop policy if exists nexory_media_admin_select on storage.objects;
create policy nexory_media_admin_select on storage.objects for select to authenticated
using (bucket_id = 'nexory-productos'
    and exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));

-- Las políticas restrictivas evitan que una política permisiva más amplia
-- otorgue escritura/listado a clientes dentro de este bucket.
drop policy if exists nexory_media_restringir_insert_anon on storage.objects;
create policy nexory_media_restringir_insert_anon on storage.objects as restrictive for insert to anon
with check (bucket_id <> 'nexory-productos');
drop policy if exists nexory_media_restringir_insert_auth on storage.objects;
create policy nexory_media_restringir_insert_auth on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'nexory-productos' or (name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid()))));
drop policy if exists nexory_media_restringir_select_anon on storage.objects;
create policy nexory_media_restringir_select_anon on storage.objects as restrictive for select to anon
using (bucket_id <> 'nexory-productos');
drop policy if exists nexory_media_restringir_select_auth on storage.objects;
create policy nexory_media_restringir_select_auth on storage.objects as restrictive for select to authenticated
using (bucket_id <> 'nexory-productos' or exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));
drop policy if exists nexory_media_inmutable_update on storage.objects;
create policy nexory_media_inmutable_update on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'nexory-productos') with check (bucket_id <> 'nexory-productos');
drop policy if exists nexory_media_inmutable_delete on storage.objects;
create policy nexory_media_inmutable_delete on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id <> 'nexory-productos');

-- Registro privado de autorización y procedencia. No contiene las imágenes.
create table if not exists public.nexory_imagenes (
    ruta text primary key check (ruta ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'),
    tipo text not null check (tipo in ('foto','ilustracion')),
    fuente text not null check (char_length(trim(fuente)) between 2 and 500),
    permiso text not null check (char_length(trim(permiso)) between 2 and 500),
    credito text not null default '' check (char_length(credito) <= 240),
    bytes integer not null check (bytes between 1 and 1048576),
    ancho integer not null check (ancho between 1 and 1200),
    alto integer not null check (alto between 1 and 1200),
    created_at timestamptz not null default now()
);
alter table public.nexory_imagenes enable row level security;
revoke all on public.nexory_imagenes from public, anon, authenticated;
grant select, insert on public.nexory_imagenes to authenticated;
drop policy if exists nexory_imagenes_admin_select on public.nexory_imagenes;
create policy nexory_imagenes_admin_select on public.nexory_imagenes for select to authenticated
using (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));
drop policy if exists nexory_imagenes_admin_insert on public.nexory_imagenes;
create policy nexory_imagenes_admin_insert on public.nexory_imagenes for insert to authenticated
with check (exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())));

-- El producto conserva su ruta local o un identificador de Storage, nunca
-- una URL externa arbitraria. El crédito público es distinto del permiso privado.
alter table public.nexory_productos
    add column if not exists imagen_tipo text not null default 'local',
    add column if not exists imagen_credito text not null default '';

-- El nombre original de la restricción proviene de 002_panel_admin.sql.
alter table public.nexory_productos drop constraint if exists nexory_productos_imagen_check;
alter table public.nexory_productos drop constraint if exists nexory_productos_imagen_v6_check;
alter table public.nexory_productos add constraint nexory_productos_imagen_v6_check check (
    char_length(imagen_credito) <= 240 and (
      (imagen ~ '^\./assets/img/productos/[A-Za-z0-9_-]+\.webp$' and imagen_tipo = 'local' and imagen_credito = '')
      or
      (imagen ~ '^storage:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' and imagen_tipo in ('foto','ilustracion'))
    )
);

-- Valida que todo nuevo identificador de Storage tenga una ficha de procedencia
-- registrada. No modifica las imágenes existentes ni el trigger de historial V5.
create or replace function nexory_internal.validar_imagen_producto()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
    if new.imagen_tipo in ('foto','ilustracion') and not exists (
        select 1 from public.nexory_imagenes i
        where i.ruta = substring(new.imagen from 9)
          and i.tipo = new.imagen_tipo and i.credito = new.imagen_credito
    ) then
        raise exception 'Falta la ficha de procedencia de la imagen';
    end if;
    return new;
end $$;
revoke all on function nexory_internal.validar_imagen_producto() from public, anon, authenticated;
drop trigger if exists nexory_validar_imagen_producto on public.nexory_productos;
create trigger nexory_validar_imagen_producto
before insert or update of imagen, imagen_tipo, imagen_credito on public.nexory_productos
for each row execute function nexory_internal.validar_imagen_producto();

commit;
