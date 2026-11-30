import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Crown } from "lucide-react";
import { toast } from "sonner";

import { AccessUserRow } from "@/components/access/access-user-row";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getErpUsersAndAccess, setErpAdmin } from "@/lib/erp-admin.functions";

/**
 * Quem administra o ERP myio.
 *
 * A lista vem de `erp_admins`; a chave remove o acesso e o campo abaixo procura
 * quem ainda não é Admin para adicionar.
 */
export function ErpAdminsCard() {
  const queryClient = useQueryClient();
  const fetchUsers = useServerFn(getErpUsersAndAccess);
  const saveAdmin = useServerFn(setErpAdmin);
  const [term, setTerm] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["erp-users-and-access"],
    queryFn: () => fetchUsers(),
  });

  const update = useMutation({
    mutationFn: saveAdmin,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["erp-users-and-access"] });
      queryClient.invalidateQueries({ queryKey: ["current-user"] });
      toast.success("Administração do ERP atualizada");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const adminIds = new Set(data?.adminIds ?? []);
  const users = data?.users ?? [];
  const admins = users
    .filter((user) => adminIds.has(user.id))
    .sort((a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? ""));
  const search = term.trim().toLowerCase();
  const candidates = users
    .filter((user) => !adminIds.has(user.id))
    .filter((user) => !search || (user.full_name ?? "").toLowerCase().includes(search) || (user.email ?? "").toLowerCase().includes(search))
    .sort((a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? ""))
    .slice(0, 8);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Crown className="h-5 w-5" />Admins do ERP myio
        </CardTitle>
        <CardDescription>Quem administra os aplicativos, os acessos e as configurações do ERP.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : null}
        {!isLoading && admins.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum Admin cadastrado.</p> : null}
        <div className="space-y-2">
          {admins.map((user) => (
            <AccessUserRow
              key={user.id}
              name={user.full_name || "Sem nome"}
              email={user.email}
              inactive={user.is_active === false}
              controls={
                <div className="flex shrink-0 items-center gap-2">
                  <span className="w-12 text-right text-xs text-muted-foreground">{adminIds.has(user.id) ? "Ativo" : "Inativo"}</span>
                  <Switch
                    checked={adminIds.has(user.id)}
                    disabled={update.isPending}
                    onCheckedChange={(allowed) => update.mutate({ data: { userId: user.id, allowed } })}
                    aria-label={`Admin do ERP para ${user.full_name || user.email || "usuário"}`}
                  />
                </div>
              }
            />
          ))}
        </div>
        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-sm font-medium">Adicionar Admin</p>
          <Input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Buscar por nome ou e-mail" />
          <div className="max-h-56 space-y-2 overflow-y-auto">
            {candidates.map((user) => (
              <AccessUserRow
                key={user.id}
                name={user.full_name || "Sem nome"}
                email={user.email}
                inactive={user.is_active === false}
                controls={
                  <Button
                    type="button"
                    variant="ghost"
                    size="compactIcon"
                    aria-label={`Adicionar ${user.full_name || user.email || "usuário"} como Admin do ERP`}
                    disabled={update.isPending}
                    onClick={() => update.mutate({ data: { userId: user.id, allowed: true } })}
                  >
                    <Crown className="h-4 w-4" />
                  </Button>
                }
              />
            ))}
            {!candidates.length ? <p className="text-sm text-muted-foreground">Nenhum usuário encontrado.</p> : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
