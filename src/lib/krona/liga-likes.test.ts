import { describe, expect, it } from "vitest";
import {
  GLOBAL_LIKE_REWARD, LIGA_ENTRY_COST, VERIFIED_MONTHLY_KRONES, globalLikeReceipts, ligaEntryError,
  ligaSeason, ligaSongError, nextLikes,
} from "./rules";
import { settleWallet, walletBalance, walletFromBalance } from "./wallet";

describe("likes globales", () => {
  it("cada like recibido da 50 KRONES al dueño una sola vez", () => {
    const owner = (id: string) => (id === "s1" ? "me" : "otro");
    const receipts = globalLikeReceipts([{ id: "a", songIds: ["s1", "s2"] }, { id: "b", songIds: ["s1"] }, { id: "me", songIds: ["s1"] }], owner, "me");
    expect(receipts).toHaveLength(2);
    const once = settleWallet(walletFromBalance(0), receipts);
    expect(walletBalance(once)).toBe(2 * GLOBAL_LIKE_REWARD);
    expect(walletBalance(settleWallet(once, receipts))).toBe(50);
  });
  it("un like no se puede quitar", () => {
    expect(nextLikes(new Set(["s1"]), "s1")).toBeNull();
    expect([...(nextLikes(new Set(), "s1") ?? [])]).toEqual(["s1"]);
  });
});

describe("membresía", () => {
  it("entrega 50.000 KRONES al mes", () => expect(VERIFIED_MONTHLY_KRONES).toBe(50_000));
});

describe("Liga", () => {
  const now = Date.UTC(2026, 11, 2);
  const season = ligaSeason(now);
  it("temporadas de 31 días", () => expect(season.end - season.start).toBe(31 * 86_400_000));
  it("entrada de 5.000 y sección bloqueada", () => {
    expect(ligaEntryError(null, "single", LIGA_ENTRY_COST - 1, now)).toMatch(/Necesitas/);
    expect(ligaEntryError(null, "single", LIGA_ENTRY_COST, now)).toBeNull();
    const entry = { season: season.index, section: "single" as const, enteredAt: now };
    expect(ligaEntryError(entry, "album", 99_999, now)).toMatch(/bloqueada/);
    expect(ligaEntryError(entry, "album", 99_999, season.end)).toBeNull();
  });
  it("solo un tema nuevo", () => {
    const entry = { season: season.index, section: "single" as const, enteredAt: now };
    expect(ligaSongError(entry, { createdAt: now - 1 }, now)).toMatch(/nuevo/);
    expect(ligaSongError(entry, { createdAt: now + 1 }, now + 2)).toBeNull();
    expect(ligaSongError({ ...entry, songId: "x" }, { createdAt: now + 1 }, now + 2)).toMatch(/Ya tienes/);
  });
});
