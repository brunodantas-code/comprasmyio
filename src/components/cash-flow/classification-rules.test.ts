import { describe, expect, it } from "vitest";
import { autoAccount, matchingRules, type ClassificationRule } from "./classification-rules";
const r = (o: Partial<ClassificationRule>): ClassificationRule => ({ id: Math.random().toString(), match_text: "gol linhas", account_id: "passagens", amount_min: null, amount_max: null, note: null, active: true, ...o });
describe("De-Para do Finance", () => {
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
