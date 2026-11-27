import { describe, expect, it } from "vitest";
import { blockedIds, canContact, canViewProfile, filterBlocked, interactionBlocks, reportUrl } from "./safety";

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
  it("corta chats y perfiles en ambos sentidos", () => {
    const profiles = [{ id: "a", blockedUsers: ["b"] }, { id: "b", blockedUsers: [] }];
    const a = interactionBlocks(new Set(["b"]), "a", profiles);
    const b = interactionBlocks(new Set(), "b", profiles);
    expect(canContact(a, "b")).toBe(false);
    expect(canContact(b, "a")).toBe(false);
    expect(canViewProfile(a, "b")).toBe(false);
    expect(canViewProfile(b, "a")).toBe(false);
    expect(canContact(b, "c")).toBe(true);
  });
  it("oculta comentarios del contacto bloqueado en ambos sentidos", () => {
    const blocked = interactionBlocks(new Set(), "b", [{ id: "a", blockedUsers: ["b"] }]);
    expect(filterBlocked(blocked, [{ from: "a" }, { from: "c" }], (c) => c.from)).toEqual([{ from: "c" }]);
  });
  it("desbloquear restablece contacto salvo que la otra cuenta mantenga su bloqueo", () => {
    expect(canContact(interactionBlocks(new Set(), "a", [{ id: "b", blockedUsers: [] }]), "b")).toBe(true);
    expect(canContact(interactionBlocks(new Set(), "a", [{ id: "b", blockedUsers: ["a"] }]), "b")).toBe(false);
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