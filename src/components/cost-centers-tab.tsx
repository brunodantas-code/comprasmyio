import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { LinkedRecordDeletionDialog } from "@/components/linked-record-deletion-dialog";
import { RegistrationCard } from "@/components/registration-card";
import { Save } from "lucide-react";

export type CostCenter = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  active: boolean;
};

export function useCostCenters() {
  return useQuery({
    queryKey: ["cost_centers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cost_centers")
        .select("id,name,code,description,active")
        .order("name");
      if (error) throw error;
      return data as CostCenter[];
    },
  });
}

type FormValues = { name: string; code: string | null; description: string | null };

const DUPLICATE_COST_CENTER_MESSAGE = "Este centro de custo já está cadastrado";

function isDuplicateNameError(error: { code?: string }) {
  return error.code === "23505";
}

export function CostCentersTab({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data: centers, isLoading } = useCostCenters();

  const create = useMutation({
    mutationFn: async (v: FormValues) => {
      const { data: existing, error: lookupError } = await supabase.from("cost_centers").select("id,name");
      if (lookupError) throw lookupError;
      const normalizedName = v.name.trim().toLocaleLowerCase("pt-BR");
      if (existing?.some((item) => item.name.trim().toLocaleLowerCase("pt-BR") === normalizedName)) {
        throw new Error(DUPLICATE_COST_CENTER_MESSAGE);
      }
      const { error } = await supabase.from("cost_centers").insert({ ...v, created_by: userId });
      if (error) throw new Error(isDuplicateNameError(error) ? DUPLICATE_COST_CENTER_MESSAGE : error.message);
    },
    onSuccess: () => { toast.success("Centro de custo criado"); qc.invalidateQueries({ queryKey: ["cost_centers"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: async (v: FormValues & { id: string }) => {
      const { data: existing, error: lookupError } = await supabase.from("cost_centers").select("id,name");
      if (lookupError) throw lookupError;
      const normalizedName = v.name.trim().toLocaleLowerCase("pt-BR");
      if (existing?.some((item) => item.id !== v.id && item.name.trim().toLocaleLowerCase("pt-BR") === normalizedName)) {
        throw new Error(DUPLICATE_COST_CENTER_MESSAGE);
      }
      const { error } = await supabase.from("cost_centers").update({ name: v.name, code: v.code, description: v.description }).eq("id", v.id);
      if (error) throw new Error(isDuplicateNameError(error) ? DUPLICATE_COST_CENTER_MESSAGE : error.message);
    },
    onSuccess: () => { toast.success("Centro de custo atualizado"); qc.invalidateQueries({ queryKey: ["cost_centers"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cost_centers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Centro de custo removido"); qc.invalidateQueries({ queryKey: ["cost_centers"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim();
    const code = String(fd.get("code") || "").trim();
    const description = String(fd.get("description") || "").trim();
    if (name.length < 2) return toast.error("Nome muito curto");
    create.mutate({ name, code: code || null, description: description || null }, { onSuccess: () => form.reset() });
  }

  return (
    <div className="space-y-6">
      <RegistrationCard title="Novo centro de custo" actions={(open) => <Button type="submit" form="new-cost-center-form" variant="ghost" size="compactIcon" aria-label="Salvar centro de custo" title="Salvar centro de custo" disabled={!open || create.isPending}><Save className="h-4 w-4" /></Button>}>
          <form id="new-cost-center-form" onSubmit={onCreate} className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1.5fr)]">
            <div className="min-w-0 space-y-2"><Label htmlFor="cc-name">Nome</Label><Input id="cc-name" name="name" required /></div>
            <div className="min-w-0 space-y-2"><Label htmlFor="cc-code">Código</Label><Input id="cc-code" name="code" placeholder="Ex.: CC-100" /></div>
            <div className="min-w-0 space-y-2"><Label htmlFor="cc-desc">Descrição</Label><Textarea id="cc-desc" name="description" rows={1} className="min-h-9 resize-none" /></div>
          </form>
      </RegistrationCard>

      <RegistrationCard title="Centros de custo">
          {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> :
            !centers?.length ? <p className="text-sm text-muted-foreground">Sem centros de custo.</p> :
            <Table collapsibleRecords>
              <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Código</TableHead><TableHead>Descrição</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {centers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{c.code || "—"}</TableCell>
                    <TableCell className="whitespace-normal break-words text-sm text-muted-foreground">{c.description || "—"}</TableCell>
                    <TableCell className="space-x-1 text-right">
                      <EditCostCenterDialog center={c} onSave={(v) => update.mutate({ id: c.id, ...v })} />
                       <LinkedRecordDeletionDialog
                         entityId={c.id}
                         entityName={c.name}
                         entityLabel="centro de custo"
                         linkField="cost_center_id"
                         destinations={(centers ?? []).map((center) => ({ id: center.id, name: center.name }))}
                         onDelete={() => remove.mutate(c.id)}
                         deleting={remove.isPending}
                       />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
      </RegistrationCard>
    </div>
  );
}

function EditCostCenterDialog({ center, onSave }: { center: CostCenter; onSave: (v: FormValues) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="compactIcon" variant="ghost" title="Editar" aria-label="Editar">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Editar centro de custo</DialogTitle></DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const name = String(fd.get("name") || "").trim();
            const code = String(fd.get("code") || "").trim();
            const description = String(fd.get("description") || "").trim();
            if (name.length < 2) return toast.error("Nome muito curto");
            onSave({ name, code: code || null, description: description || null });
            setOpen(false);
          }}
        >
          <div className="space-y-2"><Label>Nome</Label><Input name="name" defaultValue={center.name} required /></div>
          <div className="space-y-2"><Label>Código</Label><Input name="code" defaultValue={center.code ?? ""} /></div>
          <div className="space-y-2"><Label>Descrição</Label><Textarea name="description" rows={3} defaultValue={center.description ?? ""} /></div>
          <DialogFooter><Button type="submit">Salvar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
