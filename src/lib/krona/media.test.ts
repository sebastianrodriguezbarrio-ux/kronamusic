import { describe, expect, it } from "vitest";

import { isPersistableUrl, mediaKindFromUrl, persistableOrNull } from "./rules";

describe("Enlaces guardables en la nube", () => {
  it("accepts https and http links", () => {
    expect(isPersistableUrl("https://cdn.example.com/tema.mp3")).toBe(true);
    expect(isPersistableUrl("http://example.com/foto.jpg")).toBe(true);
  });

  it("rejects device files and junk", () => {
    expect(isPersistableUrl("blob:http://localhost:8080/abc")).toBe(false);
    expect(isPersistableUrl("data:image/png;base64,AAAA")).toBe(false);
    expect(isPersistableUrl("ftp://example.com/a.mp3")).toBe(false);
    expect(isPersistableUrl("no es un enlace")).toBe(false);
    expect(isPersistableUrl("")).toBe(false);
  });

  it("drops device files before saving", () => {
    expect(persistableOrNull("blob:http://localhost/x")).toBeNull();
    expect(persistableOrNull("  https://a.com/b.png ")).toBe("https://a.com/b.png");
  });
});

describe("Tipo de archivo por enlace", () => {
  it("detects photo, audio and video", () => {
    expect(mediaKindFromUrl("https://a.com/portada.JPG")).toBe("image");
    expect(mediaKindFromUrl("https://a.com/tema.mp3?dl=1")).toBe("audio");
    expect(mediaKindFromUrl("https://a.com/clip.mp4")).toBe("video");
  });

  it("returns null when it cannot tell", () => {
    expect(mediaKindFromUrl("https://a.com/watch")).toBeNull();
    expect(mediaKindFromUrl("blob:http://a.com/x.mp3")).toBeNull();
  });
});
