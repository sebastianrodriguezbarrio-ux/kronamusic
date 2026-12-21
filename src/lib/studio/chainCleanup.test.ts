import { expect, it, vi } from "vitest";
import { createTrackChain, initialTracks, type ReverbBus } from "./multitrack";

it("disconnects every routing node and unplugs delay feedback on bypass", () => {
  function makeNode() {
    const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
    const n = { gain: param(), frequency: param(), Q: param(), pan: param(), attack: param(), release: param(), knee: param(), ratio: param(), threshold: param(), delayTime: param(), reduction: 0,
      connect: vi.fn((destination: unknown) => destination), disconnect: vi.fn(), parameters: new Map([["threshold", param()]]) };
    return n;
  }
  const nodes: ReturnType<typeof makeNode>[] = [];
  function node() { const n = makeNode(); nodes.push(n); return n; }
  vi.stubGlobal("AudioWorkletNode", class { constructor() { return node(); } });
  try {
    const ctx = { currentTime: 0, createGain: node, createBiquadFilter: node, createWaveShaper: node, createDynamicsCompressor: node, createStereoPanner: node, createDelay: node };
    const chain = createTrackChain(ctx as unknown as BaseAudioContext, {} as AudioNode, { short: {}, long: {}, key: {} } as ReverbBus);
    const t = initialTracks()[1]!;
    chain.apply({ ...t, fx: { ...t.fx, delayMix: 0.3 } });
    chain.apply({ ...t, fx: { ...t.fx, delayMix: 0.3, bypass: { delayMix: true } } });
    expect(nodes.some((n) => n.disconnect.mock.calls.some((args) => args.length === 1))).toBe(true);
    chain.disconnect();
    for (const n of nodes) expect(n.disconnect).toHaveBeenCalledWith();
  } finally { vi.unstubAllGlobals(); }
});