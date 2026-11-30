import { describe, expect, it } from "vitest";
import { filterCodeUsers as filterAccountOptions } from "@/lib/code-user-search";

const options = [
  { value: "airfare", label: "3.1.01 · Passagens Aéreas" },
  { value: "energy", label: "3.1.02 · Energia Elétrica" },
  { value: "fees", label: "3.1.03 · Honorários" },
];

describe("Busca digitável do Plano de Contas no De-Para", () => {
  it("encontra contas sem acentos e com diferença de maiúsculas", () => {
    expect(filterAccountOptions(options, "AEREAS").map(o => o.value)).toEqual(["airfare"]);
  });
  it("tolera uma letra incorreta sem alterar o identificador da conta", () => {
    expect(filterAccountOptions(options, "enerjia").map(o => o.value)).toEqual(["energy"]);
  });
  it("encontra pelo código", () => {
    expect(filterAccountOptions(options, "3.1.03").map(o => o.value)).toEqual(["fees"]);
  });
  it("encontra termos em outra ordem", () => {
    expect(filterAccountOptions(options, "aereas passagens").map(o => o.value)).toEqual(["airfare"]);
  });
  it("não oferece contas sem correspondência", () => {
    expect(filterAccountOptions(options, "combustivel")).toEqual([]);
  });
});