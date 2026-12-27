// Bridge to the KRONES server. The phone never sends an amount: it sends a reason,
// and the server answers with the balance it decided. When the server is not
// configured or cannot be reached, callers fall back to the local wallet.
import { APPWRITE_CONFIG, getAppwrite, isWalletFunctionConfigured } from "@/lib/appwrite";
import { hasConnection } from "./connectivity";
import { parseWallet, type Wallet } from "./wallet";

export type WalletAction =
  | "ad"
  | "external_listen"
  | "duel_vote"
  | "like"
  | "juez_like"
  | "verified"
  | "clan_win"
  | "liga_win"
  | "boost"
  | "liga_entry"
  | "juez_entry"
  | "juez_refund";

export interface WalletRequest {
  action: WalletAction;
  key: string;
}

export type WalletServerResult =
  | { status: "ok"; wallet: Wallet }
  | { status: "rejected"; error: string }
  | { status: "unavailable" };

/** Errors that mean "the server did not answer as a wallet server should". */
const UNAVAILABLE_ERRORS = new Set(["not_configured", "unauthorized", "server_error", "unknown_action", "invalid"]);

/** Longest prefixes first so `liga-win:` is never read as `liga:`. */
const RECEIPT_PREFIXES: readonly [string, WalletAction][] = [
  ["glike:", "like"],
  ["juez-charge:", "juez_entry"],
  ["juez-refund:", "juez_refund"],
  ["liga-win:", "liga_win"],
  ["liga:", "liga_entry"],
  ["vote:", "duel_vote"],
  ["verified:", "verified"],
  ["clan:", "clan_win"],
  ["ad:", "ad"],
  ["ext:", "external_listen"],
  ["boost:", "boost"],
  ["like:", "juez_like"],
];

/** Turns a local receipt id into the reason the server understands. */
export function walletRequestFromReceipt(id: string): WalletRequest | null {
  for (const [prefix, action] of RECEIPT_PREFIXES) {
    if (!id.startsWith(prefix)) continue;
    const key = id.slice(prefix.length);
    return key.length > 0 && key.length <= 200 ? { action, key } : null;
  }
  return null;
}

/** The id the server keeps in its own log for this request. */
export function walletRequestId(request: WalletRequest): string {
  return `${request.action}:${request.key}`;
}

/** Requests for every receipt that is not in the server log yet, without repeats. */
export function walletRequestsForReceipts(
  receipts: readonly { id: string }[],
  serverEntries: readonly { id: string }[],
): WalletRequest[] {
  const seen = new Set(serverEntries.map((e) => e.id));
  const out: WalletRequest[] = [];
  for (const receipt of receipts) {
    const request = walletRequestFromReceipt(receipt.id);
    if (!request) continue;
    const id = walletRequestId(request);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(request);
  }
  return out;
}

async function execute(body: Record<string, unknown>): Promise<WalletServerResult> {
  if (!isWalletFunctionConfigured() || !hasConnection()) return { status: "unavailable" };
  try {
    const h = await getAppwrite();
    const execution = await h.functions.createExecution({
      functionId: APPWRITE_CONFIG.walletFunctionId,
      body: JSON.stringify(body),
      method: h.ExecutionMethod.POST,
      headers: { "Content-Type": "application/json" },
      async: false,
    });
    const parsed = JSON.parse(execution.responseBody || "{}") as {
      ok?: unknown;
      wallet?: unknown;
      error?: unknown;
    };
    if (parsed.ok !== true) {
      const error = typeof parsed.error === "string" ? parsed.error : "server_error";
      return UNAVAILABLE_ERRORS.has(error) ? { status: "unavailable" } : { status: "rejected", error };
    }
    const wallet = parseWallet(parsed.wallet);
    return wallet ? { status: "ok", wallet } : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}

export function serverWalletGet(): Promise<WalletServerResult> {
  return execute({ action: "get" });
}

/** Adopts a balance the account already had, but only while the server log is empty. */
export function serverWalletMigrate(balance: number): Promise<WalletServerResult> {
  return execute({ action: "migrate", balance });
}

export function serverWalletApply(requests: readonly WalletRequest[]): Promise<WalletServerResult> {
  if (requests.length === 0) return Promise.resolve({ status: "unavailable" });
  return execute({ action: "apply", requests: requests.slice(0, 50) });
}

/* ---------------- Outbox: movements that could not reach the server ---------------- */

const outboxKey = (uid: string) => `krona_wallet_outbox_${uid}`;
const OUTBOX_LIMIT = 200;

export function readWalletOutbox(uid: string): WalletRequest[] {
  try {
    const raw = localStorage.getItem(outboxKey(uid));
    const parsed = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: WalletRequest[] = [];
    for (const item of parsed) {
      const action = (item as WalletRequest)?.action;
      const key = (item as WalletRequest)?.key;
      if (typeof action !== "string" || typeof key !== "string" || !key) continue;
      const id = `${action}:${key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ action: action as WalletAction, key });
    }
    return out.slice(0, OUTBOX_LIMIT);
  } catch {
    return [];
  }
}

export function queueWalletRequests(uid: string, requests: readonly WalletRequest[]) {
  if (requests.length === 0) return;
  const merged = [...readWalletOutbox(uid), ...requests].slice(-OUTBOX_LIMIT);
  try {
    localStorage.setItem(outboxKey(uid), JSON.stringify(merged));
  } catch {
    /* The server retry stays in memory for this session. */
  }
}

export function clearWalletOutbox(uid: string) {
  try {
    localStorage.removeItem(outboxKey(uid));
  } catch {
    /* nothing to clear */
  }
}
