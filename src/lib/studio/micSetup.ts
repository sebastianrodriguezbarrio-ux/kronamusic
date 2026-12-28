/** Which microphone of the phone the studio records with. Chosen once per device and changed from the profile. */
export type MicMode = "standard" | "video" | "raw";
export interface MicSetup { mode: MicMode; boost: number }
interface Channels { numberOfChannels: number; getChannelData(c: number): Float32Array }

export const MIC_MODES: { id: MicMode; label: string; hint: string }[] = [
  { id: "standard", label: "Estándar", hint: "El micrófono normal del teléfono. Voz llena y con buen volumen." },
  { id: "video", label: "Video", hint: "El que usa la cámara al grabar video. Suele captar más cuerpo y aire." },
  { id: "raw", label: "Sin filtro", hint: "Señal cruda, sin ayudas del teléfono. Muy limpia, pero puede entrar baja." },
];
/** The number the Android engine understands for each choice. */
export const MIC_CODE: Record<MicMode, number> = { standard: 0, video: 1, raw: 2 };
export const DEFAULT_MIC: MicSetup = { mode: "standard", boost: 0 };
export const BOOST_MIN = -6, BOOST_MAX = 12;
const KEY = "krona-studio-mic-v1";

export function clampBoost(db: number): number {
  return Number.isFinite(db) ? Math.min(BOOST_MAX, Math.max(BOOST_MIN, Math.round(db))) : 0;
}
/** A saved choice, or null when this device has not chosen yet or the text is not a valid choice. */
export function parseMicSetup(text: string | null): MicSetup | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as { mode?: unknown; boost?: unknown } | null;
    const mode = MIC_MODES.find((m) => m.id === value?.mode)?.id;
    return mode ? { mode, boost: clampBoost(Number(value?.boost)) } : null;
  } catch { return null; }
}
/** Browser storage: call only after mounting. */
export function readMicSetup(): MicSetup | null {
  try { return parseMicSetup(localStorage.getItem(KEY)); } catch { return null; }
}
export function saveMicSetup(setup: MicSetup) {
  try { localStorage.setItem(KEY, JSON.stringify({ mode: setup.mode, boost: clampBoost(setup.boost) })); } catch { /* The choice then lasts for this visit only. */ }
}

/**
 * Volume for a fresh take, the same for lows and highs so the voice keeps its colour.
 * A quiet take rises towards -6 dB (at most +18 dB), a loud one is left alone and silence is not raised;
 * `boostDb` is the artist's own input gain on top, and the result never reaches clipping.
 */
export function takeGain(peak: number, boostDb = 0): number {
  if (!(peak > 0.005)) return 1;
  const auto = peak < 0.5 ? Math.min(8, 0.5 / peak) : 1;
  return Math.min(auto * 10 ** (clampBoost(boostDb) / 20), Math.max(1, 0.95 / peak));
}
export function peakOf(buffer: Channels): number {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i] ?? 0); if (v > peak) peak = v; }
  }
  return peak;
}
/** Applies takeGain to a fresh take in place, before tuning and the effects hear it. */
export function levelTake<T extends Channels>(buffer: T, boostDb = 0): T {
  const gain = takeGain(peakOf(buffer), boostDb);
  if (gain !== 1) for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (data[i] ?? 0) * gain;
  }
  return buffer;
}
