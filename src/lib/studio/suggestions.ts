import type { StudioTrack } from "./multitrack";

export interface MixSuggestion { id: string; text: string; trackId: string; gain?: number; fx?: Partial<StudioTrack["fx"]> }
/** Local, conservative checks, not an AI judgement or a promise of professional quality. */
export function suggestMix(tracks: readonly StudioTrack[]): MixSuggestion[] {
  const suggestions: MixSuggestion[] = [];
  for (const t of tracks) {
    if (!t.buffer || t.mute) continue;
    const data = t.buffer.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < data.length; i += 16) peak = Math.max(peak, Math.abs(data[i] ?? 0));
    if (peak * t.gain > 0.85) suggestions.push({ id: `${t.id}-nivel`, trackId: t.id, text: `${t.name}: bajar el nivel para dejar margen antes de los efectos.`, gain: 0.7 / peak });
    if (t.id !== "track-0" && !t.fx.bypass?.reverb && t.fx.reverb > 0.35 && !t.fx.bypass?.delayMix && t.fx.delayMix > 0.2)
      suggestions.push({ id: `${t.id}-espacio`, trackId: t.id, text: `${t.name}: reducir la acumulación de eco y sala, y dejar respirar la voz.`, fx: { reverb: 0.25, reverbCut: 300, reverbDuck: 0.6 } });
  }
  return suggestions;
}