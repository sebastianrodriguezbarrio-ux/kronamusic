import { describe, expect, it } from "vitest";
import { isOnline, normalizeSocialUrl, socialLinks, socialPlatformOf } from "./rules";

describe("social links", () => {
  it("adds https to typed addresses and rejects unsafe ones", () => {
    expect(normalizeSocialUrl("instagram.com/krona")).toBe("https://instagram.com/krona");
    expect(normalizeSocialUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSocialUrl("   ")).toBeNull();
  });
  it("detects the app from the address", () => {
    expect(socialPlatformOf("https://open.spotify.com/artist/1")).toBe("spotify");
    expect(socialPlatformOf("https://youtu.be/abc")).toBe("youtube");
    expect(socialPlatformOf("https://www.tiktok.com/@x")).toBe("tiktok");
    expect(socialPlatformOf("https://example.com")).toBeNull();
  });
  it("only lists saved links, labelled by their app", () => {
    const list = socialLinks({ spotify: "open.spotify.com/artist/1", instagram: "", youtube: "https://www.youtube.com/@k" });
    expect(list.map((l) => l.label)).toEqual(["Spotify", "YouTube"]);
  });
});

describe("presence", () => {
  it("is online within 2 minutes of last activity and offline after", () => {
    expect(isOnline(1_000_000, 1_000_000 + 119_000)).toBe(true);
    expect(isOnline(1_000_000, 1_000_000 + 121_000)).toBe(false);
    expect(isOnline(undefined, 1)).toBe(false);
  });
});
