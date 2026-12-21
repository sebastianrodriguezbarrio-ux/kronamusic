import { expect, it } from "vitest";
import { analyzeMixEq } from "./autoEq";
const tone = (hz: number) => Float32Array.from({ length: 24000 }, (_, i) => 0.5 * Math.sin(2 * Math.PI * hz * i / 24000));
it("proposes a small bass cut when rendered audio is bass-heavy", () => {
  expect(analyzeMixEq(tone(80), 24000).low).toBe(-2);
});
it("proposes a treble cut for excessive high energy", () => {
  expect(analyzeMixEq(tone(10000), 24000).high).toBe(-2);
});
it("leaves silence unchanged", () => {
  expect(analyzeMixEq(new Float32Array(200), 24000)).toMatchObject({ low: 0, mid: 0, high: 0, silent: true });
});