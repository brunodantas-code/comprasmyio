import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BANK_SYNC_REFETCH_INTERVAL, BRL, formatDate, isPostingAccount } from "./shared";
import { stageLabel, suggestMatches, type BankMovement, type SettlementPayable } from "./settlement-rules";
import { useSettlementPayables } from "./settlement-tab";
import { BatchClassify, ClassifyTransaction, ReconcileDialog, SelectSimilarButton, type Transaction } from "./cash-register-tab";
import { ActionSlot } from "./action-slot";
import { CreateTransactionRuleButton } from "./classification-rules-card";
import { useCashFlowAccounts } from "./chart-of-accounts-tab";
import { Checkbox } from "@/components/ui/checkbox";
import { useTableFilters } from "@/components/use-table-filters";
import { TableSortMenu, type TableSorting } from "@/components/table-sort-menu";
import { compareColumnValues } from "@/lib/column-sort";
import { emptyTransactionAllocation, TransactionAllocationSummary, transactionAllocationText, useTransactionAllocationOptions } from "./transaction-allocation";
import { FinanceFullscreenButton, useFinanceFullscreen } from "./fullscreen-tab";

/** Conciliação: saídas do extrato pendentes com sugestões automáticas por valor e data. */
export function ReconciliationTab({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data: payables = [] } = useSettlementPayables();
  const { data: accounts = [] } = useCashFlowAccounts();
  const postingAccounts = useMemo(() => accounts.filter(a => isPostingAccount(a, accounts)), [accounts]);
  const { data: allocation = emptyTransactionAllocation } = useTransactionAllocationOptions();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sorting, setSorting] = useState<TableSorting>();
  const { full, setFull } = useFinanceFullscreen();
  const { data: movements = [], isLoading } = useQuery({ queryKey: ["cash-flow-transactions-pending"], refetchInterval: BANK_SYNC_REFETCH_INTERVAL, refetchOnWindowFocus: true, queryFn: async () => {
    const result: Transaction[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from("cash_flow_transactions").select("id,posted_at,amount,description,reconciliation_status,bank_account_id,external_id,account_id,cost_center_id,project_id,client_id,fiscal_period,competence_period,cash_period").in("reconciliation_status", ["pendente", "parcial"]).order("posted_at", { ascending: false }).order("id").range(offset, offset + 999);
      if (error) throw error;
      result.push(...(data ?? []) as Transaction[]);
      if ((data?.length ?? 0) < 1000) return result;
    }
  } });
  const accountName = (m: Transaction) => accounts.find(a => a.id === m.account_id)?.name ?? "A classificar";
  const filters = useTableFilters(movements, [
    { key: "date", label: "Data", kind: "date", value: m => m.posted_at },
    { key: "description", label: "Fornecedor / descrição", value: m => m.description },
    { key: "account", label: "Plano de Contas", value: accountName },
    { key: "allocation", label: "Alocação", value: m => transactionAllocationText(m, allocation) },
    { key: "amount", label: "Valor", kind: "number", value: m => m.amount },
    { key: "match", label: "Correspondência", value: m => suggestMatches(m, payables).length ? "Com sugestão" : "Sem correspondência" },
  ]);
  const sortColumns = [{ key: "description", label: "Fornecedor / descrição" }, { key: "date", label: "Data" }, { key: "amount", label: "Valor" }, { key: "account", label: "Plano de Contas" }];
  const sortValue = (m: Transaction, key: string) => key === "amount" ? Number(m.amount) : key === "date" ? m.posted_at : key === "account" ? accountName(m) : m.description;
  const visible = sorting ? [...filters.filtered].sort((a, b) => compareColumnValues(sorting.key === "amount" ? "number" : "text", sortValue(a, sorting.key), sortValue(b, sorting.key), sorting.direction)) : filters.filtered;
  const rows = visible.map(m => ({ movement: m, matches: suggestMatches(m, payables) }));
  const refresh = () => { ["cash-flow-transactions-pending", "cash-flow-transactions"].forEach(k => void qc.invalidateQueries({ queryKey: [k] })); };
  const toggle = (id: string, on: boolean) => setSelected(current => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next; });
  const paidWaiting = payables.filter((p) => p.payment_stage === "pago" && p.status !== "conciliado");
  const confirm = useMutation({ mutationFn: async ({ m, p }: { m: BankMovement; p: SettlementPayable }) => {
    const { error } = await supabase.from("cash_flow_reconciliations").insert({ transaction_id: m.id, payable_id: p.id, matched_amount: Math.abs(Number(m.amount)), matched_by: userId }); if (error) throw error;
  }, onSuccess: () => { toast.success("Conciliado"); ["cash-flow-transactions-pending", "cash-flow-transactions", "cash-flow-settlement", "cash-flow-payables"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); }, onError: (e: Error) => toast.error(e.message) });

  return <div className={full ? "fixed inset-0 z-50 flex min-w-0 flex-col gap-5 overflow-hidden bg-background p-4" : "space-y-5"}>
    <div className="flex shrink-0 items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">Conciliação bancária</h2><p className="text-sm text-muted-foreground">Movimentações do extrato e correspondências com pagamentos.</p></div><FinanceFullscreenButton full={full} onToggle={() => setFull(value => !value)} label="a conciliação" /></div>
    <div className="grid shrink-0 gap-3 sm:grid-cols-3">
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Movimentações pendentes</p><p className="text-xl font-bold">{movements.length}</p></div>
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Com sugestão</p><p className="text-xl font-bold">{rows.filter((r) => r.matches.length).length}</p></div>
      <div className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Pagos sem extrato</p><p className="text-xl font-bold">{paidWaiting.length}</p></div>
    </div>
    <section aria-label="Movimentações da conciliação" className={full ? "flex min-h-0 min-w-0 flex-1 flex-col rounded-lg border p-4" : "rounded-lg border p-4"}>
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2 erp-list-toolbar">
        {filters.menu}<TableSortMenu columns={sortColumns} value={sorting} onChange={setSorting} />
        <BatchClassify ids={[...selected]} accounts={postingAccounts} allocation={allocation} onDone={() => { setSelected(new Set()); refresh(); }} />
        {selected.size > 0 && <><span className="text-xs text-muted-foreground">{selected.size} selecionado(s)</span><Button variant="ghost" size="compactIcon" title="Limpar seleção" aria-label="Limpar seleção" onClick={() => setSelected(new Set())}><X /></Button></>}
      </div>
      <div className={full ? "min-h-0 min-w-0 flex-1 overflow-auto" : "min-w-0"}>
      {filters.summary}
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : !rows.length ? <p className="text-sm text-muted-foreground">Nenhuma saída pendente. Importe o extrato (OFX) em Caixa.</p> :
      <Table containerClassName={full ? "md:max-h-none md:overflow-visible" : ""}><TableHeader><TableRow><TableHead className="w-8 pl-3"><div className="flex items-center"><Checkbox aria-label="Selecionar todos os exibidos" screen="components/cash-flow/reconciliation-tab.tsx" checked={visible.length > 0 && visible.every(m => selected.has(m.id))} onCheckedChange={v => setSelected(v ? new Set(visible.map(m => m.id)) : new Set())} /></div></TableHead><TableHead>Data</TableHead><TableHead>Descrição do extrato</TableHead><TableHead>Plano de Contas</TableHead><TableHead>{filters.header("allocation")}</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Correspondência</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map(({ movement: m, matches }) => <TableRow key={m.id}>
          <TableCell className="pl-3"><div className="flex items-center"><Checkbox aria-label={`Selecionar ${m.description}`} screen="components/cash-flow/reconciliation-tab.tsx" checked={selected.has(m.id)} onCheckedChange={v => toggle(m.id, !!v)} /></div></TableCell>
          <TableCell>{formatDate(m.posted_at)}</TableCell>
          <TableCell className="max-w-64 whitespace-normal">{m.description}</TableCell>
          <TableCell>{accountName(m)}</TableCell>
          <TableCell className="min-w-40"><TransactionAllocationSummary transaction={m} options={allocation} /></TableCell>
          <TableCell className={`text-right font-semibold ${m.amount < 0 ? "text-destructive" : "text-primary"}`}>{BRL.format(Number(m.amount))}</TableCell>
          <TableCell>{matches.length ? <div className="space-y-1">{matches.slice(0, 3).map((p) => <div key={p.id} className="flex items-center gap-2"><span className="min-w-0 text-sm"><span className="font-medium">{p.approval_number ?? p.item_name}</span> <span className="text-xs text-muted-foreground">· {stageLabel(p)}</span></span><Button size="compactIcon" variant="ghost" disabled={confirm.isPending} onClick={() => confirm.mutate({ m, p })} title="Confirmar conciliação" aria-label={`Conciliar com ${p.approval_number ?? p.item_name}`}><Link2 className="h-4 w-4" /></Button></div>)}</div> : <span className="text-sm text-muted-foreground">Sem correspondência</span>}</TableCell>
          <TableCell><div className="flex items-center gap-1"><SelectSimilarButton description={m.description} onSelect={() => setSelected(current => new Set([...current, ...visible.filter(other => other.description.trim().toLocaleLowerCase("pt-BR") === m.description.trim().toLocaleLowerCase("pt-BR")).map(other => other.id)]))} /><CreateTransactionRuleButton transaction={m} accounts={postingAccounts} userId={userId} /><ClassifyTransaction transaction={m} accounts={postingAccounts} allocation={allocation} onDone={refresh} /><ActionSlot present={m.amount < 0}><ReconcileDialog transaction={m} payables={payables.filter(p => !["cancelado", "conciliado"].includes(p.status))} userId={userId} /></ActionSlot></div></TableCell>
        </TableRow>)}</TableBody></Table>}
      </div>
    </section>
  </div>;
}
