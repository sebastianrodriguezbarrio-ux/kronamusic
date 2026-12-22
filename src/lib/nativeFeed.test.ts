import { describe, expect, it, vi } from "vitest";
import { fullyVisibleSlot, loadNativeFeed } from "./nativeFeed";
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "web", isPluginAvailable: () => false }, registerPlugin: () => ({}) }));
describe("anuncios nativos del feed", () => {
  it("no solicita anuncios ni simula impresiones en web", async () => { expect(await loadNativeFeed("slot")).toBe(false); });
  it("solo muestra el anuncio completo dentro del área del feed", () => {
    const clip = { top: 100, bottom: 600, left: 0, right: 400 };
    expect(fullyVisibleSlot({ top: 120, bottom: 460, left: 10, right: 390 }, clip)).toBe(true);
    expect(fullyVisibleSlot({ top: 80, bottom: 420, left: 10, right: 390 }, clip)).toBe(false);
    expect(fullyVisibleSlot({ top: 400, bottom: 740, left: 10, right: 390 }, clip)).toBe(false);
  });
});