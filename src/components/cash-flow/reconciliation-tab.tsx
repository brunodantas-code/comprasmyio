import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BRL, formatDate } from "./shared";
import { stageLabel, suggestMatches, type BankMovement, type SettlementPayable } from "./settlement-rules";
import { useSettlementPayables } from "./settlement-tab";

/** Conciliação: saídas do extrato pendentes com sugestões automáticas por valor e data. */
export function ReconciliationTab({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data: payables = [] } = useSettlementPayables();
  const { data: movements = [], isLoading } = useQuery({ queryKey: ["cash-flow-transactions-pending"], queryFn: async () => {
    const { data, error } = await supabase.from("cash_flow_transactions").select("id,posted_at,amount,description,reconciliation_status,bank_account_id").lt("amount", 0).in("reconciliation_status", ["pendente", "parcial"]).order("posted_at", { ascending: false });
    if (error) throw error; return (data ?? []) as BankMovement[];
  } });
  const rows = useMemo(() => movements.map((m) => ({ movement: m, matches: suggestMatches(m, payables) })), [movements, payables]);
  const paidWaiting = payables.filter((p) => p.payment_stage === "pago" && p.status !== "conciliado");
  const confirm = useMutation({ mutationFn: async ({ m, p }: { m: BankMovement; p: SettlementPayable }) => {
    const { error } = await supabase.from("cash_flow_reconciliations").insert({ transaction_id: m.id, payable_id: p.id, matched_amount: Math.abs(Number(m.amount)), matched_by: userId }); if (error) throw error;
  }, onSuccess: () => { toast.success("Conciliado"); ["cash-flow-transactions-pending", "cash-flow-transactions", "cash-flow-settlement", "cash-flow-payables"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); }, onError: (e: Error) => toast.error(e.message) });

  return <div className="space-y-5">
    <div><h2 className="text-2xl font-bold">Conciliação bancária</h2><p className="text-sm text-muted-foreground">Saídas do extrato importado em Caixa, com sugestão automática pelo mesmo valor e data próxima (até 7 dias).</p></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Saídas a conciliar</p><p className="text-xl font-bold">{movements.length}</p></div>
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Com sugestão</p><p className="text-xl font-bold">{rows.filter((r) => r.matches.length).length}</p></div>
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Pagos sem extrato</p><p className="text-xl font-bold">{paidWaiting.length}</p></div>
    </div>
    <section className="rounded-lg border p-4">
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : !rows.length ? <p className="text-sm text-muted-foreground">Nenhuma saída pendente. Importe o extrato (OFX) em Caixa.</p> :
      <Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Descrição do extrato</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Sugestão</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map(({ movement: m, matches }) => <TableRow key={m.id}>
          <TableCell>{formatDate(m.posted_at)}</TableCell>
          <TableCell className="max-w-64 whitespace-normal">{m.description}</TableCell>
          <TableCell className="text-right font-semibold">{BRL.format(Number(m.amount))}</TableCell>
          <TableCell>{matches.length ? <div className="space-y-1">{matches.slice(0, 3).map((p) => <div key={p.id} className="flex items-center gap-2"><span className="min-w-0 text-sm"><span className="font-medium">{p.approval_number ?? p.item_name}</span> <span className="text-xs text-muted-foreground">· {stageLabel(p)}</span></span><Button size="sm" variant="outline" disabled={confirm.isPending} onClick={() => confirm.mutate({ m, p })} title="Confirmar conciliação"><Link2 className="h-4 w-4" />Conciliar</Button></div>)}</div> : <span className="text-sm text-muted-foreground">Sem correspondência — use Caixa para conciliar manualmente</span>}</TableCell>
        </TableRow>)}</TableBody></Table>}
    </section>
  </div>;
}
