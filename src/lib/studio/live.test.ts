import { describe, expect, it } from 'vitest';
import { beatWindow, softenTake } from './live';
describe('live recording safeguards', () => {
  it('schedules a short window even for a five minute take', () => {
    expect(beatWindow(0, 0.5, 0, 1, 1, 300)).toEqual({ beats: [{ index: 0, at: 1 }], next: 1 });
    expect(beatWindow(1, 0.5, 0, 1, 1.4, 300)).toEqual({ beats: [{ index: 1, at: 1.5 }], next: 2 });
  });
  it('skips missed beats instead of playing a burst after a stall', () => {
    expect(beatWindow(1, 0.5, 0, 1, 3, 300).beats).toEqual([{ index: 4, at: 3 }]);
  });
  it('softens boundaries without altering the middle of a take', () => {
    const data = new Float32Array(100).fill(0.8);
    const buffer = { sampleRate: 1000, length: 100, numberOfChannels: 1, getChannelData: () => data } as unknown as AudioBuffer;
    softenTake(buffer);
    expect(data[0]).toBe(0); expect(data[99]).toBe(0);
    expect(data[50]).toBeCloseTo(0.8); expect(data[4]).toBeCloseTo(0.64);
  });
});
