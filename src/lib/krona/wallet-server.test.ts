import { beforeEach, describe, expect, it, vi } from "vitest";

const { createExecution } = vi.hoisted(() => ({ createExecution: vi.fn() }));

vi.mock("@/lib/appwrite", () => ({
  APPWRITE_CONFIG: { walletFunctionId: "fn_wallet" },
  isWalletFunctionConfigured: () => true,
  getAppwrite: async () => ({
    functions: { createExecution },
    ExecutionMethod: { POST: "POST" },
  }),
}));

vi.mock("./connectivity", () => ({ hasConnection: () => true }));

import {
  clearWalletOutbox,
  queueWalletRequests,
  readWalletOutbox,
  serverWalletApply,
  walletRequestId,
  walletRequestFromReceipt,
  walletRequestsForReceipts,
} from "./wallet-server";

const okWallet = (entries: unknown[]) =>
  JSON.stringify({ ok: true, wallet: { entries, revision: 1 } });

beforeEach(() => {
  createExecution.mockReset();
  localStorage.clear();
});

describe("receipt ids become server reasons", () => {
  it("maps every movement the app can ask for", () => {
    expect(walletRequestFromReceipt("glike:song1:listener1")).toEqual({ action: "like", key: "song1:listener1" });
    expect(walletRequestFromReceipt("like:evt1")).toEqual({ action: "juez_like", key: "evt1" });
    expect(walletRequestFromReceipt("ad:2026-12-27:1")).toEqual({ action: "ad", key: "2026-12-27:1" });
    expect(walletRequestFromReceipt("ext:song1")).toEqual({ action: "external_listen", key: "song1" });
    expect(walletRequestFromReceipt("vote:duel1:u1")).toEqual({ action: "duel_vote", key: "duel1:u1" });
    expect(walletRequestFromReceipt("verified:2026-12")).toEqual({ action: "verified", key: "2026-12" });
    expect(walletRequestFromReceipt("clan:2026-11-23")).toEqual({ action: "clan_win", key: "2026-11-23" });
    expect(walletRequestFromReceipt("boost:song1:123")).toEqual({ action: "boost", key: "song1:123" });
    expect(walletRequestFromReceipt("juez-charge:u1:123")).toEqual({ action: "juez_entry", key: "u1:123" });
    expect(walletRequestFromReceipt("juez-refund:u1:123")).toEqual({ action: "juez_refund", key: "u1:123" });
  });

  it("reads liga-win as a prize and liga as an entry", () => {
    expect(walletRequestFromReceipt("liga-win:3:single")).toEqual({ action: "liga_win", key: "3:single" });
    expect(walletRequestFromReceipt("liga:3:u1")).toEqual({ action: "liga_entry", key: "3:u1" });
  });

  it("refuses ids the server has no reason for", () => {
    expect(walletRequestFromReceipt("earn:1700000000:abc")).toBeNull();
    expect(walletRequestFromReceipt("spend:1700000000:abc")).toBeNull();
    expect(walletRequestFromReceipt("ad:")).toBeNull();
  });

  it("names each request with the id the server keeps", () => {
    expect(walletRequestId({ action: "like", key: "s1:u2" })).toBe("like:s1:u2");
  });

  it("skips receipts the server log already holds", () => {
    const requests = walletRequestsForReceipts(
      [{ id: "glike:s1:u2" }, { id: "glike:s2:u3" }, { id: "clan:2026-11-23" }],
      [{ id: "like:s1:u2" }],
    );
    expect(requests).toEqual([
      { action: "like", key: "s2:u3" },
      { action: "clan_win", key: "2026-11-23" },
    ]);
  });
});

describe("talking to the server", () => {
  it("never sends an amount, only a reason", async () => {
    createExecution.mockResolvedValue({ responseBody: okWallet([{ id: "ad:2026-12-27:1", amount: 100, at: 1 }]) });
    const result = await serverWalletApply([{ action: "ad", key: "2026-12-27:1" }]);

    expect(result.status).toBe("ok");
    const body = JSON.parse(createExecution.mock.calls[0]![0].body as string);
    expect(body).toEqual({ action: "apply", requests: [{ action: "ad", key: "2026-12-27:1" }] });
    expect(JSON.stringify(body)).not.toContain("amount");
  });

  it("applies the balance the server answers with", async () => {
    createExecution.mockResolvedValue({
      responseBody: okWallet([{ id: "like:s1:u2", amount: 25, at: 1 }]),
    });
    const result = await serverWalletApply([{ action: "like", key: "s1:u2" }]);

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.wallet.entries).toEqual([{ id: "like:s1:u2", amount: 25 }]);
  });

  it("reports a rejection instead of inventing a balance", async () => {
    createExecution.mockResolvedValue({ responseBody: JSON.stringify({ ok: false, error: "limit" }) });
    expect(await serverWalletApply([{ action: "ad", key: "2026-12-27:9" }])).toEqual({
      status: "rejected",
      error: "limit",
    });
  });

  it("treats a missing deployment as unavailable", async () => {
    createExecution.mockRejectedValue(new Error("function not deployed"));
    expect(await serverWalletApply([{ action: "ad", key: "x" }])).toEqual({ status: "unavailable" });
  });

  it("sends nothing when there is nothing to ask", async () => {
    expect(await serverWalletApply([])).toEqual({ status: "unavailable" });
    expect(createExecution).not.toHaveBeenCalled();
  });
});

describe("movements that could not reach the server", () => {
  it("keeps them until the server answers, without repeats", () => {
    queueWalletRequests("u1", [{ action: "ad", key: "2026-12-27:1" }]);
    queueWalletRequests("u1", [{ action: "ad", key: "2026-12-27:1" }, { action: "boost", key: "s1:2" }]);

    expect(readWalletOutbox("u1")).toEqual([
      { action: "ad", key: "2026-12-27:1" },
      { action: "boost", key: "s1:2" },
    ]);

    clearWalletOutbox("u1");
    expect(readWalletOutbox("u1")).toEqual([]);
  });

  it("keeps each account's pending movements apart", () => {
    queueWalletRequests("u1", [{ action: "ad", key: "a" }]);
    expect(readWalletOutbox("u2")).toEqual([]);
  });
});
