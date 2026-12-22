import { Capacitor, registerPlugin } from "@capacitor/core";
import { getNativeAdMob } from "./admobRewarded";
export interface NativeSlot { id: string; x: number; y: number; width: number; height: number; visible: boolean }
interface NativeFeedPlugin { load(options: { id: string }): Promise<void>; position(options: NativeSlot): Promise<void>; destroy(options: { id: string }): Promise<void> }
const plugin = registerPlugin<NativeFeedPlugin>("KronaNativeFeed");
export async function loadNativeFeed(id: string) {
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("KronaNativeFeed")) return false;
  await getNativeAdMob(); // The same UMP consent gate as rewarded and interstitial ads.
  await plugin.load({ id });
  return true;
}
export const positionNativeFeed = (slot: NativeSlot) => plugin.position(slot);
export const destroyNativeFeed = (id: string) => plugin.destroy({ id });
export function fullyVisibleSlot(rect: { top: number; bottom: number; left: number; right: number }, clip: { top: number; bottom: number; left: number; right: number }) {
  return rect.top >= clip.top && rect.bottom <= clip.bottom && rect.left >= clip.left && rect.right <= clip.right;
}