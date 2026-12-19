import { PRESETS, type TrackFx } from "./multitrack";

export type PresetGroup = "base" | "voz" | "fx";
export interface FactoryPreset { id: string; name: string; group: PresetGroup; hint: string; fx: TrackFx }
export const PRESET_GROUPS: { id: PresetGroup; label: string }[] = [
  { id: "base", label: "Básicos" }, { id: "voz", label: "Estilos de voz" }, { id: "fx", label: "FX especiales" },
];
const make = (id: string, name: string, group: PresetGroup, hint: string, fx: Partial<TrackFx>): FactoryPreset =>
  ({ id, name, group, hint, fx: { ...PRESETS.dry.fx, ...fx } });

/** House styles only: named after a sound, never after an artist. */
export const FACTORY_PRESETS: FactoryPreset[] = [
  make("dry", PRESETS.dry.name, "base", "Voz tal cual se grabó", {}),
  make("trap", PRESETS.trap.name, "base", "Afinación marcada y brillo", PRESETS.trap.fx),
  make("clean", PRESETS.clean.name, "base", "Voz principal limpia", PRESETS.clean.fx),
  make("space", PRESETS.space.name, "base", "Ad-libs con eco y sala", PRESETS.space.fx),
  make("warm", PRESETS.warm.name, "base", "Voz cálida y cercana", PRESETS.warm.fx),
  make("trap-pesado", "Trap Pesado", "voz", "Voz al frente, compresión dura", { tune: 1, low: -3, mid: 1.5, high: 3, gate: 0.3, deess: 0.4, comp: 0.7, limit: 0.5, saturation: 0.25, delayMix: 0.1, delayFeedback: 0.25, reverb: 0.1, reverbSize: 0.3, reverbPre: 0.03, reverbCut: 250, reverbDuck: 0.4 }),
  make("melodico-espacial", "Melódico Espacial", "voz", "Canto afinado que flota", { tune: 0.9, low: -3, high: 4, deess: 0.4, comp: 0.5, doubler: 0.3, delayMix: 0.22, delayTime: 0.375, delayFeedback: 0.4, reverb: 0.45, reverbSize: 0.8, reverbPre: 0.06, reverbCut: 300, reverbDuck: 0.6 }),
  make("drill-callejero", "Drill Callejero", "voz", "Seca, apretada y con filo", { tune: 0.8, low: -4, mid: 2, high: 2, gate: 0.55, saturation: 0.45, comp: 0.8, limit: 0.6, delayMix: 0.06, reverb: 0.06, reverbSize: 0.2 }),
  make("reggaeton-brillante", "Reggaetón Brillante", "voz", "Agudos claros para el perreo", { tune: 0.95, low: -3, mid: 1, high: 4.5, deess: 0.5, comp: 0.55, doubler: 0.2, delayMix: 0.12, reverb: 0.14, reverbSize: 0.4 }),
  make("rnb-terciopelo", "R&B Terciopelo", "voz", "Suave, cálida y envolvente", { tune: 0.6, low: 1, mid: -1, high: 2, deess: 0.35, comp: 0.45, saturation: 0.12, delayMix: 0.1, delayTime: 0.5, delayFeedback: 0.3, reverb: 0.3, reverbSize: 0.65, reverbPre: 0.05, reverbDuck: 0.4 }),
  make("balada-urbana", "Balada Urbana", "voz", "Afinación natural y sala grande", { tune: 0.45, high: 2.5, deess: 0.3, comp: 0.4, delayMix: 0.08, reverb: 0.38, reverbSize: 0.75, reverbPre: 0.07, reverbDuck: 0.3 }),
  make("rap-claro", "Rap Claro", "voz", "Barras que se entienden", { tune: 0.2, low: -3, mid: 2, high: 2, gate: 0.35, deess: 0.35, comp: 0.6, limit: 0.4, reverb: 0.05, reverbSize: 0.2 }),
  make("dembow-calle", "Dembow Calle", "voz", "Agresiva y con eco corto", { tune: 1, low: -4, mid: 2.5, high: 3.5, saturation: 0.35, comp: 0.7, limit: 0.55, delayMix: 0.15, delayTime: 0.19, delayFeedback: 0.2, reverb: 0.06, reverbSize: 0.2 }),
  make("plugg-nube", "Plugg Nube", "voz", "Aguda, ancha y soñadora", { tune: 1, low: -5, high: 5, comp: 0.45, doubler: 0.45, delayMix: 0.25, delayTime: 0.375, delayFeedback: 0.45, reverb: 0.5, reverbSize: 0.9, reverbPre: 0.04, reverbCut: 350, reverbDuck: 0.5 }),
  make("afro-suave", "Afro Suave", "voz", "Melódica con eco al ritmo", { tune: 0.7, low: -1, high: 3, deess: 0.3, comp: 0.45, doubler: 0.25, delayMix: 0.14, delayTime: 0.375, delayFeedback: 0.3, reverb: 0.22, reverbSize: 0.5, reverbDuck: 0.3 }),
  make("voz-diablo", "Voz Diablo", "fx", "Octava abajo, oscura y pesada", { tune: 1, pitch: -12, low: 3, saturation: 0.5, comp: 0.6, reverb: 0.15, reverbSize: 0.6 }),
  make("voz-ardilla", "Voz Ardilla", "fx", "Octava arriba para ad-libs", { tune: 1, pitch: 12, high: 2, comp: 0.4, delayMix: 0.1 }),
  make("radio-intro", "Radio Intro", "fx", "Voz de teléfono para intros", { phone: 1, saturation: 0.2, comp: 0.5 }),
  make("glow-espacial", "Glow Espacial", "fx", "Reverb enorme que respira", { tune: 0.9, doubler: 0.3, delayMix: 0.2, delayTime: 0.375, delayFeedback: 0.4, reverb: 0.7, reverbSize: 1, reverbPre: 0.08, reverbCut: 300, reverbDuck: 0.8 }),
  make("eco-lanzado", "Eco Lanzado", "fx", "Repeticiones largas en remates", { tune: 0.8, delayMix: 0.55, delayTime: 0.375, delayFeedback: 0.6, reverb: 0.2, reverbSize: 0.6 }),
  make("coro-gigante", "Coro Gigante", "fx", "Voz doblada y muy ancha", { tune: 0.8, high: 3, comp: 0.5, doubler: 0.9, reverb: 0.35, reverbSize: 0.7, reverbDuck: 0.3 }),
];
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** Search by name or description, ignoring accents and capitals. */
export function searchPresets(query: string, list: readonly FactoryPreset[] = FACTORY_PRESETS): FactoryPreset[] {
  const q = plain(query);
  return q ? list.filter((p) => plain(`${p.name} ${p.hint}`).includes(q)) : [...list];
}
