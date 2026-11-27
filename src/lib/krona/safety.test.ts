import { describe, expect, it } from "vitest";
import { blockedIds, canContact, canViewProfile, reportUrl } from "./safety";

describe("bloqueos por cuenta", () => {
  it("rechaza contactos bloqueados y permite los demás", () => {
    expect(canContact(new Set(["artista-b"]), "artista-b")).toBe(false);
    expect(canContact(new Set(["artista-b"]), "artista-c")).toBe(true);
    expect(canContact(new Set(), undefined)).toBe(false);
  });
  it("oculta solamente el perfil de la cuenta bloqueada", () => {
    expect(canViewProfile(new Set(["artista-b"]), "artista-b")).toBe(false);
    expect(canViewProfile(new Set(["artista-b"]), "artista-c")).toBe(true);
  });
  it("elimina duplicados y datos inválidos al hidratar", () => {
    expect(blockedIds(["b", "b", null, 4, "", "c"])).toEqual(["b", "c"]);
    expect(blockedIds(null)).toEqual([]);
  });
  it("conserva el contenido denunciado y codifica los detalles", () => {
    const url = new URL(reportUrl({ id: "tema1", owner: "autor1", label: "Mi tema" }, "Spam o estafa", "Revisar & confirmar"));
    expect(url.pathname).toBe("sebastianrodriguezbarrio@gmail.com");
    expect(url.searchParams.get("body")).toContain("ID: tema1");
    expect(url.searchParams.get("body")).toContain("Revisar & confirmar");
  });
});