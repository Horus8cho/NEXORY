-- V8.1: nombres visibles de administradores. No concede ni cambia permisos.
begin;
create table if not exists public.nexory_perfiles_admin (
 user_id uuid primary key references public.nexory_admins(user_id) on delete cascade,
 nombre text not null check (char_length(btrim(nombre)) between 2 and 80)
);
alter table public.nexory_perfiles_admin enable row level security;
revoke all on public.nexory_perfiles_admin from public, anon, authenticated;
grant select, insert, update on public.nexory_perfiles_admin to authenticated;
drop policy if exists perfiles_admin_lectura on public.nexory_perfiles_admin;
create policy perfiles_admin_lectura on public.nexory_perfiles_admin for select to authenticated
 using (exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists perfiles_admin_alta_propia on public.nexory_perfiles_admin;
create policy perfiles_admin_alta_propia on public.nexory_perfiles_admin for insert to authenticated
 with check (user_id=(select auth.uid()) and exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists perfiles_admin_edicion_propia on public.nexory_perfiles_admin;
create policy perfiles_admin_edicion_propia on public.nexory_perfiles_admin for update to authenticated
 using (user_id=(select auth.uid()) and exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())))
 with check (user_id=(select auth.uid()) and exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
commit;
