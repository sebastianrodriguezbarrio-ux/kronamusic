import { describe, expect, it } from "vitest";

import { NAV_TABS } from "@/components/krona/AppShell";

// El Estudio se abre desde el Perfil, no desde la barra de navegación.
describe("pestañas de navegación", () => {
  it("no ofrecen el Estudio como pestaña", () => {
    expect(NAV_TABS.map((t) => t.to)).not.toContain("/estudio");
  });

  it("mantienen las siete secciones de la barra", () => {
    expect(NAV_TABS.map((t) => t.to)).toEqual([
      "/",
      "/rankings",
      "/juez",
      "/liga",
      "/comunidad",
      "/mensajes",
      "/perfil",
    ]);
  });
});
