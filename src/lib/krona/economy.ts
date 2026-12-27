// Loads and saves the KRONES wallet. The server is authoritative: it decides every
// movement. The phone's copy is only used while the server cannot answer.
import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { STARTING_KRONES } from "./rules";
import { mergeWallets, parseWallet, walletBalance, walletFromBalance, type Wallet } from "./wallet";
import {
  clearWalletOutbox,
  readWalletOutbox,
  serverWalletApply,
  serverWalletGet,
  serverWalletMigrate,
} from "./wallet-server";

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

/** The wallet this account had on the phone: cloud prefs, then the local cache. */
async function phoneWallet(uid: string): Promise<Wallet | null> {
  try {
    const prefs = await getUserPrefs();
    return mergeWallets(parseWallet(prefs["economy"]), readCache(uid));
  } catch {
    return null;
  }
}

export async function loadEconomy(uid: string): Promise<Wallet> {
  const phone = await phoneWallet(uid);

  const remote = await serverWalletGet();
  if (remote.status === "ok") {
    // A server log that has never seen this account adopts the balance it already had, once.
    if (remote.wallet.entries.length === 0 && phone) {
      const adopted = await serverWalletMigrate(walletBalance(phone));
      if (adopted.status === "ok") {
        cacheEconomy(uid, adopted.wallet);
        return adopted.wallet;
      }
    }
    // Movements the phone never managed to send are replayed, never invented again.
    const pending = readWalletOutbox(uid);
    if (pending.length > 0) {
      const flushed = await serverWalletApply(pending);
      if (flushed.status === "ok") {
        clearWalletOutbox(uid);
        cacheEconomy(uid, flushed.wallet);
        return flushed.wallet;
      }
    }
    cacheEconomy(uid, remote.wallet);
    return remote.wallet;
  }

  if (phone) {
    cacheEconomy(uid, phone);
    return phone;
  }
  const fresh = legacyDeviceWallet(uid);
  cacheEconomy(uid, fresh);
  return fresh;
}

export async function saveEconomy(uid: string, wallet: Wallet) {
  cacheEconomy(uid, wallet);
  await mergeUserPrefs({ economy: wallet }, uid);
}
