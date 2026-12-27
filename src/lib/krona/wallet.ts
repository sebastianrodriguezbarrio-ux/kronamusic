// Append-only KRONES wallet.
// The balance is never stored: it is always derived from the movement log, so an
// edited copy can only add movements, never invent a balance.
import { STARTING_KRONES, type EconomyReceipt } from "./rules";

export interface WalletEntry {
  /** Deterministic id: the same movement can never be applied twice. */
  id: string;
  amount: number;
}

export interface Wallet {
  entries: WalletEntry[];
  revision: number;
}

/** Entry that carries everything folded from before the log started. */
export const BASELINE_ID = "baseline";
/** Largest absolute value a single movement may carry. */
export const MAX_ENTRY_AMOUNT = 100_000;
/** Ceiling for a whole wallet, so a corrupted log can never show an absurd balance. */
export const MAX_WALLET_BALANCE = 10_000_000;
/** Movements kept before the oldest ones fold into the baseline. */
export const MAX_WALLET_ENTRIES = 2_000;

export function emptyWallet(): Wallet {
  return { entries: [], revision: 0 };
}

/** Balance is always derived from the log, never read from a stored number. */
export function walletBalance(wallet: Wallet): number {
  const total = STARTING_KRONES + wallet.entries.reduce((sum, e) => sum + e.amount, 0);
  return Math.min(MAX_WALLET_BALANCE, Math.max(0, Math.trunc(total)));
}

/** A movement is only accepted when it is a bounded, finite, non-empty record. */
export function validEntry(value: unknown): WalletEntry | null {
  if (!value || typeof value !== "object") return null;
  const e = value as Partial<WalletEntry>;
  if (typeof e.id !== "string" || e.id.length === 0 || e.id.length > 160) return null;
  const amount = e.amount;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || Math.abs(amount) > MAX_ENTRY_AMOUNT) return null;
  return { id: e.id, amount };
}

/** Folds the oldest movements into the baseline so the log never grows without bound. */
function compact(entries: WalletEntry[]): WalletEntry[] {
  const baseline = entries.find((e) => e.id === BASELINE_ID);
  const rest = entries.filter((e) => e.id !== BASELINE_ID);
  if (rest.length <= MAX_WALLET_ENTRIES) return entries;
  const cut = rest.length - MAX_WALLET_ENTRIES;
  const folded = rest.slice(0, cut).reduce((sum, e) => sum + e.amount, 0);
  return [{ id: BASELINE_ID, amount: (baseline?.amount ?? 0) + folded }, ...rest.slice(cut)];
}

/**
 * Reads a stored wallet. Accepts the append-only shape and migrates the old
 * `{ balance, claimed }` shape by folding its balance into a baseline entry, so no
 * existing account loses Krones and no receipt already applied is ever paid twice.
 */
export function parseWallet(value: unknown): Wallet | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { entries?: unknown; revision?: unknown; balance?: unknown; claimed?: unknown };
  const revision =
    typeof v.revision === "number" && Number.isSafeInteger(v.revision) && v.revision >= 0 ? v.revision : 0;

  if (Array.isArray(v.entries)) {
    const seen = new Set<string>();
    const entries: WalletEntry[] = [];
    for (const raw of v.entries) {
      const entry = validEntry(raw);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
    }
    return { entries: compact(entries), revision };
  }

  // Old shape: a stored balance plus the receipt ids already applied to it.
  if (
    typeof v.balance === "number" &&
    Number.isSafeInteger(v.balance) &&
    v.balance >= 0 &&
    Array.isArray(v.claimed)
  ) {
    const seen = new Set<string>([BASELINE_ID]);
    const entries: WalletEntry[] = [{ id: BASELINE_ID, amount: v.balance - STARTING_KRONES }];
    for (const id of v.claimed) {
      if (typeof id !== "string" || id.length === 0 || id.length > 160 || seen.has(id)) continue;
      seen.add(id);
      entries.push({ id, amount: 0 });
    }
    return { entries: compact(entries), revision };
  }

  return null;
}

/**
 * The cloud wallet wins. A local copy may only contribute movements the cloud has
 * not seen yet (a save that failed before syncing), never a different balance.
 */
export function mergeWallets(cloud: Wallet | null, local: Wallet | null): Wallet | null {
  if (!cloud) return local;
  if (!local) return cloud;
  const seen = new Set(cloud.entries.map((e) => e.id));
  const extra = local.entries.filter((e) => !seen.has(e.id));
  if (extra.length === 0) return cloud;
  return { entries: compact([...cloud.entries, ...extra]), revision: Math.max(cloud.revision, local.revision) + 1 };
}

/** Appends one movement. Repeating an id is a no-op, so polling can never repay it. */
export function appendEntry(wallet: Wallet, entry: WalletEntry): Wallet {
  const valid = validEntry(entry);
  if (!valid || wallet.entries.some((e) => e.id === valid.id)) return wallet;
  return { entries: compact([...wallet.entries, valid]), revision: wallet.revision + 1 };
}

/** Applies every receipt that has not been applied yet. Idempotent across polls and reloads. */
export function settleWallet(wallet: Wallet, receipts: readonly EconomyReceipt[]): Wallet {
  return receipts.reduce((w, r) => appendEntry(w, { id: r.id, amount: r.amount }), wallet);
}

/** Wallet for an account whose only record is a plain number (first run or legacy device). */
export function walletFromBalance(balance: number): Wallet {
  const safe = typeof balance === "number" && Number.isSafeInteger(balance) && balance >= 0 ? balance : STARTING_KRONES;
  return { entries: [{ id: BASELINE_ID, amount: safe - STARTING_KRONES }], revision: 0 };
}
