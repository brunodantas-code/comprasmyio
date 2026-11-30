-- Estrutura de menus e submenus por aplicativo (padrão do Supply replicado nos demais apps).

create table public.app_access_profile_definitions (
  app_key text not null,
  code text not null,
  name text not null,
  base_profile public.access_profile not null default 'restrito',
  active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (app_key, code)
);

create table public.app_access_profile_permissions (
  app_key text not null,
  profile_code text not null,
  menu_key text not null,
  allowed boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (app_key, profile_code, menu_key),
  constraint app_profile_permissions_profile_fk foreign key (app_key, profile_code)
    references public.app_access_profile_definitions (app_key, code) on delete cascade
);

create table public.app_user_access_profiles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  app_key text not null,
  profile_code text not null,
  is_customized boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, app_key),
  constraint app_user_profiles_profile_fk foreign key (app_key, profile_code)
    references public.app_access_profile_definitions (app_key, code) on delete restrict
);

create table public.app_user_menu_permissions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  app_key text not null,
  menu_key text not null,
  allowed boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, app_key, menu_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_access_profile_definitions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_access_profile_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_access_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_menu_permissions TO authenticated;
GRANT ALL ON public.app_access_profile_definitions TO service_role;
GRANT ALL ON public.app_access_profile_permissions TO service_role;
GRANT ALL ON public.app_user_access_profiles TO service_role;
GRANT ALL ON public.app_user_menu_permissions TO service_role;

ALTER TABLE public.app_access_profile_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_access_profile_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_user_access_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_user_menu_permissions ENABLE ROW LEVEL SECURITY;

create policy "app_access_profile_definitions_admin_all" on public.app_access_profile_definitions
  for all to authenticated
  using (public.is_erp_admin(auth.uid()))
  with check (public.is_erp_admin(auth.uid()));

create policy "app_access_profile_permissions_admin_all" on public.app_access_profile_permissions
  for all to authenticated
  using (public.is_erp_admin(auth.uid()))
  with check (public.is_erp_admin(auth.uid()));

create policy "app_user_access_profiles_read_own_or_admin" on public.app_user_access_profiles
  for select to authenticated
  using (user_id = auth.uid() or public.is_erp_admin(auth.uid()));

create policy "app_user_access_profiles_admin_write" on public.app_user_access_profiles
  for insert to authenticated with check (public.is_erp_admin(auth.uid()));
create policy "app_user_access_profiles_admin_update" on public.app_user_access_profiles
  for update to authenticated
  using (public.is_erp_admin(auth.uid()))
  with check (public.is_erp_admin(auth.uid()));
create policy "app_user_access_profiles_admin_delete" on public.app_user_access_profiles
  for delete to authenticated using (public.is_erp_admin(auth.uid()));

create policy "app_user_menu_permissions_read_own_or_admin" on public.app_user_menu_permissions
  for select to authenticated
  using (user_id = auth.uid() or public.is_erp_admin(auth.uid()));

create policy "app_user_menu_permissions_admin_write" on public.app_user_menu_permissions
  for insert to authenticated with check (public.is_erp_admin(auth.uid()));
create policy "app_user_menu_permissions_admin_update" on public.app_user_menu_permissions
  for update to authenticated
  using (public.is_erp_admin(auth.uid()))
  with check (public.is_erp_admin(auth.uid()));
create policy "app_user_menu_permissions_admin_delete" on public.app_user_menu_permissions
  for delete to authenticated using (public.is_erp_admin(auth.uid()));

-- Responde se uma pessoa pode abrir um menu/submenu de um aplicativo.
create or replace function public.has_app_menu_permission(_user_id uuid, _app_key text, _permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.is_erp_admin(_user_id) then true
    when exists (
      select 1
      from public.app_user_access_profiles p
      join public.app_access_profile_definitions d
        on d.app_key = p.app_key and d.code = p.profile_code
      where p.user_id = _user_id and p.app_key = _app_key and d.active and d.base_profile = 'admin'
    ) then true
    when exists (
      select 1 from public.app_user_access_profiles p
      where p.user_id = _user_id and p.app_key = _app_key and p.is_customized
    ) then exists (
      select 1 from public.app_user_menu_permissions m
      where m.user_id = _user_id and m.app_key = _app_key and m.menu_key = _permission and m.allowed
    )
    else exists (
      select 1
      from public.app_user_access_profiles p
      join public.app_access_profile_permissions pp
        on pp.app_key = p.app_key and pp.profile_code = p.profile_code
      where p.user_id = _user_id and p.app_key = _app_key
        and pp.menu_key = _permission and pp.allowed
    )
  end;
$$;

-- Lista os menus liberados da própria pessoa em um aplicativo.
create or replace function public.app_menu_access_keys(_app_key text)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.is_erp_admin(auth.uid()) then
      coalesce(array(
        select distinct pp.menu_key from public.app_access_profile_permissions pp
        where pp.app_key = _app_key and pp.allowed
      ), '{}')
    when exists (
      select 1
      from public.app_user_access_profiles p
      join public.app_access_profile_definitions d
        on d.app_key = p.app_key and d.code = p.profile_code
      where p.user_id = auth.uid() and p.app_key = _app_key and d.active and d.base_profile = 'admin'
    ) then
      coalesce(array(
        select distinct pp.menu_key from public.app_access_profile_permissions pp
        where pp.app_key = _app_key and pp.allowed
      ), '{}')
    when exists (
      select 1 from public.app_user_access_profiles p
      where p.user_id = auth.uid() and p.app_key = _app_key and p.is_customized
    ) then
      coalesce(array(
        select m.menu_key from public.app_user_menu_permissions m
        where m.user_id = auth.uid() and m.app_key = _app_key and m.allowed
      ), '{}')
    else
      coalesce(array(
        select pp.menu_key
        from public.app_user_access_profiles p
        join public.app_access_profile_permissions pp
          on pp.app_key = p.app_key and pp.profile_code = p.profile_code
        where p.user_id = auth.uid() and p.app_key = _app_key and pp.allowed
      ), '{}')
  end;
$$;

revoke execute on function public.has_app_menu_permission(uuid, text, text) from public, anon;
revoke execute on function public.app_menu_access_keys(text) from public, anon;
grant execute on function public.has_app_menu_permission(uuid, text, text) to authenticated, service_role;
grant execute on function public.app_menu_access_keys(text) to authenticated, service_role;

-- Ao liberar um app para alguém, a pessoa entra no perfil "Todos os menus" daquele app.
create or replace function public.sync_app_user_profile_after_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.app_access_profile_definitions d
    where d.app_key = new.app_key and d.code = 'todos_os_menus' and d.active
  ) then
    insert into public.app_user_access_profiles (user_id, app_key, profile_code, is_customized)
    values (new.user_id, new.app_key, 'todos_os_menus', false)
    on conflict (user_id, app_key) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function public.sync_app_user_profile_after_access() from public, anon;
grant execute on function public.sync_app_user_profile_after_access() to authenticated, service_role;

drop trigger if exists app_user_profile_after_access on public.user_app_access;
create trigger app_user_profile_after_access
  after insert on public.user_app_access
  for each row execute function public.sync_app_user_profile_after_access();

-- Perfil de sistema "Todos os menus" por aplicativo.
insert into public.app_access_profile_definitions (app_key, code, name, base_profile, is_system)
values
  ('spend', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('cash_flow', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('crm', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('legal', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('chamados', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('development', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('mytosis', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('projects', 'todos_os_menus', 'Todos os menus', 'padrao', true),
  ('indicadores', 'todos_os_menus', 'Todos os menus', 'padrao', true)
on conflict (app_key, code) do nothing;

insert into public.app_access_profile_permissions (app_key, profile_code, menu_key)
select v.app_key, 'todos_os_menus', v.menu_key
from (values
  ('spend', 'receipts'), ('spend', 'reconcile'), ('spend', 'advances'), ('spend', 'cards'),
  ('spend', 'allocations'), ('spend', 'categories'), ('spend', 'logs'),
  ('cash_flow', 'payables'), ('cash_flow', 'accounts'), ('cash_flow', 'cash'),
  ('crm', 'painel'), ('crm', 'leads'), ('crm', 'empresas'), ('crm', 'funil'),
  ('crm', 'oportunidades'), ('crm', 'propostas'), ('crm', 'precos'), ('crm', 'config'),
  ('legal', 'contracts'), ('legal', 'minutes'), ('legal', 'templates'),
  ('chamados', 'painel'), ('chamados', 'clientes'), ('chamados', 'responsaveis'), ('chamados', 'chamados'),
  ('development', 'tickets'), ('development', 'tickets_novo'), ('development', 'tickets_acompanhamento'),
  ('mytosis', 'flow'), ('mytosis', 'processes'),
  ('projects', 'cronograma'), ('projects', 'kanban'), ('projects', 'lista'), ('projects', 'calendario'),
  ('projects', 'carga'), ('projects', 'escopo'), ('projects', 'equipe'), ('projects', 'custos'),
  ('projects', 'baseline'), ('projects', 'historico'),
  ('indicadores', 'okrs'), ('indicadores', 'kpis'), ('indicadores', 'checkins'),
  ('indicadores', 'cycles'), ('indicadores', 'areas')
) as v(app_key, menu_key)
on conflict (app_key, profile_code, menu_key) do nothing;

-- Quem já tem acesso ao app começa com todos os menus marcados.
insert into public.app_user_access_profiles (user_id, app_key, profile_code, is_customized)
select u.user_id, u.app_key, 'todos_os_menus', false
from public.user_app_access u
where u.app_key in ('spend', 'cash_flow', 'crm', 'legal', 'chamados', 'development', 'mytosis', 'projects', 'indicadores')
on conflict (user_id, app_key) do nothing;