import { describe, expect, it } from "vitest";
import { KRONES_PACKS, packTotal } from "./rules";

describe("tienda de Krones", () => {
  it("cada combo entrega base más bono", () => {
    expect(KRONES_PACKS.map(packTotal)).toEqual([1_000, 3_300, 8_500, 24_000]);
  });
});
