import { describe, expect, it } from "vitest";
import { initialTracks } from "./multitrack";
import { DEFAULT_MASTER } from "./mastering";
import { packProject, unpackProject } from "./projects";
function audio(channels: number, length: number, sampleRate: number): AudioBuffer {
  const data = Array.from({ length: channels }, () => new Float32Array(length));
  return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c]!, copyToChannel: (input: Float32Array, c: number) => data[c]!.set(input) } as unknown as AudioBuffer;
}
describe("proyectos completos", () => {
  it("recupera cada canal con muestras sin pérdida, efectos y ajustes musicales", () => {
    const tracks = initialTracks(); const voice = tracks[4]!;
    voice.buffer = audio(1, 10, 48000); voice.buffer.getChannelData(0)[1] = 0.1234567;
    voice.offset = 7; voice.pan = -0.3; voice.gain = 0.8; voice.fx = { ...voice.fx, pitch: -12, reverb: 0.4, reverbPre: 0.05, bypass: { comp: true } };
    const project = packProject(tracks, { key: 5, scale: "menor", bpm: 102, cursor: 9, pocket: true, mastering: { ...DEFAULT_MASTER, high: 2 } });
    const restored = unpackProject(project, audio);
    expect(restored).toHaveLength(5); expect(restored[0]!.buffer).toBeNull(); expect(restored[4]!.fx).toEqual(voice.fx); expect(restored[4]!.offset).toBe(7); expect(restored[4]!.pan).toBe(-0.3);
    expect(restored[4]!.buffer!.getChannelData(0)).toEqual(voice.buffer.getChannelData(0));
    expect(project.key).toBe(5); expect(project.bpm).toBe(102); expect(project.pocket).toBe(true);
  });
  it("guarda clips silenciados sin perder su audio aunque la pista esté muda", () => {
    const tracks = initialTracks(); tracks[1]!.clips = [{ id: "clip", start: 5, gain: 0.5, mute: true, sampleRate: 1000, channels: [new Float32Array([0.4, 0.2])] }];
    const project = packProject(tracks, { key: 0, scale: "cromatica", bpm: 90, cursor: 0, pocket: false, mastering: DEFAULT_MASTER });
    expect(unpackProject(project, audio)[1]!.clips).toEqual(tracks[1]!.clips);
  });
});
