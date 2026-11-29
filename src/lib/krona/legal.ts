export const LEGAL_VERSION = "2026-11-29";
export const LEGAL_DATE = "29 de noviembre de 2026";
export const PRIVACY_EMAIL = "sebastianrodriguezbarrio@gmail.com";

export interface LegalChoices { terms: boolean; privacy: boolean; age: boolean }
export const emptyLegalChoices = (): LegalChoices => ({ terms: false, privacy: false, age: false });
export function legalChoiceError(choices?: LegalChoices): string | null {
  if (!choices?.terms) return "Debes aceptar los Términos y Condiciones";
  if (!choices.privacy) return "Debes confirmar que has leído la Política de Privacidad";
  if (!choices.age) return "Confirma que cumples la edad mínima y los requisitos de tu país";
  return null;
}
export function legalReceipt(choices: LegalChoices, at: Date) {
  const error = legalChoiceError(choices);
  if (error) throw new Error(error);
  return {
    termsAcceptedAt: at.toISOString(), privacyAcknowledgedAt: at.toISOString(),
    termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION,
    ageEligibilityConfirmed: true, method: "registration_checkboxes",
  };
}
export function deletionEmail(name: string) {
  return `mailto:${PRIVACY_EMAIL}?subject=${encodeURIComponent("Solicitud de eliminación de cuenta KRONA")}&body=${encodeURIComponent(`Solicito eliminar mi cuenta de KRONA y los datos asociados.\nUsuario: ${name}\nEnviaré este correo desde la dirección de mi cuenta para verificar su titularidad.\nNo incluyo contraseñas.`)}`;
}