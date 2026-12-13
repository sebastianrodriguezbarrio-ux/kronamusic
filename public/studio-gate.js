/* Envelope gate on the audio thread: shared live/offline, linked stereo. */
class KronaGate extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'threshold', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() { super(); this.envelope = 0; this.gain = 1; }
  process(inputs, outputs, parameters) {
    const input = inputs[0], output = outputs[0], threshold = parameters.threshold[0];
    if (!output) return true;
    for (let i = 0; i < output[0].length; i++) {
      let peak = 0;
      for (const channel of input || []) peak = Math.max(peak, Math.abs(channel[i] || 0));
      this.envelope = Math.max(peak, this.envelope * Math.exp(-1 / (sampleRate * 0.06)));
      const target = threshold === 0 || this.envelope >= threshold ? 1 : 0;
      this.gain += (target - this.gain) * (1 - Math.exp(-1 / (sampleRate * (target ? 0.003 : 0.06))));
      for (let c = 0; c < output.length; c++) output[c][i] = (input?.[c]?.[i] || 0) * this.gain;
    }
    return true;
  }
}
registerProcessor('krona-gate', KronaGate);
