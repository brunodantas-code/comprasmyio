import { describe, expect, it } from "vitest";
import { autoAccount, matchingRules, ruleAmountBounds, type ClassificationRule } from "./classification-rules";
const r = (o: Partial<ClassificationRule>): ClassificationRule => ({ id: Math.random().toString(), match_text: "gol linhas", account_id: "passagens", amount_min: null, amount_max: null, note: null, active: true, ...o });
describe("De-Para do Finance", () => {
  it("Valor exato corresponde apenas ao valor absoluto informado", () => {
    const bounds = ruleAmountBounds("", "820", "");
    expect(bounds).toEqual({ amount_min: 820, amount_max: 820 });
    const rules = [r(bounds)];
    expect(autoAccount("GOL LINHAS", -820, rules)).toBe("passagens");
    expect(autoAccount("GOL LINHAS", -819.99, rules)).toBeNull();
    expect(autoAccount("GOL LINHAS", -820.01, rules)).toBeNull();
  });
  it("preserva faixas quando o Valor exato está vazio", () => {
    expect(ruleAmountBounds("100", "", "300")).toEqual({ amount_min: 100, amount_max: 300 });
    expect(ruleAmountBounds("", "", "")).toEqual({ amount_min: null, amount_max: null });
  });
  it("Gol vai para Passagens Aéreas", () => expect(autoAccount("PIX GOL LINHAS AEREAS SA", -820, [r({})])).toBe("passagens"));
  it("dois destinos para o mesmo fornecedor ficam para escolha", () => {
    const rules = [r({ match_text: "bruno dantas", account_id: "honorarios" }), r({ match_text: "bruno dantas", account_id: "reembolso" })];
    expect(autoAccount("TED BRUNO DANTAS", -5000, rules)).toBeNull();
    expect(matchingRules("TED BRUNO DANTAS", -5000, rules).map((x) => x.account_id)).toEqual(["honorarios", "reembolso"]);
  });
  it("faixa de valor desempata o mesmo fornecedor", () => {
    const rules = [r({ match_text: "bruno dantas", account_id: "honorarios", amount_min: 5000, amount_max: 5000 }), r({ match_text: "bruno dantas", account_id: "reembolso" })];
    expect(autoAccount("TED BRUNO DANTAS", -5000, rules)).toBe("honorarios");
    expect(autoAccount("TED BRUNO DANTAS", -312.4, rules)).toBe("reembolso");
  });
  it("regra inativa é ignorada", () => expect(autoAccount("LIGHT SA", -300, [r({ match_text: "light", active: false })])).toBeNull());
});
