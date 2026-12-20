import type { Scale } from "./autotune";
import type { MasterSettings } from "./mastering";
import type { StudioTrack } from "./multitrack";

export interface StudioProject {
  version: 1;
  tracks: (Omit<StudioTrack, "buffer"> & { audio: { sampleRate: number; channels: Float32Array[] } | null })[];
  key: number;
  scale: Scale;
  bpm: number;
  cursor: number;
  pocket: boolean;
  mastering: MasterSettings;
  cover?: File;
}
export function packProject(tracks: StudioTrack[], settings: Omit<StudioProject, "version" | "tracks">): StudioProject {
  return { ...settings, version: 1, tracks: tracks.map(({ buffer, ...t }) => ({ ...t, audio: buffer ? { sampleRate: buffer.sampleRate, channels: Array.from({ length: buffer.numberOfChannels }, (_, c) => new Float32Array(buffer.getChannelData(c))) } : null })) };
}
export function unpackProject(project: StudioProject, create: (channels: number, length: number, rate: number) => AudioBuffer): StudioTrack[] {
  if (project.version !== 1) throw new Error("Proyecto no compatible");
  return project.tracks.map(({ audio, ...t }) => {
    const buffer = audio ? create(audio.channels.length, audio.channels[0]!.length, audio.sampleRate) : null;
    audio?.channels.forEach((c, i) => buffer!.copyToChannel(new Float32Array(c), i));
    return { ...t, buffer };
  });
}