import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CdeSection } from "./cde-section";
import { BANK_LOGO_BUCKET, BANK_LOGO_GROUP, BankLogo, useBankLogoConfig } from "./bank-logos";

export function CdeBankLogos() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, File | null>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const { data, isLoading } = useBankLogoConfig();
  const banks = useQuery({ queryKey: ["cde-bank-logo-banks"], queryFn: async () => {
    const result = await supabase.from("cash_flow_bank_accounts").select("id,name,bank_name").order("name");
    if (result.error) throw result.error;
    return result.data;
  } });
  async function save() {
    if (!data) return;
    setBusy(true);
    const uploaded: string[] = [];
    let persisted = false;
    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error("Sessão não encontrada.");
      const next = { ...data.config };
      const retired: string[] = [];
      for (const [id, file] of Object.entries(draft)) {
        if (next[id]?.path) retired.push(next[id].path);
        if (!file) { delete next[id]; continue; }
        if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 2 * 1024 * 1024 || !file.size) throw new Error("Envie PNG ou JPEG de até 2 MB.");
        const path = `${user.id}/${id}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : "jpg"}`;
        const result = await supabase.storage.from(BANK_LOGO_BUCKET).upload(path, file, { contentType: file.type });
        if (result.error) throw result.error;
        uploaded.push(path);
        next[id] = { path, fileName: file.name };
      }
      const payload = { variant_key: JSON.stringify(next), chosen_by: user.id };
      const result = data.exists
        ? await supabase.from("cde_selected").update(payload).eq("group_key", BANK_LOGO_GROUP).eq("is_primary", true).select("variant_key").single()
        : await supabase.from("cde_selected").insert({ ...payload, group_key: BANK_LOGO_GROUP, is_primary: true }).select("variant_key").single();
      if (result.error || result.data?.variant_key !== payload.variant_key) throw result.error ?? new Error("Salvamento não confirmado.");
      persisted = true;
      setDraft({});
      await qc.invalidateQueries({ queryKey: ["cde-bank-logos"] });
      if (retired.length) {
        const removal = await supabase.storage.from(BANK_LOGO_BUCKET).remove(retired);
        if (removal.error) toast.error("Logomarca salva, mas não foi possível remover o arquivo anterior.");
      }
      toast.success("Logomarcas atualizadas");
    } catch (e) {
      if (!persisted && uploaded.length) await supabase.storage.from(BANK_LOGO_BUCKET).remove(uploaded);
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar as logomarcas.");
    } finally { setBusy(false); }
  }
  return <CdeSection title="Logomarcas dos bancos" open={open} actions={<>
    <Button variant="ghost" size="compactIcon" title="Salvar logomarcas" aria-label="Salvar logomarcas" disabled={busy || isLoading || !Object.keys(draft).length} onClick={() => void save()}><Save /></Button>
    <Button variant="ghost" size="compactIcon" title="Cancelar alterações das logomarcas" aria-label="Cancelar alterações das logomarcas" disabled={busy} onClick={() => setDraft({})}><X /></Button>
    <Button variant="ghost" size="compactIcon" title={open ? "Recolher logomarcas" : "Exibir logomarcas"} aria-label={open ? "Recolher logomarcas" : "Exibir logomarcas"} onClick={() => setOpen(!open)}>{open ? <ChevronUp /> : <ChevronDown />}</Button>
  </>}>
    {banks.isError ? <p className="text-sm text-destructive">Não foi possível carregar os bancos.</p> : null}
    <div className="space-y-4">{banks.data?.map(bank => <div key={bank.id} className="flex min-w-0 flex-wrap items-center gap-3">
      <BankLogo bank={bank} />
      <div className="min-w-0 flex-1 space-y-1"><Label htmlFor={`bank-logo-${bank.id}`}>{bank.name} · PNG/JPEG</Label><Input key={`${bank.id}:${Object.keys(draft).length}`} id={`bank-logo-${bank.id}`} type="file" accept="image/png,image/jpeg" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (!file) return; if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 2 * 1024 * 1024) { toast.error("Envie PNG ou JPEG de até 2 MB."); return; } setDraft(current => ({ ...current, [bank.id]: file })); }} />
      <p className="text-xs text-muted-foreground">{draft[bank.id]?.name ?? (bank.id in draft ? "Restaurar logomarca original" : data?.config[bank.id]?.fileName ?? "Logomarca original")}</p></div>
      {data?.config[bank.id] || draft[bank.id] ? <Button variant="ghost" size="compactIcon" title="Restaurar logomarca original" aria-label={`Restaurar logomarca de ${bank.name}`} disabled={busy} onClick={() => setDraft(current => ({ ...current, [bank.id]: null }))}><Trash2 /></Button> : null}
    </div>)}</div>
  </CdeSection>;
}