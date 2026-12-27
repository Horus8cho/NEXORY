-- V8: clientes y seguimiento de SIMULACIONES. Sin cobros ni envíos reales.
begin;
-- No exponer auth.users directamente. Salida mínima, solo para administradores.
create or replace function public.nexory_listar_clientes()
returns table(user_id uuid, email text, registrado_at timestamptz, confirmado boolean, es_admin boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
 if not exists (select 1 from public.nexory_admins a where a.user_id = (select auth.uid())) then
   raise exception 'Acceso restringido' using errcode = '42501';
 end if;
 return query select u.id, u.email::text, u.created_at, u.email_confirmed_at is not null,
   exists(select 1 from public.nexory_admins a where a.user_id = u.id)
 from auth.users u order by u.id;
end;
$$;
revoke all on function public.nexory_listar_clientes() from public, anon, authenticated;
grant execute on function public.nexory_listar_clientes() to authenticated;

create table if not exists public.nexory_seguimiento_demo (
 user_id uuid not null,
 numero text not null,
 estado text not null default 'pendiente' check (estado in ('pendiente','confirmado','preparando','enviado','entregado','cancelado')),
 actualizado_at timestamptz not null default now(),
 primary key(user_id,numero),
 foreign key(user_id,numero) references public.nexory_pedidos_demo(user_id,numero) on delete cascade
);
alter table public.nexory_seguimiento_demo enable row level security;
revoke all on public.nexory_seguimiento_demo from public, anon, authenticated;
grant select,insert,update on public.nexory_seguimiento_demo to authenticated;
drop policy if exists seguimiento_lectura on public.nexory_seguimiento_demo;
create policy seguimiento_lectura on public.nexory_seguimiento_demo for select to authenticated
 using (user_id=(select auth.uid()) or exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists seguimiento_admin_insert on public.nexory_seguimiento_demo;
create policy seguimiento_admin_insert on public.nexory_seguimiento_demo for insert to authenticated
 with check (exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));
drop policy if exists seguimiento_admin_update on public.nexory_seguimiento_demo;
create policy seguimiento_admin_update on public.nexory_seguimiento_demo for update to authenticated
 using (exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())))
 with check (exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));

create table if not exists public.nexory_historial_seguimiento (
 id bigint generated always as identity primary key,
 user_id uuid not null,
 numero text not null,
 anterior text not null,
 nuevo text not null,
 actor_id uuid,
 fecha timestamptz not null default now(),
 foreign key(user_id,numero) references public.nexory_pedidos_demo(user_id,numero) on delete cascade
);
create index if not exists nexory_historial_seguimiento_fecha on public.nexory_historial_seguimiento(fecha desc,id desc);
alter table public.nexory_historial_seguimiento enable row level security;
revoke all on public.nexory_historial_seguimiento from public,anon,authenticated;
revoke all on sequence public.nexory_historial_seguimiento_id_seq from public,anon,authenticated;
grant select on public.nexory_historial_seguimiento to authenticated;
drop policy if exists historial_seguimiento_admin on public.nexory_historial_seguimiento;
create policy historial_seguimiento_admin on public.nexory_historial_seguimiento for select to authenticated
 using (exists(select 1 from public.nexory_admins a where a.user_id=(select auth.uid())));

create or replace function nexory_internal.preparar_seguimiento_demo()
returns trigger language plpgsql set search_path = '' as $$
begin
 if tg_op='UPDATE' and (new.user_id is distinct from old.user_id or new.numero is distinct from old.numero) then
   raise exception 'No se puede reasignar un seguimiento';
 end if;
 new.actualizado_at := now();
 return new;
end;
$$;
revoke all on function nexory_internal.preparar_seguimiento_demo() from public,anon,authenticated;
drop trigger if exists nexory_preparar_seguimiento on public.nexory_seguimiento_demo;
create trigger nexory_preparar_seguimiento before insert or update on public.nexory_seguimiento_demo
 for each row execute function nexory_internal.preparar_seguimiento_demo();

create or replace function nexory_internal.auditar_seguimiento_demo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare previo text := 'pendiente';
begin
 if tg_op='UPDATE' then
   previo := old.estado;
 end if;
 if previo is distinct from new.estado then
   insert into public.nexory_historial_seguimiento(user_id,numero,anterior,nuevo,actor_id)
   values(new.user_id,new.numero,previo,new.estado,auth.uid());
 end if;
 return new;
end;
$$;
revoke all on function nexory_internal.auditar_seguimiento_demo() from public,anon,authenticated;
drop trigger if exists nexory_auditar_seguimiento on public.nexory_seguimiento_demo;
create trigger nexory_auditar_seguimiento after insert or update on public.nexory_seguimiento_demo
 for each row execute function nexory_internal.auditar_seguimiento_demo();
commit;
