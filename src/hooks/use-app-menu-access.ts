import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Menus e submenus liberados para a pessoa que está usando o app.
 *
 * A resolução acontece no banco, pela função `app_menu_access_keys`, que segue a
 * mesma ordem da tela Acessos: Admin do ERP e perfil "admin" podem tudo; seleção
 * individual vale quando existe; senão vale o perfil do app.
 */
export function useAppMenuAccess(appKey: string) {
  const query = useQuery({
    queryKey: ["app-menu-access", appKey],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("app_menu_access_keys", { _app_key: appKey });
      if (error) throw error;
      return new Set((data ?? []) as string[]);
    },
  });
  return {
    ...query,
    allowed: query.data ?? new Set<string>(),
    canAccess: (menuKey: string) => (query.data?.has("*") || query.data?.has(menuKey)) ?? false,
  };
}
