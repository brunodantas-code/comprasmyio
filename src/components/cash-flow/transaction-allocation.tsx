import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { supabase } from "@/integrations/supabase/client";
import { clientForProject } from "./transaction-classification";

export type TransactionAllocationOptions = {
  projects: { id: string; name: string; client_id: string | null }[];
  clients: { id: string; name: string }[];
  costCenters: { id: string; name: string }[];
};

export const emptyTransactionAllocation: TransactionAllocationOptions = { projects: [], clients: [], costCenters: [] };

export function useTransactionAllocationOptions() {
  return useQuery({
    queryKey: ["cash-flow-allocation-options"],
    queryFn: async (): Promise<TransactionAllocationOptions> => {
      const [projects, clients, costCenters] = await Promise.all([
        supabase.from("projects").select("id,name,client_id").order("name"),
        supabase.from("clients").select("id,name").order("name"),
        supabase.from("cost_centers").select("id,name").order("name"),
      ]);
      for (const result of [projects, clients, costCenters]) if (result.error) throw result.error;
      return { projects: projects.data ?? [], clients: clients.data ?? [], costCenters: costCenters.data ?? [] };
    },
  });
}

export function transactionAllocationText(transaction: { cost_center_id: string | null; project_id: string | null; client_id: string | null }, options: TransactionAllocationOptions) {
  return [
    options.costCenters.find(item => item.id === transaction.cost_center_id)?.name ?? "",
    options.projects.find(item => item.id === transaction.project_id)?.name ?? "",
    options.clients.find(item => item.id === transaction.client_id)?.name ?? "",
  ].filter(Boolean).join(" ");
}

export function TransactionAllocationSummary({ transaction, options }: { transaction: { cost_center_id: string | null; project_id: string | null; client_id: string | null }; options: TransactionAllocationOptions }) {
  const center = options.costCenters.find(item => item.id === transaction.cost_center_id)?.name;
  const project = options.projects.find(item => item.id === transaction.project_id)?.name;
  const client = options.clients.find(item => item.id === transaction.client_id)?.name;
  if (!center && !project && !client) return <span className="text-muted-foreground">—</span>;
  return <div className="space-y-1 text-xs">
    {center ? <p><span className="text-muted-foreground">Centro: </span>{center}</p> : null}
    {project ? <p><span className="text-muted-foreground">Projeto: </span>{project}</p> : null}
    {client ? <p><span className="text-muted-foreground">Cliente: </span>{client}</p> : null}
  </div>;
}

export function TransactionAllocationFields({ options, costCenterId, projectId, clientId, onCostCenterChange, onProjectChange, onClientChange, disabled = false, bulk = false }: {
  options: TransactionAllocationOptions;
  costCenterId: string;
  projectId: string;
  clientId: string;
  onCostCenterChange: (value: string) => void;
  onProjectChange: (value: string) => void;
  onClientChange: (value: string) => void;
  disabled?: boolean;
  bulk?: boolean;
}) {
  const context = bulk ? "em lote" : "da movimentação";
  const changeProject = (value: string) => {
    onProjectChange(value);
    onClientChange(clientForProject(value, options.projects));
  };
  return <div className={bulk ? "grid min-w-0 gap-4 sm:grid-cols-3" : "grid min-w-0 gap-4 sm:col-span-2 sm:grid-cols-3"}>
    <div className="min-w-0 space-y-2">
      <Label>Centro de Custo</Label>
      <SearchableSelect aria-label={`Centro de Custo ${context}`} disabled={disabled} value={costCenterId} onChange={onCostCenterChange} options={options.costCenters.map(item => ({ value: item.id, label: item.name }))} placeholder={bulk ? "Manter Centro de Custo atual" : "Sem Centro de Custo"} />
    </div>
    <div className="min-w-0 space-y-2">
      <Label>Projeto</Label>
      <SearchableSelect aria-label={`Projeto ${context}`} disabled={disabled} value={projectId} onChange={changeProject} options={options.projects.map(item => ({ value: item.id, label: item.name }))} placeholder={bulk ? "Manter Projeto atual" : "Sem Projeto"} />
    </div>
    <div className="min-w-0 space-y-2">
      <Label>Cliente</Label>
      <SearchableSelect aria-label={`Cliente ${context}`} disabled={disabled || Boolean(projectId)} value={clientId} onChange={onClientChange} options={options.clients.map(item => ({ value: item.id, label: item.name }))} placeholder={projectId ? "Herdado do Projeto" : bulk ? "Manter Cliente atual" : "Sem Cliente"} />
    </div>
  </div>;
}
