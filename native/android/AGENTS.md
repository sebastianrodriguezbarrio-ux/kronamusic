# native/android

- The studio's real-time audio (takes and the eight track effects) runs in C++ under `cpp/`, built by the APK workflow into `libkrona_audio.so` with Oboe from Gradle prefab; `KronaNative.AVAILABLE` gates every call and the Java engine (`KronaAudioEngine`, `KronaTrackFx`) stays as the fallback — because a phone or build without the library must still record and process.
- Audio callbacks only touch memory: disk, locks and allocation belong to the disk thread through the lock-free queues in `krona_ring.h` — because any wait inside a callback is an audible dropout.
- `cpp/krona_fx.h` and `KronaTrackFx.java` must produce the same samples; change both together and keep `tests/krona_cpp_test.cpp` and `tests/KronaTrackFxTest.java` in step. No `-ffast-math`.
- Headers other than `krona_take.*` and `krona_jni.cpp` stay free of Android includes so the tests build with a desktop compiler.
