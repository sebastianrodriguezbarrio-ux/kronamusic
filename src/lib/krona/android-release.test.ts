import { describe, expect, it } from "vitest";
import { needsAndroidUpdate, parseAndroidRelease, type AndroidRelease } from "./android-release";
const release: AndroidRelease = { versionName: "2.0", versionCode: 2, requiredVersionCode: 2, apkUrl: "https://kronamusic.app/krona.apk" };
describe("Actualización APK", () => {
  it("bloquea la versión anterior cuando hay APK disponible", () => { expect(needsAndroidUpdate("1", release)).toBe(true); });
  it("permite la versión actual y las posteriores", () => { expect(needsAndroidUpdate("2", release)).toBe(false); expect(needsAndroidUpdate("3", release)).toBe(false); });
  it("no bloquea sin enlace ni activación", () => { expect(needsAndroidUpdate("1", { ...release, apkUrl: null })).toBe(false); expect(needsAndroidUpdate("1", { ...release, requiredVersionCode: null })).toBe(false); });
  it("no inventa una versión cuando no puede leerla", () => { expect(needsAndroidUpdate("", release)).toBe(false); expect(needsAndroidUpdate("unknown", release)).toBe(false); });
  it("rechaza descargas inseguras y mínimos incoherentes", () => { expect(parseAndroidRelease({ ...release, apkUrl: "http://example.com/a.apk" })).toBeNull(); expect(parseAndroidRelease({ ...release, requiredVersionCode: 3 })).toBeNull(); });
});