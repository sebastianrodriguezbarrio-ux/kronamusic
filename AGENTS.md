<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Android loads the primary HTTPS domain directly and allows only exact official hosts inside the WebView; keep cleartext disabled to avoid browser handoffs and unencrypted navigation.
- The whole app renders inside `AppShell` (phone frame, header, mini player, bottom nav) mounted in `__root.tsx`; sheets and modals portal into the frame's overlay element so they never escape the phone on desktop.
- App state lives in the client-side `KronaProvider` with seeded mock data; profile, songs and media links additionally sync to Appwrite when signed in.
- Business rules (rewards, costs, limits, upload validation) live as pure functions in `src/lib/krona/rules.ts` with tests beside them, so the UI never hardcodes those numbers.
- Verified and upload quotas remain client-side with no real checkout; Android ads use lazy-loaded AdMob with UMP consent and SDK reward events, never simulated timers. Ad ledger hydration must finish before rewarded ads; persist it in account prefs with an account-scoped local retry backup and serialize prefs writes to avoid profile overwrites. This is not server-verified fraud protection. Shared premium UI is mounted once in AppShell.
- Appwrite is the only backend: email/password accounts, profile and media links in account prefs, tracks in the Appwrite tracks table (cover images in the covers bucket, audio/video only as public links); the SDK loads lazily in the browser via `src/lib/appwrite.ts`, tracks go through `useKronaTracks` (called once in `KronaProvider`), and `src/lib/krona/cloud.ts` maps rows to app songs — because SSR must never touch the SDK and the store is the single source of songs.
- Login is required before entering the app: AppShell renders LoginScreen until there is a signed-in user (skipped in test mode), so no screen needs its own sign-in prompt. Public legal pages (privacy, terms) use the exact allowlist in public-pages.ts; sign-up requires accepting the shared terms text first and render outside the account provider and AppShell, so privacy notices require neither a login nor device permissions.
- Profile achievements are computed from actual songs, duels, membership and streak; shared public profiles and people lists live in `src/components/krona/profiles.tsx` so discovery and follower lists use the same profile view.
- Social data uses Appwrite tables via browser-only `src/lib/krona/social.ts`: public profile payloads omit email/session data, profiles/follows/likes are owner-written, and authors come from row permissions; hydrate per-account state before publishing to avoid overwriting saved follows or clan membership. The existing messages table grants signed-in read and stores direct messages, clan messages and comments distinguished by kind; UI filtering is not a privacy boundary, so do not claim these messages are private.
- Route shared messages through the pure conversation helpers and count comments from the same list used by the sheet, so polling and track refreshes cannot erase counters or route clan messages as DMs.
- Both registration entry points use shared profile fields and a fresh identity factory, so new accounts never inherit cached identities, links or photos from another account.
- Real community and rankings use the registered public directory rather than demo artists; tracks use the owner UID from row permissions, pagination includes all rows, and clan scores are derived from likes of current members rather than stored point totals.
- Store listener metrics in each account's existing likes payload; serialize read-modify-write operations so likes and repeated plays preserve one another, and count real audio progress once per playback cycle rather than button clicks.
- Arena track metadata and duel events reuse the messages payload with kind arena; exclude them from conversations and derive results from Appwrite creation timestamps, so no new tables or client-supplied vote times are needed.
- Arena events are create-only with signed-in read plus the creator's individual read permission (no row update/delete); derive authors from that permission and use deterministic acceptance/vote IDs, so ordinary client writes cannot replace accepted duels or saved votes. Table-wide update/delete permissions must remain disabled in Appwrite.
- Demo audio is decoded and cropped in the browser before upload; store only the resulting segment and its duration, while launch uploads keep the whole media file.
- The studio route mounts the in-app multitrack studio (KronaStudio over src/lib/studio engine) without external BandLab launchers; export hands the mix to StudioExpress via queueStudioPublication so audio never goes to storage before publishing.
- Profiles open from any name/photo via the single ProfileViewerProvider in AppShell (social-ui.tsx); presence is the public profile's lastSeen republished every minute, so online status is approximate and never server-verified.
- Weekly artist stats are stored as per-week counters in each listener's likes payload (pure helpers in rules.ts), so no new tables are needed.
- Juez and weekly clan awards use create-only arena receipts; clan weeks use UTC and the last like's roster. Account prefs hold the wallet and claimed receipts with a scoped retry cache, preventing repeat credits on reload. Client accounting is not server-verified fraud protection.
- Notifications are derived client-side in one Notifications component (AppShell) from growth in followers, likes, unread messages and Juez reactions, using Capacitor LocalNotifications on Android; there is no server push, so they only fire while the app is running.
- Safety prefs hydrate first; bilateral block/reset tokens invalidate follows without editing others' rows. Serialize profile writes; songs stay public. Reports use email, not isolation.
- Song shares use the index route's validated song search parameter; discovery matching is shared and accent-insensitive to keep links and search consistent.
- WelcomeSheet runs once per account inside the AppShell overlay; store imagery uses actual UI captures, never fabricated screens.

- Native feed ads use the app-owned Capacitor plugin source under native/android, copied and registered by the APK workflow; keep UMP gating, SDK-rendered assets, exact slot positioning and disposal so ads never fake impressions or cover app controls.
