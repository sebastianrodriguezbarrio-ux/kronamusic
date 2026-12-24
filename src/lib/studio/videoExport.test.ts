import { describe, expect, it } from "vitest";
import { VIDEO_FORMATS, videoLayout, videoMime, videoName } from "./videoExport";

describe("exportar video", () => {
  it("ofrece vertical 9:16, cuadrado 1:1 y horizontal 16:9", () => {
    expect(VIDEO_FORMATS.map((f) => f.width / f.height)).toEqual([9 / 16, 1, 16 / 9]);
  });
  it("la portada, el título y las ondas caben en cada formato sin pisarse", () => {
    for (const f of VIDEO_FORMATS) {
      const l = videoLayout(f.width, f.height);
      expect(l.cover.x).toBeGreaterThanOrEqual(0);
      expect(l.cover.x + l.cover.size).toBeLessThanOrEqual(f.width);
      expect(l.titleY - l.titleSize).toBeGreaterThanOrEqual(l.cover.y + l.cover.size);
      expect(l.wave.y).toBeGreaterThan(l.titleY);
      expect(l.wave.height).toBeGreaterThan(40);
      expect(l.wave.y + l.wave.height).toBeLessThan(f.height);
    }
  });
  it("prefiere MP4 y cae a WebM; sin grabador no hay video", () => {
    expect(videoMime(() => true)?.ext).toBe("mp4");
    expect(videoMime((t) => t.startsWith("video/webm"))?.ext).toBe("webm");
    expect(videoMime(() => false)).toBeNull();
  });
  it("nombra el archivo con el título y el formato", () => {
    expect(videoName(" Mi/Tema ", VIDEO_FORMATS[0], "mp4")).toBe("Mi-Tema vertical.mp4");
  });
});
