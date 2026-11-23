import type { Genre } from "./rules";

// Tiny WebAudio groove generator so the demo player actually makes sound.
// Each genre gets its own 16-step pattern; tempo and root note come from the song.

interface Pattern {
  kick: number[];
  snare: number[];
  hat: number[];
  pad: boolean;
  glide: boolean;
}

const P = (s: string) => s.split("").map((c) => (c === "x" ? 1 : c === "o" ? 0.5 : 0));

const PATTERNS: Record<Genre, Pattern> = {
  Trap: {
    kick: P("x......x..x....."),
    snare: P("........x......."),
    hat: P("xoxoxoxoxxxoxoxx"),
    pad: false,
    glide: false,
  },
  Reggaetón: {
    kick: P("x...x...x...x..."),
    snare: P("...x..x....x..x."),
    hat: P("x.x.x.x.x.x.x.x."),
    pad: true,
    glide: false,
  },
  "R&B": {
    kick: P("x.........x....."),
    snare: P("....x.......x..."),
    hat: P("o.o.o.o.o.o.o.o."),
    pad: true,
    glide: false,
  },
  Rap: {
    kick: P("x......x..x....."),
    snare: P("....x.......x..."),
    hat: P("x.x.x.x.x.x.x.xo"),
    pad: false,
    glide: false,
  },
  Drill: {
    kick: P("x.........x....."),
    snare: P("......x.....x..."),
    hat: P("x..x..x.x..x..x."),
    pad: false,
    glide: true,
  },
};

export class BeatEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private pattern: Pattern = PATTERNS.Trap;
  private bpm = 140;
  private root = 55;

  private ensure() {
    if (this.ctx) return this.ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return this.ctx;
  }

  start(genre: Genre, bpm: number, seed: string) {
    const ctx = this.ensure();
    if (!ctx) return;
    void ctx.resume();
    this.stop();
    this.pattern = PATTERNS[genre];
    this.bpm = bpm;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    const notes = [41.2, 43.65, 46.25, 49, 51.91, 55];
    this.root = notes[h % notes.length] ?? 55;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const stepDur = 60 / this.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16);
      const t = this.nextTime;
      const p = this.pattern;
      if (p.kick[s]) {
        this.kick(t);
        const shift = bar % 4 === 3 ? 1.335 : bar % 2 === 1 ? 1.189 : 1;
        this.bass(t, this.root * shift, stepDur * (p.glide ? 6 : 3), p.glide);
      }
      if (p.snare[s]) this.snare(t);
      const hv = p.hat[s] ?? 0;
      if (hv) this.hat(t, hv);
      if (p.pad && s === 0) this.pad(t, stepDur * 16, bar);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private env(t: number, peak: number, decay: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.master!);
    return g;
  }

  private kick(t: number) {
    const o = this.ctx!.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(this.env(t, 0.9, 0.35));
    o.start(t);
    o.stop(t + 0.4);
  }

  private bass(t: number, f: number, dur: number, glide: boolean) {
    const o = this.ctx!.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f, t);
    if (glide) o.frequency.linearRampToValueAtTime(f * 0.75, t + dur);
    o.connect(this.env(t, 0.55, dur));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private snare(t: number) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx!.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    src.connect(f);
    f.connect(this.env(t, 0.5, 0.18));
    src.start(t);
    src.stop(t + 0.2);
  }

  private hat(t: number, v: number) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx!.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7500;
    src.connect(f);
    f.connect(this.env(t, 0.16 * v, 0.045));
    src.start(t);
    src.stop(t + 0.06);
  }

  private pad(t: number, dur: number, bar: number) {
    const base = this.root * 4 * (bar % 2 ? 1.122 : 1);
    [1, 1.26, 1.5].forEach((m) => {
      const o = this.ctx!.createOscillator();
      o.type = "triangle";
      o.frequency.value = base * m;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master!);
      o.start(t);
      o.stop(t + dur + 0.05);
    });
  }
}
