package com.kronamusic.app;

/**
 * C++ audio engine (native/android/cpp, built into libkrona_audio.so with Oboe).
 * When the library is missing or fails to load, AVAILABLE is false and the plugin keeps
 * using the Java engine, so an install never loses recording or effects.
 */
final class KronaNative {
    static final boolean AVAILABLE;
    static {
        boolean ok = false;
        try {
            System.loadLibrary("krona_audio");
            ok = abiVersion() == 2;
        } catch (Throwable ignored) {
            // Sin la librería: se usa el motor en Java.
        }
        AVAILABLE = ok;
    }
    private KronaNative() {}

    static native int abiVersion();

    /** params: gate, saturation, phone, deess, low, mid, high, comp, limit, delayTime, delayFeedback, delayMix. 0 = failed. */
    static native long fxCreate(int sampleRate, double[] params);
    static native boolean fxProcess(long handle, float[] interleavedStereo);
    static native void fxDestroy(long handle);

    /** One prepared track (K-Tune, the eight effects, Wide and Space). The take stays in the engine between renders. */
    static native boolean jobBegin(int id, int sampleRate, int channels, int frames);
    static native boolean jobAppend(int id, float[] interleaved);
    /** params: see krona_studio.h. Frames of the result, -1 = take not held (send it again), -2 = refused. */
    static native long jobRun(int id, int sampleRate, int channels, int frames, double[] params);
    static native boolean jobRead(int id, int offsetFrames, float[] interleavedStereoOut);
    static native void jobClear();

    /** mic: 0 standard, 1 video (camcorder), 2 unprocessed. */
    static native boolean takeStart(String backingPcmPath, int channels, long startMs, int bpm, String outputWavPath, int mic);
    /** { audio bytes, latency ms, measured 0/1, microphone source 0..3, gaps }. */
    static native double[] takeStop();
    /** { level 0..1, elapsed ms, microphone lost 0/1 }. */
    static native double[] takeMeter();
}
