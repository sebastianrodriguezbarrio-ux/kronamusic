# Studio boundaries
- Use mastering.ts for the shared live/export final bus so EQ and presets remain identical.
- The library holds account-scoped device-only final WAV/MP3 mixes in IndexedDB, not separate multitrack sessions; never upload before publishing.
- Debounce tuning, preserve current playback during analysis, and disconnect old track/master chains to avoid accumulated effects.

- Track FX use independent value-preserving bypass and the shared live/export chain; gate runs in the audio thread.
- Tuning swaps only voice sources against the existing clock with short crossfades; never tune the instrumental or restart other sources for FX edits.
- Personal presets use account-scoped device-only IndexedDB and include FX/bypass/key/scale; browser storage is read only after mounting.
- Studio selectors portal into AppShell overlay; library audio object URLs live until their Blob changes or unmounts, not until each render.
- Fresh takes get an 80 Hz low-cut, AGC off and one flat gain from `takeGain` in micSetup.ts (towards -6 dB, at most +18 dB, plus the artist's input gain; never a filter, so each voice keeps its lows and highs); track/master limiters keep a -1.5 dB ceiling and autotune crossfades ~6 ms at voiced edges, to avoid clicks and clipping. Native downloads write to Documents/KRONA via @capacitor/filesystem because the WebView blocks blob: downloads.
- Fresh takes drop the head measured by latency.ts (playback start delay + device latency) so they land on the beat; a newer tuning job aborts the previous worker.
- Effect faceplates (StudioFaceplates.tsx) only draw and edit the existing TrackFx values; the transport lives in the studio footer, outside the scroll area.
- In the Android app, Record goes through the KronaStudioAudio plugin (native/android, bridged by nativeTake.ts): the other tracks are rendered once and sent as PCM, the engine plays them and records the mic outside the WebView, and the take returns in chunks with its measured head; any engine failure falls back to the browser recorder, so old installs keep working.

- Android EQ/Gate/S-Clean/CL-Tube/Wall/Heat/Radio/Echo use KronaTrackFx via serialized float-PCM nativeFx.ts jobs; share prepared buffers across live/export/record backing, bypass only baked modules and retain tuning/Wide/Space/master and capability-based web fallback, because old APKs must not lose effects. Java DSP tests: compile KronaTrackFx.java with tests/KronaTrackFxTest.java and run com.kronamusic.app.KronaTrackFxTest.
- With the C++ engine (`fxCapabilities().job === 1`) `prepareNativeTrack` bakes K-Tune, the eight effects, Wide and Space into one buffer from the raw take (the engine keeps the take between renders); the web chain then only applies volume, pan and master with its limiter opened, and never builds the browser reverb. Any failure or older install returns null and the previous tuning + chain path runs unchanged.
- The studio microphone (standard, video or unprocessed) and the input gain are one device-wide choice in micSetup.ts, tried and saved in StudioMicSetup (first studio visit, later Perfil → Configuración) and sent with every native take; the question appears only when `fxCapabilities().mic === 1`, because an older APK ignores the choice.
