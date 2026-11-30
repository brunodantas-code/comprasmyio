import { confirmAction } from "@/components/confirm-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AccessUserRow } from "@/components/access/access-user-row";
import type { MytosisData } from "./use-mytosis";

const ROLES = [
  { value: "admin", label: "Administrador", hint: "Edita boxes, usuários e padrões" },
  { value: "editor", label: "Editor", hint: "Cria e edita objetivos e tarefas" },
  { value: "viewer", label: "Visualizador", hint: "Somente consulta" },
];

export function UsersTab({ data }: { data: Pick<MytosisData, "users" | "role"> }) {
  const queryClient = useQueryClient();
  const isAdmin = data.role === "admin";
  const { data: members = [] } = useQuery({
    queryKey: ["mytosis-members"],
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("mytosis_members").select("user_id, role");
      if (error) throw error;
      return rows;
    },
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["mytosis-members"] });
    queryClient.invalidateQueries({ queryKey: ["mytosis"] });
  };
  const upsert = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await supabase.from("mytosis_members").upsert({ user_id: userId, role }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Permissão salva.");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from("mytosis_members").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Acesso ao Mytosis inativado.");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const memberOf = new Map(members.map((member) => [member.user_id, member]));
  const rows = [...data.users].sort((a, b) => Number(memberOf.has(b.id)) - Number(memberOf.has(a.id)));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Usuários do Mytosis</CardTitle>
        <CardDescription>Defina quem vê, quem edita e quem administra. Administradores do ERP são sempre Administradores aqui.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {rows.length ? rows.map((profile) => {
            const member = memberOf.get(profile.id);
            const label = profile.full_name ?? "usuário";
            return (
              <AccessUserRow
                key={profile.id}
                name={profile.full_name ?? "Usuário"}
                email={profile.email}
                inactive={!member}
                controls={
                  <div className="flex min-w-0 items-center gap-2 max-sm:col-span-2 sm:w-[340px]">
                    {isAdmin ? (
                      <Select value={member?.role ?? "editor"} disabled={!member || upsert.isPending} onValueChange={(role) => upsert.mutate({ userId: profile.id, role })}>
                        <SelectTrigger className="min-w-0 flex-1" aria-label={`Permissão de ${label}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLES.map((role) => <SelectItem key={role.value} value={role.value}>{role.label}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : <span className="min-w-0 flex-1 text-sm">{member ? ROLES.find((role) => role.value === member.role)?.label : "—"}</span>}
                    <span className="w-12 shrink-0 text-right text-xs text-muted-foreground">{member ? "Ativo" : "Inativo"}</span>
                    <Switch
                      className="shrink-0"
                      checked={Boolean(member)}
                      disabled={!isAdmin || upsert.isPending || remove.isPending}
                      aria-label={`Mytosis para ${label}`}
                      onCheckedChange={async (on) => { if (on) upsert.mutate({ userId: profile.id, role: "editor" }); else if (await confirmAction(`Inativar o acesso de ${label} ao Mytosis?`)) remove.mutate(profile.id); }}
                    />
                  </div>
                }
              />
            );
          }) : <p className="py-6 text-center text-sm text-muted-foreground">Nenhum usuário cadastrado.</p>}
        </div>
        <ul className="space-y-1 text-xs text-muted-foreground">{ROLES.map((role) => <li key={role.value}>{role.label}: {role.hint}</li>)}</ul>
      </CardContent>
    </Card>
  );
}
