import { describe, expect, it } from "vitest";
import { shortPersonName } from "./person-name";

describe("shortPersonName", () => {
  it("encurta nome extenso mantendo a partícula do último sobrenome", () => {
    expect(shortPersonName("Alan Theodoro de Azevedo")).toBe("Alan de Azevedo");
  });

  it("encurta nome extenso com três sobrenomes", () => {
    expect(shortPersonName("Luiz Guilherme Martinho ITO")).toBe("Luiz ITO");
    expect(shortPersonName("Lincoln dos Santos Vaz")).toBe("Lincoln Vaz");
  });

  it("preserva nomes que já cabem na linha", () => {
    expect(shortPersonName("Rodolfo Junger")).toBe("Rodolfo Junger");
    expect(shortPersonName("João Paulo Couto")).toBe("João Paulo Couto");
    expect(shortPersonName("Alexandre Ribeiro")).toBe("Alexandre Ribeiro");
  });

  it("preserva nomes de uma palavra e espaços duplicados", () => {
    expect(shortPersonName("Bruno")).toBe("Bruno");
    expect(shortPersonName("  Luiz   ITO  ")).toBe("Luiz ITO");
  });
});
