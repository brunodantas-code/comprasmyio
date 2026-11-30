import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Save, Trash2, Wand2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MoneyInput } from "@/components/ui/money-input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { filterCodeUsers as filterAccountOptions } from "@/lib/code-user-search";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RegistrationCard } from "@/components/registration-card";
import { Account, BRL, accountLabel } from "./shared";
import { ruleAmountBounds, type ClassificationRule } from "./classification-rules";
import { useTextCaseChoice } from "@/hooks/use-text-case-choice";
import { SpendTextCaseToggle } from "@/components/spend/text-case-toggle";
import { spendDescription } from "@/components/spend/text-case";

export function useClassificationRules() {
  return useQuery({ queryKey: ["cash-flow-rules"], queryFn: async () => { const { data, error } = await supabase.from("cash_flow_classification_rules").select("id,match_text,account_id,amount_min,amount_max,note,active").order("match_text"); if (error) throw error; return (data ?? []) as ClassificationRule[]; } });
}

const range = (r: ClassificationRule) => r.amount_min == null && r.amount_max == null ? "Qualquer valor" : r.amount_min != null && r.amount_max != null ? (Number(r.amount_min) === Number(r.amount_max) ? BRL.format(Number(r.amount_min)) : `${BRL.format(Number(r.amount_min))} a ${BRL.format(Number(r.amount_max))}`) : r.amount_min != null ? `A partir de ${BRL.format(Number(r.amount_min))}` : `Até ${BRL.format(Number(r.amount_max))}`;

/** Alocação De-Para do Finance: vários destinos por fornecedor, desempatados por faixa de valor. */
export function ClassificationRulesCard({ accounts, userId }: { accounts: Account[]; userId: string }) {
  const qc = useQueryClient();
  const { data: rules = [] } = useClassificationRules();
  const [editing, setEditing] = useState<ClassificationRule | "new" | null>(null);
  const [sentenceCase, setSentenceCase] = useTextCaseChoice(`finance-rules:${userId}`);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["cash-flow-rules"] }); };
  const apply = useMutation({ mutationFn: async () => { const { data, error } = await supabase.rpc("cash_flow_apply_rules"); if (error) throw error; return data as number; }, onSuccess: (n) => { toast.success(`${n} lançamento(s) classificados pelo De-Para`); qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] }); }, onError: (e: Error) => toast.error(e.message) });
  const toggle = useMutation({ mutationFn: async (r: ClassificationRule) => { const { error } = await supabase.from("cash_flow_classification_rules").update({ active: !r.active }).eq("id", r.id); if (error) throw error; }, onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  const remove = useMutation({ mutationFn: async (id: string) => { const { error } = await supabase.from("cash_flow_classification_rules").delete().eq("id", id); if (error) throw error; }, onSuccess: () => { toast.success("Regra excluída"); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const name = (id: string) => { const a = accounts.find((x) => x.id === id); return a ? accountLabel(a) : "—"; };

  return <RegistrationCard title="Fornecedores → Plano de Contas" actions={() => <>
    <SpendTextCaseToggle active={sentenceCase} onChange={setSentenceCase} />
    <Button size="compactIcon" variant="ghost" title="Aplicar regras aos lançamentos sem conta" aria-label="Aplicar regras aos lançamentos sem conta" disabled={apply.isPending || !rules.length} onClick={() => apply.mutate()}><Wand2 className="h-4 w-4" /></Button>
    <Button size="compactIcon" variant="ghost" title="Nova regra" aria-label="Nova regra" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /></Button>
  </>}>
    <p className="mb-3 text-sm text-muted-foreground">Lançamentos importados sem conta recebem a conta quando o texto aparece na descrição do extrato. Um fornecedor pode ter várias regras: a faixa de valor desempata; sem desempate, o lançamento fica com as opções para você escolher.</p>
    {!rules.length ? <p className="text-sm text-muted-foreground">Nenhuma regra cadastrada.</p> :
    <Table><TableHeader><TableRow><TableHead>Fornecedor / texto do extrato</TableHead><TableHead>Valor</TableHead><TableHead>Plano de Contas</TableHead><TableHead>Observação</TableHead><TableHead aria-label="Ações" /></TableRow></TableHeader>
      <TableBody>{rules.map((r) => <TableRow key={r.id} className={r.active ? "" : "opacity-60"}>
        <TableCell className="font-medium">{spendDescription(r.match_text, sentenceCase)}</TableCell><TableCell>{range(r)}</TableCell><TableCell>{name(r.account_id)}</TableCell><TableCell className="max-w-56 whitespace-normal text-sm text-muted-foreground">{r.note ?? "—"}</TableCell>
        <TableCell><div className="flex items-center justify-end gap-1"><Switch checked={r.active} onCheckedChange={() => toggle.mutate(r)} aria-label={r.active ? "Ativa" : "Inativa"} /><Button size="compactIcon" variant="ghost" aria-label="Editar" title="Editar" onClick={() => setEditing(r)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="compactIcon" variant="ghost" aria-label="Excluir" title="Excluir" onClick={() => { if (confirm(`Excluir a regra "${r.match_text}"?`)) remove.mutate(r.id); }}><Trash2 className="h-3.5 w-3.5" /></Button></div></TableCell>
      </TableRow>)}</TableBody></Table>}
    {editing ? <RuleDialog rule={editing === "new" ? null : editing} accounts={accounts} userId={userId} onClose={() => setEditing(null)} onDone={() => { setEditing(null); refresh(); }} /> : null}
  </RegistrationCard>;
}

export function CreateTransactionRuleButton({ transaction, accounts, userId }: { transaction: { description: string; amount: number; account_id: string | null }; accounts: Account[]; userId: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  return <><Button variant="ghost" size="compactIcon" title="Criar alocação De-Para" aria-label={`Criar alocação De-Para para ${transaction.description}`} onClick={() => setOpen(true)}><WandSparkles /></Button>{open ? <RuleDialog rule={null} initial={{ text: transaction.description, exact: String(Math.abs(transaction.amount)), accountId: transaction.account_id ?? "" }} accounts={accounts} userId={userId} onClose={() => setOpen(false)} onDone={() => { setOpen(false); void qc.invalidateQueries({ queryKey: ["cash-flow-rules"] }); }} /> : null}</>;
}

function RuleDialog({ rule, accounts, userId, onClose, onDone, initial }: { rule: ClassificationRule | null; accounts: Account[]; userId: string; onClose: () => void; onDone: () => void; initial?: { text: string; exact: string; accountId: string } }) {
  const isExact = rule?.amount_min != null && rule.amount_max != null && Number(rule.amount_min) === Number(rule.amount_max);
  const [text, setText] = useState(rule?.match_text ?? initial?.text ?? ""); const [accountId, setAccountId] = useState(rule?.account_id ?? initial?.accountId ?? "");
  const [exact, setExact] = useState(isExact ? String(rule?.amount_min) : initial?.exact ?? "");
  const [min, setMin] = useState(!isExact && rule?.amount_min != null ? String(rule.amount_min) : ""); const [max, setMax] = useState(!isExact && rule?.amount_max != null ? String(rule.amount_max) : ""); const [note, setNote] = useState(rule?.note ?? "");
  const save = useMutation({ mutationFn: async () => {
    const row = { match_text: text.trim(), account_id: accountId, ...ruleAmountBounds(min, exact, max), note: note.trim() || null };
    const { error } = rule ? await supabase.from("cash_flow_classification_rules").update(row).eq("id", rule.id).select("id").single() : await supabase.from("cash_flow_classification_rules").insert({ ...row, created_by: userId }).select("id").single();
    if (error) throw error;
  }, onSuccess: () => { toast.success("Regra salva"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-w-3xl grid-cols-[minmax(0,1fr)]" topActions={<Button variant="ghost" size="compactIcon" title="Salvar regra De-Para" aria-label="Salvar regra De-Para" disabled={text.trim().length < 2 || !accountId || save.isPending} onClick={() => save.mutate()}><Save /></Button>}><DialogHeader><DialogTitle>{rule ? "Editar regra" : "Nova regra De-Para"}</DialogTitle><DialogDescription>Fornecedor → Plano de Contas</DialogDescription></DialogHeader>
    <div className="grid min-w-0 gap-3 sm:grid-cols-3">
      <div className="min-w-0 space-y-1 sm:col-span-3"><Label htmlFor="rule-text">Fornecedor / texto do extrato</Label><Input id="rule-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Trecho que aparece na descrição" /></div>
      <div className="min-w-0 space-y-1 sm:col-span-3"><Label>Plano de Contas</Label><SearchableSelect aria-label="Plano de Contas" value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: accountLabel(a) }))} optionFilter={filterAccountOptions} placeholder="Selecionar conta" emptyText="Nenhuma conta encontrada" clearable={false} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor="rule-min">Valor mínimo (opcional)</Label><MoneyInput id="rule-min" value={min} onChange={(v) => { setMin(v); setExact(""); }} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor="rule-exact">Valor exato</Label><MoneyInput id="rule-exact" value={exact} onChange={(v) => { setExact(v); setMin(""); setMax(""); }} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor="rule-max">Valor máximo (opcional)</Label><MoneyInput id="rule-max" value={max} onChange={(v) => { setMax(v); setExact(""); }} /></div>
      <div className="min-w-0 space-y-1 sm:col-span-3"><Label htmlFor="rule-note">Observação</Label><Input id="rule-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: Honorários mensais" /></div>
    </div>
    </DialogContent></Dialog>;
}
