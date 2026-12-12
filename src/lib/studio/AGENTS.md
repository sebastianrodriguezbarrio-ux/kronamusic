# Studio boundaries
- Use mastering.ts for the shared live/export final bus so EQ and presets remain identical.
- The library holds account-scoped device-only final WAV/MP3 mixes in IndexedDB, not separate multitrack sessions; never upload before publishing.
- Debounce tuning, preserve current playback during analysis, and disconnect old track/master chains to avoid accumulated effects.
