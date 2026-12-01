import { describe, expect, it } from "vitest";
import releaseConfig from "../../../public/android-release.json";
import apkAsset from "../../assets/krona-android.apk.asset.json";
import { needsAndroidUpdate, parseAndroidRelease, type AndroidRelease } from "./android-release";
const release: AndroidRelease = { versionName: "2.0", versionCode: 2, requiredVersionCode: 2, apkUrl: "https://kronamusic.app/krona.apk" };
describe("Actualización APK", () => {
  it("bloquea la versión anterior cuando hay APK disponible", () => { expect(needsAndroidUpdate("1", release)).toBe(true); });
  it("permite la versión actual y las posteriores", () => { expect(needsAndroidUpdate("2", release)).toBe(false); expect(needsAndroidUpdate("3", release)).toBe(false); });
  it("no bloquea sin enlace ni activación", () => { expect(needsAndroidUpdate("1", { ...release, apkUrl: null })).toBe(false); expect(needsAndroidUpdate("1", { ...release, requiredVersionCode: null })).toBe(false); });
  it("no inventa una versión cuando no puede leerla", () => { expect(needsAndroidUpdate("", release)).toBe(false); expect(needsAndroidUpdate("unknown", release)).toBe(false); });
  it("rechaza descargas inseguras y mínimos incoherentes", () => { expect(parseAndroidRelease({ ...release, apkUrl: "http://example.com/a.apk" })).toBeNull(); expect(parseAndroidRelease({ ...release, requiredVersionCode: 3 })).toBeNull(); });
  it("publica la APK oficial 1.0.0 y no obliga a actualizar esa misma versión", () => {
    const current = parseAndroidRelease(releaseConfig);
    expect(current).toEqual({ versionName: "1.0.0", versionCode: 1, requiredVersionCode: 1, apkUrl: `https://kronamusic.app${apkAsset.url}` });
    if (!current) throw new Error("La configuración oficial no es válida");
    expect(needsAndroidUpdate("1", current)).toBe(false);
  });
});