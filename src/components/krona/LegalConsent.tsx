import type { LegalChoices } from "@/lib/krona/legal";
export function LegalConsent({ value, onChange }: { value: LegalChoices; onChange: (value: LegalChoices) => void }) {
  return <fieldset className="space-y-3 text-xs leading-5">
    <legend className="mb-2 font-bold">Antes de crear tu cuenta</legend>
    <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={value.terms} onChange={e => onChange({ ...value, terms: e.target.checked })} /><span>Acepto los <a href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary underline">Términos y Condiciones</a></span></label>
    <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={value.privacy} onChange={e => onChange({ ...value, privacy: e.target.checked })} /><span>He leído la <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="text-primary underline">Política de Privacidad</a></span></label>
    <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={value.age} onChange={e => onChange({ ...value, age: e.target.checked })} /><span>Tengo al menos 13 años y cumplo la edad mínima de mi país; cuento con autorización de mi tutor cuando se requiere.</span></label>
  </fieldset>;
}