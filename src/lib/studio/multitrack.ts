import * as Pitchfinder from "pitchfinder";
import { autotune, NOTE_NAMES, type Scale } from "./autotune";
import { analyzeAudio } from "./analysis";

export type PresetId = "dry" | "trap" | "clean" | "space" | "warm";
export interface TrackFx {
  tune: number;
  low: number;
  mid: number;
  high: number;
  reverb: number;
  delayTime: number;
  delayFeedback: number;
  delayMix: number;
}
export const PRESETS: Record<PresetId, { name: string; fx: TrackFx }> = {
  dry: {
    name: "Sin efectos",
    fx: {
      tune: 0,
      low: 0,
      mid: 0,
      high: 0,
      reverb: 0,
      delayTime: 0.25,
      delayFeedback: 0.25,
      delayMix: 0,
    },
  },
  trap: {
    name: "Trap Auto-Pitch",
    fx: {
      tune: 1,
      low: -3,
      mid: 1,
      high: 3,
      reverb: 0.16,
      delayTime: 0.25,
      delayFeedback: 0.3,
      delayMix: 0.12,
    },
  },
  clean: {
    name: "Clean Lead",
    fx: {
      tune: 0.25,
      low: -2,
      mid: 1,
      high: 2,
      reverb: 0.08,
      delayTime: 0.25,
      delayFeedback: 0.2,
      delayMix: 0,
    },
  },
  space: {
    name: "Space Ad-libs",
    fx: {
      tune: 0.75,
      low: -5,
      mid: 0,
      high: 3,
      reverb: 0.55,
      delayTime: 0.375,
      delayFeedback: 0.45,
      delayMix: 0.35,
    },
  },
  warm: {
    name: "Warm Vocal",
    fx: {
      tune: 0.15,
      low: 2,
      mid: -1,
      high: -2,
      reverb: 0.12,
      delayTime: 0.25,
      delayFeedback: 0.2,
      delayMix: 0.04,
    },
  },
};
export interface StudioTrack {
  id: string;
  name: string;
  buffer: AudioBuffer | null;
  fileName: string;
  offset: number;
  gain: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  preset: PresetId;
  fx: TrackFx;
}
export function initialTracks(): StudioTrack[] {
  return ["Beat", "Voz Líder", "Apoyos", "Ad-libs"].map((name, i) => ({
    id: `track-${i}`,
    name,
    buffer: null,
    fileName: "",
    offset: 0,
    gain: i === 0 ? 0.8 : 1,
    pan: 0,
    mute: false,
    solo: false,
    preset: "dry",
    fx: { ...PRESETS.dry.fx },
  }));
}
export function audibleTracks(tracks: readonly StudioTrack[]) {
  const solo = tracks.some((t) => t.solo && t.buffer && !t.mute);
  return tracks.filter((t) => t.buffer && !t.mute && (!solo || t.solo));
}
export function mixDuration(tracks: readonly StudioTrack[]) {
  return Math.max(0, ...tracks.map((t) => (t.buffer ? t.offset + t.buffer.duration : 0)));
}
export function waveformPeaks(samples: Float32Array, count = 160) {
  return Array.from({ length: count }, (_, i) => {
    let peak = 0;
    const start = Math.floor((i * samples.length) / count),
      end = Math.floor(((i + 1) * samples.length) / count);
    for (let n = start; n < end; n++) peak = Math.max(peak, Math.abs(samples[n] ?? 0));
    return peak;
  });
}
export interface DetectedNote {
  note: string;
  confidence: number;
}
/** Dominant pitch class, not a guaranteed musical key for polyphonic mixes. */
export function analyzeNote(samples: Float32Array, sampleRate: number): DetectedNote | null {
  const detect = Pitchfinder.YIN({ sampleRate, threshold: 0.12 });
  const histogram = new Array<number>(12).fill(0);
  const size = 4096,
    hop = Math.max(size, Math.floor(samples.length / 320));
  let votes = 0;
  for (let start = 0; start + size <= samples.length; start += hop) {
    const frame = samples.subarray(start, start + size);
    let energy = 0;
    for (const n of frame) energy += n * n;
    if (energy / size < 0.0001) continue;
    const frequency = detect(frame);
    if (!frequency || frequency < 65 || frequency > 1800) continue;
    const pitchClass = ((Math.round(69 + 12 * Math.log2(frequency / 440)) % 12) + 12) % 12;
    histogram[pitchClass] = (histogram[pitchClass] ?? 0) + 1;
    votes++;
  }
  if (!votes) return null;
  const best = Math.max(...histogram),
    index = histogram.indexOf(best);
  if (best / votes < 0.18) return null;
  return { note: NOTE_NAMES[index] ?? "C", confidence: best / votes };
}

function makeImpulse(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(2, Math.round(ctx.sampleRate * 2), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const samples = b.getChannelData(c);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
  }
  return b;
}
export async function renderSession(
  tracks: readonly StudioTrack[],
  key: number,
  scale: Scale,
  background = false,
): Promise<AudioBuffer> {
  const selected = audibleTracks(tracks);
  if (!selected.length) throw new Error("Activa al menos una pista con audio.");
  const sampleRate = 44100;
  const tail = selected.some((t) => t.fx.reverb || t.fx.delayMix) ? 3 : 0;
  const ctx = new OfflineAudioContext(
    2,
    Math.ceil((mixDuration(selected) + tail) * sampleRate),
    sampleRate,
  );
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -3;
  master.ratio.value = 12;
  master.connect(ctx.destination);
  for (const t of selected) {
    if (!t.buffer) continue;
    let buffer = t.buffer;
    if (t.fx.tune > 0) {
      buffer = ctx.createBuffer(t.buffer.numberOfChannels, t.buffer.length, t.buffer.sampleRate);
      for (let c = 0; c < t.buffer.numberOfChannels; c++)
        buffer.copyToChannel(
          new Float32Array(
            background ? await analyzeAudio<Float32Array>("tune", t.buffer.getChannelData(c), t.buffer.sampleRate, {
              key, scale, strength: t.fx.tune,
            }) : autotune(t.buffer.getChannelData(c), t.buffer.sampleRate, {
              key,
              scale,
              strength: t.fx.tune,
            }),
          ),
          c,
        );
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const low = ctx.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 200;
    low.gain.value = t.fx.low;
    const mid = ctx.createBiquadFilter();
    mid.type = "peaking";
    mid.frequency.value = 1000;
    mid.gain.value = t.fx.mid;
    const high = ctx.createBiquadFilter();
    high.type = "highshelf";
    high.frequency.value = 4000;
    high.gain.value = t.fx.high;
    const gain = ctx.createGain();
    gain.gain.value = t.gain;
    const pan = ctx.createStereoPanner();
    pan.pan.value = t.pan;
    source.connect(low).connect(mid).connect(high);
    high.connect(gain).connect(pan).connect(master);
    if (t.fx.reverb) {
      const reverb = ctx.createConvolver();
      reverb.buffer = makeImpulse(ctx);
      const wet = ctx.createGain();
      wet.gain.value = t.fx.reverb;
      high.connect(reverb).connect(wet).connect(gain);
    }
    if (t.fx.delayMix) {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = t.fx.delayTime;
      const feedback = ctx.createGain();
      feedback.gain.value = Math.min(0.85, t.fx.delayFeedback);
      const wet = ctx.createGain();
      wet.gain.value = t.fx.delayMix;
      high.connect(delay).connect(feedback).connect(delay);
      delay.connect(wet).connect(gain);
    }
    source.start(t.offset);
  }
  return ctx.startRendering();
}
export function encodeStereoWav(buffer: AudioBuffer) {
  const channels = buffer.numberOfChannels,
    length = buffer.length;
  const bytes = length * channels * 2,
    data = new ArrayBuffer(44 + bytes),
    view = new DataView(data);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, bytes, true);
  const samples = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < length; i++)
    for (let c = 0; c < channels; c++) {
      const value = Math.max(-1, Math.min(1, samples[c]?.[i] ?? 0));
      view.setInt16(44 + (i * channels + c) * 2, value < 0 ? value * 32768 : value * 32767, true);
    }
  return new Blob([data], { type: "audio/wav" });
}
