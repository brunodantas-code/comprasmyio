import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { AppMenuPermissionSelector } from "@/components/app-menu-permission-selector";
import { AccessStatusTabs, putInactiveLast, type AccessStatusFilter } from "@/components/access/access-status-tabs";
import { AccessUserRow } from "@/components/access/access-user-row";
import { CdeDisclosureIcon } from "@/components/cde/cde-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useTableFilters } from "@/components/use-table-filters";
import { appMenuCatalog, appMenuKeys } from "@/lib/app-menu-catalogs";
import { supabase } from "@/integrations/supabase/client";

function symmetricDifference(first: Set<string>, second: Set<string>) {
  return new Set([...first, ...second].filter((key) => first.has(key) !== second.has(key)));
}

/**
 * Menus e submenus de um aplicativo, no mesmo formato do Supply:
 * uma linha por usuário com acesso ao app e a grade de checkboxes ao abrir.
 *
 * O catálogo vem de `app-menu-catalogs.ts`; a seleção fica nas tabelas
 * `app_user_access_profiles` e `app_user_menu_permissions`, separadas por app.
 */
export function AppAccessMenuTab({ appKey }: { appKey: string }) {
  const groups = appMenuCatalog(appKey);
  const allKeys = appMenuKeys(appKey);
  const queryClient = useQueryClient();
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [status, setStatus] = useState<AccessStatusFilter>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["app-access-menu", appKey],
    queryFn: async () => {
      const [accesses, profiles, links, individual, definitions, permissions] = await Promise.all([
        supabase.from("user_app_access").select("user_id").eq("app_key", appKey),
        supabase.from("profiles").select("id, full_name, email, is_active").is("deleted_at", null),
        supabase.from("app_user_access_profiles").select("user_id, profile_code, is_customized").eq("app_key", appKey),
        supabase.from("app_user_menu_permissions").select("user_id, menu_key, allowed").eq("app_key", appKey),
        supabase.from("app_access_profile_definitions").select("code, name, base_profile").eq("app_key", appKey),
        supabase.from("app_access_profile_permissions").select("profile_code, menu_key, allowed").eq("app_key", appKey),
      ]);
      for (const result of [accesses, profiles, links, individual, definitions, permissions]) if (result.error) throw result.error;

      const memberIds = new Set((accesses.data ?? []).map((item) => item.user_id));
      const linkByUser = new Map((links.data ?? []).map((item) => [item.user_id, item]));
      const definitionByCode = new Map((definitions.data ?? []).map((item) => [item.code, item]));
      const defaultProfileCode =
        definitionByCode.get("todos_os_menus")?.code ?? definitions.data?.[0]?.code ?? "";

      const profileKeys = new Map<string, Set<string>>();
      for (const permission of permissions.data ?? []) {
        if (!permission.allowed) continue;
        const current = profileKeys.get(permission.profile_code) ?? new Set<string>();
        current.add(permission.menu_key);
        profileKeys.set(permission.profile_code, current);
      }

      const individualKeys = new Map<string, Set<string>>();
      for (const permission of individual.data ?? []) {
        if (!permission.allowed) continue;
        const current = individualKeys.get(permission.user_id) ?? new Set<string>();
        current.add(permission.menu_key);
        individualKeys.set(permission.user_id, current);
      }

      return (profiles.data ?? [])
        .filter((profile) => memberIds.has(profile.id))
        .map((profile) => {
          const link = linkByUser.get(profile.id);
          const definition = link ? definitionByCode.get(link.profile_code) : undefined;
          const isAdmin = definition?.base_profile === "admin";
          const profilePermissions = isAdmin
            ? new Set(allKeys)
            : profileKeys.get(link?.profile_code ?? "") ?? new Set<string>();
          const individualPermissions = individualKeys.get(profile.id) ?? new Set<string>();
          const selected = link?.is_customized ? individualPermissions : profilePermissions;
          return {
            ...profile,
            profileName: definition?.name ?? "Sem perfil",
            profileCode: link?.profile_code ?? defaultProfileCode,
            isAdmin,
            permissions: selected,
            profilePermissions,
            differences: symmetricDifference(selected, profilePermissions),
          };
        });
    },
  });

  const userFilters = useTableFilters(data ?? [], [
    { key: "name", label: "Nome", value: (user) => user.full_name ?? "" },
    { key: "email", label: "E-mail", value: (user) => user.email ?? "" },
  ]);
  const filteredUsers = putInactiveLast(
    userFilters.filtered.filter((user) => status === "all" || (status === "active" ? user.is_active !== false : user.is_active === false)),
    (user) => user.is_active !== false,
  );
  const statusCounts = {
    all: userFilters.filtered.length,
    active: userFilters.filtered.filter((user) => user.is_active !== false).length,
    inactive: userFilters.filtered.filter((user) => user.is_active === false).length,
  };

  const updatePermissions = useMutation({
    mutationFn: async ({
      userId,
      profileCode,
      permissions,
      profilePermissions,
    }: {
      userId: string;
      profileCode: string;
      permissions: Set<string>;
      profilePermissions: Set<string>;
    }) => {
      if (!profileCode) throw new Error("Cadastre um perfil para este app antes de customizar os acessos.");
      const isCustomized = symmetricDifference(permissions, profilePermissions).size > 0;
      const { error: deleteError } = await supabase
        .from("app_user_menu_permissions")
        .delete()
        .eq("user_id", userId)
        .eq("app_key", appKey);
      if (deleteError) throw deleteError;
      if (isCustomized && permissions.size > 0) {
        const { error } = await supabase.from("app_user_menu_permissions").insert(
          [...permissions].map((menuKey) => ({ user_id: userId, app_key: appKey, menu_key: menuKey, allowed: true })),
        );
        if (error) throw error;
      }
      const { error: linkError } = await supabase
        .from("app_user_access_profiles")
        .upsert(
          { user_id: userId, app_key: appKey, profile_code: profileCode, is_customized: isCustomized, updated_at: new Date().toISOString() },
          { onConflict: "user_id,app_key" },
        );
      if (linkError) throw linkError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["app-access-menu"] });
      queryClient.invalidateQueries({ queryKey: ["current-user"] });
      toast.success("Acesso customizado atualizado");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5" />Menus e submenus
        </CardTitle>
        <CardDescription>Marque exatamente quais telas cada pessoa pode abrir neste aplicativo.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="erp-list-toolbar flex flex-wrap gap-4 text-sm text-muted-foreground">{userFilters.menu}</div>
        {userFilters.summary}
        <AccessStatusTabs value={status} onChange={setStatus} counts={statusCounts} />
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : null}
        {!isLoading && data?.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum usuário com acesso a este app.</p> : null}
        {!isLoading && data?.length !== 0 && filteredUsers.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum usuário encontrado.</p> : null}
        <div className="space-y-2">
          {filteredUsers.map((user) => {
            const expanded = expandedUserId === user.id;
            return (
              <AccessUserRow
                key={user.id}
                name={user.full_name || "—"}
                email={user.email}
                inactive={user.is_active === false}
                controls={
                  <Button
                    type="button"
                    size="compactIcon"
                    variant="ghost"
                    className="shrink-0"
                    aria-label={expanded ? `Recolher ${user.full_name || "usuário"}` : `Exibir ${user.full_name || "usuário"}`}
                    aria-expanded={expanded}
                    onClick={() => setExpandedUserId((current) => (current === user.id ? null : user.id))}
                  >
                    <CdeDisclosureIcon open={expanded} screen="components/app-access-menu-tab.tsx" />
                  </Button>
                }
                badges={
                  <>
                    {user.is_active === false ? <span className="text-xs text-destructive">Inativo</span> : null}
                    <Badge variant="outline">{user.profileName}</Badge>
                    {user.differences.size > 0 ? (
                      <Badge className="border-primary bg-primary/15 text-foreground hover:bg-primary/20">Acesso Customizado</Badge>
                    ) : null}
                  </>
                }
                details={
                  expanded ? (
                    <AppMenuPermissionSelector
                      groups={groups}
                      value={user.permissions}
                      highlightedKeys={user.differences}
                      disabled={user.isAdmin || updatePermissions.isPending}
                      onChange={(permissions) =>
                        updatePermissions.mutate({
                          userId: user.id,
                          profileCode: user.profileCode,
                          permissions,
                          profilePermissions: user.profilePermissions,
                        })
                      }
                    />
                  ) : null
                }
              />
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
