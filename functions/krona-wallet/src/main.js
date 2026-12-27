// KRONA wallet server.
//
// This is the only place where KRONES balances are decided. The phone never sends
// an amount: it sends a reason, and the reason's amount, limits and verification
// live here. The wallet log is written by this function alone, so an edited copy
// of the app on a phone cannot invent Krones.
import * as sdk from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
const PROJECT = process.env.APPWRITE_FUNCTION_PROJECT_ID;
const ENV_KEY = process.env.APPWRITE_FUNCTION_API_KEY;

const DATABASE_ID = process.env.KRONA_DATABASE_ID || "6b04ce38002593a5f56a";
const WALLET_TABLE_ID = process.env.KRONA_WALLET_TABLE_ID || "6b318e6f6b9013b59716";
const LIKES_TABLE_ID = process.env.KRONA_LIKES_TABLE_ID || "6b0785350006e2a2e0e6";
const TRACKS_TABLE_ID = process.env.KRONA_TRACKS_TABLE_ID || "6b04ce74001cc02b3b6c";

const STARTING_KRONES = 450;
const MAX_ENTRY_AMOUNT = 100_000;
const MAX_WALLET_BALANCE = 10_000_000;
const MAX_WALLET_ENTRIES = 2_000;
const BASELINE_ID = "baseline";
const DAY_MS = 86_400_000;
const MAX_REQUESTS = 50;
const MAX_KEY_LENGTH = 200;
/**
 * Accounts registered before this moment may adopt the balance they already had, once.
 * Any account created later starts at the normal balance, whatever its phone claims.
 */
const MIGRATION_CUTOFF_MS = Date.parse("2026-12-27T22:30:00.000Z");

/** Every reason the app may ask for. The amount is fixed here, never sent by the phone. */
const CATALOG = {
  ad: { amount: 100, limit: { count: 5, windowMs: DAY_MS } },
  external_listen: { amount: 25, limit: { count: 6, windowMs: DAY_MS } },
  duel_vote: { amount: 5 },
  like: { amount: 25, verify: "like" },
  juez_like: { amount: 10 },
  verified: { amount: 50_000 },
  clan_win: { amount: 5_000 },
  liga_win: { amount: 10_000 },
  boost: { amount: -100 },
  liga_entry: { amount: -1_000 },
  juez_entry: { amount: -2_000 },
  juez_refund: { amount: 2_000 },
};

const TablesDBClass = sdk.TablesDB ?? sdk.Databases;

function balanceOf(entries) {
  const total = STARTING_KRONES + entries.reduce((sum, e) => sum + e.amount, 0);
  return Math.min(MAX_WALLET_BALANCE, Math.max(0, Math.trunc(total)));
}

/** Folds the oldest movements so the log never grows without bound. */
function compact(entries) {
  const baseline = entries.find((e) => e.id === BASELINE_ID);
  const rest = entries.filter((e) => e.id !== BASELINE_ID);
  if (rest.length <= MAX_WALLET_ENTRIES) return entries;
  const cut = rest.length - MAX_WALLET_ENTRIES;
  const folded = rest.slice(0, cut).reduce((sum, e) => sum + e.amount, 0);
  return [{ id: BASELINE_ID, amount: (baseline?.amount ?? 0) + folded, at: 0 }, ...rest.slice(cut)];
}

function validEntry(value) {
  if (!value || typeof value !== "object") return null;
  const id = value.id;
  const amount = value.amount;
  if (typeof id !== "string" || id.length === 0 || id.length > 240) return null;
  // The baseline folds a whole history, so it may be as large as a full balance.
  const cap = id === BASELINE_ID ? MAX_WALLET_BALANCE : MAX_ENTRY_AMOUNT;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || Math.abs(amount) > cap) return null;
  const at = typeof value.at === "number" && Number.isSafeInteger(value.at) ? value.at : 0;
  return { id, amount, at };
}

async function readWallet(db, uid) {
  try {
    const row = await db.getRow({ databaseId: DATABASE_ID, tableId: WALLET_TABLE_ID, rowId: uid });
    const parsed = JSON.parse(String(row["payload"]));
    const entries = Array.isArray(parsed?.entries) ? parsed.entries.map(validEntry).filter(Boolean) : [];
    const seen = new Set();
    const unique = entries.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
    return { entries: compact(unique), revision: Number(parsed?.revision) || 0 };
  } catch (error) {
    if (error?.code !== 404) throw error;
    return { entries: [], revision: 0 };
  }
}

async function writeWallet(db, uid, wallet) {
  const args = { databaseId: DATABASE_ID, tableId: WALLET_TABLE_ID, rowId: uid, data: { payload: JSON.stringify(wallet) } };
  try {
    await db.updateRow(args);
  } catch (error) {
    if (error?.code !== 404) throw error;
    await db.createRow(args);
  }
}

/** The owner of a row is the user holding its update permission. */
function ownerOf(row) {
  const permissions = Array.isArray(row?.$permissions) ? row.$permissions : [];
  return permissions.map((p) => (String(p).match(/update\("user:([^"]+)/) ?? [])[1]).find(Boolean) ?? null;
}

/**
 * A like only pays when the listener really liked the song (their own row says so)
 * and the song really belongs to the account asking to be paid.
 */
async function verifyLike(db, uid, key) {
  const [songId, listenerUid] = String(key).split(":");
  if (!songId || !listenerUid || songId.length > MAX_KEY_LENGTH || listenerUid.length > MAX_KEY_LENGTH) return false;
  if (listenerUid === uid) return false;
  try {
    const row = await db.getRow({ databaseId: DATABASE_ID, tableId: LIKES_TABLE_ID, rowId: listenerUid });
    const payload = JSON.parse(String(row["payload"]));
    if (!Array.isArray(payload?.songIds) || !payload.songIds.includes(songId)) return false;
    const track = await db.getRow({ databaseId: DATABASE_ID, tableId: TRACKS_TABLE_ID, rowId: songId });
    return ownerOf(track) === uid;
  } catch {
    return false;
  }
}

async function applyRequests(db, uid, requests) {
  const wallet = await readWallet(db, uid);
  const ids = new Set(wallet.entries.map((e) => e.id));
  const results = [];

  for (const raw of requests.slice(0, MAX_REQUESTS)) {
    const action = typeof raw?.action === "string" ? raw.action : "";
    const key = typeof raw?.key === "string" ? raw.key : "";
    const spec = CATALOG[action];
    if (!spec || key.length === 0 || key.length > MAX_KEY_LENGTH) {
      results.push({ action, key, ok: false, error: "invalid" });
      continue;
    }
    const id = `${action}:${key}`;
    if (ids.has(id)) {
      results.push({ action, key, ok: true, skipped: true });
      continue;
    }
    if (spec.limit) {
      const cutoff = Date.now() - spec.limit.windowMs;
      const used = wallet.entries.filter((e) => e.id.startsWith(`${action}:`) && e.at >= cutoff).length;
      if (used >= spec.limit.count) {
        results.push({ action, key, ok: false, error: "limit" });
        continue;
      }
    }
    if (spec.verify === "like" && !(await verifyLike(db, uid, key))) {
      results.push({ action, key, ok: false, error: "unverified" });
      continue;
    }
    if (spec.amount < 0 && balanceOf(wallet.entries) + spec.amount < 0) {
      results.push({ action, key, ok: false, error: "funds" });
      continue;
    }
    wallet.entries.push({ id, amount: spec.amount, at: Date.now() });
    ids.add(id);
    results.push({ action, key, ok: true, amount: spec.amount });
  }

  wallet.entries = compact(wallet.entries);
  wallet.revision += 1;
  await writeWallet(db, uid, wallet);
  return { wallet, balance: balanceOf(wallet.entries), results };
}

function header(req, name) {
  const headers = req.headers ?? {};
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) return headers[key];
  }
  return "";
}

function reply(res, payload) {
  return res.json(payload);
}

export default async ({ req, res }) => {
  if (!WALLET_TABLE_ID) return reply(res, { ok: false, error: "not_configured" });

  // Appwrite adds the caller's own token to every signed-in execution; it is checked
  // against the account service below, so a made-up value identifies nobody.
  const jwt = header(req, "x-appwrite-user-jwt") || header(req, "x-appwrite-jwt");
  if (!jwt) return reply(res, { ok: false, error: "unauthorized" });
  const KEY = header(req, "x-appwrite-key") || ENV_KEY;
  if (!KEY) return reply(res, { ok: false, error: "not_configured" });

  let uid;
  let registeredAt = Number.NaN;
  try {
    const jwtClient = new sdk.Client().setEndpoint(ENDPOINT).setProject(PROJECT).setJWT(jwt);
    const me = await new sdk.Account(jwtClient).get();
    uid = me.$id;
    registeredAt = Date.parse(me.$createdAt);
  } catch {
    return reply(res, { ok: false, error: "unauthorized" });
  }

  const admin = new sdk.Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
  const db = new TablesDBClass(admin);

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body || "{}"); } catch { body = {}; }
  }
  if (!body || typeof body !== "object") body = {};

  try {
    if (body.action === "migrate") {
      // One-time adoption of a balance the account already had before this server existed.
      const existing = await readWallet(db, uid);
      if (existing.entries.length > 0) {
        return reply(res, { ok: true, wallet: existing, balance: balanceOf(existing.entries) });
      }
      const claimed = Number(body.balance);
      if (!Number.isSafeInteger(claimed) || claimed < 0 || claimed > MAX_WALLET_BALANCE) {
        return reply(res, { ok: false, error: "invalid" });
      }
      const mayAdopt = Number.isFinite(registeredAt) && registeredAt < MIGRATION_CUTOFF_MS;
      const balance = mayAdopt ? claimed : STARTING_KRONES;
      const next = { entries: [{ id: BASELINE_ID, amount: balance - STARTING_KRONES, at: 0 }], revision: 1 };
      await writeWallet(db, uid, next);
      return reply(res, { ok: true, wallet: next, balance: balanceOf(next.entries) });
    }
    if (body.action === "get") {
      const wallet = await readWallet(db, uid);
      return reply(res, { ok: true, wallet, balance: balanceOf(wallet.entries) });
    }
    if (body.action === "apply") {
      const requests = Array.isArray(body.requests) ? body.requests : [];
      const { wallet, balance, results } = await applyRequests(db, uid, requests);
      return reply(res, { ok: true, wallet, balance, results });
    }
    return reply(res, { ok: false, error: "unknown_action" });
  } catch (error) {
    return reply(res, { ok: false, error: "server_error", message: String(error?.message ?? error) });
  }
};
