import { describe, expect, it } from "vitest";
import { gcdrFinanceEventSchema, signGcdrFinancePayload, verifyGcdrFinanceSignature } from "./gcdr-finance-webhook";

const body = JSON.stringify({
  eventId: "evt-123",
  kind: "movimentacao",
  occurredAt: "2026-12-01T01:00:00Z",
  bank: { code: "BS2", agency: "0001", accountNumber: "285811-8" },
  transaction: { id: "protocolo-123", postedAt: "2026-12-01", description: "PIX recebido", amount: 10.5 },
});

describe("assinatura do webhook GCDR", () => {
  it("aceita a assinatura do corpo e horário originais", async () => {
    const timestamp = "1790000000";
    const now = Number(timestamp) * 1000;
    const signature = await signGcdrFinancePayload("segredo-compartilhado", timestamp, body);
    await expect(verifyGcdrFinanceSignature({ secret: "segredo-compartilhado", timestamp, signature, body, now })).resolves.toBe(true);
  });

  it("rejeita corpo alterado e assinatura de outra chave", async () => {
    const timestamp = "1790000000";
    const now = Number(timestamp) * 1000;
    const signature = await signGcdrFinancePayload("segredo-compartilhado", timestamp, body);
    await expect(verifyGcdrFinanceSignature({ secret: "segredo-compartilhado", timestamp, signature, body: `${body} `, now })).resolves.toBe(false);
    await expect(verifyGcdrFinanceSignature({ secret: "outra-chave", timestamp, signature, body, now })).resolves.toBe(false);
  });

  it("rejeita evento fora da janela de cinco minutos", async () => {
    const timestamp = "1790000000";
    const signature = await signGcdrFinancePayload("segredo-compartilhado", timestamp, body);
    await expect(verifyGcdrFinanceSignature({ secret: "segredo-compartilhado", timestamp, signature, body, now: Number(timestamp) * 1000 + 301_000 })).resolves.toBe(false);
  });
});

describe("contrato do evento GCDR", () => {
  it("exige os dados da movimentação", () => {
    const event = JSON.parse(body) as Record<string, unknown>;
    delete event.transaction;
    expect(gcdrFinanceEventSchema.safeParse(event).success).toBe(false);
  });

  it("aceita ping sem movimentação", () => {
    const event: Record<string, unknown> = { ...(JSON.parse(body) as Record<string, unknown>), kind: "ping" };
    delete event.transaction;
    expect(gcdrFinanceEventSchema.safeParse(event).success).toBe(true);
  });

  it("rejeita valor zero e campos não previstos", () => {
    const zero = JSON.parse(body) as { transaction: { amount: number } };
    zero.transaction.amount = 0;
    expect(gcdrFinanceEventSchema.safeParse(zero).success).toBe(false);
    expect(gcdrFinanceEventSchema.safeParse({ ...JSON.parse(body), admin: true }).success).toBe(false);
  });
});
