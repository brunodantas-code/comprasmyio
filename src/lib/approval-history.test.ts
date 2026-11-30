import { describe, expect, it } from "vitest";
import { approvalHistoryText, type ApprovalHistoryContext } from "./approval-history";

const ctx: ApprovalHistoryContext = {
  nameFor: (id) => (id === "joao" ? "João Paulo Couto" : id === "bruno" ? "Bruno Dantas" : "—"),
  statusName: (key) => (key === "pendente" ? "Pendente" : key === "comprado" ? "Comprado, aguardando" : key ?? "—"),
};

describe("approvalHistoryText", () => {
  it("mostra o motivo escrito por quem rejeitou, com a etapa", () => {
    const text = approvalHistoryText(
      {
        action: "rejeitado",
        actor_id: "joao",
        details: {
          etapa: "Aprovação — CEO",
          comentario: "Não reconheço valor de 452k. Imagino que esteja errado.",
        },
      },
      ctx,
    );
    expect(text).toBe(
      "Rejeitado na etapa Aprovação — CEO\nMotivo: Não reconheço valor de 452k. Imagino que esteja errado.\npor João Paulo Couto",
    );
  });

  it("marca a rejeição sem texto como não informada", () => {
    const text = approvalHistoryText(
      { action: "rejeitado", actor_id: "joao", details: { etapa: "Aprovação — CEO" } },
      ctx,
    );
    expect(text).toBe("Rejeitado na etapa Aprovação — CEO\nMotivo: —\npor João Paulo Couto");
  });

  it("mostra a etapa de quem aprovou", () => {
    const text = approvalHistoryText(
      { action: "aprovado", actor_id: "joao", details: { etapa: "Aprovação — CEO", comentario: null } },
      ctx,
    );
    expect(text).toBe("Aprovado na etapa Aprovação — CEO\npor João Paulo Couto");
  });

  it("traduz a mudança de status antiga e nova", () => {
    const text = approvalHistoryText(
      { action: "status_alterado", actor_id: "bruno", details: { de: "pendente", para: "comprado" } },
      ctx,
    );
    expect(text).toBe("Pendente → Comprado, aguardando\npor Bruno Dantas");
  });

  it("mostra o motivo guardado no reenvio para aprovação", () => {
    const text = approvalHistoryText(
      {
        action: "reenviado_para_aprovacao",
        actor_id: "bruno",
        details: { motivo_da_rejeicao: "Não reconheço valor de 452k. Imagino que esteja errado." },
      },
      ctx,
    );
    expect(text).toBe(
      "Reenviado para aprovação\nMotivo da rejeição: Não reconheço valor de 452k. Imagino que esteja errado.\npor Bruno Dantas",
    );
  });

  it("distingue a edição do approval e a criação do pedido", () => {
    expect(
      approvalHistoryText({ action: "approval_editado", actor_id: "bruno", details: { approval: "202611260001" } }, ctx),
    ).toBe("Approval editado (202611260001)\npor Bruno Dantas");
    expect(approvalHistoryText({ action: "criado", actor_id: "bruno", details: { status: "pendente" } }, ctx)).toBe(
      "Pedido criado\npor Bruno Dantas",
    );
  });
});
