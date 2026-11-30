CREATE OR REPLACE FUNCTION public.app_menu_access_keys(_app_key text)
 RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select case
    when public.is_erp_admin(auth.uid()) then array['*']
    when exists (
      select 1 from public.app_user_access_profiles p
      join public.app_access_profile_definitions d on d.app_key = p.app_key and d.code = p.profile_code
      where p.user_id = auth.uid() and p.app_key = _app_key and d.active and d.base_profile = 'admin'
    ) then array['*']
    when exists (
      select 1 from public.app_user_access_profiles p
      where p.user_id = auth.uid() and p.app_key = _app_key and p.is_customized
    ) then coalesce(array(
        select m.menu_key from public.app_user_menu_permissions m
        where m.user_id = auth.uid() and m.app_key = _app_key and m.allowed), '{}')
    else coalesce(array(
        select pp.menu_key from public.app_user_access_profiles p
        join public.app_access_profile_permissions pp on pp.app_key = p.app_key and pp.profile_code = p.profile_code
        where p.user_id = auth.uid() and p.app_key = _app_key and pp.allowed), '{}')
  end;
$function$;