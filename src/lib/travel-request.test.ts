import { describe, expect, it } from "vitest";
import { emptyTravelRequest, resolveTravelRequests, supplyRequestNature } from "./travel-request";

const projects = [{ id: "p1", client_id: "c1" }, { id: "p2", client_id: "c2" }];
const first = { ...emptyTravelRequest("projeto"), projectId: "p1", costCenterId: "cc1", description: "Visita técnica", destination: "São Paulo/SP", departure: "2026-11-30", return: "2026-12-01", quantity: "2", estimatedValue: "100" };
const second = { ...first, id: "second", projectId: "p2", costCenterId: "cc2", estimatedValue: "75", quantity: "1" };

describe("classificação por solicitação de viagem", () => {
  it.each(["trip", "rental", "expense"])("Viagens %s não exige dados bancários nem vira Reembolso", form => {
    expect(supplyRequestNature("viagens", form)).toEqual({ model: "viagens", requiresReimbursementAccount: false });
  });
  it("somente Reembolsos exige conta bancária/PIX", () => {
    expect(supplyRequestNature("reembolso").requiresReimbursementAccount).toBe(true);
    for (const model of ["materiais", "servicos", "rh", "importacao", "pagamento"]) expect(supplyRequestNature(model).requiresReimbursementAccount).toBe(false);
  });
  it("preserva o Projeto de cada solicitação e seu Cliente herdado", () => {
    const rows = resolveTravelRequests([first, second], projects, ["projeto"], true, "hospedagem");
    expect(rows.map(row => [row.project_id, row.client_id])).toEqual([["p1", "c1"], ["p2", "c2"]]);
  });
  it("preserva o Centro de Custo de cada solicitação", () => {
    expect(resolveTravelRequests([first, second], projects, ["projeto"], true, "hospedagem").map(row => row.cost_center_id)).toEqual(["cc1", "cc2"]);
  });
  it("adicionar outra solicitação cria classificação independente e vazia", () => {
    const added = emptyTravelRequest("projeto");
    expect([added.projectId, added.clientId, added.costCenterId, added.tagId]).toEqual(["", "", "", ""]);
    expect(added.id).not.toBe(first.id);
  });
  it("salva valores individuais sem repetir o total da viagem", () => {
    expect(resolveTravelRequests([first, second], projects, ["projeto"], true, "hospedagem").map(row => row.estimated_value)).toEqual([200, 75]);
  });
  it("não aceita uma classificação fora do acesso do solicitante", () => {
    expect(() => resolveTravelRequests([first], projects, ["interna"], true, "hospedagem")).toThrow("Solicitação 1: alocação não permitida");
  });
});