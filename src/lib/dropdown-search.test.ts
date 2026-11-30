import { describe, expect, it } from "vitest";
import { dropdownSearchScore } from "./dropdown-search";

describe("Busca tolerante compartilhada das listas do ERP", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(dropdownSearchScore("Energia Elétrica", "ELETRICA")).toBe(1);
  });
  it("tolera uma letra incorreta", () => {
    expect(dropdownSearchScore("Energia Elétrica", "enerjia")).toBe(5);
  });
  it("tolera uma letra ausente", () => {
    expect(dropdownSearchScore("Alexandre José", "Alexndre")).toBe(5);
  });
  it("busca palavras fora de ordem", () => {
    expect(dropdownSearchScore("Passagens Aéreas", "aereas passagens")).toBe(4);
  });
  it("mantém códigos e informações complementares pesquisáveis", () => {
    expect(dropdownSearchScore("3.1.03 · Honorários", "3.1.03")).toBe(0);
    expect(dropdownSearchScore("Alexandre José", "alexandre@example", "alexandre@example.test")).toBe(3);
  });
  it("prioriza a correspondência exata", () => {
    expect(dropdownSearchScore("Energia", "energia")).toBeLessThan(dropdownSearchScore("Enerjia", "energia"));
  });
  it("não sugere opções sem correspondência nem aproxima números", () => {
    expect(dropdownSearchScore("Energia", "combustivel")).toBe(-1);
    expect(dropdownSearchScore("1234", "1235")).toBe(-1);
  });
});