import type { StudioTrack } from "./multitrack";

/** A piece of a take on a track's timeline. Edits never touch the samples: pieces are views of the take. */
export interface Clip { id: string; start: number; gain: number; mute: boolean; sampleRate: number; channels: Float32Array[] }
export const clipLength = (clip: Clip) => clip.channels[0]?.length ?? 0;
export const clipEnd = (clip: Clip) => clip.start + clipLength(clip) / clip.sampleRate;
/** Shortest piece a cut may leave, in seconds. */
export const MIN_CLIP = 0.05;

/** A track that was never edited is one clip covering its whole take. */
export function trackClips(track: Pick<StudioTrack, "buffer" | "offset" | "clips">): Clip[] {
  if (track.clips) return track.clips;
  const b = track.buffer;
  if (!b) return [];
  return [{ id: "c0", start: track.offset, gain: 1, mute: false, sampleRate: b.sampleRate, channels: Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)) }];
}
/** Cuts a clip at a timeline position; null when the cut would leave a piece too short to hear. */
export function splitClip(clip: Clip, at: number, ids: readonly [string, string]): [Clip, Clip] | null {
  const n = Math.round((at - clip.start) * clip.sampleRate), min = Math.round(MIN_CLIP * clip.sampleRate);
  if (n < min || n > clipLength(clip) - min) return null;
  return [
    { ...clip, id: ids[0], channels: clip.channels.map((c) => c.subarray(0, n)) },
    { ...clip, id: ids[1], start: clip.start + n / clip.sampleRate, channels: clip.channels.map((c) => c.subarray(n)) },
  ];
}
/** Clip level in dB, kept between -12 and +12. */
export const clipDb = (clip: Clip) => Math.round(20 * Math.log10(clip.gain) * 2) / 2;
export const withClipDb = (clip: Clip, db: number): Clip => ({ ...clip, gain: 10 ** (Math.min(12, Math.max(-12, db)) / 20) });

export interface ComposedTake { offset: number; sampleRate: number; channels: Float32Array[] }
/** Audible clips summed into the single take the audio engine plays. Loose edges get a 4 ms fade so a
 * cut never clicks; pieces that still touch are joined sample by sample, so an unmoved cut is inaudible. */
export function composeClips(clips: readonly Clip[]): ComposedTake | null {
  const rate = clips.find((c) => !c.mute && clipLength(c) > 0)?.sampleRate;
  if (!rate) return null;
  const live = clips.filter((c) => !c.mute && clipLength(c) > 0 && c.sampleRate === rate);
  const pos = (c: Clip) => Math.round(c.start * rate);
  const from = Math.min(...live.map(pos)), to = Math.max(...live.map((c) => pos(c) + clipLength(c)));
  const channels = Array.from({ length: Math.max(...live.map((c) => c.channels.length)) }, () => new Float32Array(to - from));
  const fade = Math.round(rate * 0.004);
  for (const c of live) {
    const at = pos(c) - from, len = clipLength(c);
    const joinedIn = live.some((o) => o !== c && Math.abs(pos(o) + clipLength(o) - pos(c)) <= 1);
    const joinedOut = live.some((o) => o !== c && Math.abs(pos(o) - (pos(c) + len)) <= 1);
    channels.forEach((out, ch) => {
      const src = c.channels[ch] ?? c.channels[0];
      if (!src) return;
      for (let i = 0; i < len; i++) {
        let g = c.gain;
        if (!joinedIn && i < fade) g *= i / fade;
        if (!joinedOut && len - 1 - i < fade) g *= (len - 1 - i) / fade;
        out[at + i] = out[at + i]! + src[i]! * g;
      }
    });
  }
  return { offset: from / rate, sampleRate: rate, channels };
}
/** Moves a clip to a new start, on its own track (`to` null) or onto another one. Null when there is nothing to move. */
export function moveClip(from: readonly Clip[], to: readonly Clip[] | null, clipId: string, start: number, freshId: string): { from: Clip[]; to: Clip[] | null } | null {
  const clip = from.find((c) => c.id === clipId);
  if (!clip) return null;
  const moved = { ...clip, start: Math.max(0, start) };
  if (!to) return { from: from.map((c) => (c.id === clipId ? moved : c)), to: null };
  return { from: from.filter((c) => c.id !== clipId), to: [...to, to.some((c) => c.id === clipId) ? { ...moved, id: freshId } : moved] };
}

/** A new take recorded over a channel that already has audio: only the stretch it covers is replaced, the rest
 * stays. Old pieces stop two samples short of the take so both sides get their own fade instead of a hard join. */
export function punchIn(clips: readonly Clip[], take: Clip, freshId: () => string): Clip[] {
  const out: Clip[] = [];
  for (const c of clips) {
    const gap = 2 / c.sampleRate, from = take.start - gap, to = clipEnd(take) + gap;
    if (clipEnd(c) <= from || c.start >= to) { out.push(c); continue; }
    const head = Math.round((from - c.start) * c.sampleRate), tail = Math.round((to - c.start) * c.sampleRate);
    const min = Math.round(MIN_CLIP * c.sampleRate), keepHead = head >= min, keepTail = clipLength(c) - tail >= min;
    if (keepHead) out.push({ ...c, channels: c.channels.map((ch) => ch.subarray(0, head)) });
    if (keepTail) out.push({ ...c, id: keepHead ? freshId() : c.id, start: c.start + tail / c.sampleRate, channels: c.channels.map((ch) => ch.subarray(tail)) });
  }
  return [...out, take];
}
