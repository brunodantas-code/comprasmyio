import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

vi.mock('@/components/cde/cde-button', async () => {
  const actual = await vi.importActual<typeof import('@/components/cde/cde-button')>('@/components/cde/cde-button');
  const FAKE = {
    selected: [
      { group_key: "fields_selector", variant_key: "Checkbox|||||", is_primary: true, screens: [] as string[] },
      { group_key: "fields_selector", variant_key: "Checkbox|||rounded-full border-input data-[state=checked]:border-muted-foreground data-[state=checked]:bg-muted-foreground data-[state=checked]:text-background [&_svg]:hidden||", is_primary: false, screens: ["components/cash-flow/cash-register-tab.tsx"] },
    ],
    models: [] as unknown[],
  };
  return { ...actual, useCdeStandards: () => ({ data: FAKE }) };
});

import { Checkbox } from "./checkbox";

describe("seletor do CDE (fields_selector)", () => {
  it("usa o seletor redondo cinza nas telas com padrão secundário", () => {
    const html = renderToStaticMarkup(<Checkbox screen="components/cash-flow/cash-register-tab.tsx" />);
    expect(html).toContain("rounded-full");
    expect(html).toContain("border-input");
    expect(html).toContain("data-[state=checked]:bg-muted-foreground");
    expect(html).toContain("[&amp;_svg]:hidden");
    expect(html).not.toContain("rounded-sm");
  });

  it("mantém o quadrado verde fora das telas com padrão secundário", () => {
    const html = renderToStaticMarkup(<Checkbox />);
    expect(html).toContain("rounded-sm");
    expect(html).toContain("border-primary");
    expect(html).not.toContain("rounded-full");
  });
});
