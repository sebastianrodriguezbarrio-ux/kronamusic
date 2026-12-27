import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NativeFeedCard } from './NativeFeedCard';
const native = vi.hoisted(() => ({ load: vi.fn(), destroy: vi.fn(), position: vi.fn() }));
vi.mock('@/lib/krona/store', () => ({ useKrona: () => ({ verified: false, overlay: null }) }));
vi.mock('@/lib/nativeFeed', () => ({
  loadNativeFeed: native.load, destroyNativeFeed: native.destroy, positionNativeFeed: native.position,
  fullyVisibleSlot: (rect: { top: number }) => rect.top >= 0,
}));
let visibility: () => void;
let top = 0;
beforeEach(() => {
  vi.clearAllMocks(); top = 0;
  native.load.mockResolvedValue(true); native.destroy.mockResolvedValue(undefined); native.position.mockResolvedValue(undefined);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ x: 0, y: top, top, bottom: top + 340, left: 0, right: 300, width: 300, height: 340, toJSON() {} }));
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('IntersectionObserver', class { constructor(fn: () => void) { visibility = fn; } observe() {} disconnect() {} });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('releases an offscreen native slot and loads it again on return', async () => {
  await act(async () => { render(<NativeFeedCard />); });
  expect(native.load).toHaveBeenCalledTimes(1);
  expect(native.position).toHaveBeenCalledWith(expect.objectContaining({ visible: true }));
  await act(async () => { top = -400; visibility(); });
  expect(native.destroy).toHaveBeenCalledTimes(1);
  await act(async () => { top = 0; visibility(); });
  expect(native.load).toHaveBeenCalledTimes(2);
});
it('does not repeatedly request inventory after a load failure', async () => {
  native.load.mockRejectedValue(new Error('No fill'));
  await act(async () => { render(<NativeFeedCard />); });
  await act(async () => { visibility(); visibility(); });
  expect(native.load).toHaveBeenCalledTimes(1);
  await act(async () => { top = -400; visibility(); top = 0; visibility(); });
  expect(native.load).toHaveBeenCalledTimes(1);
});
