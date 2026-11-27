import { describe, expect, it } from "vitest";
import {
  KRONES_PACKS,
  PURCHASES_SOON_MESSAGE,
  packTotal,
  purchasePack,
} from "./rules";

describe("tienda de Krones", () => {
  it("cada combo entrega base más bono", () => {
    expect(KRONES_PACKS.map(packTotal)).toEqual([1_000, 3_300, 8_500, 24_000]);
  });

  it("cada combo se muestra con su precio", () => {
    expect(KRONES_PACKS.map((p) => p.priceLabel)).toEqual([
      "US$0.99",
      "US$2.49",
      "US$4.99",
      "US$9.99",
    ]);
  });

  it("tocar un combo no cobra ni entrega Krones mientras las compras no estén activas", () => {
    for (const p of KRONES_PACKS) {
      expect(purchasePack(p)).toEqual({
        ok: false,
        krones: 0,
        message: PURCHASES_SOON_MESSAGE,
      });
    }
  });
});
