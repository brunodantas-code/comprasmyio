import { describe, expect, it } from "vitest";
import { suggestMatches, type SettlementPayable } from "./settlement-rules";
const p = (o: Partial<SettlementPayable>): SettlementPayable => ({ id: "x", approval_number: null, item_name: "", amount: 100, due_date: "2026-11-10", status: "a_pagar", payment_stage: "aberto", scheduled_date: null, scheduled_bank_account_id: null, scheduled_by: null, schedule_note: null, release_comment: null, released_at: null, paid_at: null, ...o });
const m = { id: "m", posted_at: "2026-11-12", amount: -100, description: "", reconciliation_status: "pendente", bank_account_id: "b" };
describe("suggestMatches", () => {
  it("casa mesmo valor dentro de 7 dias", () => expect(suggestMatches(m, [p({ id: "a" })]).map((x) => x.id)).toEqual(["a"]));
  it("ignora valor diferente", () => expect(suggestMatches(m, [p({ amount: 100.01 })])).toEqual([]));
  it("ignora fora da janela", () => expect(suggestMatches(m, [p({ due_date: "2026-10-01" })])).toEqual([]));
  it("ignora já conciliado", () => expect(suggestMatches(m, [p({ status: "conciliado" })])).toEqual([]));
  it("prioriza data paga mais próxima", () => expect(suggestMatches(m, [p({ id: "far", due_date: "2026-11-06" }), p({ id: "near", paid_at: "2026-11-12" })]).map((x) => x.id)).toEqual(["near", "far"]));
  it("não sugere para entradas", () => expect(suggestMatches({ ...m, amount: 100 }, [p({})])).toEqual([]));
});
