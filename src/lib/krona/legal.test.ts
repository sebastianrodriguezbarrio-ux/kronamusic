import { describe, expect, it } from "vitest";
import { emptyLegalChoices, legalChoiceError, legalReceipt, deletionEmail } from "./legal";
describe("Aceptación de registro", () => {
  it("dirige las solicitudes al nuevo correo oficial", () => {
    expect(new URL(deletionEmail("Artista")).pathname).toBe("kronamusic01@gmail.com");
  });
  it("no premarca ninguna aceptación", () => { expect(emptyLegalChoices()).toEqual({ terms: false, privacy: false, age: false }); });
  it("exige aceptar términos", () => { expect(legalChoiceError({ terms: false, privacy: true, age: true })).not.toBeNull(); });
  it("exige confirmar lectura de privacidad", () => { expect(legalChoiceError({ terms: true, privacy: false, age: true })).not.toBeNull(); });
  it("exige confirmar elegibilidad de edad", () => { expect(legalChoiceError({ terms: true, privacy: true, age: false })).not.toBeNull(); });
  it("guarda las dos fechas UTC, versiones y método", () => {
    expect(legalReceipt({ terms: true, privacy: true, age: true }, new Date("2026-11-29T13:33:00Z"))).toEqual({ termsAcceptedAt: "2026-11-29T13:33:00.000Z", privacyAcknowledgedAt: "2026-11-29T13:33:00.000Z", termsVersion: "2026-11-29", privacyVersion: "2026-11-29", ageEligibilityConfirmed: true, method: "registration_checkboxes" });
  });
  it("rechaza una prueba sin aceptación", () => { expect(() => legalReceipt(emptyLegalChoices(), new Date())).toThrow(); });
});