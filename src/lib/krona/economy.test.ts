import { describe, expect, it } from "vitest";
import { economyReceipts, juezBoard } from "./juez";
import { JUEZ_UPLOAD_COST, settleEconomy, spendKrones, weeklyClanWinners } from "./rules";
import type { ArenaEvent } from "./arena";
import type { SharedMessage } from "./social";

const event = (id: string, from: string, arena: ArenaEvent, date = "2026-11-25T12:00:00Z"): SharedMessage => ({ id, from, arena, createdAt: Date.parse(date), kind: "arena", text: "", time: "", to: "" });
const now = Date.parse("2026-11-30T00:00:00Z");
const entry = event("entry", "owner", { action: "juez-entry", songId: "song", cost: JUEZ_UPLOAD_COST });
const like = event("like", "listener", { action: "juez-like", songId: "song" });

describe("Juez economy", () => {
  it("charges exactly 2000 per upload and rejects 1999", () => {
    expect(spendKrones(1999, JUEZ_UPLOAD_COST)).toEqual({ ok: false, balance: 1999 });
    expect(spendKrones(2000, JUEZ_UPLOAD_COST)).toEqual({ ok: true, balance: 0 });
    expect(settleEconomy({ balance: 4000, claimed: [], revision: 0 }, economyReceipts([entry], "owner", now)).balance).toBe(2000);
  });
  it("charges another 2000 to change songs and does not charge old free entries", () => {
    const change = event("change", "owner", { action: "juez-entry", songId: "song2", cost: JUEZ_UPLOAD_COST });
    const old = event("old", "owner", { action: "juez-entry", songId: "old" });
    expect(settleEconomy({ balance: 6000, claimed: [], revision: 0 }, economyReceipts([entry, change, old], "owner", now)).balance).toBe(2000);
  });
  it("removes only that artist's board entry and never refunds the fee or deletes reactions", () => {
    const remove = event("remove", "owner", { action: "juez-remove", songId: "song" }, "2026-11-26T12:00:00Z");
    const messages = [entry, like, remove];
    expect(juezBoard(messages).entries).toEqual([]);
    expect(juezBoard(messages).likes["song"]).toEqual(["listener"]);
    expect(economyReceipts(messages, "owner", now).reduce((sum, r) => sum + r.amount, 0)).toBe(-1990);
    expect(juezBoard([entry, { ...remove, from: "other" }]).entries[0]?.songId).toBe("song");
  });
  it("credits the owner 10 per distinct like, not self-likes or injected hearts", () => {
    const duplicate = { ...like, id: "duplicate" };
    const self = { ...like, id: "self", from: "owner" };
    const injection = event("injection", "owner", { action: "juez-inject", songId: "song" });
    const receipts = economyReceipts([entry, like, duplicate, self, injection], "owner", now).filter((r) => r.amount > 0);
    expect(receipts).toEqual([{ id: "like:like", amount: 10 }]);
    expect(economyReceipts([entry, like], "listener", now)).toEqual([]);
  });
  it("polling and reloads do not repay likes or recharge publications", () => {
    const receipts = economyReceipts([entry, like], "owner", now);
    const first = settleEconomy({ balance: 3000, claimed: [], revision: 0 }, receipts);
    expect(first.balance).toBe(1010);
    expect(settleEconomy(JSON.parse(JSON.stringify(first)), receipts)).toEqual(first);
  });
});

describe("weekly winning clan", () => {
  const clanLike = (id: string, clanId: string, memberIds: string[], date?: string) => event(id, `listener-${id}`, { action: "clan-like", songId: `song-${id}`, clanId, memberIds }, date);
  const messages = [clanLike("a", "winner", ["owner", "mate"]), clanLike("b", "winner", ["owner", "mate"]), clanLike("c", "loser", ["other"])];
  it("gives 5000 to each winning member, never to losers or new joiners", () => {
    for (const uid of ["owner", "mate"]) expect(economyReceipts(messages, uid, now)).toEqual([{ id: "clan:2026-11-23", amount: 5000 }]);
    expect(economyReceipts(messages, "other", now)).toEqual([]);
    expect(economyReceipts(messages, "new-member", now)).toEqual([]);
  });
  it("waits until the UTC Monday boundary and selects most weekly likes", () => {
    expect(weeklyClanWinners(messages, Date.parse("2026-11-29T23:59:59Z"))).toEqual([]);
    expect(weeklyClanWinners(messages, now)[0]).toMatchObject({ clanId: "winner", points: 2 });
    expect(weeklyClanWinners([clanLike("monday", "new", ["other"], "2026-11-30T00:00:00Z")], now)).toEqual([]);
  });
  it("does not repay on reload or count duplicate regular/Juez likes", () => {
    const original = messages[0];
    if (!original) throw new Error("Missing clan like fixture");
    const duplicate = { ...original, id: "duplicate" };
    expect(weeklyClanWinners([...messages, duplicate], now)[0]?.points).toBe(2);
    const receipts = economyReceipts(messages, "mate", now);
    const first = settleEconomy({ balance: 450, claimed: [], revision: 0 }, receipts);
    expect(first.balance).toBe(5450);
    expect(settleEconomy(first, receipts).balance).toBe(5450);
  });
});