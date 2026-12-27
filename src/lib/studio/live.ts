/** Schedule only a short look-ahead, never hundreds of oscillators on Play. */
export function beatWindow(next: number, beat: number, from: number, start: number, now: number, end: number) {
  const beats: { index: number; at: number }[] = [];
  let index = Math.max(next, Math.ceil((from + Math.max(0, now - start)) / beat));
  for (; index * beat < end; index++) {
    const at = start + index * beat - from;
    if (at > now + 0.15) break;
    beats.push({ index, at });
  }
  return { beats, next: index };
}
/** Short fades only at take boundaries; do not change the tone or dynamics of the voice. */
export function softenTake(buffer: AudioBuffer) {
  const frames = Math.min(Math.floor(buffer.sampleRate * 0.005), Math.floor(buffer.length / 2));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < frames; i++) {
      const gain = i / frames;
      data[i] = (data[i] ?? 0) * gain;
      const tail = buffer.length - 1 - i;
      data[tail] = (data[tail] ?? 0) * gain;
    }
  }
  return buffer;
}
