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
            ok = abiVersion() == 1;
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

    static native boolean takeStart(String backingPcmPath, int channels, long startMs, int bpm, String outputWavPath);
    /** { audio bytes, latency ms, measured 0/1, microphone source 0..2, gaps }. */
    static native double[] takeStop();
    /** { level 0..1, elapsed ms, microphone lost 0/1 }. */
    static native double[] takeMeter();
}
