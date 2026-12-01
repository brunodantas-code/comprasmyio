import { useTableFilters } from "@/components/use-table-filters";
import { TableSortMenu, type TableSorting } from "@/components/table-sort-menu";
import { compareColumnValues } from "@/lib/column-sort";
import { Checkbox } from "@/components/ui/checkbox";
import { Tags } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronDown, ChevronRight, Link2, ListChecks, Pencil, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { filterCodeUsers as filterAccountOptions } from "@/lib/code-user-search";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Account, BankAccount, BANK_SYNC_REFETCH_INTERVAL, BRL, accountLabel, bankDetailsLabel, formatDate, formatPeriod, isPostingAccount, monthValue, periodDate } from "./shared";
import { useCashFlowAccounts } from "./chart-of-accounts-tab";
import { CreateTransactionRuleButton, useClassificationRules } from "./classification-rules-card";
import { matchingRules } from "./classification-rules";
import { emptyTransactionAllocation, TransactionAllocationFields, TransactionAllocationSummary, transactionAllocationText, useTransactionAllocationOptions, type TransactionAllocationOptions } from "./transaction-allocation";
import { bulkTransactionClassificationPatch, transactionAllocationPatch } from "./transaction-classification";
import { FinanceFullscreenButton, useFinanceFullscreen } from "./fullscreen-tab";
import { ListExpandAllToggle } from "@/components/ui/list-expand-all";
import { groupCashFees } from "./cash-fee-groups";
import { dailyClosingBalances } from "./daily-balances";
import { BankLogo } from "@/components/cde/bank-logos";
import { ActionSlot } from "./action-slot";
import { spendDescription } from "@/components/spend/text-case";

type PreviewRow = { posted_at: string; description: string; amount: number; external_id: string | null };
export type Transaction = PreviewRow & { id: string; bank_account_id: string; reconciliation_status: string; account_id: string | null; cost_center_id: string | null; project_id: string | null; client_id: string | null; fiscal_period: string; competence_period: string; cash_period: string };

function allSame<T>(values: T[]) { return new Set(values).size === 1; }
type PayableOption = { id: string; approval_number: string | null; item_name: string; amount: number; status: string };
const reconciliationLabel: Record<string, string> = { pendente: "Pendente", parcial: "Parcial", conciliado: "Conciliado", ignorado: "Ignorado" };

export function SelectSimilarButton({ description, onSelect }: { description: string; onSelect: () => void }) {
  return <Button variant="ghost" size="compactIcon" title="Selecionar semelhantes" aria-label={`Selecionar semelhantes a ${description}`} onClick={onSelect}><ListChecks /></Button>;
}

function ConsolidatedDate({ date }: { date: string }) {
  const value = new Date(`${date}T12:00:00`);
  return <div className="flex items-center gap-3"><span className="text-xl font-semibold tabular-nums">{date.slice(8, 10)}</span><div className="flex flex-col text-xs"><span className="font-semibold">{value.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(/^./, letter => letter.toUpperCase())}</span><span>{value.toLocaleDateString("pt-BR", { weekday: "long" }).replace(/^./, letter => letter.toUpperCase())}</span></div></div>;
}

function parseMoney(value: string) {
  const clean = value.trim().replace(/\s/g, "");
  if (!clean) return 0;
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  return Number(normalized.replace(/[^\d.-]/g, "")) || 0;
}

function isoDate(value: string) {
  const text = value.trim();
  const iso = /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : "";
}

function parseCsvLine(line: string, separator: string) {
  const values: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"') { current += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) { values.push(current.trim()); current = ""; }
    else current += char;
  }
  values.push(current.trim());
  return values;
}

function parseOfx(text: string): PreviewRow[] {
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  const field = (block: string, name: string) => new RegExp(`<${name}>([^<\\r\\n]+)`, "i").exec(block)?.[1]?.trim() ?? "";
  return blocks.map((block) => ({ posted_at: isoDate(field(block, "DTPOSTED")), amount: Number(field(block, "TRNAMT").replace(",", ".")) || 0, description: field(block, "MEMO") || field(block, "NAME") || "Movimentação bancária", external_id: field(block, "FITID") || null })).filter((item) => item.posted_at && item.amount !== 0);
}

async function digest(value: string) {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function CashRegisterTab({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data: chartAccounts = [] } = useCashFlowAccounts();
  const postingAccounts = useMemo(() => chartAccounts.filter((item) => isPostingAccount(item, chartAccounts)), [chartAccounts]);
  const { data: allocation = emptyTransactionAllocation } = useTransactionAllocationOptions();
  const { data: accounts = [] } = useQuery({ queryKey: ["cash-flow-bank-accounts"], queryFn: async () => { const { data, error } = await supabase.from("cash_flow_bank_accounts").select("*").order("name"); if (error) throw error; return data as BankAccount[]; } });
  const { data: transactions = [], isLoading } = useQuery({ queryKey: ["cash-flow-transactions"], refetchInterval: BANK_SYNC_REFETCH_INTERVAL, refetchOnWindowFocus: true, queryFn: async () => { const { data, error } = await supabase.from("cash_flow_transactions").select("id,bank_account_id,external_id,posted_at,amount,description,reconciliation_status,account_id,cost_center_id,project_id,client_id,fiscal_period,competence_period,cash_period").order("posted_at", { ascending: false }); if (error) throw error; return data as Transaction[]; } });
  const { data: payables = [] } = useQuery({ queryKey: ["cash-flow-payables-reconcile"], queryFn: async () => { const { data, error } = await supabase.from("cash_flow_payables").select("id,approval_number,item_name,amount,status").in("status", ["a_pagar", "pago", "parcialmente_conciliado"]); if (error) throw error; return data as PayableOption[]; } });
  const tableFilters = useTableFilters(transactions, [
    { key: "date", label: "Data", kind: "date", value: t => t.posted_at, display: t => formatDate(t.posted_at) },
    { key: "description", label: "Descrição", value: t => t.description },
    { key: "bank", label: "Conta bancária", value: t => accounts.find(a => a.id === t.bank_account_id)?.name },
    { key: "account", label: "Plano de Contas", value: t => chartAccounts.find(a => a.id === t.account_id)?.name ?? "A classificar" },
    { key: "allocation", label: "Alocação", value: t => transactionAllocationText(t, allocation) },
    { key: "competence", label: "Competência", value: t => t.competence_period, display: t => formatPeriod(t.competence_period) },
    { key: "emission", label: "Emissão", value: t => t.fiscal_period, display: t => formatPeriod(t.fiscal_period) },
    { key: "amount", label: "Valor", kind: "number", value: t => t.amount, display: t => BRL.format(t.amount) },
    { key: "status", label: "Situação", value: t => reconciliationLabel[t.reconciliation_status] ?? t.reconciliation_status },
  ]);
  const { data: rules = [] } = useClassificationRules();
  const pick = useMutation({ mutationFn: async ({ id, accountId }: { id: string; accountId: string }) => { const { error } = await supabase.from("cash_flow_transactions").update({ account_id: accountId }).eq("id", id); if (error) throw error; }, onSuccess: () => qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] }), onError: (e: Error) => toast.error(e.message) });
  const [sorting, setSorting] = useState<TableSorting | undefined>();
  const sortColumns = [{ key: "description", label: "Fornecedor / descrição do extrato" }, { key: "date", label: "Data" }, { key: "amount", label: "Valor" }, { key: "account", label: "Plano de Contas" }];
  const sortValue = (t: Transaction, key: string): string | number => key === "date" ? t.posted_at : key === "amount" ? Number(t.amount) : key === "account" ? chartAccounts.find(a => a.id === t.account_id)?.name ?? "" : t.description.toLocaleLowerCase("pt-BR");
  const visible = sorting ? [...tableFilters.filtered].sort((a, b) => compareColumnValues(sorting.key === "amount" ? "number" : "text", sortValue(a, sorting.key), sortValue(b, sorting.key), sorting.direction)) : tableFilters.filtered;
  const days = [...new Set(visible.map(item => item.posted_at))].sort((a, b) => sorting?.key === "date" && sorting.direction === "asc" ? a.localeCompare(b) : b.localeCompare(a));
  const displayRows = days.flatMap(date => groupCashFees(visible.filter(item => item.posted_at === date)));
  const dailyBalances = useMemo(() => dailyClosingBalances(accounts, transactions), [accounts, transactions]);
  const [expandedFees, setExpandedFees] = useState<Set<string>>(new Set());
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleOne = (id: string, on: boolean) => setSelected(cur => { const next = new Set(cur); if (on) next.add(id); else next.delete(id); return next; });
  const selectSimilar = (t: Transaction) => { const key = t.description.trim().toLocaleLowerCase("pt-BR"); setSelected(cur => new Set([...cur, ...transactions.filter(x => x.description.trim().toLocaleLowerCase("pt-BR") === key).map(x => x.id)])); };
  const balances = useMemo(() => accounts.map((account) => ({ account, balance: Number(account.opening_balance) + transactions.filter((item) => item.bank_account_id === account.id && item.posted_at >= account.opening_balance_date).reduce((sum, item) => sum + Number(item.amount), 0) })), [accounts, transactions]);
  const totalBalance = balances.reduce((sum, item) => sum + item.balance, 0);
  const { full, setFull } = useFinanceFullscreen();
  const openingBalanceRows = accounts.map(account => <TableRow key={`opening-${account.id}`} className="finance-daily-balance" aria-label={`Saldo de abertura de ${account.name} em ${formatDate(account.opening_balance_date)}`}><TableCell colSpan={5} className="flex-1"><ConsolidatedDate date={account.opening_balance_date} /></TableCell><TableCell colSpan={6} className="shrink-0 whitespace-nowrap text-right font-semibold"><div className="flex items-center justify-end gap-2"><span><span className="text-xs">Saldo de abertura · {account.name}: </span>{BRL.format(Number(account.opening_balance))}</span><span className="h-6 w-6 shrink-0" aria-hidden="true" /></div></TableCell></TableRow>);
  const renderTransactionRow = (transaction: Transaction, nested = false) => {
    const bank = accounts.find((item) => item.id === transaction.bank_account_id);
    return <TableRow key={transaction.id}><TableCell className="pl-3"><div className="flex items-center"><Checkbox aria-label={`Selecionar ${transaction.description}`} screen="components/cash-flow/cash-register-tab.tsx" checked={selected.has(transaction.id)} onCheckedChange={(v) => toggleOne(transaction.id, !!v)} /></div></TableCell><TableCell>{formatDate(transaction.posted_at)}</TableCell><TableCell className={`${nested ? "pl-6 " : ""}md:!h-auto md:!whitespace-normal`}><span className="line-clamp-2 block min-h-8 whitespace-normal break-words text-xs leading-4" title={transaction.description}>{spendDescription(transaction.description, true)}</span></TableCell><TableCell>{bank?.name ?? "—"}</TableCell><TableCell>{transaction.account_id ? chartAccounts.find((item) => item.id === transaction.account_id)?.name ?? "—" : (() => { const options = [...new Map(matchingRules(transaction.description, transaction.amount, rules).map((r) => [r.account_id, r])).values()]; return options.length > 1 ? <div className="space-y-1"><p className="text-xs text-muted-foreground">De-Para: escolha</p>{options.map((r) => <button key={r.id} type="button" className="block text-left text-sm underline-offset-2 hover:text-primary hover:underline" onClick={() => pick.mutate({ id: transaction.id, accountId: r.account_id })}>{chartAccounts.find((a) => a.id === r.account_id)?.name ?? "—"}{r.note ? ` · ${r.note}` : ""}</button>)}</div> : "A classificar"; })()}</TableCell><TableCell><span className="block truncate" title={transactionAllocationText(transaction, allocation)}>{transactionAllocationText(transaction, allocation) || "—"}</span></TableCell><TableCell>{formatPeriod(transaction.competence_period)}</TableCell><TableCell>{formatPeriod(transaction.fiscal_period)}</TableCell><TableCell className={`text-right font-semibold ${transaction.amount < 0 ? "text-destructive" : "text-primary"}`}>{BRL.format(Number(transaction.amount))}</TableCell><TableCell><Badge variant="status">{reconciliationLabel[transaction.reconciliation_status] ?? transaction.reconciliation_status}</Badge></TableCell><TableCell><div className="flex items-center gap-1"><SelectSimilarButton description={transaction.description} onSelect={() => selectSimilar(transaction)} /><CreateTransactionRuleButton transaction={transaction} accounts={postingAccounts} userId={userId} /><ClassifyTransaction transaction={transaction} accounts={postingAccounts} allocation={allocation} bank={bank?.name} onDone={() => qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] })} /><ActionSlot present={transaction.amount < 0 && transaction.reconciliation_status !== "conciliado"}><ReconcileDialog transaction={transaction} payables={payables} userId={userId} /></ActionSlot></div></TableCell></TableRow>;
  };

  return <div className={full ? "fixed inset-0 z-50 space-y-5 overflow-auto bg-background p-4" : "space-y-5"}>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-baseline gap-x-4 gap-y-1"><h2 className="text-2xl font-bold">Caixa</h2><p className="text-2xl font-bold text-foreground" aria-label={`Saldo total dos bancos: ${BRL.format(totalBalance)}`} title="Saldo total dos bancos">{BRL.format(totalBalance)}</p></div><p className="text-sm text-muted-foreground">Extratos bancários, conciliação e saldo disponível.</p></div><div className="flex flex-wrap items-end gap-2"><BankAccountDialog userId={userId} onDone={() => qc.invalidateQueries({ queryKey: ["cash-flow-bank-accounts"] })} /><ImportDialog userId={userId} accounts={accounts} onDone={() => { qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] }); qc.invalidateQueries({ queryKey: ["cash-flow-bank-accounts"] }); }} /><FinanceFullscreenButton full={full} onToggle={() => setFull(value => !value)} label="o caixa" /></div></div>
    <div className="flex flex-wrap items-start gap-x-8 gap-y-4">{balances.map(({ account, balance }) => <div key={account.id} className="min-w-0 max-w-full" title={account.name} aria-label={`Saldo de ${account.name}`}><BankLogo bank={account} fallback={<span className="min-w-0 truncate text-sm text-muted-foreground">{account.name}</span>} /><p className="mt-2 text-xl font-bold text-foreground">{BRL.format(balance)}</p><p className="mt-1 break-words text-xs text-muted-foreground">{bankDetailsLabel(account)}</p></div>)}</div>
    <Card><CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Movimentações bancárias</CardTitle><CardDescription>Entradas e saídas importadas de OFX ou CSV.</CardDescription></div></CardHeader><CardContent>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : !transactions.length ? <p className="text-sm text-muted-foreground">Nenhuma movimentação importada.</p> : <>{tableFilters.summary}<><div className="mb-2 flex flex-wrap items-center gap-2 erp-list-toolbar">{tableFilters.menu}<TableSortMenu columns={sortColumns} {...(sorting ? { value: sorting } : {})} onChange={setSorting} iconOnly /><BatchClassify ids={[...selected]} accounts={postingAccounts} allocation={allocation} onDone={() => { setSelected(new Set()); qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] }); }} />{selected.size ? <><span className="text-sm text-muted-foreground">{selected.size} selecionado(s)</span><Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Limpar seleção</Button></> : null}<ListExpandAllToggle ids={days} expanded={new Set(days.filter(date => !collapsedDays.has(date)))} setExpanded={(next) => setCollapsedDays(new Set(days.filter(date => !next.has(date))))} ariaLabel={{ open: "Recolher todos os dias", close: "Exibir todos os dias" }} /></div><Table className="md:table-fixed finance-cash-compact md:[&_td]:h-11 md:[&_td]:overflow-hidden md:[&_td]:text-ellipsis md:[&_td]:whitespace-nowrap md:[&_td]:px-1 md:[&_td]:py-1 md:[&_th]:px-1 md:[&_th]:py-2 md:[&_td:first-child]:pl-3 md:[&_th:first-child]:pl-3" containerClassName={full ? "md:max-h-none md:overflow-visible" : ""}><TableHeader><TableRow><TableHead className="md:w-[3%] pl-3"><div className="flex items-center"><Checkbox aria-label="Selecionar todos os exibidos" screen="components/cash-flow/cash-register-tab.tsx" checked={visible.length > 0 && visible.every(t => selected.has(t.id))} onCheckedChange={(v) => setSelected(v ? new Set(visible.map(t => t.id)) : new Set())} /></div></TableHead>{["date", "description", "bank", "account", "allocation", "competence", "emission", "amount", "status"].map(key => <TableHead key={key} className={({ date: "md:w-[9%]", description: "md:w-[17%]", bank: "md:w-[5%]", account: "md:w-[11%]", allocation: "md:w-[7%]", competence: "md:w-[7%]", emission: "md:w-[7%]", amount: "md:w-[9%]", status: "md:w-[7%]" } as Record<string, string>)[key]}>{tableFilters.header(key)}</TableHead>)}<TableHead className="md:w-[18%]" aria-label="Ações" /></TableRow></TableHeader><TableBody>{displayRows.map((row, index) => {
        const date = row.kind === "transaction" ? row.transaction.posted_at : row.posted_at;
        const previous = displayRows[index - 1];
        const previousDate = previous?.kind === "transaction" ? previous.transaction.posted_at : previous?.posted_at;
        const dailyHeader = previousDate !== date ? <TableRow className="finance-daily-balance" aria-label={`Saldo diário de ${formatDate(date)}`}><TableCell colSpan={5}><ConsolidatedDate date={date} /></TableCell><TableCell colSpan={6} className="text-right font-semibold" title={`Saldo consolidado: ${BRL.format(dailyBalances.get(date) ?? 0)}`}><div className="flex items-center justify-end gap-2"><span><span className="text-xs">Saldo: </span>{BRL.format(dailyBalances.get(date) ?? 0)}</span><Button variant="ghost" size="compactIcon" title={collapsedDays.has(date) ? "Exibir movimentações do dia" : "Recolher movimentações do dia"} aria-label={`${collapsedDays.has(date) ? "Exibir" : "Recolher"} movimentações de ${formatDate(date)}`} aria-expanded={!collapsedDays.has(date)} onClick={() => setCollapsedDays(current => { const next = new Set(current); if (next.has(date)) next.delete(date); else next.add(date); return next; })}>{collapsedDays.has(date) ? <ChevronRight /> : <ChevronDown />}</Button></div></TableCell></TableRow> : null;
        if (collapsedDays.has(date)) return dailyHeader ? <Fragment key={`collapsed-${date}`}>{dailyHeader}</Fragment> : null;
        if (row.kind === "transaction") return <Fragment key={row.transaction.id}>{dailyHeader}{renderTransactionRow(row.transaction)}</Fragment>;
        const first = row.transactions[0];
        if (!first) return null;
        const expanded = expandedFees.has(row.id);
        const ids = row.transactions.map(item => item.id);
        const bank = accounts.find(item => item.id === row.bank_account_id);
        const sameAccount = allSame(row.transactions.map(item => item.account_id));
        const sameAllocation = allSame(row.transactions.map(item => `${item.cost_center_id ?? ""}|${item.project_id ?? ""}|${item.client_id ?? ""}`));
        const sameCompetence = allSame(row.transactions.map(item => item.competence_period));
        const sameEmission = allSame(row.transactions.map(item => item.fiscal_period));
        const sameStatus = allSame(row.transactions.map(item => item.reconciliation_status));
        const accountText = sameAccount ? first.account_id ? chartAccounts.find(item => item.id === first.account_id)?.name ?? "—" : "A classificar" : "Diversos";
        return <Fragment key={row.id}>{dailyHeader}<TableRow><TableCell className="pl-3"><div className="flex items-center"><Checkbox aria-label={`Selecionar tarifas agrupadas de ${formatDate(row.posted_at)}`} screen="components/cash-flow/cash-register-tab.tsx" checked={ids.every(id => selected.has(id))} onCheckedChange={(value) => setSelected(current => { const next = new Set(current); ids.forEach(id => value === true ? next.add(id) : next.delete(id)); return next; })} /></div></TableCell><TableCell>{formatDate(row.posted_at)}</TableCell><TableCell className="md:!h-auto md:!whitespace-normal"><div className="flex min-w-0 items-center gap-1"><Button variant="ghost" size="compactIcon" aria-label={expanded ? `Recolher tarifas de ${formatDate(row.posted_at)}` : `Exibir tarifas de ${formatDate(row.posted_at)}`} title={expanded ? "Recolher tarifas" : "Exibir tarifas"} aria-expanded={expanded} onClick={() => setExpandedFees(current => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next; })}>{expanded ? <ChevronDown /> : <ChevronRight />}</Button><span className="line-clamp-2 min-h-8 min-w-0 flex-1 whitespace-normal break-words text-xs leading-4" title={first.description}>{spendDescription(first.description, true)}</span><span className="shrink-0 text-muted-foreground" title={`${row.transactions.length} lançamentos`} aria-label={`${row.transactions.length} lançamentos`}>×{row.transactions.length}</span></div></TableCell><TableCell>{bank?.name ?? "—"}</TableCell><TableCell><span className="block truncate" title={accountText}>{accountText}</span></TableCell><TableCell><span className="block truncate" title={sameAllocation ? transactionAllocationText(first, allocation) : "Diversas"}>{sameAllocation ? transactionAllocationText(first, allocation) || "—" : "Diversas"}</span></TableCell><TableCell>{sameCompetence ? formatPeriod(first.competence_period) : "Diversas"}</TableCell><TableCell>{sameEmission ? formatPeriod(first.fiscal_period) : "Diversas"}</TableCell><TableCell className={`text-right font-semibold ${row.total < 0 ? "text-destructive" : "text-primary"}`}>{BRL.format(row.total)}</TableCell><TableCell>{sameStatus ? <Badge variant="status">{reconciliationLabel[first.reconciliation_status] ?? first.reconciliation_status}</Badge> : "Diversas"}</TableCell><TableCell><div className="flex items-center gap-1"><SelectSimilarButton description={first.description} onSelect={() => selectSimilar(first)} /><ActionSlot present={false}><CreateTransactionRuleButton transaction={first} accounts={postingAccounts} userId={userId} /></ActionSlot><ActionSlot present={false}><ClassifyTransaction transaction={first} accounts={postingAccounts} allocation={allocation} bank={bank?.name} onDone={() => {}} /></ActionSlot><ActionSlot present={false}><ReconcileDialog transaction={first} payables={payables} userId={userId} /></ActionSlot></div></TableCell></TableRow>{expanded ? row.transactions.map(transaction => renderTransactionRow(transaction, true)) : null}</Fragment>;
      })}{openingBalanceRows}</TableBody></Table></></>}
    </CardContent></Card>
  </div>;
}

function BankAccountDialog({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [balance, setBalance] = useState("0");
  const save = useMutation({ mutationFn: async (form: FormData) => { const { error } = await supabase.from("cash_flow_bank_accounts").insert({ name: String(form.get("name") ?? "").trim(), bank_name: String(form.get("bank_name") ?? "").trim(), agency: String(form.get("agency") ?? "").trim() || null, account_number: String(form.get("account_number") ?? "").trim() || null, opening_balance: Number(balance), opening_balance_date: String(form.get("opening_balance_date")), created_by: userId }); if (error) throw error; }, onSuccess: () => { toast.success("Conta bancária criada"); setOpen(false); onDone(); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="outline"><Building2 className="h-4 w-4" />Nova conta bancária</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Nova conta bancária</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(new FormData(event.currentTarget)); }}><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>Identificação</Label><Input name="name" required placeholder="Ex.: Conta principal" /></div><div className="space-y-2"><Label>Banco</Label><Input name="bank_name" required /></div><div className="space-y-2"><Label>Agência</Label><Input name="agency" /></div><div className="space-y-2"><Label>Conta</Label><Input name="account_number" /></div><div className="space-y-2"><Label>Saldo inicial</Label><MoneyInput value={balance} onChange={setBalance} /></div><div className="space-y-2"><Label>Data do saldo</Label><Input name="opening_balance_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></div></div><DialogFooter><Button type="submit" disabled={save.isPending}>Salvar</Button></DialogFooter></form></DialogContent></Dialog>;
}

function ImportDialog({ userId, accounts, onDone }: { userId: string; accounts: BankAccount[]; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [bankAccountId, setBankAccountId] = useState(""); const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState<PreviewRow[]>([]); const [csvRows, setCsvRows] = useState<string[][]>([]); const [headers, setHeaders] = useState<string[]>([]); const [mapping, setMapping] = useState({ date: "", description: "", amount: "" }); const [fileText, setFileText] = useState("");
  async function readFile(selected: File | null) { setFile(selected); setPreview([]); setCsvRows([]); if (!selected) return; const text = await selected.text(); setFileText(text); if (selected.name.toLowerCase().endsWith(".ofx")) setPreview(parseOfx(text)); else { const lines = text.split(/\r?\n/).filter(Boolean); const separator = (lines[0]?.match(/;/g)?.length ?? 0) >= (lines[0]?.match(/,/g)?.length ?? 0) ? ";" : ","; const parsed = lines.map((line) => parseCsvLine(line, separator)); setHeaders(parsed[0] ?? []); setCsvRows(parsed.slice(1)); } }
  function mapCsv() { const d = Number(mapping.date); const desc = Number(mapping.description); const amount = Number(mapping.amount); setPreview(csvRows.map((row) => ({ posted_at: isoDate(row[d] ?? ""), description: row[desc]?.trim() || "Movimentação bancária", amount: parseMoney(row[amount] ?? ""), external_id: null })).filter((item) => item.posted_at && item.amount !== 0)); }
  const save = useMutation({ mutationFn: async () => { if (!file || !bankAccountId || !preview.length) throw new Error("Selecione a conta e gere uma prévia válida."); const fileHash = await digest(fileText); const { data: batch, error: batchError } = await supabase.from("cash_flow_statement_imports").insert({ bank_account_id: bankAccountId, file_name: file.name, file_format: file.name.toLowerCase().endsWith(".ofx") ? "ofx" : "csv", file_hash: fileHash, row_count: preview.length, imported_by: userId }).select("id").single(); if (batchError) { if (batchError.code === "23505") throw new Error("Este arquivo já foi importado para a conta selecionada."); throw batchError; } const rows = await Promise.all(preview.map(async (item) => { const period = `${item.posted_at.slice(0, 7)}-01`; return { ...item, fiscal_period: period, competence_period: period, cash_period: period, bank_account_id: bankAccountId, import_id: batch.id, created_by: userId, dedupe_key: await digest(`${bankAccountId}|${item.external_id ?? ""}|${item.posted_at}|${item.amount}|${item.description}`) }; })); const { error } = await supabase.from("cash_flow_transactions").upsert(rows, { onConflict: "bank_account_id,dedupe_key", ignoreDuplicates: true }); if (error) throw error; }, onSuccess: () => { toast.success(`${preview.length} movimentações importadas`); setOpen(false); setFile(null); setPreview([]); onDone(); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button disabled={!accounts.length}><Upload className="h-4 w-4" />Importar extrato</Button></DialogTrigger>
    <DialogContent className="max-w-3xl">
      <DialogHeader><DialogTitle>Importar extrato</DialogTitle><DialogDescription>Selecione a conta e confira as movimentações antes de importar.</DialogDescription></DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label>Conta bancária</Label><Select value={bankAccountId} onValueChange={setBankAccountId}><SelectTrigger><SelectValue placeholder="Selecionar conta" /></SelectTrigger><SelectContent>{accounts.filter((item) => item.active).map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Arquivo OFX ou CSV</Label><Input type="file" accept=".ofx,.csv,text/csv,application/x-ofx" onChange={(event) => void readFile(event.target.files?.[0] ?? null)} /></div>
      </div>
      {headers.length ? <div className="grid gap-3 sm:grid-cols-3">
        {([[
          "date", "Coluna de data",
        ], [
          "description", "Coluna de descrição",
        ], [
          "amount", "Coluna de valor",
        ]] as const).map(([key, label]) => <div key={key} className="space-y-2">
          <Label>{label}</Label>
          <Select value={mapping[key]} onValueChange={(value) => setMapping((old) => ({ ...old, [key]: value }))}>
            <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
            <SelectContent>{headers.map((header, index) => <SelectItem key={`${header}-${index}`} value={String(index)}>{header || `Coluna ${index + 1}`}</SelectItem>)}</SelectContent>
          </Select>
        </div>)}
        <Button type="button" variant="outline" className="sm:col-span-3" onClick={mapCsv}>Gerar prévia</Button>
      </div> : null}
      {preview.length ? <div className="max-h-64 overflow-auto rounded-md border"><Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Descrição</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader><TableBody>{preview.slice(0, 20).map((row, index) => <TableRow key={`${row.posted_at}-${index}`}><TableCell>{formatDate(row.posted_at)}</TableCell><TableCell>{row.description}</TableCell><TableCell className="text-right">{BRL.format(row.amount)}</TableCell></TableRow>)}</TableBody></Table></div> : file ? <p className="text-sm text-muted-foreground">Nenhuma movimentação válida encontrada.</p> : null}
      <DialogFooter><Button onClick={() => save.mutate()} disabled={!preview.length || !bankAccountId || save.isPending}>Confirmar importação</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function ClassifyTransaction({ transaction, accounts, allocation, bank, onDone }: { transaction: Transaction; accounts: Account[]; allocation: TransactionAllocationOptions; bank?: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(transaction.account_id ?? "");
  const [fiscal, setFiscal] = useState(monthValue(transaction.fiscal_period));
  const [competence, setCompetence] = useState(monthValue(transaction.competence_period));
  const [costCenterId, setCostCenterId] = useState(transaction.cost_center_id ?? "");
  const [projectId, setProjectId] = useState(transaction.project_id ?? "");
  const [clientId, setClientId] = useState(transaction.client_id ?? "");
  const save = useMutation({ mutationFn: async () => {
    if (!accountId || !fiscal || !competence) throw new Error("Preencha o Plano de Contas, Emissão e Competência.");
    const { error } = await supabase.from("cash_flow_transactions").update({ account_id: accountId, fiscal_period: periodDate(fiscal), competence_period: periodDate(competence), ...transactionAllocationPatch({ costCenterId, projectId, clientId }) }).eq("id", transaction.id);
    if (error) throw error;
  }, onSuccess: () => { toast.success("Movimentação classificada"); setOpen(false); onDone(); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="compactIcon" variant="ghost" title="Classificar movimentação" aria-label="Classificar movimentação"><Pencil className="h-3.5 w-3.5" /></Button></DialogTrigger>
    <DialogContent className="max-w-4xl grid-cols-[minmax(0,1fr)]">
      <DialogHeader><DialogTitle>Classificar movimentação</DialogTitle><DialogDescription>A referência de Caixa é definida pelo mês real do extrato.</DialogDescription></DialogHeader>
      <div className="min-w-0 space-y-1 rounded-md border p-3">
        <p className="min-w-0 break-words whitespace-normal text-sm font-medium">{transaction.description}</p>
        <p className="min-w-0 break-words whitespace-normal text-xs text-muted-foreground">{formatDate(transaction.posted_at)} · {bank ?? "—"} · {BRL.format(Number(transaction.amount))} · {reconciliationLabel[transaction.reconciliation_status] ?? transaction.reconciliation_status}</p>
        <p className="min-w-0 break-words whitespace-normal text-xs text-muted-foreground">Emissão: {formatPeriod(transaction.fiscal_period)} · Competência: {formatPeriod(transaction.competence_period)} · Caixa: {formatPeriod(transaction.cash_period)}</p>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-3">
        <div className="min-w-0 space-y-2 sm:col-span-3"><Label>Plano de Contas</Label><SearchableSelect aria-label="Plano de Contas da movimentação" value={accountId} onChange={setAccountId} options={accounts.map(account => ({ value: account.id, label: accountLabel(account) }))} optionFilter={filterAccountOptions} placeholder="Selecionar conta" clearable={false} /></div>
        <TransactionAllocationFields options={allocation} costCenterId={costCenterId} projectId={projectId} clientId={clientId} onCostCenterChange={setCostCenterId} onProjectChange={setProjectId} onClientChange={setClientId} disabled={save.isPending} />
        <div className="min-w-0 space-y-2"><Label>Emissão fiscal</Label><Input type="month" value={fiscal} onChange={(event) => setFiscal(event.target.value)} required /></div>
        <div className="min-w-0 space-y-2"><Label>Competência</Label><Input type="month" value={competence} onChange={(event) => setCompetence(event.target.value)} required /></div>
        <div className="min-w-0 space-y-2"><Label>Caixa</Label><Input type="month" value={monthValue(transaction.cash_period)} disabled /></div>
      </div>
      <DialogFooter><Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar classificação</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function ReconcileDialog({ transaction, payables, userId }: { transaction: Transaction; payables: PayableOption[]; userId: string }) {
  const [open, setOpen] = useState(false); const [payableId, setPayableId] = useState(""); const [amount, setAmount] = useState(String(Math.abs(transaction.amount))); const qc = useQueryClient();
  const save = useMutation({ mutationFn: async () => { const { error } = await supabase.from("cash_flow_reconciliations").insert({ transaction_id: transaction.id, payable_id: payableId, matched_amount: Number(amount), matched_by: userId }); if (error) throw error; }, onSuccess: () => { toast.success("Movimentação conciliada"); setOpen(false); qc.invalidateQueries({ queryKey: ["cash-flow-transactions"] }); qc.invalidateQueries({ queryKey: ["cash-flow-payables"] }); qc.invalidateQueries({ queryKey: ["cash-flow-payables-reconcile"] }); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="compactIcon" variant="ghost" title="Conciliar" aria-label="Conciliar"><Link2 className="h-4 w-4" /></Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Conciliar saída</DialogTitle><DialogDescription>{transaction.description} · {BRL.format(Math.abs(transaction.amount))}</DialogDescription></DialogHeader><div className="space-y-4"><div className="space-y-2"><Label>Pagamento</Label><Select value={payableId} onValueChange={setPayableId}><SelectTrigger><SelectValue placeholder="Selecionar pagamento" /></SelectTrigger><SelectContent>{payables.map((payable) => <SelectItem key={payable.id} value={payable.id}>{payable.approval_number ?? "Sem número"} · {payable.item_name} · {BRL.format(payable.amount)}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Valor conciliado</Label><MoneyInput value={amount} onChange={setAmount} /></div></div><DialogFooter><Button onClick={() => save.mutate()} disabled={!payableId || Number(amount) <= 0 || save.isPending}>Conciliar</Button></DialogFooter></DialogContent></Dialog>;
}
export function BatchClassify({ ids, accounts, allocation, onDone }: { ids: string[]; accounts: Account[]; allocation: TransactionAllocationOptions; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [costCenterId, setCostCenterId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [clientId, setClientId] = useState("");
  const patch = bulkTransactionClassificationPatch(accountId, { costCenterId, projectId, clientId });
  const save = useMutation({ mutationFn: async () => {
    if (!Object.keys(patch).length) throw new Error("Selecione ao menos um campo para classificar.");
    for (let i = 0; i < ids.length; i += 300) { const { error } = await supabase.from("cash_flow_transactions").update(patch).in("id", ids.slice(i, i + 300)); if (error) throw error; }
  }, onSuccess: () => { toast.success(`${ids.length} lançamento(s) classificados`); setOpen(false); setAccountId(""); setCostCenterId(""); setProjectId(""); setClientId(""); onDone(); }, onError: (error: Error) => toast.error(error.message) });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="sm" variant="outline" disabled={!ids.length} title="Classificar os lançamentos selecionados"><Tags className="h-4 w-4" />Classificar em lote</Button></DialogTrigger>
    <DialogContent className="max-w-4xl grid-cols-[minmax(0,1fr)]">
      <DialogHeader className="min-w-0"><DialogTitle>Classificar em lote</DialogTitle><DialogDescription>{ids.length} lançamento(s) selecionados. Campos em branco mantêm a classificação atual; Emissão e Competência de cada um são preservadas.</DialogDescription></DialogHeader>
      <div className="min-w-0 space-y-2">
        <Label>Plano de Contas</Label>
        <SearchableSelect aria-label="Plano de Contas" value={accountId} onChange={setAccountId} options={accounts.map((account) => ({ value: account.id, label: accountLabel(account) }))} optionFilter={filterAccountOptions} placeholder="Manter Plano de Contas atual" emptyText="Nenhuma conta encontrada" className="min-w-0 max-w-full" renderOption={(option) => <div className="whitespace-normal break-words">{option.label}</div>} />
      </div>
      <TransactionAllocationFields options={allocation} costCenterId={costCenterId} projectId={projectId} clientId={clientId} onCostCenterChange={setCostCenterId} onProjectChange={setProjectId} onClientChange={setClientId} disabled={save.isPending} bulk />
      <DialogFooter className="min-w-0"><Button onClick={() => save.mutate()} disabled={!Object.keys(patch).length || save.isPending}>Confirmar</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
