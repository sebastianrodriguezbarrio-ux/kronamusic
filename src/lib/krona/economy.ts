import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { STARTING_KRONES, type EconomyLedger } from "./rules";

function parse(value: unknown): EconomyLedger | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<EconomyLedger>;
  if (!Number.isSafeInteger(v.balance) || !Number.isSafeInteger(v.revision) || !Array.isArray(v.claimed)) return null;
  return { balance: Number(v.balance), revision: Number(v.revision), claimed: v.claimed.filter((x): x is string => typeof x === "string") };
}

export function cacheEconomy(uid: string, ledger: EconomyLedger) {
  try { localStorage.setItem(`krona_economy_${uid}`, JSON.stringify(ledger)); } catch { /* prefs remain authoritative */ }
}

export async function loadEconomy(uid: string): Promise<EconomyLedger> {
  const prefs = await getUserPrefs();
  const cloud = parse(prefs["economy"]);
  let cached: EconomyLedger | null = null;
  try { cached = parse(JSON.parse(localStorage.getItem(`krona_economy_${uid}`) ?? "null")); } catch { /* no backup */ }
  const ledger = cached && (!cloud || cached.revision > cloud.revision) ? cached : cloud;
  if (ledger) return ledger;
  let balance = STARTING_KRONES;
  try {
    // Bind the old device wallet once, never import it into a second account.
    const owner = localStorage.getItem("krona_legacy_wallet_owner");
    const old = localStorage.getItem("krona_krones");
    if ((!owner || owner === uid) && old !== null && Number.isSafeInteger(Number(old)) && Number(old) >= 0) balance = Number(old);
    if (!owner) localStorage.setItem("krona_legacy_wallet_owner", uid);
  } catch { /* new wallet */ }
  return { balance, claimed: [], revision: 0 };
}

export async function saveEconomy(uid: string, ledger: EconomyLedger) {
  cacheEconomy(uid, ledger);
  await mergeUserPrefs({ economy: ledger }, uid);
}