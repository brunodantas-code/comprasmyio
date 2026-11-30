import { describe, expect, it } from "vitest";
import inventory from "./tag-inventory.json";

const labels = new Set((inventory as { label: string }[]).map((t) => t.label.trim().toLowerCase()));

describe("inventário de tags do CDE", () => {
  it("lista as situações de Contas a pagar para customização no CDE", () => {
    for (const label of ["classificar", "a pagar", "pago", "parcialmente conciliado", "conciliado", "cancelado"]) {
      expect(labels.has(label)).toBe(true);
    }
  });
});
