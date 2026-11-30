import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionSlot } from "./action-slot";

describe("ActionSlot", () => {
  it("mostra a ação presente sem esconder nem reservar", () => {
    const html = renderToStaticMarkup(<ActionSlot present={true}><button>ok</button></ActionSlot>);
    expect(html).toContain("ok");
    expect(html).not.toContain("invisible");
    expect(html).not.toContain("aria-hidden");
  });

  it("reserva o espaço da ação ausente sem deixá-la acessível", () => {
    const html = renderToStaticMarkup(<ActionSlot present={false}><button>oculta</button></ActionSlot>);
    expect(html).toContain("invisible");
    expect(html).toContain('aria-hidden="true"');
  });
});
