import { describe, expect, it } from "vitest";
import { STARTING_KRONES } from "./rules";
import {
  BASELINE_ID,
  MAX_ENTRY_AMOUNT,
  MAX_WALLET_BALANCE,
  MAX_WALLET_ENTRIES,
  appendEntry,
  emptyWallet,
  mergeWallets,
  parseWallet,
  settleWallet,
  walletBalance,
  walletFromBalance,
} from "./wallet";

const entry = (id: string, amount: number) => ({ id, amount });

describe("append-only KRONES wallet", () => {
  it("derives the balance from the log instead of a stored number", () => {
    const wallet = appendEntry(appendEntry(emptyWallet(), entry("a", 100)), entry("b", -40));
    expect(walletBalance(wallet)).toBe(STARTING_KRONES + 60);
    expect("balance" in wallet).toBe(false);
  });

  it("never pays the same movement twice across polls and reloads", () => {
    const once = appendEntry(emptyWallet(), entry("glike:s1:listener", 25));
    const again = appendEntry(once, entry("glike:s1:listener", 25));
    expect(again).toBe(once);
    expect(walletBalance(again)).toBe(STARTING_KRONES + 25);
  });

  it("migrates the old stored balance without losing Krones or repaying a receipt", () => {
    const legacy = parseWallet({ balance: 2450, claimed: ["glike:s1:listener"], revision: 4 });
    expect(legacy).not.toBeNull();
    expect(walletBalance(legacy!)).toBe(2450);
    // The receipt already folded into that balance must not credit again.
    const settled = settleWallet(legacy!, [entry("glike:s1:listener", 25)]);
    expect(walletBalance(settled)).toBe(2450);
    expect(settled.revision).toBe(4);
  });

  it("lets the cloud win over a local copy that only bumped its revision", () => {
    const cloud = walletFromBalance(500);
    const tampered = { entries: [entry(BASELINE_ID, 9_999_999)], revision: 99 };
    const merged = mergeWallets(cloud, tampered);
    expect(walletBalance(merged!)).toBe(500);
  });

  it("lets a local copy add only the movements the cloud never received", () => {
    const cloud = appendEntry(walletFromBalance(500), entry("ad:2026-12-27:1", 100));
    const local = appendEntry(cloud, entry("vote:duel-1:me", 5));
    const merged = mergeWallets(cloud, local);
    expect(walletBalance(merged!)).toBe(605);
    expect(mergeWallets(cloud, cloud)).toBe(cloud);
  });

  it("rejects movements that are not bounded whole numbers", () => {
    const junk = [
      entry("x", Number.NaN),
      entry("x", 1.5),
      entry("x", MAX_ENTRY_AMOUNT + 1),
      entry("x", -MAX_ENTRY_AMOUNT - 1),
      entry("", 10),
      { id: "x" },
      null,
    ];
    const base = emptyWallet();
    for (const bad of junk) expect(appendEntry(base, bad as never)).toBe(base);
  });

  it("drops corrupt entries when reading a stored wallet", () => {
    const parsed = parseWallet({
      entries: [entry("good", 100), entry("bad", Number.NaN), entry("good", 500), { id: 7, amount: 1 }],
      revision: 2,
    });
    expect(parsed!.entries).toEqual([entry("good", 100)]);
    expect(walletBalance(parsed!)).toBe(STARTING_KRONES + 100);
  });

  it("keeps the balance inside zero and the ceiling", () => {
    expect(walletBalance(appendEntry(emptyWallet(), entry("debt", -MAX_ENTRY_AMOUNT)))).toBe(0);
    const rich = { entries: Array.from({ length: 200 }, (_, i) => entry(`r${i}`, MAX_ENTRY_AMOUNT)), revision: 0 };
    expect(walletBalance(rich)).toBe(MAX_WALLET_BALANCE);
  });

  it("folds old movements into the baseline without changing the balance", () => {
    let wallet = emptyWallet();
    for (let i = 0; i < MAX_WALLET_ENTRIES + 50; i++) wallet = appendEntry(wallet, entry(`m${i}`, 1));
    expect(wallet.entries.length).toBeLessThanOrEqual(MAX_WALLET_ENTRIES + 1);
    expect(walletBalance(wallet)).toBe(STARTING_KRONES + MAX_WALLET_ENTRIES + 50);
    expect(wallet.entries[0]?.id).toBe(BASELINE_ID);
  });

  it("settles every pending receipt once and leaves the wallet untouched when none are new", () => {
    const receipts = [entry("liga-win:3:single", 10_000), entry("clan:2026-11-23", 5_000)];
    const first = settleWallet(emptyWallet(), receipts);
    expect(walletBalance(first)).toBe(STARTING_KRONES + 15_000);
    expect(settleWallet(first, receipts)).toBe(first);
  });
});
