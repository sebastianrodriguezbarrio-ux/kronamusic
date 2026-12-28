import * as Pitchfinder from "pitchfinder";
import { prepareNativeFx, prepareNativeTrack } from "./nativeFx";
import { autotune, NOTE_NAMES, type Scale } from "./autotune";
import { tuneAudio } from "./analysis";
import { createMasterChain, DEFAULT_MASTER, type MasterSettings } from "./mastering";
import type { Clip } from "./clips";
import { createPocket } from "./pocket";

export type PresetId = "dry" | "trap" | "clean" | "space" | "warm";
export type FxModule = "tune" | "eq" | "gate" | "saturation" | "doubler" | "phone" | "deess" | "comp" | "limit" | "delayMix" | "reverb";
export interface TrackFx {
  /** Reverb: seconds before the room opens, room blend 0..1, low-cut in Hz and how much the voice pushes it down. */
  reverbPre?: number;
  reverbSize?: number;
  reverbCut?: number;
  reverbDuck?: number;
  /** Voice transposition in semitones (octave layers); part of K-Tune. */
  pitch?: number;
  gate?: number;
  saturation?: number;
  doubler?: number;
  phone?: number;
  bypass?: Partial<Record<FxModule, boolean>>;
  tune: number;
  low: number;
  mid: number;
  high: number;
  reverb: number;
  delayTime: number;
  delayFeedback: number;
  delayMix: number;
  deess: number;
  comp: number;
  limit: number;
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
      deess: 0,
      comp: 0,
      limit: 0,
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
      deess: 0.4,
      comp: 0.5,
      limit: 0.4,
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
      deess: 0.3,
      comp: 0.35,
      limit: 0.3,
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
      deess: 0.3,
      comp: 0.3,
      limit: 0.3,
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
      deess: 0.2,
      comp: 0.45,
      limit: 0.3,
    },
  },
};
/** Bypass retains knob values; the instrumental never uses monophonic tuning. */
export function effectiveFx(fx: TrackFx, beat = false): TrackFx {
  const out = { ...fx };
  for (const id of ["tune", "gate", "saturation", "doubler", "phone", "deess", "comp", "limit", "delayMix", "reverb"] as const)
    if (fx.bypass?.[id]) out[id] = 0;
  if (fx.bypass?.eq) { out.low = 0; out.mid = 0; out.high = 0; }
  if (beat || fx.bypass?.tune) out.pitch = 0;
  if (beat) out.tune = 0;
  return out;
}
/** Whether a voice must go through the tuner (correction, octave layer or both). */
export function needsTune(fx: TrackFx): boolean { return fx.tune > 0 || !!fx.pitch; }
/** Level for a fresh take: quiet phone or cable mics are raised towards -6 dB (at most +12 dB) so every
 * device feeds the gate and compressor alike; hot takes are left alone. */
export function takeGain(peak: number): number {
  return peak > 0.01 && peak < 0.5 ? Math.min(4, 0.5 / peak) : 1;
}
const readyContexts = new WeakMap<BaseAudioContext, Promise<void>>();
export function prepareTrackProcessors(ctx: BaseAudioContext): Promise<void> {
  let ready = readyContexts.get(ctx);
  if (!ready) { ready = ctx.audioWorklet.addModule("/studio-fx.js"); readyContexts.set(ctx, ready); }
  return ready;
}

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
  preset: string;
  fx: TrackFx;
  /** Pieces of the take after a cut, copy or clip mute; `buffer` and `offset` are always their sum. */
  clips?: Clip[] | undefined;
}
export function initialTracks(): StudioTrack[] {
  return ["Beat", "Voz Líder 1", "Voz Líder 2", "Apoyos", "Ad-libs"].map((name, i) => ({
    id: `track-${[0, 1, 4, 2, 3][i]}`,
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

/** Seeded noise room: the same reverb live and in the export, darker as it fades so it sits behind the voice. */
function makeImpulse(ctx: BaseAudioContext, seconds: number) {
  const b = ctx.createBuffer(2, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  let seed = 0x2f6e2b1 + Math.round(seconds * 1000);
  const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed / 2147483648; };
  for (let c = 0; c < 2; c++) {
    const samples = b.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      smooth += (noise() - smooth) * (0.75 - 0.5 * t);
      samples[i] = smooth * Math.exp(-6.9 * t);
    }
  }
  return b;
}
export async function renderSession(
  tracks: readonly StudioTrack[],
  key: number,
  scale: Scale,
  background = false,
  mastering: MasterSettings = DEFAULT_MASTER,
  pocket = false,
): Promise<AudioBuffer> {
  const selected = audibleTracks(tracks);
  if (!selected.length) throw new Error("Activa al menos una pista con audio.");
  const sampleRate = 44100;
  const tail = selected.some((t) => { const fx = effectiveFx(t.fx); return fx.reverb || fx.delayMix; }) ? 4 : 0;
  const ctx = new OfflineAudioContext(
    2,
    Math.ceil((mixDuration(selected) + tail) * sampleRate),
    sampleRate,
  );
  await prepareTrackProcessors(ctx);
  const master = createMasterChain(ctx, ctx.destination);
  master.apply(mastering);
  const reverb = createReverbBus(ctx, master.input);
  for (const original of selected) {
    const t = { ...original, fx: effectiveFx(original.fx, original.id === "track-0") };
    if (!t.buffer) continue;
    let buffer = t.buffer;
    // On Android the C++ engine prepares the whole track; otherwise tune here and let the chain do the rest.
    let prepared = await prepareNativeTrack(t.buffer, t.fx, key, scale, ctx);
    if (!prepared) {
      if (needsTune(t.fx)) {
        const mono = monoMix(t.buffer), options = { key, scale, strength: t.fx.tune, shift: t.fx.pitch ?? 0 };
        buffer = tunedCopy(ctx, t.buffer, background
          ? await tuneAudio(t.buffer, mono, t.buffer.sampleRate, options)
          : autotune(mono, t.buffer.sampleRate, options));
      }
      prepared = await prepareNativeFx(buffer, t.fx, ctx);
    }
    buffer = prepared.buffer;
    t.fx = prepared.fx;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const chain = createTrackChain(ctx, master.input, reverb);
    chain.apply({ ...t, open: prepared.open });
    source.connect(pocket && t.id === "track-0" ? createPocket(ctx, chain.input, selected, mixDuration(selected)) : chain.input);
    source.start(t.offset);
  }
  return safeCeiling(await ctx.startRendering());
}
/** One voice in, one voice out: tuning each stereo side separately sounded like two singers. */
export function monoMix(buffer: AudioBuffer): Float32Array {
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] = mono[i]! + data[i]! / buffer.numberOfChannels;
  }
  return mono;
}
export function tunedCopy(ctx: BaseAudioContext, like: AudioBuffer, samples: Float32Array): AudioBuffer {
  const out = ctx.createBuffer(like.numberOfChannels, like.length, like.sampleRate);
  for (let c = 0; c < like.numberOfChannels; c++) out.copyToChannel(new Float32Array(samples), c);
  return out;
}
/** Scale factor that keeps a finished mix under -1 dBFS without distorting it. */
export function ceilingGain(peak: number, ceiling = 0.89): number { return peak > ceiling ? ceiling / peak : 1; }
function safeCeiling(buffer: AudioBuffer): AudioBuffer {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) for (const n of buffer.getChannelData(c)) if (Math.abs(n) > peak) peak = Math.abs(n);
  const gain = ceilingGain(peak);
  if (gain < 1) for (let c = 0; c < buffer.numberOfChannels; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < data.length; i++) data[i] = data[i]! * gain; }
  return buffer;
}
export interface ReverbBus {
  short: AudioNode;
  long: AudioNode;
  key: AudioNode;
  retain?: (token: object, active: boolean) => void;
  disconnect(): void;
}
/** One shared reverb for every track (a convolver per track made phones stutter), built and connected
 * only while at least one track actually uses it. */
export function createReverbBus(ctx: BaseAudioContext, destination: AudioNode): ReverbBus {
  const short = ctx.createConvolver(), long = ctx.createConvolver(), key = ctx.createGain();
  const duck = new AudioWorkletNode(ctx, "krona-duck", { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2] });
  const users = new Set<object>();
  let built = false, connected = false, timer: ReturnType<typeof setTimeout> | null = null;
  const connect = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!built) {
      short.buffer = makeImpulse(ctx, 0.7);
      long.buffer = makeImpulse(ctx, 2.4);
      built = true;
    }
    if (!connected) {
      short.connect(duck, 0, 0);
      long.connect(duck, 0, 0);
      key.connect(duck, 0, 1);
      duck.connect(destination);
      connected = true;
    }
  };
  const unplug = () => {
    timer = null;
    if (users.size || !connected) return;
    short.disconnect();
    long.disconnect();
    key.disconnect();
    duck.disconnect();
    connected = false;
  };
  return {
    short,
    long,
    key,
    retain(token, active) {
      if (active) {
        users.add(token);
        connect();
      } else {
        users.delete(token);
        if (!users.size && connected && !timer) {
          if (ctx.currentTime > 0) timer = setTimeout(unplug, 400);
          else unplug();
        }
      }
    },
    disconnect() {
      if (timer) { clearTimeout(timer); timer = null; }
      users.clear();
      connected = false;
      for (const n of [short, long, key, duck]) n.disconnect();
    },
  };
}
const unit = (n: number) => Math.min(1, Math.max(0, n));
/** Reverb controls of a track turned into send levels: pre-delay, low-cut, room blend and ducking. */
export function reverbParams(fx: TrackFx, gain = 1) {
  const size = unit(fx.reverbSize ?? 0.5), level = fx.reverb * gain;
  return {
    pre: Math.min(0.15, Math.max(0, fx.reverbPre ?? 0.02)),
    cut: Math.min(600, Math.max(40, fx.reverbCut ?? 200)),
    short: level * Math.cos(size * Math.PI / 2),
    long: level * Math.sin(size * Math.PI / 2),
    duck: fx.reverb ? unit(fx.reverbDuck ?? 0) : 0,
  };
}
const SERIES = ["gate", "saturation", "phone", "deess", "eq", "comp"] as const;
const SENDS = ["doubler", "delay", "reverb"] as const;
export type ChainModule = (typeof SERIES)[number] | (typeof SENDS)[number];
/** Processors a track really needs. Everything else is left out of the signal path (true bypass),
 * so an untouched effect costs the phone nothing while mixing. */
export function activeModules(original: TrackFx): ChainModule[] {
  const fx = effectiveFx(original);
  const on: Record<ChainModule, boolean> = {
    gate: !!fx.gate, saturation: !!fx.saturation, phone: !!fx.phone, deess: !!fx.deess,
    eq: !!(fx.low || fx.mid || fx.high), comp: !!fx.comp, doubler: !!fx.doubler, delay: !!fx.delayMix, reverb: !!fx.reverb,
  };
  return [...SERIES, ...SENDS].filter((id) => on[id]);
}
/** Gate, saturation, radio, de-esser, EQ, compressor, limiter, doubler, delay and reverb send; shared by live playback and export. */
export function createTrackChain(ctx: BaseAudioContext, destination: AudioNode, bus: ReverbBus) {
  const input = ctx.createGain(), pre = ctx.createGain();
  const gate = new AudioWorkletNode(ctx, "krona-gate");
  const saturation = ctx.createWaveShaper();
  saturation.curve = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh((i / 2047 * 2 - 1) * 3) / Math.tanh(3));
  const satIn = ctx.createGain(), satDry = ctx.createGain(), satWet = ctx.createGain(), satOut = ctx.createGain();
  const phoneLow = ctx.createBiquadFilter(); phoneLow.type = "highpass"; phoneLow.frequency.value = 350;
  const phoneHigh = ctx.createBiquadFilter(); phoneHigh.type = "lowpass"; phoneHigh.frequency.value = 3200;
  const phoneIn = ctx.createGain(), phoneDry = ctx.createGain(), phoneWet = ctx.createGain(), phoneOut = ctx.createGain();
  const deess = ctx.createBiquadFilter();
  deess.type = "peaking"; deess.frequency.value = 6500; deess.Q.value = 2;
  const low = ctx.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 200;
  const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1000;
  const high = ctx.createBiquadFilter(); high.type = "highshelf"; high.frequency.value = 4000;
  const comp = ctx.createDynamicsCompressor(); comp.attack.value = 0.005; comp.release.value = 0.15;
  const makeup = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor(); limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.05;
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  satIn.connect(satDry).connect(satOut); satIn.connect(saturation).connect(satWet).connect(satOut);
  phoneIn.connect(phoneDry).connect(phoneOut); phoneIn.connect(phoneLow).connect(phoneHigh).connect(phoneWet).connect(phoneOut);
  low.connect(mid).connect(high); comp.connect(makeup);
  pre.connect(limiter).connect(gain).connect(pan).connect(destination);
  const doubleLeft = ctx.createDelay(0.1), doubleRight = ctx.createDelay(0.1);
  doubleLeft.delayTime.value = 0.017; doubleRight.delayTime.value = 0.029;
  const left = ctx.createStereoPanner(), right = ctx.createStereoPanner(); left.pan.value = -1; right.pan.value = 1;
  const doubleWet = ctx.createGain();
  doubleLeft.connect(left).connect(doubleWet); doubleRight.connect(right).connect(doubleWet); doubleWet.connect(gain);
  // Reverb send: low-cut keeps mud out of the room, pre-delay lets the word land before the space opens.
  const revCut = ctx.createBiquadFilter(); revCut.type = "highpass"; revCut.Q.value = 0.707;
  const revPre = ctx.createDelay(0.2), sendShort = ctx.createGain(), sendLong = ctx.createGain(), duckKey = ctx.createGain();
  revCut.connect(revPre); revPre.connect(sendShort).connect(bus.short); revPre.connect(sendLong).connect(bus.long); revPre.connect(duckKey).connect(bus.key);
  const delay = ctx.createDelay(2), feedback = ctx.createGain(), delayWet = ctx.createGain();
  delay.connect(feedback);
  delay.connect(delayWet).connect(gain);
  const stages: Record<(typeof SERIES)[number], { head: AudioNode; tail: AudioNode }> = {
    gate: { head: gate, tail: gate }, saturation: { head: satIn, tail: satOut }, phone: { head: phoneIn, tail: phoneOut },
    deess: { head: deess, tail: deess }, eq: { head: low, tail: high }, comp: { head: comp, tail: makeup },
  };
  const sends: Record<(typeof SENDS)[number], AudioNode[]> = { doubler: [doubleLeft, doubleRight], delay: [delay], reverb: [revCut] };
  // Every processor has a clean path beside it. Turning one on or off crossfades between the two while the
  // song keeps playing (no gap, no click); a processor that stays off is then unplugged so it costs nothing.
  const live = () => ctx.currentTime > 0;
  const fade = (param: AudioParam, value: number) => { if (live()) param.setTargetAtTime(value, ctx.currentTime, 0.006); else param.value = value; };
  const slots = new Map<ChainModule, { feed: AudioNode; heads: AudioNode[]; dry?: GainNode; wet?: GainNode; on: boolean; linked: boolean; timer?: ReturnType<typeof setTimeout> }>();
  const routingNodes: AudioNode[] = [];
  let last: AudioNode = input;
  for (const id of SERIES) {
    const dry = ctx.createGain(), wet = ctx.createGain(), sum = ctx.createGain();
    routingNodes.push(dry, wet, sum);
    wet.gain.value = 0;
    last.connect(dry).connect(sum); stages[id].tail.connect(wet).connect(sum);
    slots.set(id, { feed: last, heads: [stages[id].head], dry, wet, on: false, linked: false });
    last = sum;
  }
  last.connect(pre);
  for (const id of SENDS) slots.set(id, { feed: limiter, heads: sends[id], on: false, linked: false });
  const route = (mods: ChainModule[]) => {
    for (const [id, slot] of slots) {
      const want = mods.includes(id);
      if (want === slot.on) continue;
      slot.on = want;
      if (slot.timer) { clearTimeout(slot.timer); delete slot.timer; }
      const unplug = () => { delete slot.timer; if (slot.linked) { for (const head of slot.heads) slot.feed.disconnect(head); if (id === "delay") feedback.disconnect(delay); } slot.linked = false; };
      if (want) { if (!slot.linked) { for (const head of slot.heads) slot.feed.connect(head); if (id === "delay") feedback.connect(delay); } slot.linked = true; }
      else if (live()) slot.timer = setTimeout(unplug, 120);
      else unplug();
      if (slot.wet && slot.dry) { fade(slot.wet.gain, want ? 1 : 0); fade(slot.dry.gain, want ? 0 : 1); }
    }
  };
  let fresh = true;
  const set = (param: AudioParam, value: number) => {
    if (fresh || !live()) param.value = value;
    else param.setTargetAtTime(value, ctx.currentTime, 0.02);
  };
  return {
    input,
    /** Live gain reduction of the compressor in dB (0 or negative). */
    reduction: () => comp.reduction,
    disconnect() {
      for (const slot of slots.values()) { if (slot.timer) clearTimeout(slot.timer); }
      bus.retain?.(revCut, false);
      for (const node of routingNodes) node.disconnect();
      for (const n of [input, pre, gate, saturation, satIn, satDry, satWet, satOut, phoneLow, phoneHigh, phoneIn, phoneDry, phoneWet, phoneOut, doubleLeft, doubleRight, left, right, doubleWet, deess, low, mid, high, comp, makeup, limiter, gain, pan, revCut, revPre, sendShort, sendLong, duckKey, delay, feedback, delayWet]) n.disconnect();
    },
    /** `open`: the Android engine already limited this track and added its room, so the limiter here stays out of the way. */
    apply(original: Pick<StudioTrack, "fx" | "gain" | "pan"> & { open?: boolean }) {
      const t = { ...original, fx: effectiveFx(original.fx) };
      const p = trackChainParams(t), r = reverbParams(t.fx, t.gain);
      route(activeModules(original.fx));
      bus.retain?.(revCut, !!t.fx.reverb);
      const threshold = gate.parameters.get("threshold"); if (threshold) set(threshold, t.fx.gate ? 10 ** ((-65 + t.fx.gate * 40) / 20) : 0);
      set(satDry.gain, 1 - (t.fx.saturation ?? 0)); set(satWet.gain, t.fx.saturation ?? 0);
      set(phoneDry.gain, 1 - (t.fx.phone ?? 0)); set(phoneWet.gain, t.fx.phone ?? 0);
      set(doubleWet.gain, (t.fx.doubler ?? 0) * 0.35);
      set(deess.gain, p.deessGain); set(low.gain, t.fx.low); set(mid.gain, t.fx.mid); set(high.gain, t.fx.high);
      set(comp.threshold, p.compThreshold); set(comp.ratio, p.compRatio); set(makeup.gain, p.makeup);
      set(limiter.threshold, original.open ? 0 : p.limitThreshold);
      set(revCut.frequency, r.cut); set(revPre.delayTime, r.pre); set(sendShort.gain, r.short); set(sendLong.gain, r.long); set(duckKey.gain, r.duck);
      set(delay.delayTime, t.fx.delayTime); set(feedback.gain, Math.min(0.85, t.fx.delayFeedback)); set(delayWet.gain, t.fx.delayMix);
      set(gain.gain, t.gain); set(pan.pan, t.pan);
      fresh = false;
    },
  };
}
/** Maps 0..1 knob amounts to processor settings. */
export function trackChainParams(t: Pick<StudioTrack, "fx">) {
  const deess = t.fx.deess ?? 0, comp = t.fx.comp ?? 0, limit = t.fx.limit ?? 0;
  return {
    deessGain: -12 * deess,
    compThreshold: -30 * comp,
    compRatio: 1 + 7 * comp,
    makeup: 10 ** ((6 * comp) / 20),
    limitThreshold: limit ? -1.5 - 10.5 * limit : -1.5,
  };
}
/** Undo/redo stacks; capped so long sessions do not keep every buffer forever. */
export interface History<T> { past: T[]; future: T[] }
export function pushHistory<T>(h: History<T>, current: T, limit = 40): History<T> {
  return { past: [...h.past, current].slice(-limit), future: [] };
}
export function undoHistory<T>(h: History<T>, current: T): { h: History<T>; value: T } | null {
  const value = h.past.at(-1);
  if (value === undefined) return null;
  return { h: { past: h.past.slice(0, -1), future: [current, ...h.future] }, value };
}
export function redoHistory<T>(h: History<T>, current: T): { h: History<T>; value: T } | null {
  const value = h.future[0];
  if (value === undefined) return null;
  return { h: { past: [...h.past, current], future: h.future.slice(1) }, value };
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
