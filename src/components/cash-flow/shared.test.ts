import { describe, expect, it } from "vitest";
import { bankDetailsLabel } from "./shared";

describe("bankDetailsLabel", () => {
  it("mostra agência, conta e número do banco abaixo do saldo", () => {
    expect(bankDetailsLabel({ bank_name: "218", agency: "0001", account_number: "285811-8" })).toBe("Ag: 0001 | Cc: 285811-8 | Banco: 218");
  });

  it("omite os campos vazios sem deixar separador solto", () => {
    expect(bankDetailsLabel({ bank_name: "218", agency: null, account_number: "  " })).toBe("Banco: 218");
    expect(bankDetailsLabel({ bank_name: "", agency: null, account_number: null })).toBe("");
  });
});
