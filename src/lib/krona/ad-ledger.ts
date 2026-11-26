import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { AD_REWARD_DAILY_LIMIT, dayKey, rollRewardAds, type RewardAdState } from "./rules";

export function emptyAdLedger(now = Date.now()): RewardAdState {
  return { day: dayKey(new Date(now)), count: 0, lastAt: null, windowStartedAt: null };
}

export function parseAdLedger(value: unknown, now: number): RewardAdState {
  if (!value || typeof value !== "object") return emptyAdLedger(now);
  const s = value as Partial<RewardAdState>;
  if (
    typeof s.count !== "number" ||
    !Number.isInteger(s.count) ||
    s.count < 0 ||
    s.count > AD_REWARD_DAILY_LIMIT ||
    (s.lastAt !== null && (typeof s.lastAt !== "number" || !Number.isFinite(s.lastAt))) ||
    (s.count > 0 && s.lastAt === null)
  )
    return emptyAdLedger(now);
  return rollRewardAds(
    {
      day: typeof s.day === "string" ? s.day : dayKey(new Date(now)),
      count: s.count,
      lastAt: s.lastAt ?? null,
      windowStartedAt:
        typeof s.windowStartedAt === "number" && Number.isFinite(s.windowStartedAt)
          ? s.windowStartedAt
          : (s.lastAt ?? null),
    },
    now,
  );
}

export function cacheAdLedger(uid: string, state: RewardAdState): void {
  try {
    localStorage.setItem(`krona_reward_ads_${uid}`, JSON.stringify(state));
  } catch {
    /* Cloud remains authoritative. */
  }
}

export async function loadAdLedger(uid: string): Promise<RewardAdState> {
  const prefs = await getUserPrefs();
  const cloud = parseAdLedger(prefs["rewardAds"], Date.now());
  let cached = emptyAdLedger();
  try {
    cached = parseAdLedger(
      JSON.parse(localStorage.getItem(`krona_reward_ads_${uid}`) ?? "null"),
      Date.now(),
    );
  } catch {}
  // Retain completed views cached before a failed network save, never another account's views.
  const state = cached.count > cloud.count ? cached : cloud;
  cacheAdLedger(uid, state);
  return state;
}

export async function saveAdLedger(state: RewardAdState): Promise<void> {
  await mergeUserPrefs({ rewardAds: state });
}
