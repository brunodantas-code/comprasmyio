import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, CircleDollarSign, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTableFilters } from "@/components/use-table-filters";
import { BRL, BankAccount, formatDate } from "./shared";
import { stageLabel, type SettlementPayable } from "./settlement-rules";
import { FinanceFullscreenButton, useFinanceFullscreen } from "./fullscreen-tab";

const SELECT = "id,approval_number,item_name,amount,due_date,status,payment_stage,scheduled_date,scheduled_bank_account_id,scheduled_by,schedule_note,release_comment,released_at,paid_at";

export function useSettlementPayables() {
  return useQuery({ queryKey: ["cash-flow-settlement"], queryFn: async () => {
    const { data, error } = await supabase.from("cash_flow_payables").select(SELECT).neq("status", "cancelado").order("due_date", { ascending: true, nullsFirst: false });
    if (error) throw error; return (data ?? []) as SettlementPayable[];
  } });
}

function useBanks() {
  return useQuery({ queryKey: ["cash-flow-bank-accounts"], queryFn: async () => { const { data, error } = await supabase.from("cash_flow_bank_accounts").select("*").order("name"); if (error) throw error; return data as BankAccount[]; } });
}

/** Agendamento (Financeiro) e Liberação da liquidação (CFO/CEO/Admin do ERP). */
export function SettlementTab({ userId, mode, canSchedule, canRelease }: { userId: string; mode: "schedule" | "release"; canSchedule: boolean; canRelease: boolean }) {
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useSettlementPayables();
  const { data: banks = [] } = useBanks();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<null | "schedule" | "approve" | "reject" | "paid">(null);
  const scoped = useMemo(() => mode === "schedule"
    ? rows.filter((r) => r.payment_stage !== "pago" && ["a_pagar", "parcialmente_conciliado"].includes(r.status))
    : rows.filter((r) => r.payment_stage === "aguardando_liberacao"), [rows, mode]);
  const bankName = (id: string | null) => banks.find((b) => b.id === id)?.name ?? "—";
  const filters = useTableFilters(scoped, [
    { key: "approval", label: "Approval", value: (r) => r.approval_number },
    { key: "item", label: "Descrição", value: (r) => r.item_name },
    { key: "due", label: "Vencimento", kind: "date", value: (r) => r.due_date, display: (r) => formatDate(r.due_date) },
    { key: "scheduled", label: "Agendado para", kind: "date", value: (r) => r.scheduled_date, display: (r) => formatDate(r.scheduled_date) },
    { key: "bank", label: "Conta", value: (r) => bankName(r.scheduled_bank_account_id) },
    { key: "amount", label: "Valor", kind: "number", value: (r) => Number(r.amount), display: (r) => BRL.format(Number(r.amount)) },
    { key: "stage", label: "Situação", value: (r) => stageLabel(r) },
  ]);
  const visible = filters.filtered;
  const chosen = scoped.filter((r) => selected.has(r.id));
  const total = chosen.reduce((s, r) => s + Number(r.amount), 0);
  const refresh = () => { setSelected(new Set()); setDialog(null); qc.invalidateQueries({ queryKey: ["cash-flow-settlement"] }); qc.invalidateQueries({ queryKey: ["cash-flow-payables"] }); qc.invalidateQueries({ queryKey: ["cash-flow-payables-reconcile"] }); };
  const toggle = (id: string, on: boolean) => { const next = new Set(selected); if (on) next.add(id); else next.delete(id); setSelected(next); };
  const ids = chosen.map((r) => r.id);
  const can = (fn: (r: SettlementPayable) => boolean) => chosen.length > 0 && chosen.every(fn);
  const sums = mode === "schedule"
    ? [["A agendar", scoped.filter((r) => ["aberto", "rejeitado"].includes(r.payment_stage))], ["Aguardando liberação", scoped.filter((r) => r.payment_stage === "aguardando_liberacao")], ["Liberados para pagar", scoped.filter((r) => r.payment_stage === "liberado")]] as const
    : [["Aguardando liberação", scoped]] as const;

  const { full, setFull } = useFinanceFullscreen();
  return <div className={full ? "fixed inset-0 z-50 space-y-5 overflow-auto bg-background p-4" : "space-y-5"}>
    <div className="flex items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">{mode === "schedule" ? "Agendamento de pagamentos" : "Liberação para liquidação"}</h2><p className="text-sm text-muted-foreground">{mode === "schedule" ? "Agende as contas a pagar, envie para liberação e registre o pagamento efetuado." : "Libere ou recuse os pagamentos agendados. Quem agendou não pode liberar."}</p></div><FinanceFullscreenButton full={full} onToggle={() => setFull(value => !value)} label="a liquidação" /></div>
    <div className="grid gap-3 sm:grid-cols-3">{sums.map(([label, list]) => <div key={label} className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-xl font-bold">{BRL.format(list.reduce((s, r) => s + Number(r.amount), 0))}</p><p className="text-xs text-muted-foreground">{list.length} pagamento(s)</p></div>)}</div>
    <section className="rounded-lg border p-4">
      {filters.summary}
      <div className="mb-2 flex flex-wrap items-center gap-2 erp-list-toolbar">{filters.menu}
        {mode === "schedule" && canSchedule ? <>
          <Button size="sm" variant="outline" disabled={!can((r) => ["aberto", "rejeitado", "aguardando_liberacao"].includes(r.payment_stage))} onClick={() => setDialog("schedule")}><CalendarClock className="h-4 w-4" />Agendar</Button>
          <Button size="sm" variant="outline" disabled={!can((r) => r.payment_stage === "liberado")} onClick={() => setDialog("paid")}><CircleDollarSign className="h-4 w-4" />Marcar como pago</Button>
        </> : null}
        {mode === "release" && canRelease ? <>
          <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => setDialog("approve")}><Check className="h-4 w-4" />Liberar</Button>
          <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => setDialog("reject")}><X className="h-4 w-4" />Recusar</Button>
        </> : null}
        {chosen.length ? <span className="text-sm text-muted-foreground">{chosen.length} selecionado(s) · {BRL.format(total)}</span> : null}
      </div>
      {mode === "release" && !canRelease ? <p className="mb-2 text-sm text-muted-foreground">Somente CFO, CEO ou Admin do ERP liberam pagamentos.</p> : null}
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : !visible.length ? <p className="text-sm text-muted-foreground">{mode === "schedule" ? "Nenhuma conta classificada para agendar." : "Nenhum pagamento aguardando liberação."}</p> :
      <Table containerClassName={full ? "md:max-h-none md:overflow-visible" : ""}><TableHeader><TableRow><TableHead className="w-8 pl-3"><div className="flex items-center"><Checkbox aria-label="Selecionar todos" screen="components/cash-flow/settlement-tab.tsx" checked={visible.length > 0 && visible.every((r) => selected.has(r.id))} onCheckedChange={(v) => setSelected(v ? new Set(visible.map((r) => r.id)) : new Set())} /></div></TableHead>{["approval", "item", "due", "scheduled", "bank", "amount", "stage"].map((k) => <TableHead key={k}>{filters.header(k)}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{visible.map((r) => <TableRow key={r.id}>
          <TableCell className="pl-3"><div className="flex items-center"><Checkbox aria-label={`Selecionar ${r.approval_number ?? r.item_name}`} screen="components/cash-flow/settlement-tab.tsx" checked={selected.has(r.id)} onCheckedChange={(v) => toggle(r.id, !!v)} /></div></TableCell>
          <TableCell>{r.approval_number ?? "—"}</TableCell>
          <TableCell className="max-w-64 whitespace-normal"><p className="font-medium">{r.item_name}</p>{r.schedule_note ? <p className="text-xs text-muted-foreground">{r.schedule_note}</p> : null}{r.payment_stage === "rejeitado" && r.release_comment ? <p className="text-xs text-destructive">Recusado: {r.release_comment}</p> : null}</TableCell>
          <TableCell>{formatDate(r.due_date)}</TableCell>
          <TableCell>{formatDate(r.scheduled_date)}</TableCell>
          <TableCell>{bankName(r.scheduled_bank_account_id)}</TableCell>
          <TableCell className="text-right font-semibold">{BRL.format(Number(r.amount))}</TableCell>
          <TableCell>{stageLabel(r)}</TableCell>
        </TableRow>)}</TableBody></Table>}
    </section>
    {dialog === "schedule" ? <ScheduleDialog banks={banks.filter((b) => b.active)} count={chosen.length} total={total} defaultDate={chosen.map((r) => r.due_date).filter(Boolean).sort()[0] ?? ""} ids={ids} onClose={() => setDialog(null)} onDone={refresh} /> : null}
    {dialog === "approve" || dialog === "reject" ? <DecisionDialog approve={dialog === "approve"} ids={ids} count={chosen.length} total={total} ownCount={chosen.filter((r) => r.scheduled_by === userId).length} onClose={() => setDialog(null)} onDone={refresh} /> : null}
    {dialog === "paid" ? <PaidDialog ids={ids} count={chosen.length} total={total} onClose={() => setDialog(null)} onDone={refresh} /> : null}
  </div>;
}

function ScheduleDialog({ banks, ids, count, total, defaultDate, onClose, onDone }: { banks: BankAccount[]; ids: string[]; count: number; total: number; defaultDate: string; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(defaultDate); const [bank, setBank] = useState(banks[0]?.id ?? ""); const [note, setNote] = useState("");
  const save = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc("cash_flow_schedule_payables", { _ids: ids, _date: date, _bank: bank, _note: note }); if (error) throw error; }, onSuccess: () => { toast.success("Agendamento enviado para liberação"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Agendar pagamento</DialogTitle><DialogDescription>{count} pagamento(s) · {BRL.format(total)}. Após agendar, segue para liberação.</DialogDescription></DialogHeader>
    <div className="space-y-3"><div className="space-y-1"><Label htmlFor="sch-date">Data do pagamento</Label><Input id="sch-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="space-y-1"><Label>Conta bancária</Label>{banks.length ? <Select value={bank} onValueChange={setBank}><SelectTrigger aria-label="Conta bancária"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.name} · {b.bank_name}</SelectItem>)}</SelectContent></Select> : <p className="text-sm text-muted-foreground">Cadastre uma conta bancária em Caixa.</p>}</div>
      <div className="space-y-1"><Label htmlFor="sch-note">Observação</Label><Textarea id="sch-note" value={note} onChange={(e) => setNote(e.target.value)} /></div></div>
    <DialogFooter><Button disabled={!date || !bank || save.isPending} onClick={() => save.mutate()}>Confirmar</Button></DialogFooter></DialogContent></Dialog>;
}

function DecisionDialog({ approve, ids, count, total, ownCount, onClose, onDone }: { approve: boolean; ids: string[]; count: number; total: number; ownCount: number; onClose: () => void; onDone: () => void }) {
  const [comment, setComment] = useState("");
  const save = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc("cash_flow_decide_release", { _ids: ids, _approve: approve, _comment: comment }); if (error) throw error; }, onSuccess: () => { toast.success(approve ? "Liquidação liberada" : "Agendamento recusado"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>{approve ? "Liberar liquidação" : "Recusar agendamento"}</DialogTitle><DialogDescription>{count} pagamento(s) · {BRL.format(total)}</DialogDescription></DialogHeader>
    {ownCount ? <p className="text-sm text-destructive">{ownCount} pagamento(s) foram agendados por você e não podem ser decididos por você.</p> : null}
    <div className="space-y-1"><Label htmlFor="rel-comment">{approve ? "Comentário (opcional)" : "Motivo da recusa"}</Label><Textarea id="rel-comment" value={comment} onChange={(e) => setComment(e.target.value)} /></div>
    <DialogFooter><Button disabled={save.isPending || ownCount > 0 || (!approve && !comment.trim())} onClick={() => save.mutate()}>Confirmar</Button></DialogFooter></DialogContent></Dialog>;
}

function PaidDialog({ ids, count, total, onClose, onDone }: { ids: string[]; count: number; total: number; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const save = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc("cash_flow_mark_paid", { _ids: ids, _paid_on: date }); if (error) throw error; }, onSuccess: () => { toast.success("Pagamento registrado"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Registrar pagamento efetuado</DialogTitle><DialogDescription>{count} pagamento(s) · {BRL.format(total)}. A conciliação com o extrato é feita depois.</DialogDescription></DialogHeader>
    <div className="space-y-1"><Label htmlFor="paid-date">Data do pagamento</Label><Input id="paid-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
    <DialogFooter><Button disabled={!date || save.isPending} onClick={() => save.mutate()}>Confirmar</Button></DialogFooter></DialogContent></Dialog>;
}
