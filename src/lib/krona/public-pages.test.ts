import { describe, expect, it } from "vitest";
import { isPublicLegalPage } from "./public-pages";

describe("public legal access", () => {
  it("allows the privacy notice without signing in", () => {
    expect(isPublicLegalPage("/privacidad")).toBe(true);
    expect(isPublicLegalPage("/privacidad/")).toBe(true);
    expect(isPublicLegalPage("/terminos")).toBe(true);
  });
  it("does not make account or messaging pages public", () => {
    expect(isPublicLegalPage("/perfil")).toBe(false);
    expect(isPublicLegalPage("/mensajes")).toBe(false);
    expect(isPublicLegalPage("/privacidad/otro")).toBe(false);
  });
  it("allows APK downloads without signing in", () => {
    expect(isPublicLegalPage("/descargar")).toBe(true);
    expect(isPublicLegalPage("/descargar/otro")).toBe(false);
  });
  it("allows account deletion requests without signing in", () => {
    expect(isPublicLegalPage("/eliminar-cuenta")).toBe(true);
    expect(isPublicLegalPage("/eliminar-cuenta/otro")).toBe(false);
  });
});