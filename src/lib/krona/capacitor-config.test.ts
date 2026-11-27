import { describe, expect, it } from "vitest";
import config from "../../../capacitor.config.json";

describe("Android navigation", () => {
  it("uses a bundled error page when the remote app cannot load", () => {
    expect(config.server.errorPath).toBe("offline.html");
  });
  it("loads the primary domain directly rather than the redirecting legacy host", () => {
    expect(config.server.url).toBe("https://kronamusic.app");
  });

  it("keeps official domain transitions inside the app without allowing arbitrary sites", () => {
    expect(config.server.allowNavigation).toEqual([
      "kronamusic.app",
      "www.kronamusic.app",
      "kronamusic.lovable.app",
    ]);
  });

  it("disables unencrypted connections", () => {
    expect(config.server.cleartext).toBe(false);
    expect(config.server.androidScheme).toBe("https");
  });
});