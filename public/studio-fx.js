/* KRONA studio processors on the audio thread: shared by live playback and export. */
class KronaGate extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'threshold', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() { super(); this.envelope = 0; this.gain = 1; }
  process(inputs, outputs, parameters) {
    const input = inputs[0], output = outputs[0], threshold = parameters.threshold[0];
    if (!output || !input || !input.length) return true;
    /* Constants computed once per block, not once per sample: the audio thread stays light. */
    const decay = Math.exp(-1 / (sampleRate * 0.06)), open = 1 - Math.exp(-1 / (sampleRate * 0.003)), close = 1 - decay;
    for (let i = 0; i < output[0].length; i++) {
      let peak = 0;
      for (const channel of input || []) peak = Math.max(peak, Math.abs(channel[i] || 0));
      this.envelope = Math.max(peak, this.envelope * decay);
      const target = threshold === 0 || this.envelope >= threshold ? 1 : 0;
      this.gain += (target - this.gain) * (target ? open : close);
      for (let c = 0; c < output.length; c++) output[c][i] = (input?.[c]?.[i] || 0) * this.gain;
    }
    return true;
  }
}
registerProcessor('krona-gate', KronaGate);

/* Reverb that breathes: input 0 is the reverb, input 1 the voices that push it down while they sing. */
class KronaDuck extends AudioWorkletProcessor {
  constructor() { super(); this.envelope = 0; this.gain = 1; }
  process(inputs, outputs) {
    const wet = inputs[0], key = inputs[1], output = outputs[0];
    if (!output) return true;
    const release = Math.exp(-1 / (sampleRate * 0.25)), smooth = 1 - Math.exp(-1 / (sampleRate * 0.02));
    for (let i = 0; i < output[0].length; i++) {
      let peak = 0;
      for (const channel of key || []) peak = Math.max(peak, Math.abs(channel[i] || 0));
      this.envelope = Math.max(peak, this.envelope * release);
      this.gain += (1 - Math.min(0.92, this.envelope * 3) - this.gain) * smooth;
      for (let c = 0; c < output.length; c++) output[c][i] = ((wet?.[c] || wet?.[0])?.[i] || 0) * this.gain;
    }
    return true;
  }
}
registerProcessor('krona-duck', KronaDuck);
