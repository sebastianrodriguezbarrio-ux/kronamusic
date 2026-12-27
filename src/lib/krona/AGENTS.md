# Offline boundaries
- Derive Para Ti recommendations from only the hydrated account's existing play counters using pure rules; preserve active promotions and do not introduce external profiling or new tables.
- Use the single guarded PWA registrar for generated app-shell caching; never register in previews or cache Appwrite APIs, because cached HTML must not replace authentication.
- Account-scoped offline snapshots are read-only display data without credentials; revalidate the real account on reconnection and reject network actions before changing state or spending currency, because offline copies are not authorization.
- Store collaboration credits in the uploader-authored arena track metadata and derive artist totals from the single shared song; preserve uploader-only deletion/Juez ownership and record a listener play once while crediting every participant, because collaboration must not duplicate songs or change account permissions.- Global like rewards are idempotent `glike:` receipts settled into the prefs wallet and likes cannot be removed, so reloads or polling never pay twice.
- Liga entries live in account prefs (with a scoped local copy) and are checked by pure season rules; only songs created after entry qualify, because existing tracks must not compete.
- Public Liga boards and the hall of fame derive from create-only arena events (action liga-entry, one deterministic ID per account and season) scored by current song likes, so no new tables or stored winners are needed; this is not server-verified.
- Liga section-winner prizes are idempotent `liga-win:<season>:<section>` receipts settled with like receipts after a season ends, so reloads never pay twice; not server-verified.

## KRONES wallet
- Keep the wallet append-only in `wallet.ts`: the balance is always derived from the movement log, never stored, and every credit or debit carries a deterministic id so polling and reloads cannot pay it twice.
- The cloud copy is authoritative on load; a local copy may only add movements it never managed to sync, never replace the balance, because an edited phone copy is not authorization.
- Legacy `{ balance, claimed }` prefs migrate by folding the old balance into a baseline entry, so existing accounts keep their Krones and already-applied receipts are never repaid.
- The KRONES server function in `functions/krona-wallet` decides every movement: the phone sends only a reason and a key, while the amount, the limits and the like verification live in the function, and its log is the only balance the app shows.
- When the function ID is not pasted in `APPWRITE_CONFIG.walletFunctionId` or the server cannot answer, the app falls back to the local append-only wallet; movements that never reached the server queue in an outbox and are replayed, never re-invented.
- The server still pays `juez_like`, `clan_win` and `liga_win` once per id without checking they happened, and the one-time migration adopts whatever balance the account already had, so this is not server-verified fraud protection end to end.
