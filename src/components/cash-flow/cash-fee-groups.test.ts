import { describe, expect, it } from "vitest";
import { groupCashFees, isBankFee } from "./cash-fee-groups";

const fee = (id: string, date = "2026-11-03", bank = "b1", amount = -0.5, description = "TARIFA OPERAÇÕES PIX") => ({ id, posted_at: date, bank_account_id: bank, amount, description });

describe("groupCashFees", () => {
  it("agrupa somente tarifas com descrições idênticas no mesmo dia e conta", () => {
    const rows = [fee("1"), fee("2", "2026-11-03", "b1", -0.5), fee("3", "2026-11-03", "b1", -2, "TARIFA DE MANUTENÇÃO")];
    const result = groupCashFees(rows);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ kind: "feeGroup", total: -1 });
    expect(result[0]?.kind === "feeGroup" && result[0].transactions.map(item => item.id)).toEqual(["1", "2"]);
    expect(result[1]).toMatchObject({ kind: "transaction" });
  });

  it("separa dias e contas bancárias diferentes", () => {
    const result = groupCashFees([
      fee("1"), fee("2"),
      fee("3", "2026-11-04"), fee("4", "2026-11-04"),
      fee("5", "2026-11-03", "b2"), fee("6", "2026-11-03", "b2"),
    ]);
    expect(result.filter(row => row.kind === "transaction")).toHaveLength(0);
    expect(result.filter(row => row.kind === "feeGroup")).toHaveLength(3);
  });

  it("não agrupa outros lançamentos nem altera seus valores", () => {
    const pix = { ...fee("pix"), description: "PIX ENVIADO - FORNECEDOR", amount: -100 };
    const result = groupCashFees([fee("1"), fee("2"), pix]);
    expect(result[1]).toEqual({ kind: "transaction", transaction: pix });
    expect(pix.amount).toBe(-100);
  });

  it("reconhece tarifa com ou sem acento, sem classificar outros textos", () => {
    expect(isBankFee("Tarifa operações PIX")).toBe(true);
    expect(isBankFee("PIX ENVIADO")).toBe(false);
  });
});
