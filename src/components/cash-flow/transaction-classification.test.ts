import { describe, expect, it } from "vitest";
import { bulkTransactionClassificationPatch, clientForProject, transactionAllocationPatch } from "./transaction-classification";

const allocation = { costCenterId: "centro-1", projectId: "projeto-1", clientId: "cliente-1" };

describe("classificação de movimentações soltas", () => {
  it("salva Centro de Custo, Projeto e Cliente sem depender do Supply", () => {
    expect(transactionAllocationPatch(allocation)).toEqual({ cost_center_id: "centro-1", project_id: "projeto-1", client_id: "cliente-1" });
  });

  it("mantém no lote os campos deixados em branco", () => {
    expect(bulkTransactionClassificationPatch("", { costCenterId: "", projectId: "", clientId: "" })).toEqual({});
    expect(bulkTransactionClassificationPatch("", { ...allocation, projectId: "", clientId: "" })).toEqual({ cost_center_id: "centro-1" });
  });

  it("permite classificar o lote somente com os novos campos", () => {
    expect(bulkTransactionClassificationPatch("", allocation)).toEqual({ cost_center_id: "centro-1", project_id: "projeto-1", client_id: "cliente-1" });
  });

  it("ao escolher o Projeto, herda seu Cliente", () => {
    const projects = [{ id: "projeto-1", client_id: "cliente-1" }, { id: "projeto-2", client_id: null }];
    expect(clientForProject("projeto-1", projects)).toBe("cliente-1");
    expect(clientForProject("projeto-2", projects)).toBe("");
    expect(clientForProject("", projects)).toBe("");
  });
});
