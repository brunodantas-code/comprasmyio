import { ReimbursementDestination } from "@/components/reimbursement-accounts";
import { useTableFilters } from "@/components/use-table-filters";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, ListTree, Tags } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Account, BRL, accountLabel, formatDate, formatPeriod, isPostingAccount, monthValue, periodDate } from "./shared";
import { useCashFlowAccounts } from "./chart-of-accounts-tab";
import { dropdownSearchScore } from "@/lib/dropdown-search";
import { FinanceFullscreenButton, useFinanceFullscreen } from "./fullscreen-tab";

type Payable = { id: string; source_order_id: string; approval_number: string | null; request_type: string; item_name: string; amount: number; due_date: string | null; status: string; account_id: string | null; fiscal_period: string; competence_period: string; cash_period: string; projects: { name: string } | null; clients: { name: string } | null; cost_centers: { name: string } | null; profiles: { full_name: string } | null };
const statusLabel: Record<string, string> = { a_classificar: "Classificar", a_pagar: "A pagar", pago: "Pago", parcialmente_conciliado: "Parcialmente conciliado", conciliado: "Conciliado", cancelado: "Cancelado" };

export function PayablesTab({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data: accounts = [] } = useCashFlowAccounts();
  const postingAccounts = useMemo(() => accounts.filter((item) => isPostingAccount(item, accounts)), [accounts]);
  const { data: payables = [], isLoading } = useQuery({ queryKey: ["cash-flow-payables"], queryFn: async () => {
    const { data, error } = await supabase.from("cash_flow_payables").select("id,source_order_id,approval_number,request_type,item_name,amount,due_date,status,account_id,fiscal_period,competence_period,cash_period,projects(name),clients(name),cost_centers(name),profiles!cash_flow_payables_requester_id_fkey(full_name)").order("created_at", { ascending: false });
    if (error) throw error;
    return data as unknown as Payable[];
  }});
  const tableFilters = useTableFilters(payables, [
    { key: "approval", label: "Approval", value: p => p.approval_number },
    { key: "description", label: "Descrição", value: p => `${p.item_name} ${p.profiles?.full_name ?? p.request_type}` },
    { key: "allocation", label: "Alocação", value: p => p.projects?.name ?? p.clients?.name ?? "Interna" },
    { key: "center", label: "Centro de custo", value: p => p.cost_centers?.name },
    { key: "references", label: "Referências", value: p => [formatPeriod(p.fiscal_period), formatPeriod(p.competence_period), formatPeriod(p.cash_period)].join(" ") },
    { key: "amount", label: "Valor", kind: "number", value: p => p.amount, display: p => BRL.format(p.amount) },
    { key: "account", label: "Conta", value: p => accounts.find(a => a.id === p.account_id)?.name },
    { key: "status", label: "Situação", value: p => statusLabel[p.status] ?? p.status },
  ]);
  const visible = tableFilters.filtered;
  const pendingTotal = payables.filter((item) => !["conciliado", "cancelado"].includes(item.status)).reduce((sum, item) => sum + Number(item.amount), 0);
  const { full, setFull } = useFinanceFullscreen();
  return <div className={full ? "fixed inset-0 z-50 space-y-5 overflow-auto bg-background p-4" : "space-y-5"}>
    <div className="grid max-w-4xl gap-3 sm:grid-cols-3"><Summary label="Lançamentos recebidos" value={String(payables.length)} /><Summary label="A classificar" value={String(payables.filter((item) => item.status === "a_classificar").length)} /><Summary label="Total pendente" value={BRL.format(pendingTotal)} /></div>
    <Card><CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Contas a pagar</CardTitle><CardDescription>Approvals do Supply e despesas aprovadas no Spend.</CardDescription></div><FinanceFullscreenButton full={full} onToggle={() => setFull(value => !value)} label="contas a pagar" /></CardHeader><CardContent>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : !payables.length ? <p className="text-sm text-muted-foreground">Nenhum pagamento nesta situação.</p> : <>{tableFilters.summary}<><div className="mb-2 flex flex-wrap items-center gap-2 erp-list-toolbar">{tableFilters.menu}</div><Table containerClassName={full ? "md:max-h-none md:overflow-visible" : ""}><TableHeader><TableRow>{["approval", "description", "allocation", "center", "references", "amount", "account", "status"].map(key => <TableHead key={key}>{tableFilters.header(key)}</TableHead>)}</TableRow></TableHeader><TableBody>{visible.map((payable) => <TableRow key={payable.id}>
        <TableCell><PayableHistory payable={payable} accounts={accounts} /></TableCell><TableCell><p className="font-medium">{payable.item_name}</p><p className="text-xs text-muted-foreground">{payable.profiles?.full_name ?? payable.request_type}</p></TableCell><TableCell><p>{payable.projects?.name ?? payable.clients?.name ?? "Interna"}</p>{payable.projects?.name ? <p className="text-xs text-muted-foreground">Projeto</p> : payable.clients?.name ? <p className="text-xs text-muted-foreground">Cliente</p> : null}</TableCell><TableCell>{payable.cost_centers?.name ?? "—"}</TableCell><TableCell className="min-w-32 text-xs"><p>Emissão: {formatPeriod(payable.fiscal_period)}</p><p>Competência: {formatPeriod(payable.competence_period)}</p><p>Caixa: {formatPeriod(payable.cash_period)}</p></TableCell><TableCell className="text-right font-semibold">{BRL.format(Number(payable.amount))}</TableCell><TableCell>{accounts.find((item) => item.id === payable.account_id)?.name ?? "—"}</TableCell><TableCell>{payable.status === "a_classificar" ? <ClassifyPayable payable={payable} accounts={postingAccounts} userId={userId} onDone={() => qc.invalidateQueries({ queryKey: ["cash-flow-payables"] })} /> : <Badge variant="status">{statusLabel[payable.status] ?? payable.status}</Badge>}</TableCell>
      </TableRow>)}</TableBody></Table></></>}
    </CardContent></Card>
  </div>;
}

function Summary({ label, value }: { label: string; value: string }) { return <Card><CardContent className="flex min-h-20 items-center justify-between gap-3 p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="shrink-0 text-right text-xl font-bold text-foreground">{value}</p></CardContent></Card>; }

function ClassifyPayable({ payable, accounts, userId, onDone }: { payable: Payable; accounts: Account[]; userId: string; onDone: () => void }) {
  const currentPeriod = new Date().toISOString().slice(0, 7);
  const [open, setOpen] = useState(false); const [accountId, setAccountId] = useState(payable.account_id ?? ""); const [fiscal, setFiscal] = useState(monthValue(payable.fiscal_period)); const [due, setDue] = useState(monthValue(payable.due_date) || currentPeriod); const [competence, setCompetence] = useState(monthValue(payable.competence_period)); const [cash, setCash] = useState(monthValue(payable.cash_period));
  const save = useMutation({ mutationFn: async () => { if (!accountId || !fiscal || !due || !competence || !cash) throw new Error("Preencha o Plano de Contas e todas as referências mensais."); const { error } = await supabase.from("cash_flow_payables").update({ account_id: accountId, fiscal_period: periodDate(fiscal), due_date: periodDate(due), competence_period: periodDate(competence), cash_period: periodDate(cash), status: payable.status === "a_classificar" ? "a_pagar" : payable.status, classified_by: userId, classified_at: new Date().toISOString() }).eq("id", payable.id); if (error) throw error; }, onSuccess: () => { toast.success("Classificação salva"); setOpen(false); onDone(); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="ghost" className="h-auto p-0 hover:bg-transparent" title="Classificar" aria-label="Classificar"><Badge variant="status" className="cursor-pointer">Classificar</Badge></Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Classificar pagamento</DialogTitle></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2 sm:col-span-2"><Label>Plano de Contas</Label><AccountPicker accounts={accounts} value={accountId} onValueChange={setAccountId} /></div><PeriodSelect label="Emissão fiscal" value={fiscal} onValueChange={setFiscal} /><PeriodSelect label="Vencimento Original" value={due} onValueChange={setDue} /><PeriodSelect label="Competência" value={competence} onValueChange={setCompetence} /><PeriodSelect label="Caixa (Previsão)" value={cash} onValueChange={setCash} /></div><Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar classificação</Button></DialogContent></Dialog>;
}

function PeriodSelect({ label, value, onValueChange }: { label: string; value: string; onValueChange: (value: string) => void }) {
  const [initialYear = "", initialMonth = ""] = value.split("-");
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const currentYear = new Date().getFullYear();
  const years = Array.from(new Set([selectedYear, ...Array.from({ length: 16 }, (_, index) => String(currentYear - 5 + index))].filter(Boolean))).sort();
  const selectMonth = (month: string) => { setSelectedMonth(month); if (selectedYear) onValueChange(`${selectedYear}-${month}`); };
  const selectYear = (year: string) => { setSelectedYear(year); if (selectedMonth) onValueChange(`${year}-${selectedMonth}`); };
  return <div className="space-y-2"><Label>{label}</Label><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-2"><Select value={selectedMonth} onValueChange={selectMonth}><SelectTrigger aria-label={`${label}: mês`}><SelectValue placeholder="MM" /></SelectTrigger><SelectContent>{Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select><Select value={selectedYear} onValueChange={selectYear}><SelectTrigger aria-label={`${label}: ano`}><SelectValue placeholder="AAAA" /></SelectTrigger><SelectContent>{years.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div></div>;
}

function AccountPicker({ accounts, value, onValueChange }: { accounts: Account[]; value: string; onValueChange: (value: string) => void }) {
  const selected = accounts.find((account) => account.id === value);
  const [query, setQuery] = useState(selected ? accountLabel(selected) : "");
  const [showAll, setShowAll] = useState(false);
  const normalized = query.trim().toLocaleLowerCase("pt-BR");
  const visible = showAll || normalized
    ? accounts.filter((account) => showAll || dropdownSearchScore(accountLabel(account), query) >= 0)
    : [];

  function updateQuery(next: string) {
    setQuery(next);
    setShowAll(false);
    const exact = accounts.find((account) => account.code.toLocaleLowerCase("pt-BR") === next.trim().toLocaleLowerCase("pt-BR") || account.name.toLocaleLowerCase("pt-BR") === next.trim().toLocaleLowerCase("pt-BR"));
    onValueChange(exact?.id ?? "");
  }

  return <div className="space-y-2">
    <Command shouldFilter={false} className="rounded-md border bg-background">
      <CommandInput value={query} onValueChange={updateQuery} placeholder="Digite o número ou nome da conta" />
      {(showAll || normalized) && <CommandList className="border-t">
        {!visible.length && <CommandEmpty>Nenhuma conta encontrada.</CommandEmpty>}
        <CommandGroup heading={showAll ? "Plano de Contas" : "Sugestões"}>
          {visible.map((account) => <CommandItem key={account.id} value={`${account.code} ${account.name}`} onSelect={() => { onValueChange(account.id); setQuery(accountLabel(account)); setShowAll(false); }}>
            <Check className={account.id === value ? "opacity-100" : "opacity-0"} />
            <span>{accountLabel(account)}</span>
          </CommandItem>)}
        </CommandGroup>
      </CommandList>}
    </Command>
    <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setShowAll((current) => !current)}>
      <ListTree className="h-4 w-4" />{showAll ? "Ocultar Plano de Contas" : "Exibir todo o Plano de Contas"}
    </Button>
  </div>;
}

function PayableHistory({ payable, accounts }: { payable: Payable; accounts: Account[] }) {
  const [open, setOpen] = useState(false);
  const { data: logs = [] } = useQuery({ queryKey: ["cash-flow-payable-logs", payable.id], queryFn: async () => { const { data, error } = await supabase.from("cash_flow_payable_logs").select("id,action,details,created_at").eq("payable_id", payable.id).order("created_at", { ascending: false }); if (error) throw error; return data; }, enabled: open });
  const account = accounts.find((item) => item.id === payable.account_id);
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="link" className="h-auto p-0 font-mono text-xs font-normal !bg-transparent !text-foreground no-underline hover:!bg-transparent hover:!text-primary hover:underline" title="Ver detalhes do approval">{payable.approval_number ?? "—"}</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Approval {payable.approval_number ?? "sem número"}</DialogTitle></DialogHeader><div className="grid gap-3 text-sm sm:grid-cols-2"><div><span className="text-muted-foreground">Descrição</span><p>{payable.item_name}</p></div><div><span className="text-muted-foreground">Valor</span><p className="font-semibold">{BRL.format(Number(payable.amount))}</p></div><div><span className="text-muted-foreground">Plano de Contas</span><p>{account ? accountLabel(account) : "A classificar"}</p></div><div><span className="text-muted-foreground">Situação</span><p>{statusLabel[payable.status]}</p></div><div><span className="text-muted-foreground">Emissão fiscal</span><p>{formatPeriod(payable.fiscal_period)}</p></div><div><span className="text-muted-foreground">Vencimento Original</span><p>{formatPeriod(payable.due_date)}</p></div><div><span className="text-muted-foreground">Competência</span><p>{formatPeriod(payable.competence_period)}</p></div><div><span className="text-muted-foreground">Caixa</span><p>{formatPeriod(payable.cash_period)}</p></div></div><ReimbursementDestination orderId={payable.source_order_id} /><Button asChild variant="outline"><a href={`/dashboard?approval=${payable.source_order_id}`}><ExternalLink className="h-4 w-4" />Abrir no myio supply</a></Button>{logs.length ? <div className="space-y-2"><p className="font-medium">Histórico financeiro</p>{logs.map((log) => <div key={log.id} className="border-l-2 border-primary pl-3"><p>{log.action}</p><p className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString("pt-BR")}</p></div>)}</div> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Tags className="h-4 w-4" />O histórico financeiro aparecerá após a primeira alteração.</p>}</DialogContent></Dialog>;
}