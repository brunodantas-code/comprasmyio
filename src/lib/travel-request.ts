import { emptyReimbursementAllocation, type ReimbursementAllocation, type ReimbursementAllocationTarget } from "./reimbursement-allocation";
import { resolveSupplyAllocation, type AllocationProject } from "./supply-allocation";

export type TravelRequest = ReimbursementAllocation & { id: string; destination: string; departure: string; return: string; oneWay?: boolean; description: string; quantity: string; estimatedValue: string; itemLink: string };

/** Subtype form geometry never changes the request's financial nature. */
export function supplyRequestNature(baseModel: string, _subtypeFormKind?: string) {
  return { model: baseModel, requiresReimbursementAccount: baseModel === "reembolso" };
}

export function emptyTravelRequest(alloc: ReimbursementAllocationTarget): TravelRequest {
  return { id: crypto.randomUUID(), destination: "", departure: "", return: "", description: "", quantity: "1", estimatedValue: "0", itemLink: "", ...emptyReimbursementAllocation(alloc) };
}

/** Each card has its own order, value and allocation; never duplicate a shared total. */
export function resolveTravelRequests(legs: TravelRequest[], projects: AllocationProject[], options: ReimbursementAllocationTarget[], showCostCenter: boolean, travelType: string, expenseForm = false) {
  if (!legs.length) throw new Error("Adicione uma solicitação para a viagem.");
  return legs.map((leg, index) => {
    const prefix = `Solicitação ${index + 1}: `;
    if (!options.includes(leg.alloc)) throw new Error(`${prefix}alocação não permitida para este perfil.`);
    if (showCostCenter && !leg.costCenterId) throw new Error(`${prefix}selecione o Centro de Custo.`);
    if (leg.description.trim().length < 2) throw new Error(`${prefix}informe o motivo ou objetivo.`);
    const quantity = Number(leg.quantity);
    const value = Number(leg.estimatedValue);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99999) throw new Error(`${prefix}informe uma quantidade válida.`);
    if (!Number.isFinite(value) || value <= 0) throw new Error(`${prefix}informe o valor unitário estimado maior que zero.`);
    if (leg.itemLink.trim() && !/^https?:\/\//i.test(leg.itemLink.trim())) throw new Error(`${prefix}informe um link válido.`);
    let allocation;
    try { allocation = resolveSupplyAllocation(leg.alloc, leg.projectId, leg.clientId, leg.clientUnitId, projects); }
    catch (error) { throw new Error(`${prefix}${error instanceof Error ? error.message : "alocação inválida."}`); }
    const travelReturn = expenseForm || travelType === "passagens" && leg.oneWay ? "" : leg.return;
    return {
      ...allocation, allocation_type: leg.alloc, for_stock: false as const,
      cost_center_id: leg.costCenterId || null, tag_id: leg.alloc === "interna" ? leg.tagId || null : null,
      item_name: leg.description.trim(), item_link: leg.itemLink.trim() || null,
      quantity, estimated_value: Number((quantity * value).toFixed(2)),
      travel_destination: expenseForm ? null : leg.destination.trim(), travel_departure: leg.departure, travel_return: travelReturn || null,
      travel_legs: expenseForm ? [{ description: leg.description.trim(), value: Number((quantity * value).toFixed(2)), date: leg.departure }] : [{ destination: leg.destination.trim(), departure: leg.departure, return: travelReturn, ...(travelType === "passagens" ? { one_way: Boolean(leg.oneWay) } : {}) }],
    };
  });
}