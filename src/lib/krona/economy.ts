// Loads and saves the KRONES wallet. The cloud copy is authoritative: a edited
// local copy can only add movements it never managed to sync, never set a balance.
import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { STARTING_KRONES } from "./rules";
import { mergeWallets, parseWallet, walletFromBalance, type Wallet } from "./wallet";

const cacheKey = (uid: string) => `krona_economy_${uid}`;

export function cacheEconomy(uid: string, wallet: Wallet) {
  try { localStorage.setItem(cacheKey(uid), JSON.stringify(wallet)); } catch { /* prefs remain authoritative */ }
}

function readCache(uid: string): Wallet | null {
  try { return parseWallet(JSON.parse(localStorage.getItem(cacheKey(uid)) ?? "null")); } catch { return null; }
}

/** Binds the old device wallet once, never imports it into a second account. */
function legacyDeviceWallet(uid: string): Wallet {
  let balance = STARTING_KRONES;
  try {
    const owner = localStorage.getItem("krona_legacy_wallet_owner");
    const old = localStorage.getItem("krona_krones");
    if ((!owner || owner === uid) && old !== null && Number.isSafeInteger(Number(old)) && Number(old) >= 0) {
      balance = Number(old);
    }
    if (!owner) localStorage.setItem("krona_legacy_wallet_owner", uid);
  } catch { /* new wallet */ }
  return walletFromBalance(balance);
}

export async function loadEconomy(uid: string): Promise<Wallet> {
  const prefs = await getUserPrefs();
  const wallet = mergeWallets(parseWallet(prefs["economy"]), readCache(uid));
  if (wallet) {
    cacheEconomy(uid, wallet);
    return wallet;
  }
  const fresh = legacyDeviceWallet(uid);
  cacheEconomy(uid, fresh);
  return fresh;
}

export async function saveEconomy(uid: string, wallet: Wallet) {
  cacheEconomy(uid, wallet);
  await mergeUserPrefs({ economy: wallet }, uid);
}
