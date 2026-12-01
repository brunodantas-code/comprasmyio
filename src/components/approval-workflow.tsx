import { SortableRegistryBody } from "@/components/sortable-registry";
import { deadlineSignals } from "@/lib/supply-deadlines";
import { useDeadlineAlerts } from "@/components/cde/cde-deadline-alerts";
import { SupplyDeadlineAlert } from "@/components/supply-deadline-alert";
import { SupplyItemsSummary } from "@/components/supply-items-summary";
import { showsSupplyDeliveryFields, supplyDisplayQuantity } from '@/lib/supply-fulfillment';
import { CdeButton, CdeDisclosureIcon, CdeNumber } from "@/components/cde/cde-button";
import { ListExpandAllToggle } from "@/components/ui/list-expand-all";
import { TableReportActions } from "@/components/table-report-actions";
import { useTableFilters } from "@/components/use-table-filters";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronDown, ChevronRight, Clock, FileText, History, Pencil, Trash2, XCircle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MoneyInput as UIMoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAdditionalStepTypes, type AdditionalStepType } from "@/components/additional-step-types-tab";
import { requestTypeModel, requestTypeName, useRequestTypes, type RequestTypeRecord } from "@/components/request-types-tab";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { cn } from "@/lib/utils";
import { TableSortMenu } from "@/components/table-sort-menu";
import { compareColumnValues, type SortDirection, type SortValue } from "@/lib/column-sort";
import type { FilterKind } from "@/lib/column-filters";
import { pendingApprovalSteps } from "@/lib/approval-pending";

const BRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

const dt = (v: string | null) =>
  v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

const formatInt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Number(v ?? 0));

const shortName = (full: string | null | undefined): string => {
  if (!full) return "—";
  return full.trim().split(/\s+/)[0];
};

const isBoardTitle = (title: { name: string; short_name: string | null }) => {
  const code = title.short_name?.trim().toUpperCase();
  return code === "BOARD" || title.name.toLowerCase().includes("conselho");
};

const TRAVEL_TYPE_LABELS: Record<string, string> = {
  passagens: "Passagens",
  hospedagens: "Hospedagens",
  aluguel_veiculos: "Aluguel de Veículos",
};

function requestTypeLabel(o: { request_type?: string | null; travel_type?: string | null } | null | undefined, types?: RequestTypeRecord[]): string {
  const rt = o?.request_type ?? "";
  if (requestTypeModel(rt, types) === "viagens") {
    const sub = o?.travel_type ? TRAVEL_TYPE_LABELS[o.travel_type] : undefined;
    return sub ?? "Viagens";
  }
  return requestTypeName(rt, types);
}

const ACTION_LABELS: Record<string, string> = {
  criado: "Criado",
  status_alterado: "Alterado",
  observacao_atualizada: "Alterado",
  aprovado: "Aprovado",
  rejeitado: "Rejeitado",
  approval_editado: "Approval editado",
  approval_editado_supply: "Alterado pelo Supply",
};

function RequestTypeCheckboxes({ values, onChange, types }: { values: string[]; onChange: (values: string[]) => void; types: RequestTypeRecord[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {types.filter((type) => type.active || values.includes(type.code)).map((type) => (
        <label key={type.code} className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox
            checked={values.includes(type.code)}
            onCheckedChange={(checked) => onChange(checked ? [...values, type.code] : values.filter((value) => value !== type.code))}
          />
          {type.name}{!type.active ? " (inativo)" : ""}
        </label>
      ))}
    </div>
  );
}

type ProfileRow = { id: string; full_name: string | null; email: string | null; approval_limit: number | null; job_title_id: string | null };
type ProfileWithTitle = ProfileRow & { jobTitle: { id: string; name: string; short_name: string | null } | null };

function useProfiles() {
  return useQuery({
    queryKey: ["aw-profiles"],
    queryFn: async () => {
      const [{ data: profiles, error: pe }, { data: titles, error: te }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, approval_limit, job_title_id").is("deleted_at", null).order("full_name"),
        supabase.from("job_titles").select("id,name,short_name").eq("active", true),
      ]);
      if (pe) throw pe;
      if (te) throw te;
      const titleById = new Map((titles ?? []).map((title) => [title.id, title]));
      const map = new Map<string, ProfileWithTitle>();
      ((profiles ?? []) as ProfileRow[]).forEach((p) => map.set(p.id, { ...p, jobTitle: p.job_title_id ? titleById.get(p.job_title_id) ?? null : null }));
      return map;
    },
  });
}

function useSteps() {
  return useQuery({
    queryKey: ["approval-steps"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("approval_steps")
        .select(
          "id, order_id, step_index, role_label, approver_id, status, comment, decided_at, decided_by, created_at, purchase_orders(id, project_id, client_id, client_unit_id, cost_center_id, item_name, item_link, quantity, estimated_value, approval_status, status, requester_id, requester_notes, buyer_notes, recipient, delivery_point, delivery_mode, deadline_type, deadline_date, delivery_forecast, passphrase, created_at, updated_at, approval_number, request_type, request_model, travel_type, travel_destination, travel_departure, travel_return, payment_date, allocation_type, for_stock, attachments, budget_exceeded, budget_snapshot, committed_before_snapshot, projected_committed_snapshot, projects(name), clients(name), purchase_order_items(id, order_id, item_name, item_link, quantity, estimated_unit_value, position))"
        )
        .order("step_index", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

type StepRow = NonNullable<ReturnType<typeof useSteps>["data"]>[number];
export type ApprovalListOrder = NonNullable<StepRow["purchase_orders"]>;
type EditAction = (order: ApprovalListOrder) => ReactNode;

function StatusBadge({ status }: { status: string }) {
  return <span>{status === "aprovado" ? "Aprovado" : status === "rejeitado" ? "Rejeitado" : "Pendente"}</span>;
}

function PendingApprovalDetails({ step, requestTypes, iconOnly = false }: { step: StepRow; requestTypes?: RequestTypeRecord[] | undefined; iconOnly?: boolean }) {
  const order = step.purchase_orders;
  if (!order) return <span>—</span>;
  const project = Array.isArray(order.projects) ? order.projects[0] : order.projects;
  const client = Array.isArray(order.clients) ? order.clients[0] : order.clients;
  const budget = Number(order.budget_snapshot ?? 0);
  const requested = Number(order.projected_committed_snapshot ?? order.estimated_value ?? 0);
  const chartMax = Math.max(budget, requested, 1);
  const allocation = order.allocation_type === "interna" ? "Interna" : order.for_stock ? "Estoque" : project?.name ?? client?.name ?? "—";
  const materialItems = [...(order.purchase_order_items ?? [])].sort((a, b) => a.position - b.position);
  const fields = [
    ["Tipo", requestTypeLabel(order, requestTypes)], ["Itens", materialItems.length ? materialItems.map((item) => `${item.item_name} × ${item.quantity}`).join("\n") : order.item_name], ["Quantidade total", String(supplyDisplayQuantity(order))],
    ...(order.request_model === "dispositivos" ? [] : [["Valor", BRL(Number(order.estimated_value ?? 0))]]), ["Projeto ou Cliente", allocation], ...(showsSupplyDeliveryFields(order) ? [["Destinatário", order.recipient || "—"],
    [(order as { delivery_mode?: string }).delivery_mode === "retirada" ? "Endereço de retirada" : "Endereço de entrega", order.delivery_point || "—"], ["Prazo", order.deadline_date ? new Date(`${order.deadline_date}T00:00:00`).toLocaleDateString("pt-BR") : order.deadline_type],
    ["Previsão de entrega", order.delivery_forecast ? new Date(`${order.delivery_forecast}T00:00:00`).toLocaleDateString("pt-BR") : "—"]] : []),
    ["Status da solicitação", order.status], ["Status da aprovação", order.approval_status], ...(order.request_model !== "reembolso" && order.request_type !== "reembolso" ? [["Código", order.passphrase || "—"]] : []), ["Criado em", dt(order.created_at)],
    ["Destino da viagem", order.travel_destination || "—"], ["Ida", order.travel_departure ? new Date(`${order.travel_departure}T00:00:00`).toLocaleDateString("pt-BR") : "—"], ["Volta", order.travel_return ? new Date(`${order.travel_return}T00:00:00`).toLocaleDateString("pt-BR") : "—"],
    ["Data de pagamento", order.payment_date ? new Date(`${order.payment_date}T00:00:00`).toLocaleDateString("pt-BR") : "—"],
    ["Observações do solicitante", order.requester_notes || "—"], ["Observações de Supply", order.buyer_notes || "—"],
  ];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={iconOnly ? "ghost" : "link"} size={iconOnly ? "compactIcon" : "default"} title={iconOnly ? "Informações completas do approval" : undefined} aria-label={iconOnly ? `Informações do approval ${order.approval_number ?? ""}` : undefined} className={iconOnly ? undefined : "h-auto justify-self-start p-0 text-left font-mono text-xs font-normal !bg-transparent !text-foreground no-underline hover:!bg-transparent hover:!text-primary hover:underline"}>{iconOnly ? <FileText className="h-4 w-4" /> : order.approval_number ?? "—"}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Approval {order.approval_number}</DialogTitle><DialogDescription>Informações completas da solicitação e da aprovação.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([label, value]) => <div key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="whitespace-pre-line text-sm break-words">{value}</p></div>)}
          {materialItems.length ? materialItems.filter((item) => /^https?:\/\//i.test(item.item_link ?? "")).map((item) => <div key={item.id}><p className="text-xs text-muted-foreground">Link — {item.item_name}</p><a href={item.item_link ?? ""} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">Abrir link</a></div>) : /^https?:\/\//i.test(order.item_link ?? "") && <div><p className="text-xs text-muted-foreground">Link</p><a href={order.item_link ?? ""} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">Abrir link</a></div>}
        </div>
        <section className="border-t pt-4"><h3 className="text-sm font-semibold">Anexos</h3><p className="text-sm text-muted-foreground">{Array.isArray(order.attachments) && order.attachments.length ? `${order.attachments.length} anexo(s)` : "Nenhum anexo."}</p></section>
        {order.budget_snapshot != null && (
          <section className="space-y-3 border-t pt-4">
            <div><h3 className="text-sm font-semibold">Orçado x Solicitado</h3>{order.budget_exceeded && <Badge variant="destructive" className="mt-1">Orçamento excedido</Badge>}</div>
            <div className="space-y-3">
              <div><div className="mb-1 flex justify-between text-xs"><span>Orçado</span><span>{BRL(budget)}</span></div><div className="h-3 overflow-hidden rounded-sm bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, (budget / chartMax) * 100)}%` }} /></div></div>
              <div><div className="mb-1 flex justify-between text-xs"><span>Solicitado</span><span>{BRL(requested)}</span></div><div className="h-3 overflow-hidden rounded-sm bg-muted"><div className={`h-full ${order.budget_exceeded ? "bg-destructive" : "bg-myio-green"}`} style={{ width: `${Math.min(100, (requested / chartMax) * 100)}%` }} /></div></div>
            </div>
          </section>
        )}
        <section className="border-t pt-4"><h3 className="text-sm font-semibold">Etapa atual</h3><p className="text-sm">{step.step_index}. {step.role_label}</p></section>
      </DialogContent>
    </Dialog>
  );
}

function ApprovalDetailRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-[minmax(0,96px)_minmax(0,1fr)] gap-2 border-t border-border/60 py-1.5 first:border-t-0", className)}><div className="text-xs text-muted-foreground">{label}</div><div className="min-w-0 break-words text-xs [&_*]:text-xs">{children}</div></div>;
}

function ApprovalExpandAll({ ids, expanded, setExpanded, onToggle }: { ids: string[]; expanded: Set<string>; setExpanded: (next: Set<string>) => void; onToggle?: (open: boolean) => void }) {
  return <ListExpandAllToggle ids={ids} expanded={expanded} setExpanded={setExpanded} ariaLabel={{ open: "Recolher todos os approvals", close: "Exibir todos os approvals" }} onToggle={onToggle} />;
}

function ApprovalCards({ rows, expanded, setExpanded, profiles, requestTypes, renderEditAction, actions, details, showAll = true }: {
  rows: StepRow[]; expanded: Set<string>; setExpanded: (next: Set<string>) => void;
  profiles: Map<string, ProfileWithTitle> | undefined; requestTypes: RequestTypeRecord[] | undefined;
  renderEditAction?: EditAction | undefined; actions?: ((step: StepRow) => ReactNode) | undefined;
  details?: ((step: StepRow) => ReactNode) | undefined; showAll?: boolean;
}) {
  const config = useDeadlineAlerts();
  return <>{showAll && <ApprovalExpandAll ids={rows.map(step => step.order_id)} expanded={expanded} setExpanded={setExpanded} />}<div className="space-y-3">{rows.map(step => {
    const order = step.purchase_orders;
    if (!order) return null;
    const open = expanded.has(step.order_id);
    const toggle = () => { const next = new Set(expanded); if (open) next.delete(step.order_id); else next.add(step.order_id); setExpanded(next); };
    const signals = deadlineSignals(order, config);
    const requester = profiles?.get(order.requester_id);
    const allocation = order.allocation_type === "interna" ? "Interna" : order.for_stock ? "Estoque" : order.projects?.name ?? order.clients?.name ?? "—";
    const items = order.purchase_order_items?.length ? order.purchase_order_items : [{ item_name: order.item_name ?? "—", quantity: order.quantity, item_link: order.item_link }];
    const day = (value: string | null) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR") : "—";
    return <div key={step.order_id} className="rounded-md border border-border">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-t-md bg-muted/50 px-2 py-2 sm:flex sm:justify-between">
        <Button cdeIgnore variant="ghost" className="!h-auto !w-auto !min-w-0 !justify-start !px-0 text-left text-sm font-normal" aria-label={`Exibir approval ${order.approval_number ?? ""}`} aria-expanded={open} onClick={toggle}><span className="flex flex-col items-start gap-0.5"><span>{order.approval_number ?? "—"}</span><span className="text-xs font-normal tabular-nums">{order.request_model === "dispositivos" ? "Por quantidade" : BRL(Number(order.estimated_value ?? 0))}</span></span></Button>
        <div className="flex shrink-0 items-center gap-2"><PendingApprovalDetails step={step} requestTypes={requestTypes} iconOnly />{renderEditAction?.(order)}<Button variant="ghost" size="compactIcon" title={open ? "Recolher approval" : "Exibir approval"} aria-label={`${open ? "Recolher" : "Exibir"} detalhes do approval ${order.approval_number ?? ""}`} aria-expanded={open} onClick={toggle}><CdeDisclosureIcon open={open} screen="components/approval-workflow.tsx" /></Button></div>
      </div>
      <div className={open ? "px-2 pb-2 pt-3" : "hidden"}>
        {order.request_model !== "reembolso" && order.request_type !== "reembolso" && <ApprovalDetailRow label="Itens da Solicitação"><div className="[&>div]:h-auto [&>div]:justify-start"><SupplyItemsSummary items={items} /></div></ApprovalDetailRow>}
        <ApprovalDetailRow label="Tipo">{requestTypeLabel(order, requestTypes)}</ApprovalDetailRow>
        <ApprovalDetailRow label="Alocação">{allocation}</ApprovalDetailRow>
        <ApprovalDetailRow label="Solicitante">{requester?.full_name || requester?.email || "—"}</ApprovalDetailRow>
        <ApprovalDetailRow label="Qtd">{supplyDisplayQuantity(order)}</ApprovalDetailRow>
        <ApprovalDetailRow label="Valor Total">{order.request_model === "dispositivos" ? "Por quantidade" : BRL(Number(order.estimated_value ?? 0))}</ApprovalDetailRow>
        <ApprovalDetailRow label="Observações"><span className="whitespace-pre-line">{order.requester_notes || "—"}</span></ApprovalDetailRow>
        {order.buyer_notes && <ApprovalDetailRow label="Observações de Supply"><span className="whitespace-pre-line">{order.buyer_notes}</span></ApprovalDetailRow>}
        {order.request_model !== "reembolso" && order.request_type !== "reembolso" && <ApprovalDetailRow label="Destinatário">{order.recipient || "—"}</ApprovalDetailRow>}
        {showsSupplyDeliveryFields(order) && <><ApprovalDetailRow label={order.delivery_mode === "retirada" ? "Endereço de Retirada" : "Endereço de Entrega"}>{order.delivery_point || "—"}</ApprovalDetailRow>
          <ApprovalDetailRow label="Prazo de recebimento"><div className="flex items-center gap-1"><span className="whitespace-nowrap">{day(signals.deadline)}</span>{signals.purchaseAlert && <SupplyDeadlineAlert warning={signals.purchaseAlert !== "critical"} message={signals.purchaseAlert === "critical" ? "Compra urgente: prazo de recebimento próximo ou vencido" : "Prazo de recebimento próximo; compra pendente"} />}{signals.overdue && <SupplyDeadlineAlert message="Atrasado: prazo de recebimento vencido" />}</div></ApprovalDetailRow>
          <ApprovalDetailRow label="Previsão de entrega"><div className="flex items-center gap-1"><span className={signals.forecastLate ? "whitespace-nowrap text-destructive" : "whitespace-nowrap"}>{day(order.delivery_forecast)}</span>{signals.forecastLate && <SupplyDeadlineAlert message="Fora do prazo: previsão de entrega depois do prazo de recebimento" />}{signals.forecastOverdue && <SupplyDeadlineAlert message="Entrega vencida: previsão ultrapassada sem status Entregue" />}</div></ApprovalDetailRow></>}
        <ApprovalDetailRow label="Status"><StatusBadge status={order.approval_status} /></ApprovalDetailRow>
        {order.request_model !== "reembolso" && order.request_type !== "reembolso" && <ApprovalDetailRow label="Código">{order.passphrase || "—"}</ApprovalDetailRow>}
        {order.budget_exceeded && <p className="py-1.5 text-xs text-destructive">Orçamento excedido · Total projetado {BRL(Number(order.projected_committed_snapshot ?? 0))} para orçamento de {BRL(Number(order.budget_snapshot ?? 0))}</p>}
        {details?.(step)}
        {actions && <div className="flex flex-wrap justify-end gap-2 pt-3">{actions(step)}</div>}
      </div>
    </div>;
  })}</div></>;
}

function ApproveButton({ step, onDone }: { step: StepRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const approve = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("decide_approval_step", {
        _step_id: step.id,
        _decision: "aprovado",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etapa aprovada");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Aprovar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar aprovação</DialogTitle>
          <DialogDescription>
            Deseja aprovar o approval {step.purchase_orders?.approval_number ?? "selecionado"}?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={approve.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => approve.mutate()} disabled={approve.isPending}>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            {approve.isPending ? "Aprovando..." : "Confirmar aprovação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ step, onDone }: { step: StepRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const decide = useMutation({
    mutationFn: async () => {
      if (!comment.trim()) {
        throw new Error("Informe o motivo da rejeição");
      }
      const { error } = await supabase.rpc("decide_approval_step", {
        _step_id: step.id,
        _decision: "rejeitado",
        _comment: comment.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Solicitação rejeitada");
      setOpen(false);
      setComment("");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <XCircle className="mr-2 h-4 w-4" />
          Rejeitar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rejeitar solicitação</DialogTitle>
          <DialogDescription>
            {step.role_label} — descreva o motivo da rejeição. Ele será enviado ao solicitante.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>
            Observações <span className="text-destructive">*</span>
          </Label>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Motivo da rejeição"
            rows={4}
          />
        </div>
        <DialogFooter>
          <Button
            onClick={() => decide.mutate()}
            disabled={decide.isPending || !comment.trim()}
            variant="destructive"
          >
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AuditTrailDialog({ orderId, title }: { orderId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const { data: profiles } = useProfiles();
  const { data: logs, isLoading } = useQuery({
    queryKey: ["audit-trail", orderId],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("order_logs")
        .select("id, actor_id, action, details, created_at")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const describe = (action: string, details: unknown) => {
    const d = (details ?? {}) as Record<string, unknown>;
    if (typeof d["comentario"] === "string" && d["comentario"]) return String(d["comentario"]);
    if (action === "criado") return `Solicitação criada${d["item"] ? `: ${String(d["item"])}` : ""}.`;
    if (action === "status_alterado") return `Status alterado de ${String(d["de"])} para ${String(d["para"])}.`;
    if (action === "observacao_atualizada") return String(d["observacao"] ?? "Observação atualizada.");
    if (action === "approval_editado_supply") return `Motivo: ${String(d["motivo"] ?? "—")}\nAlterações: ${JSON.stringify(d["campos"] ?? {}, null, 2)}${d["aprovacao_complementar"] ? "\nAguarda aprovação complementar." : ""}`;
    return "—";
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <History className="mr-2 h-4 w-4" />
          Histórico
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Histórico de auditoria</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[130px]">Data/Hora</TableHead>
                <TableHead className="w-[150px]">Usuário</TableHead>
                <TableHead className="w-[170px]">Papel/Alçada</TableHead>
                <TableHead className="w-[110px]">Ação</TableHead>
                <TableHead>Justificativa / Comentário</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(logs ?? []).map((l) => {
                const p = l.actor_id ? profiles?.get(l.actor_id) : undefined;
                return (
                  <TableRow key={l.id}>
                    <TableCell className="text-sm text-muted-foreground">{dt(l.created_at)}</TableCell>
                    <TableCell className="text-sm">{p?.full_name || p?.email || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p?.jobTitle?.name ?? "—"}
                      {p?.approval_limit ? ` · ${BRL(Number(p.approval_limit))}` : ""}
                    </TableCell>
                    <TableCell className="font-semibold">{ACTION_LABELS[l.action] ?? l.action}</TableCell>
                    <TableCell className="text-sm whitespace-pre-wrap">{describe(l.action, l.details)}</TableCell>
                  </TableRow>
                );
              })}
              {(logs ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-sm text-muted-foreground">
                    Sem registros.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PendingForMe({ renderEditAction }: { renderEditAction?: EditAction } = {}) {
  const qc = useQueryClient();
  const { data: me } = useCurrentUser();
  const { data: steps, isLoading } = useSteps();
  const { data: profiles } = useProfiles();
  const { data: requestTypes } = useRequestTypes();
  const [sorting, setSorting] = useState<{ key: string; direction: SortDirection }>();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const mine = useMemo(() => {
    if (!steps || !me) return [] as StepRow[];
    return pendingApprovalSteps(steps, me.id);
  }, [steps, me]);

  const sortDefs: { key: string; label: string; kind: FilterKind; value: (s: StepRow) => SortValue }[] = [
    { key: "number", label: "Approval", kind: "text", value: s => s.purchase_orders?.approval_number },
    { key: "type", label: "Tipo", kind: "text", value: s => requestTypeLabel(s.purchase_orders, requestTypes) },
    { key: "requester", label: "Solicitante", kind: "text", value: s => profiles?.get(s.purchase_orders?.requester_id ?? "")?.full_name },
    { key: "unit", label: "Valor unitário", kind: "number", value: s => Number(s.purchase_orders?.estimated_value ?? 0) / Math.max(Number(s.purchase_orders?.quantity ?? 1), 1) },
    { key: "quantity", label: "Quantidade", kind: "number", value: s => supplyDisplayQuantity(s.purchase_orders) },
    { key: "total", label: "Valor Total", kind: "number", value: s => s.purchase_orders?.estimated_value },
    { key: "allocation", label: "Projeto ou Cliente", kind: "text", value: s => s.purchase_orders?.allocation_type === "interna" ? "Interna" : s.purchase_orders?.for_stock ? "Estoque" : s.purchase_orders?.projects?.name ?? s.purchase_orders?.clients?.name },
  ];
  const tableFilters = useTableFilters(mine, sortDefs);
  const sortDef = sortDefs.find(c => c.key === sorting?.key);
  const sortedMine = sortDef && sorting ? [...tableFilters.filtered].sort((a, b) => compareColumnValues(sortDef.kind, sortDef.value(a), sortDef.value(b), sorting.direction)) : tableFilters.filtered;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["approval-steps"] });
    qc.invalidateQueries({ queryKey: ["orders"] });
    qc.invalidateQueries({ queryKey: ["pending-actions"] });
    qc.invalidateQueries({ queryKey: ["critical-pending"] });
    qc.invalidateQueries({ queryKey: ["central-admin"] });
  };

  const financialMine = mine.filter((s) => s.purchase_orders?.request_model !== "dispositivos");
  const deviceQuantity = mine.reduce((sum, s) => sum + (s.purchase_orders?.request_model === "dispositivos" ? Number(s.purchase_orders.quantity ?? 0) : 0), 0);
  const totalValue = financialMine.reduce(
    (sum, s) => sum + Number(s.purchase_orders?.estimated_value ?? 0),
    0,
  );
  const fmtBRL = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span>Aguardando minha aprovação</span><TableReportActions title="Aguardando minha aprovação" report={{ columns: sortDefs.map(c => c.label), rows: sortedMine.map(row => sortDefs.map(c => c.value(row) ?? null)) }} />
            {mine.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">
                {mine.length} {mine.length === 1 ? "approval" : "approvals"} ·{" "}
                 <strong className="font-semibold">{fmtBRL(totalValue)}</strong>
                 {deviceQuantity > 0 && <> · <strong className="font-semibold">{deviceQuantity} dispositivos</strong></>}
              </span>
            )}
          </CardTitle>
          <CardDescription>Etapas aguardando sua decisão na sequência de aprovação.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {tableFilters.summary}
        <div className="mb-2 flex flex-wrap items-center gap-2 erp-list-toolbar">{tableFilters.menu}<TableSortMenu columns={sortDefs.map(c => ({ key: c.key, label: c.label }))} value={sorting} onChange={setSorting} /></div>
        {isLoading ? <p className="text-xs text-muted-foreground">Carregando...</p> : !mine.length ? <p className="text-xs text-muted-foreground">Nenhuma aprovação pendente.</p> : <ApprovalCards rows={sortedMine} expanded={expanded} setExpanded={setExpanded} profiles={profiles} requestTypes={requestTypes} renderEditAction={renderEditAction} details={step => <ApprovalDetailRow label="Valor unitário">{step.purchase_orders?.request_model === "dispositivos" ? "—" : BRL(Number(step.purchase_orders?.estimated_value ?? 0) / Math.max(Number(step.purchase_orders?.quantity ?? 1), 1))}</ApprovalDetailRow>} actions={step => <><ApproveButton step={step} onDone={refresh} /><RejectDialog step={step} onDone={refresh} /></>} />}

      </CardContent>
    </Card>
  );
}

type PendingByRoleGroup = {
  key: string;
  title: string;
  steps: StepRow[];
  value: number;
};

export function PendingApprovalsByRole({ renderEditAction }: { renderEditAction?: EditAction } = {}) {
  const { data: steps, isLoading } = useSteps();
  const { data: profiles } = useProfiles();
  const { data: requestTypes } = useRequestTypes();
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const currentSteps = useMemo(() => {
    const byOrder = new Map<string, StepRow[]>();
    (steps ?? []).forEach((step) => {
      if (step.status !== "pendente" || step.purchase_orders?.approval_status !== "aguardando_aprovacao") return;
      const orderSteps = byOrder.get(step.order_id) ?? [];
      orderSteps.push(step);
      byOrder.set(step.order_id, orderSteps);
    });

    return [...byOrder.values()].flatMap((orderSteps) => {
      const firstIndex = Math.min(...orderSteps.map((step) => step.step_index));
      return orderSteps.filter((step) => step.step_index === firstIndex);
    });
  }, [steps]);

  const groups = useMemo(() => {
    const grouped = new Map<string, PendingByRoleGroup>();
    currentSteps.forEach((step) => {
      const approver = step.approver_id ? profiles?.get(step.approver_id) : undefined;
      const jobTitle = approver?.jobTitle;
      const key = jobTitle?.id ?? `unassigned:${step.role_label || "sem-cargo"}`;
      const title = jobTitle?.name ?? (step.role_label || "Sem cargo definido");
      const current = grouped.get(key) ?? { key, title, steps: [], value: 0 };
      if (!current.steps.some((existing) => existing.order_id === step.order_id)) {
        current.steps.push(step);
        current.value += Number(step.purchase_orders?.estimated_value ?? 0);
      }
      grouped.set(key, current);
    });
    return [...grouped.values()].sort((a, b) => b.value - a.value || a.title.localeCompare(b.title));
  }, [currentSteps, profiles]);

  const uniqueOrders = new Map(currentSteps.map((step) => [step.order_id, step.purchase_orders]));
  const totalValue = [...uniqueOrders.values()].reduce((sum, order) => sum + Number(order?.estimated_value ?? 0), 0);
  const totalCount = uniqueOrders.size;
  const toggleGroup = (key: string) => {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Approvals pendentes</CardDescription>
            <CardTitle className="text-2xl">{totalCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Valor total pendente</CardDescription>
            <CardTitle className="text-2xl">{BRL(totalValue)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">Consolidado por Cargo<TableReportActions title="Consolidado por Cargo" report={{ columns: ["Cargo", "Approval", "Tipo", "Itens da Solicitação", "Solicitante", "Valor Total"], rows: groups.flatMap(group => group.steps.map(step => { const o = step.purchase_orders; return [group.title, o?.approval_number ?? "—", requestTypeLabel(o, requestTypes), o?.purchase_order_items?.map(item => `${item.item_name} × ${item.quantity}`).join("; ") || o?.item_name || "—", profiles?.get(o?.requester_id ?? "")?.full_name || "—", o?.estimated_value ?? 0]; })) }} /></CardTitle>
          <CardDescription>Approvals com aprovação simultânea aparecem em cada cargo responsável. O total geral conta cada approval uma vez.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <ApprovalExpandAll ids={currentSteps.map(step => step.order_id)} expanded={expanded} setExpanded={setExpanded} onToggle={open => setOpenGroups(open ? new Set(groups.map(group => group.key)) : new Set())} />
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum approval pendente.</p>
          ) : (
            groups.map((group) => {
              const isOpen = openGroups.has(group.key);
              const share = totalValue > 0 ? (group.value / totalValue) * 100 : 0;
              return (
                <section key={group.key} className="overflow-hidden rounded-md border">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start rounded-none px-3 py-3 text-left text-foreground hover:bg-muted/60 hover:text-foreground"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={isOpen}
                  >
                    <span className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_10rem_6rem] sm:items-center">
                      <span className="truncate font-semibold">{group.title}</span>
                      <span className="text-sm font-normal text-muted-foreground dark:text-primary-foreground">{group.steps.length} {group.steps.length === 1 ? "approval" : "approvals"}</span>
                      <span className="text-sm font-semibold">{BRL(group.value)}</span>
                      <span className="text-sm font-normal text-muted-foreground dark:text-primary-foreground">{share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>
                    </span>
                    <span className="ml-auto flex shrink-0"><CdeDisclosureIcon open={isOpen} screen="components/approval-workflow.tsx" /></span>
                  </Button>
                  <div className="h-1 bg-muted" aria-hidden="true">
                    <div className="h-full bg-primary" style={{ width: `${Math.min(100, share)}%` }} />
                  </div>
                  {isOpen && (
                    <div className="border-t px-3"><ApprovalCards rows={group.steps} expanded={expanded} setExpanded={setExpanded} profiles={profiles} requestTypes={requestTypes} renderEditAction={renderEditAction} showAll={false} /></div>
                  )}
                </section>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function MyApprovalFlows({ renderEditAction }: { renderEditAction?: EditAction } = {}) {
  const { data: me } = useCurrentUser();
  const { data: steps, isLoading } = useSteps();
  const { data: profiles } = useProfiles();
  const { data: requestTypes } = useRequestTypes();
  const [numberDirection, setNumberDirection] = useState<SortDirection>();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const orders = useMemo(() => {
    const byOrder = new Map<string, StepRow[]>();
    (steps ?? []).forEach((s) => {
      const arr = byOrder.get(s.order_id) ?? [];
      arr.push(s);
      byOrder.set(s.order_id, arr);
    });
    return [...byOrder.entries()]
      .filter(([, list]) => {
        const order = list[0]?.purchase_orders;
        return order?.requester_id === me?.id &&
          (order.approval_status === "aguardando_aprovacao" || order.approval_status === "rejeitado");
      })
      .sort((a, b) => {
      if (numberDirection) return compareColumnValues("text", a[1][0]?.purchase_orders?.approval_number, b[1][0]?.purchase_orders?.approval_number, numberDirection);
      const da = a[1][0]?.purchase_orders?.created_at ?? "";
      const db = b[1][0]?.purchase_orders?.created_at ?? "";
      return db.localeCompare(da);
    });
  }, [steps, me?.id, numberDirection]);

  const flowFilters = useTableFilters(orders, [
    { key: "approval", label: "Approval", value: row => row[1][0]?.purchase_orders?.approval_number },
    { key: "type", label: "Tipo", value: row => requestTypeLabel(row[1][0]?.purchase_orders, requestTypes) },
    { key: "value", label: "Valor Total", kind: "number", value: row => row[1][0]?.purchase_orders?.estimated_value },
  ]);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2">Meus em aprovação<TableReportActions title="Meus em aprovação" report={{ columns: ["Approval", "Tipo", "Itens da Solicitação", "Quantidade", "Valor Total"], rows: flowFilters.filtered.map(([, list]) => { const o = list[0]?.purchase_orders; return [o?.approval_number ?? "—", requestTypeLabel(o, requestTypes), o?.purchase_order_items?.map(item => `${item.item_name} × ${item.quantity}`).join("; ") || o?.item_name || "—", supplyDisplayQuantity(o), o?.estimated_value ?? 0]; }) }} /></CardTitle>
          <CardDescription>Approvals criados por você que aguardam aprovação ou foram rejeitados — corrija e reenvie.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 border-t p-2 erp-list-toolbar">
          {flowFilters.menu}
          <TableSortMenu columns={[{ key: "approval", label: "Approval" }]} value={numberDirection ? { key: "approval", direction: numberDirection } : undefined} onChange={v => setNumberDirection(v?.direction)} />
        </div>
        {flowFilters.summary}
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma solicitação em fluxo de aprovação.</p>
        ) : (
          <ApprovalCards rows={flowFilters.filtered.flatMap(([, list]) => list[0] ? [list[0]] : [])} expanded={expanded} setExpanded={setExpanded} profiles={profiles} requestTypes={requestTypes} renderEditAction={renderEditAction} details={step => {
            const list = orders.find(([id]) => id === step.order_id)?.[1] ?? [];
            const rejected = step.purchase_orders?.approval_status === "rejeitado";
            const motivo = list.find(s => s.status === "rejeitado" && s.comment)?.comment;
            return <div className="border-t border-border/60 pt-2"><div className="flex justify-end"><AuditTrailDialog orderId={step.order_id} title={step.purchase_orders?.item_name ?? ""} /></div>{rejected ? <div className="mb-2 space-y-1 rounded-md bg-muted/50 p-3 text-sm"><p className="font-medium">Approval rejeitado</p><p className="text-muted-foreground">{motivo ? `Motivo informado: ${motivo}` : "O aprovador não informou o motivo."} Corrija a solicitação e reenvie para aprovação.</p><div className="flex justify-end pt-1"><ResendApprovalButton orderId={step.order_id} /></div></div> : null}<div className="divide-y divide-border">{[...list].sort((a,b) => a.step_index-b.step_index).map(s => {
              const approver = s.approver_id ? profiles?.get(s.approver_id) : undefined;
              return <ApprovalDetailRow key={s.id} label={s.role_label} className="first:border-t"><span>{approver?.full_name || approver?.email || "sem responsável"} · {s.status === "cancelado" ? "Cancelada" : s.status === "aprovado" ? "Aprovado" : s.status === "rejeitado" ? "Rejeitado" : "Pendente"}</span></ApprovalDetailRow>;
            })}</div></div>;
          }} />
        )}
      </CardContent>
    </Card>
  );
}

/** Reabre a cadeia de um approval rejeitado, mantendo o mesmo número da solicitação. */
function ResendApprovalButton({ orderId }: { orderId: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("supply_resend_approval", { _order_id: orderId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Solicitação reenviada para aprovação");
    for (const key of ["approval-steps", "orders", "pending-actions", "central-admin", "order-logs"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  return <Button size="sm" variant="outline" disabled={busy} onClick={resend}>Reenviar para aprovação</Button>;
}

function DualApprovalSettings() {
  const qc = useQueryClient();
  const { data: me } = useCurrentUser();
  const { data: cfg, isLoading } = useQuery({
    queryKey: ["approval-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("approval_settings")
        .select("id, dual_approval_enabled, dual_approval_threshold, dual_approval_job_title_1_id, dual_approval_job_title_2_id")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: jobTitles } = useQuery({
    queryKey: ["job_titles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_titles")
        .select("id,name,short_name")
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const [value, setValue] = useState<string>("");
  const current = cfg?.dual_approval_threshold ?? 100000;
  const isAdmin = Boolean(me?.isAdmin);
  const availableTitles = (jobTitles ?? []).filter((title) => !isBoardTitle(title));

  const save = useMutation({
    mutationFn: async (patch: {
      dual_approval_enabled?: boolean;
      dual_approval_threshold?: number;
      dual_approval_job_title_1_id?: string;
      dual_approval_job_title_2_id?: string;
    }) => {
      const { error } = await supabase.from("approval_settings").update(patch).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Configuração salva");
      qc.invalidateQueries({ queryKey: ["approval-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Aprovação conjunta</CardTitle>
        <CardDescription>
          Solicitações acima do valor definido exigem a aprovação dos dois cargos, em qualquer ordem. Quem já aprovou na cadeia normal não recebe uma etapa repetida.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex items-center gap-2">
              <Switch
                checked={Boolean(cfg?.dual_approval_enabled)}
                disabled={!isAdmin || save.isPending}
                onCheckedChange={(v) => save.mutate({ dual_approval_enabled: v })}
              />
              <Label>Ativa</Label>
            </div>
            <div className="space-y-2">
              <Label>Valor a partir de (R$)</Label>
              <UIMoneyInput
                className="w-32"
                value={value === "" ? String(current) : value}
                onChange={setValue}
                disabled={!isAdmin}
              />
            </div>
            <div className="min-w-56 space-y-2">
              <Label>Cargo 1</Label>
              <Select
                value={cfg?.dual_approval_job_title_1_id ?? ""}
                disabled={!isAdmin || save.isPending}
                onValueChange={(jobTitleId) => {
                  if (jobTitleId === cfg?.dual_approval_job_title_2_id) {
                    toast.error("Selecione dois cargos diferentes");
                    return;
                  }
                  save.mutate({ dual_approval_job_title_1_id: jobTitleId });
                }}
              >
                <SelectTrigger><SelectValue placeholder="Selecione o primeiro cargo" /></SelectTrigger>
                <SelectContent>
                  {availableTitles.filter((title) => title.id !== cfg?.dual_approval_job_title_2_id).map((title) => (
                    <SelectItem key={title.id} value={title.id}>{title.name}{title.short_name ? ` (${title.short_name})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-56 space-y-2">
              <Label>Cargo 2</Label>
              <Select
                value={cfg?.dual_approval_job_title_2_id ?? ""}
                disabled={!isAdmin || save.isPending}
                onValueChange={(jobTitleId) => {
                  if (jobTitleId === cfg?.dual_approval_job_title_1_id) {
                    toast.error("Selecione dois cargos diferentes");
                    return;
                  }
                  save.mutate({ dual_approval_job_title_2_id: jobTitleId });
                }}
              >
                <SelectTrigger><SelectValue placeholder="Selecione o segundo cargo" /></SelectTrigger>
                <SelectContent>
                  {availableTitles.filter((title) => title.id !== cfg?.dual_approval_job_title_1_id).map((title) => (
                    <SelectItem key={title.id} value={title.id}>{title.name}{title.short_name ? ` (${title.short_name})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => save.mutate({ dual_approval_threshold: Number(value === "" ? current : value) || 0 })}
              disabled={!isAdmin || save.isPending}
            >
              Salvar
            </Button>
            <p className="text-xs text-muted-foreground">Atual: {BRL(Number(current))}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type RuleRow = {
  id: string;
  name: string;
  step_type: string;
  category: string | null;
  approver_id: string | null;
  position: number;
  request_types: string[];
  active: boolean;
};

function EditRuleDialog({
  rule,
  people,
  stepTypes,
  requestTypesCatalog,
  onSaved,
}: {
  rule: RuleRow;
  people: { id: string; full_name: string | null; email: string | null }[];
  stepTypes: AdditionalStepType[];
  requestTypesCatalog: RequestTypeRecord[];
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(rule.name);
  const [stepType, setStepType] = useState(rule.step_type);
  const [approver, setApprover] = useState(rule.approver_id ?? "none");
  const [requestTypes, setRequestTypes] = useState<string[]>(rule.request_types ?? []);

  const openChange = (v: boolean) => {
    if (v) {
      setName(rule.name);
      setStepType(rule.step_type);
      setApprover(rule.approver_id ?? "none");
      setRequestTypes(rule.request_types ?? []);
    }
    setOpen(v);
  };

  const update = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("approval_rules")
        .update({
          name: name.trim(),
          step_type: stepType,
          approver_id: approver === "none" ? null : approver,
          request_types: requestTypes,
        })
        .eq("id", rule.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etapa atualizada");
      setOpen(false);
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button size="compactIcon" variant="ghost" title="Editar etapa" aria-label="Editar etapa">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar etapa</DialogTitle>
          <DialogDescription>Altere os dados da etapa sem precisar excluí-la.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-2">
            <Label>Nome da etapa</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Inserir nome" />
          </div>
          <div className="space-y-2">
            <Label>Tipo</Label>
            <Select value={stepType} onValueChange={setStepType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {stepTypes.filter((type) => type.active || type.code === rule.step_type).map((type) => (
                  <SelectItem key={type.code} value={type.code}>{type.name}{!type.active ? " (inativo)" : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Responsável</Label>
            <Select value={approver} onValueChange={setApprover}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem responsável</SelectItem>
                {people.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Vincular ao Tipo de Solicitação</Label>
            <RequestTypeCheckboxes values={requestTypes} onChange={setRequestTypes} types={requestTypesCatalog} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={() => update.mutate()} disabled={!name.trim() || requestTypes.length === 0 || update.isPending}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RulesAdmin() {
  const qc = useQueryClient();
  const { data: profiles } = useProfiles();
  const { data: stepTypes, isLoading: stepTypesLoading } = useAdditionalStepTypes();
  const { data: requestTypesCatalog = [] } = useRequestTypes();
  const { data: rules, isLoading } = useQuery({
    queryKey: ["approval-rules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("approval_rules").select("*").order("position");
      if (error) throw error;
      return data ?? [];
    },
  });

  const [name, setName] = useState("");
  const [stepType, setStepType] = useState("");
  const [approver, setApprover] = useState<string>("none");
  const [requestTypes, setRequestTypes] = useState<string[]>([]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["approval-rules"] });
  const activeStepTypes = (stepTypes ?? []).filter((type) => type.active);

  useEffect(() => {
    if (!activeStepTypes.length) {
      setStepType("");
      return;
    }
    if (!activeStepTypes.some((type) => type.code === stepType)) setStepType(activeStepTypes[0].code);
  }, [activeStepTypes, stepType]);

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("approval_rules").insert({
        name: name.trim(),
        step_type: stepType,
        approver_id: approver === "none" ? null : approver,
        position: (rules?.length ?? 0) + 1,
        request_types: requestTypes,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etapa criada");
      setName("");
      setStepType(activeStepTypes[0]?.code ?? "");
      setApprover("none");
      setRequestTypes([]);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("approval_rules").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("approval_rules").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etapa removida");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const persistRuleOrder = async (ordered: (RuleRow & { code: string })[]) => {
    const temporaryBase = Math.max(0, ...(rules ?? []).map(rule => rule.position)) + ordered.length + 1;
    try {
      for (const [index, rule] of ordered.entries()) {
        const { error } = await supabase.from("approval_rules").update({ position: temporaryBase + index }).eq("id", rule.id).select("id").single();
        if (error) throw error;
      }
      for (const rule of ordered) {
        const { error } = await supabase.from("approval_rules").update({ position: rule.position }).eq("id", rule.id).select("id").single();
        if (error) throw error;
      }
    } finally { await invalidate(); }
  };


  const people = [...(profiles?.values() ?? [])];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Nova Etapa Adicional</CardTitle>
          <CardDescription>
            Escolha um tipo cadastrado em Cadastro &gt; Diversos e defina em quais solicitações a etapa será aplicada.
          </CardDescription>
        </CardHeader>
        <CardContent>
           <div className="grid gap-4 lg:grid-cols-2">
            <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Nome da etapa</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Inserir nome" />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={stepType} onValueChange={setStepType} disabled={stepTypesLoading || activeStepTypes.length === 0}>
                <SelectTrigger><SelectValue placeholder={stepTypesLoading ? "Carregando..." : "Selecione"} /></SelectTrigger>
                <SelectContent>
                  {activeStepTypes.map((type) => (
                    <SelectItem key={type.code} value={type.code}>{type.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Select value={approver} onValueChange={setApprover}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem responsável</SelectItem>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            </div>
            <div className="space-y-2">
              <Label>Vincular ao Tipo de Solicitação</Label>
              <RequestTypeCheckboxes values={requestTypes} onChange={setRequestTypes} types={requestTypesCatalog} />
            </div>
          </div>
          <CdeButton group="plus" screen="components/approval-workflow.tsx" onClick={() => create.mutate()} disabled={!name.trim() || !stepType || requestTypes.length === 0 || create.isPending} className="mt-4">Adicionar etapa</CdeButton>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Etapas adicionais cadastradas</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : (
            <Table collapsibleRecords><TableHeader><TableRow><TableHead>Etapa</TableHead><TableHead>Tipo</TableHead><TableHead>Tipos de Solicitação</TableHead><TableHead>Responsável</TableHead><TableHead>Ativa</TableHead><TableHead aria-label="Ações" /></TableRow></TableHeader>
              <SortableRegistryBody rows={(rules ?? []).map(rule => ({ ...rule, code: rule.id }))} persist={persistRuleOrder} render={(r, handle, index) => <>
                <TableCell className="font-medium"><div className="flex min-w-0 items-center !justify-start gap-1">{handle}<CdeNumber screen="components/approval-workflow.tsx">{index + 1}</CdeNumber><span className="min-w-0 break-words">{r.name}</span></div></TableCell>
                <TableCell>{stepTypes?.find(type => type.code === r.step_type)?.name ?? r.step_type}</TableCell>
                <TableCell>{(r.request_types ?? []).map(value => requestTypeName(value, requestTypesCatalog)).join(", ") || "Todos"}</TableCell>
                <TableCell>{profiles?.get(r.approver_id ?? "")?.full_name || profiles?.get(r.approver_id ?? "")?.email || "—"}</TableCell>
                <TableCell><Switch checked={r.active} onCheckedChange={active => toggle.mutate({ id:r.id, active })} /></TableCell>
                <TableCell><div className="flex items-center justify-end gap-2"><EditRuleDialog rule={r} people={people} stepTypes={stepTypes ?? []} requestTypesCatalog={requestTypesCatalog} onSaved={invalidate} /><ConfirmDeleteButton title="Excluir etapa adicional?" description={`Confirma a exclusão de “${r.name}”? Esta ação não pode ser desfeita.`} ariaLabel={`Excluir etapa ${r.name}`} pending={remove.isPending} onConfirm={() => remove.mutate(r.id)} trigger={<Button type="button" size="compactIcon" variant="ghost" title={`Excluir etapa ${r.name}`} aria-label={`Excluir etapa ${r.name}`}><Trash2 className="h-3.5 w-3.5" /></Button>} /></div></TableCell>
              </>} empty={<TableRow><TableCell colSpan={6} className="text-xs text-muted-foreground">Nenhuma etapa adicional configurada.</TableCell></TableRow>} />
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MoneyInput({
  value,
  disabled,
  onSave,
}: {
  value: number;
  disabled?: boolean;
  onSave: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <UIMoneyInput
      className="mx-auto h-8 w-32 text-center"
      disabled={disabled}
      value={draft ?? String(value ?? 0)}
      onChange={setDraft}
      onBlur={() => {
        if (draft === null) return;
        const n = Number(draft);
        setDraft(null);
        if (!Number.isNaN(n) && n !== value) onSave(n);
      }}
    />
  );
}

function QuantityLimitInput({ value, disabled, onSave }: { value: number; disabled?: boolean; onSave: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value ?? 0));
  useEffect(() => setDraft(String(value ?? 0)), [value]);
  return (
    <Input
      type="number"
      min={0}
      max={99999}
      className="mx-auto h-8 w-28 text-center"
      disabled={disabled}
      value={draft}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 5))}
      onBlur={() => {
        const next = Number(draft);
        if (!Number.isInteger(next) || next < 0 || next > 99999) return setDraft(String(value ?? 0));
        if (next !== value) onSave(next);
      }}
    />
  );
}

function DefaultChainAdmin() {
  const qc = useQueryClient();
  const { data: me } = useCurrentUser();
  const isAdmin = Boolean(me?.isAdmin);

  const { data: profilesMap } = useProfiles();

  const { data: rows, isLoading } = useQuery({
    queryKey: ["aw-default-chain"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, approval_limit, tier2_limit, tier3_limit, device_approval_limit, device_tier2_limit, device_tier3_limit, approval_level, job_title_id")
        .is("deleted_at", null)
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: hierarchy } = useQuery({
    queryKey: ["aw-role-hierarchy"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_title_hierarchy").select("job_title_id, approver_job_title_id");
      if (error) throw error;
      const map = new Map<string, string | null>();
      (data ?? []).forEach((r) => map.set(r.job_title_id, r.approver_job_title_id));
      return map;
    },
  });

  const { data: titlesById } = useQuery({
    queryKey: ["aw-chain-job-titles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_titles").select("id,name,short_name").eq("active", true);
      if (error) throw error;
      return new Map((data ?? []).map((title) => [title.id, title]));
    },
  });

  const save = useMutation({
    mutationFn: async ({
      userId,
      patch,
    }: {
      userId: string;
      patch: Partial<{ approval_limit: number; tier2_limit: number; tier3_limit: number; device_approval_limit: number; device_tier2_limit: number; device_tier3_limit: number }>;
    }) => {
      const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Padrão de aprovação atualizado");
      qc.invalidateQueries({ queryKey: ["aw-default-chain"] });
      qc.invalidateQueries({ queryKey: ["aw-profiles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const namesByRole = useMemo(() => {
    const m = new Map<string, string[]>();
    (rows ?? []).forEach((p) => {
      const main = profilesMap?.get(p.id)?.jobTitle?.id;
      if (!main) return;
      if (!m.has(main)) m.set(main, []);
      m.get(main)!.push(p.full_name || p.email || "—");
    });
    return m;
  }, [rows, profilesMap]);

  const mainRoleOf = (userId: string) => {
    return profilesMap?.get(userId)?.jobTitle?.id ?? null;
  };

  const isCLevel = (userId: string) => {
    const shortName = profilesMap?.get(userId)?.jobTitle?.short_name?.trim().toUpperCase();
    return ["CEO", "CFO", "COO", "CTO", "CIO", "CRO"].includes(shortName ?? "");
  };

  const approverRoleOf = (userId: string) => {
    const main = mainRoleOf(userId);
    const next = main ? hierarchy?.get(main) ?? null : null;
    if (!next) return null;
    const nextTitle = titlesById?.get(next);
    return nextTitle?.short_name?.trim() || nextTitle?.name || null;
  };

  const chainFor = (userId: string, levels: number) => {
    const names: string[] = [];
    let cur = mainRoleOf(userId);
    const seen = new Set<string>();
    for (let i = 0; i < levels && cur; i++) {
      const next = hierarchy?.get(cur) ?? null;
      if (!next || seen.has(next)) break;
      seen.add(next);
      const nextTitle = titlesById?.get(next);
      if (nextTitle && isBoardTitle(nextTitle)) break;
      const people = namesByRole.get(next) ?? [];
      const shortName = nextTitle?.short_name?.trim().toUpperCase();
      const isNextCLevel = ["CEO", "CFO", "COO", "CTO", "CIO", "CRO"].includes(shortName ?? "");
      const relationshipLabel = isNextCLevel
        ? shortName
        : i === 0
          ? "Gestor Direto"
          : "Gestor da Área";
      names.push(`${relationshipLabel}: ${people.length ? people.join(", ") : "sem usuário no cargo"}`);
      if (isNextCLevel) break;
      cur = next;
    }
    return names;
  };


  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Alçadas de Aprovação</CardTitle>
          <CardDescription>
            Sequência aplicada automaticamente a cada nova solicitação, conforme o valor total e o organograma.
            {isAdmin ? " Edite somente os valores das alçadas. A definição de gestores é feita no menu “Organograma de Aprovação”." : " Somente administradores podem editar."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>• Até a alçada automática do solicitante: aprovação automática, sem etapas.</p>
          <p>• Acima da alçada automática até a Faixa 2: Gestor Direto.</p>
          <p>• Acima da Faixa 2 até a Faixa 3: Gestor Direto → Gestor da Área.</p>
          <p>• Acima da Faixa 3: sobe pelo organograma até o C-Level.</p>
          <p>• Depois dessas etapas entram as “Etapas adicionais” ativas e, se aplicável, a dupla aprovação.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Alçadas de Dispositivos myio</CardTitle>
          <CardDescription>Faixas independentes calculadas pela soma das quantidades solicitadas.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table collapsibleRecords>
            <TableHeader><TableRow><TableHead>Usuário</TableHead><TableHead>Automática até</TableHead><TableHead>Faixa 2 até</TableHead><TableHead>Faixa 3 até</TableHead><TableHead aria-label="Ações" /></TableRow></TableHeader>
            <TableBody>
              {(rows ?? []).map((profile) => (
                <TableRow key={`devices-${profile.id}`}>
                  <TableCell className="font-medium">{profile.full_name || profile.email}</TableCell>
                  <TableCell><QuantityLimitInput value={profile.device_approval_limit} disabled={!isAdmin} onSave={(value) => save.mutate({ userId: profile.id, patch: { device_approval_limit: value } })} /></TableCell>
                  <TableCell><QuantityLimitInput value={profile.device_tier2_limit} disabled={!isAdmin} onSave={(value) => save.mutate({ userId: profile.id, patch: { device_tier2_limit: value } })} /></TableCell>
                  <TableCell>{isCLevel(profile.id) ? <span className="text-xs text-muted-foreground">Não se aplica</span> : <QuantityLimitInput value={profile.device_tier3_limit} disabled={!isAdmin} onSave={(value) => save.mutate({ userId: profile.id, patch: { device_tier3_limit: value } })} />}</TableCell>
                  <TableCell />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Alçadas por valor</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : (
            <Table collapsibleRecords>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Aprovado por (cargo)</TableHead>
                  <TableHead>Automática até</TableHead>
                  <TableHead>Faixa 2 até</TableHead>
                  <TableHead>Faixa 3 até</TableHead>
                  <TableHead>Sequência atual</TableHead><TableHead aria-label="Ações" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rows ?? []).map((p) => {
                  const seq = chainFor(p.id, 5);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.full_name || p.email}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {approverRoleOf(p.id) ?? "—"}
                      </TableCell>

                      <TableCell>
                        <MoneyInput
                          value={Number(p.approval_limit ?? 0)}
                          disabled={!isAdmin}
                          onSave={(v) => save.mutate({ userId: p.id, patch: { approval_limit: v } })}
                        />
                      </TableCell>
                      <TableCell>
                        <MoneyInput
                          value={Number(p.tier2_limit ?? 50000)}
                          disabled={!isAdmin}
                          onSave={(v) => save.mutate({ userId: p.id, patch: { tier2_limit: v } })}
                        />
                      </TableCell>
                      <TableCell>{isCLevel(p.id) ? <span className="text-xs text-muted-foreground">Não se aplica</span> : <MoneyInput value={Number(p.tier3_limit ?? 250000)} disabled={!isAdmin} onSave={(v) => save.mutate({ userId: p.id, patch: { tier3_limit: v } })} />}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {seq.length === 0 ? (
                          <span className="text-amber-600">Sem gestor definido — sem etapas de aprovação</span>
                        ) : (
                          <div className="flex flex-col !items-start gap-0.5 text-left">
                            {seq.map((s) => (
                              <span key={s}>{s}</span>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

type RoleNode = {
  role: string;
  title: string;
  names: { name: string; limit: number }[];
  children: RoleNode[];
};

function OrgBox({ node }: { node: RoleNode }) {
  return (
    <div className="org-chart-card mx-auto flex flex-col items-center justify-center overflow-hidden rounded border bg-card px-1 py-1 text-center shadow-sm">
      <p className="w-full break-words text-[9px] font-bold leading-tight sm:text-[10px]">{node.title}</p>
      <div className="mt-0.5 w-full space-y-0.5 overflow-hidden">
        {node.names.length === 0 ? (
          <p className="text-[8px] italic leading-tight text-muted-foreground">Sem usuário</p>
        ) : (
          node.names.map((n, i) => (
            <div
              key={`${n.name}-${i}`}
              className="min-w-0 text-[8px] leading-tight text-muted-foreground sm:text-[9px]"
            >
              <p className="truncate">{n.name}</p>
              <p className="font-medium text-foreground/80">{formatInt(n.limit)}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const orgLeafCount = (node: RoleNode): number =>
  node.children.length === 0
    ? 1
    : node.children.reduce((total, child) => total + orgLeafCount(child), 0);

const flattenOrgTree = (nodes: RoleNode[], depth = 0): Array<{ node: RoleNode; depth: number }> =>
  nodes.flatMap((node) => [
    { node, depth },
    ...flattenOrgTree(node.children, depth + 1),
  ]);

function MobileOrgTree({ roots }: { roots: RoleNode[] }) {
  const rows = flattenOrgTree(roots);

  return (
    <div className="relative space-y-5 pb-1">
      <div className="absolute bottom-8 left-3 top-8 w-px bg-border" aria-hidden="true" />
      {rows.map(({ node, depth }, index) => (
        <div
          key={node.role}
          className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-3"
          style={{ paddingLeft: `${Math.min(depth, 4) * 0.75}rem` }}
        >
          {depth > 0 && <span className="absolute left-0 top-7 h-px w-3 bg-border" aria-hidden="true" />}
          <span className="relative z-10 mt-5 grid h-6 w-6 place-items-center rounded-full border-4 border-secondary bg-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />
          </span>
          <div className="min-w-0 rounded-lg border bg-card p-3 shadow-sm">
            <p className="text-[10px] font-semibold uppercase text-accent">Nível {depth + 1}</p>
            <p className="mt-0.5 break-words text-base font-bold leading-tight">{node.title}</p>
            <div className="mt-2 space-y-1.5 border-t pt-2">
              {node.names.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">Sem usuário</p>
              ) : (
                node.names.map((person, personIndex) => (
                  <div key={`${person.name}-${personIndex}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs">
                    <span className="truncate text-muted-foreground">{person.name}</span>
                    <span className="font-semibold">{formatInt(person.limit)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ))}
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Nenhum cargo definido.</p>}
    </div>
  );
}

function OrgTreeBranch({ node }: { node: RoleNode }) {
  const childColumns = node.children
    .map((child) => `minmax(0, ${orgLeafCount(child)}fr)`)
    .join(" ");
  const hasMultipleChildren = node.children.length > 1;

  return (
    <div className="flex min-w-0 flex-col items-stretch">
      <OrgBox node={node} />
      {node.children.length > 0 && (
        <>
          <div className="mx-auto h-2 w-px bg-border" />
          <div
            className="grid min-w-0 grid-cols-1 items-start gap-1.5 sm:[grid-template-columns:var(--org-columns)]"
            style={{ "--org-columns": childColumns } as CSSProperties}
          >
              {node.children.map((child, index) => (
                <div key={child.role} className="org-chart-child relative min-w-0 pt-2">
                  <span className="absolute left-1/2 top-px h-[calc(0.5rem-1px)] w-px bg-border" aria-hidden="true" />
                  {hasMultipleChildren && (
                    <span
                      className={cn(
                        "absolute top-0 h-px bg-border",
                        index === 0 && "left-1/2 -right-[3px]",
                        index > 0 && index < node.children.length - 1 && "-left-[3px] -right-[3px]",
                        index === node.children.length - 1 && "-left-[3px] right-1/2",
                      )}
                      aria-hidden="true"
                    />
                  )}
                  <OrgTreeBranch node={child} />
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function OrgChartAdmin() {
  const qc = useQueryClient();
  const { data: me } = useCurrentUser();
  const { data: profiles } = useProfiles();
  const { data: jobTitles } = useQuery({
    queryKey: ["job_titles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_titles").select("id,name,short_name").eq("active", true).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const approvalJobTitles = useMemo(() => (jobTitles ?? []).filter((title) => !isBoardTitle(title)), [jobTitles]);
  const isAdmin = Boolean(me?.isAdmin);

  const { data: rows, isLoading } = useQuery({
    queryKey: ["aw-org-chart"],
    queryFn: async () => {
      const [{ data: profilesData, error: profilesError }, { data: additionalTitles, error: additionalTitlesError }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, approval_limit, job_title_id")
          .is("deleted_at", null)
          .order("full_name"),
        supabase
          .from("user_additional_job_titles")
          .select("user_id, job_title_id"),
      ]);
      if (profilesError) throw profilesError;
      if (additionalTitlesError) throw additionalTitlesError;
      return { profiles: profilesData ?? [], additionalTitles: additionalTitles ?? [] };
    },
  });

  const { data: hierarchy } = useQuery({
    queryKey: ["aw-role-hierarchy"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_title_hierarchy").select("job_title_id, approver_job_title_id");
      if (error) throw error;
      const map = new Map<string, string | null>();
      (data ?? []).forEach((r) => map.set(r.job_title_id, r.approver_job_title_id));
      return map;
    },
  });

  const { data: approvalSettings } = useQuery({
    queryKey: ["approval-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("approval_settings").select("ceo_approver_job_title_id").eq("id", true).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const saveCeoApprover = useMutation({
    mutationFn: async (jobTitleId: string) => {
      const { error } = await supabase.from("approval_settings").update({ ceo_approver_job_title_id: jobTitleId }).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Aprovador de despesas do CEO atualizado");
      qc.invalidateQueries({ queryKey: ["approval-settings"] });
      qc.invalidateQueries({ queryKey: ["aw-default-chain"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveApprover = useMutation({
    mutationFn: async ({ role, approverRole }: { role: string; approverRole: string | null }) => {
      const { error } = await supabase
        .from("job_title_hierarchy")
        .upsert({ job_title_id: role, approver_job_title_id: approverRole }, { onConflict: "job_title_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Organograma atualizado");
      qc.invalidateQueries({ queryKey: ["aw-role-hierarchy"] });
      qc.invalidateQueries({ queryKey: ["aw-default-chain"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const namesByRole = useMemo(() => {
    const map = new Map<string, { name: string; limit: number }[]>();
    const profileById = new Map((rows?.profiles ?? []).map((profile) => [profile.id, profile]));
    const addPerson = (jobTitleId: string, profile: { full_name: string | null; approval_limit: number | null }) => {
      const current = map.get(jobTitleId) ?? [];
      const name = shortName(profile.full_name);
      if (!current.some((person) => person.name === name)) {
        map.set(jobTitleId, [...current, { name, limit: Number(profile.approval_limit ?? 0) }]);
      }
    };
    (rows?.profiles ?? []).forEach((profile) => {
      if (profile.job_title_id) addPerson(profile.job_title_id, profile);
    });
    (rows?.additionalTitles ?? []).forEach((link) => {
      const profile = profileById.get(link.user_id);
      if (profile) addPerson(link.job_title_id, profile);
    });
    return map;
  }, [rows]);

  const titleById = useMemo(
    () => new Map((jobTitles ?? []).map((title) => [title.id, title.name])),
    [jobTitles],
  );

  const directReportsByRole = useMemo(() => {
    const map = new Map<string, string[]>();
    approvalJobTitles.forEach((title) => map.set(title.id, []));
    hierarchy?.forEach((approverId, titleId) => {
      if (!approverId) return;
      const titleName = titleById.get(titleId);
      if (!titleName) return;
      map.set(approverId, [...(map.get(approverId) ?? []), titleName]);
    });
    map.forEach((titles) => titles.sort((a, b) => a.localeCompare(b, "pt-BR")));
    return map;
  }, [hierarchy, approvalJobTitles, titleById]);

  const roots = useMemo(() => {
    const h = hierarchy ?? new Map<string, string | null>();
    const nodes = new Map<string, RoleNode>();
    approvalJobTitles.forEach((title) =>
      nodes.set(title.id, { role: title.id, title: title.short_name?.trim() || title.name, names: namesByRole.get(title.id) ?? [], children: [] })
    );
    const top: RoleNode[] = [];
    approvalJobTitles.forEach((title) => {
      const r = title.id;
      const parentRole = h.get(r) ?? null;
      const node = nodes.get(r)!;
      if (parentRole && parentRole !== r && nodes.has(parentRole)) {
        nodes.get(parentRole)!.children.push(node);
      } else {
        top.push(node);
      }
    });
    return top;
  }, [hierarchy, namesByRole, approvalJobTitles]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Organograma de Aprovação</CardTitle>
          <CardDescription>
            A hierarquia é definida por cargo. N-1 mostra os subordinados diretos e N+1 define o superior direto.
            Se um cargo ficar sem usuário, a solicitação segue automaticamente para o nível acima.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="max-w-md space-y-2">
            <Label>Aprovador de despesas do CEO</Label>
            <Select value={approvalSettings?.ceo_approver_job_title_id ?? ""} disabled={!isAdmin || saveCeoApprover.isPending} onValueChange={(value) => saveCeoApprover.mutate(value)}>
              <SelectTrigger><SelectValue placeholder="Selecione o cargo aprovador" /></SelectTrigger>
              <SelectContent>
                {approvalJobTitles.filter((title) => {
                  const shortName = title.short_name?.trim().toUpperCase();
                  return shortName !== "CEO";
                }).map((title) => <SelectItem key={title.id} value={title.id}>{title.name}{title.short_name ? ` (${title.short_name})` : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Usado nas solicitações do CEO acima da aprovação automática.</p>
          </div>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>Cargo</TableHead>
                <TableHead>Usuários no cargo</TableHead>
                <TableHead className="w-56">N-1</TableHead>
                <TableHead className="w-56">N+1</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {approvalJobTitles.map((title) => (
                <TableRow key={title.id}>
                  <TableCell className="font-medium">{title.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {(namesByRole.get(title.id) ?? []).map((n) => n.name).join(", ") || "—"}
                  </TableCell>
                  <TableCell className="w-56 text-sm text-muted-foreground">
                    {(directReportsByRole.get(title.id) ?? []).join(", ") || "Não definido"}
                  </TableCell>
                  <TableCell className="min-w-0 md:w-56">
                    <Select
                      value={hierarchy?.get(title.id) ?? "none"}
                      disabled={!isAdmin}
                      onValueChange={(v) => saveApprover.mutate({ role: title.id, approverRole: v === "none" ? null : v })}
                    >
                      <SelectTrigger className="h-8 w-full min-w-0 max-w-full md:w-56"><SelectValue placeholder="Não definido" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Não definido</SelectItem>
                        {approvalJobTitles.filter((option) => option.id !== title.id).map((option) => (
                          <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Visualização</CardTitle>
          <CardDescription>Hierarquia de aprovação por cargo, com os usuários e alçadas</CardDescription>
        </CardHeader>
        <CardContent className="px-4 sm:hidden">
          <MobileOrgTree roots={roots} />
        </CardContent>
        <CardContent className="org-chart hidden overflow-hidden px-4 sm:block">
          <div
            className="grid min-w-0 grid-cols-1 items-start gap-2 pb-2 sm:[grid-template-columns:var(--org-columns)]"
            style={{
              "--org-leaves": Math.max(1, roots.reduce((total, root) => total + orgLeafCount(root), 0)),
              "--org-columns": roots.length
                ? roots.map((root) => `minmax(0, ${orgLeafCount(root)}fr)`).join(" ")
                : "minmax(0, 1fr)",
            } as CSSProperties}
          >
            {roots.map((root) => (
              <OrgTreeBranch key={root.role} node={root} />
            ))}
          </div>
        </CardContent>
      </Card>

    </div>
  );
}


export function ApprovalWorkflow({ section = "organograma" }: { section?: string }) {
  return (
    <>
      {section === "organograma" && <OrgChartAdmin />}
      {section === "padrao" && (
        <div className="space-y-4">
          <DefaultChainAdmin />
          <DualApprovalSettings />
        </div>
      )}
      {section === "etapas-adicionais" && <RulesAdmin />}
    </>
  );
}
