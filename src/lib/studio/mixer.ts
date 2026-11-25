export interface Fx {
  vol1: number;
  vol2: number;
  low: number; // dB
  mid: number;
  high: number;
  reverb: number; // 0..1 mix
  delayTime: number; // seconds
  delayFeedback: number; // 0..0.9
  delayMix: number; // 0..1
}

export const DEFAULT_FX: Fx = { vol1: 1, vol2: 0.8, low: 0, mid: 0, high: 0, reverb: 0.2, delayTime: 0.25, delayFeedback: 0.3, delayMix: 0 };

function impulse(ctx: BaseAudioContext, seconds = 2.2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

/** Mixes voice 1 (+ optional channel 2) through EQ, delay and reverb into mono samples. */
export async function renderMix(v1: Float32Array, sampleRate: number, ch2: AudioBuffer | null, fx: Fx): Promise<Float32Array> {
  const tail = fx.reverb > 0 || fx.delayMix > 0 ? 2.5 : 0;
  const dur = Math.max(v1.length / sampleRate, ch2?.duration ?? 0) + tail;
  const ctx = new OfflineAudioContext(1, Math.ceil(dur * sampleRate), sampleRate);
  const low = new BiquadFilterNode(ctx, { type: "lowshelf", frequency: 200, gain: fx.low });
  const mid = new BiquadFilterNode(ctx, { type: "peaking", frequency: 1000, Q: 1, gain: fx.mid });
  const high = new BiquadFilterNode(ctx, { type: "highshelf", frequency: 4000, gain: fx.high });
  low.connect(mid).connect(high);
  const out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);
  high.connect(out);
  const delay = new DelayNode(ctx, { delayTime: fx.delayTime, maxDelayTime: 2 });
  const fb = new GainNode(ctx, { gain: fx.delayFeedback });
  const dMix = new GainNode(ctx, { gain: fx.delayMix });
  high.connect(delay).connect(fb).connect(delay);
  delay.connect(dMix).connect(out);
  const conv = new ConvolverNode(ctx, { buffer: impulse(ctx) });
  const rMix = new GainNode(ctx, { gain: fx.reverb });
  high.connect(conv).connect(rMix).connect(out);

  const b1 = ctx.createBuffer(1, v1.length, sampleRate);
  b1.copyToChannel(new Float32Array(v1), 0);
  const s1 = new AudioBufferSourceNode(ctx, { buffer: b1 });
  s1.connect(new GainNode(ctx, { gain: fx.vol1 })).connect(low);
  s1.start();
  if (ch2) {
    const s2 = new AudioBufferSourceNode(ctx, { buffer: ch2 });
    s2.connect(new GainNode(ctx, { gain: fx.vol2 })).connect(low);
    s2.start();
  }
  const r = await ctx.startRendering();
  const d = r.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]!));
  if (peak > 1) for (let i = 0; i < d.length; i++) d[i] = d[i]! / peak;
  return d;
}
