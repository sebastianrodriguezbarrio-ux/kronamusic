export type MasterStyle = "original" | "natural" | "trap" | "bright" | "warm";
export interface MasterSettings { style: MasterStyle; low: number; mid: number; high: number }
export const DEFAULT_MASTER: MasterSettings = { style: "original", low: 0, mid: 0, high: 0 };
export const MASTER_STYLES: { id: MasterStyle; name: string; low: number; mid: number; high: number; threshold: number; ratio: number; makeup: number }[] = [
  { id: "original", name: "Original", low: 0, mid: 0, high: 0, threshold: 0, ratio: 1, makeup: 0 },
  { id: "natural", name: "Natural y dinámico", low: 0, mid: -0.5, high: 0.5, threshold: -12, ratio: 1.5, makeup: 1 },
  { id: "trap", name: "Trap / 808", low: 2, mid: -1, high: 1, threshold: -18, ratio: 3, makeup: 3 },
  { id: "bright", name: "Brillante", low: -1, mid: 1, high: 2, threshold: -16, ratio: 2.5, makeup: 2 },
  { id: "warm", name: "Cálido", low: 1.5, mid: 0.5, high: -1.5, threshold: -14, ratio: 2, makeup: 1.5 },
];
export function masterParams(settings: MasterSettings) {
  const p = MASTER_STYLES.find((s) => s.id === settings.style) ?? MASTER_STYLES[0]!;
  return { low: p.low + settings.low, mid: p.mid + settings.mid, high: p.high + settings.high,
    threshold: p.threshold, ratio: p.ratio, gain: 10 ** (p.makeup / 20), limited: settings.style !== "original" };
}
/** Identical final bus for live monitoring and offline rendering. */
export function createMasterChain(ctx: BaseAudioContext, destination: AudioNode) {
  const input = ctx.createGain(), low = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  low.type = "lowshelf"; low.frequency.value = 200;
  mid.type = "peaking"; mid.frequency.value = 1000;
  high.type = "highshelf"; high.frequency.value = 4000;
  const comp = ctx.createDynamicsCompressor(), gain = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  comp.attack.value = 0.02; comp.release.value = 0.15;
  limiter.knee.value = 0; limiter.attack.value = 0.003; limiter.release.value = 0.1;
  input.connect(low).connect(mid).connect(high).connect(comp).connect(gain).connect(limiter).connect(destination);
  const set = (param: AudioParam, value: number) => ctx.currentTime === 0 ? param.value = value : param.setTargetAtTime(value, ctx.currentTime, 0.02);
  return { input, apply(settings: MasterSettings) {
    const p = masterParams(settings);
    set(low.gain, p.low); set(mid.gain, p.mid); set(high.gain, p.high);
    set(comp.threshold, p.threshold); set(comp.ratio, p.ratio); set(gain.gain, p.gain);
    // "Original" keeps its sound but still gets a safety ceiling so peaks never clip.
    set(limiter.threshold, p.limited ? -1.5 : -1); set(limiter.ratio, 20);
  }, disconnect() { for (const n of [input, low, mid, high, comp, gain, limiter]) n.disconnect(); } };
}
