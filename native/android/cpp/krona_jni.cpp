// Doorway between KronaNative.java and the C++ engine. Every entry point is defensive:
// a bad handle or argument returns "no" instead of crashing the app.
#include <jni.h>
#include <memory>
#include <mutex>
#include <new>
#include <string>
#include "krona_fx.h"
#include "krona_studio.h"
#include "krona_take.h"

namespace {

std::mutex gTakeLock;
std::unique_ptr<krona::TakeEngine> gTake;
std::mutex gJobLock;
krona::StudioJob gJob;

std::string text(JNIEnv* env, jstring value) {
    if (!value) return std::string();
    const char* chars = env->GetStringUTFChars(value, nullptr);
    std::string out(chars ? chars : "");
    if (chars) env->ReleaseStringUTFChars(value, chars);
    return out;
}

}  // namespace

extern "C" {

JNIEXPORT jint JNICALL Java_com_kronamusic_app_KronaNative_abiVersion(JNIEnv*, jclass) { return 2; }

// ---- Effects ----

/** `params`: gate, saturation, phone, deess, low, mid, high, comp, limit, delayTime, delayFeedback, delayMix. */
JNIEXPORT jlong JNICALL Java_com_kronamusic_app_KronaNative_fxCreate(JNIEnv* env, jclass, jint rate, jdoubleArray params) {
    if (!params || env->GetArrayLength(params) != 12 || !krona::TrackFx::validRate(rate)) return 0;
    jdouble p[12];
    env->GetDoubleArrayRegion(params, 0, 12, p);
    krona::FxSettings s;
    s.gate = p[0]; s.saturation = p[1]; s.phone = p[2]; s.deess = p[3]; s.low = p[4]; s.mid = p[5]; s.high = p[6];
    s.comp = p[7]; s.limit = p[8]; s.delayTime = p[9]; s.delayFeedback = p[10]; s.delayMix = p[11];
    return reinterpret_cast<jlong>(new (std::nothrow) krona::TrackFx(rate, s));
}

JNIEXPORT jboolean JNICALL Java_com_kronamusic_app_KronaNative_fxProcess(JNIEnv* env, jclass, jlong handle, jfloatArray samples) {
    if (!handle || !samples) return JNI_FALSE;
    const jsize count = env->GetArrayLength(samples);
    if (count % 2 != 0) return JNI_FALSE;
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return JNI_FALSE;
    reinterpret_cast<krona::TrackFx*>(handle)->process(data, static_cast<size_t>(count));
    env->ReleaseFloatArrayElements(samples, data, 0);
    return JNI_TRUE;
}

JNIEXPORT void JNICALL Java_com_kronamusic_app_KronaNative_fxDestroy(JNIEnv*, jclass, jlong handle) {
    delete reinterpret_cast<krona::TrackFx*>(handle);
}

// ---- Prepared tracks: K-Tune, track effects, Wide and Space in one pass ----

JNIEXPORT jboolean JNICALL Java_com_kronamusic_app_KronaNative_jobBegin(JNIEnv*, jclass, jint id, jint rate, jint channels, jint frames) {
    std::lock_guard<std::mutex> guard(gJobLock);
    return gJob.begin(id, rate, channels, frames) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL Java_com_kronamusic_app_KronaNative_jobAppend(JNIEnv* env, jclass, jint id, jfloatArray samples) {
    if (!samples) return JNI_FALSE;
    const jsize count = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return JNI_FALSE;
    bool ok = false;
    try {
        std::lock_guard<std::mutex> guard(gJobLock);
        ok = gJob.append(id, data, static_cast<size_t>(count));
    } catch (...) { ok = false; }
    env->ReleaseFloatArrayElements(samples, data, JNI_ABORT);
    return ok ? JNI_TRUE : JNI_FALSE;
}

/** Frames of the result; -1 = the take is not held here (send it again); -2 = refused. */
JNIEXPORT jlong JNICALL Java_com_kronamusic_app_KronaNative_jobRun(
    JNIEnv* env, jclass, jint id, jint rate, jint channels, jint frames, jdoubleArray params) {
    if (!params) return -2;
    const jsize count = env->GetArrayLength(params);
    if (count != 23 && count != krona::StudioJob::PARAMS) return -2;
    jdouble p[krona::StudioJob::PARAMS] = {0};
    env->GetDoubleArrayRegion(params, 0, count, p);
    try {
        std::lock_guard<std::mutex> guard(gJobLock);
        return gJob.run(id, rate, channels, frames, p, count);
    } catch (...) { return -2; }
}

JNIEXPORT jboolean JNICALL Java_com_kronamusic_app_KronaNative_jobRead(JNIEnv* env, jclass, jint id, jint offset, jfloatArray dest) {
    if (!dest) return JNI_FALSE;
    const jsize count = env->GetArrayLength(dest);
    if (count % 2 != 0) return JNI_FALSE;
    jfloat* data = env->GetFloatArrayElements(dest, nullptr);
    if (!data) return JNI_FALSE;
    bool ok;
    {
        std::lock_guard<std::mutex> guard(gJobLock);
        ok = gJob.read(id, offset, data, static_cast<size_t>(count) / 2);
    }
    env->ReleaseFloatArrayElements(dest, data, ok ? 0 : JNI_ABORT);
    return ok ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL Java_com_kronamusic_app_KronaNative_jobClear(JNIEnv*, jclass) {
    std::lock_guard<std::mutex> guard(gJobLock);
    gJob.clear();
}

// ---- Takes ----

JNIEXPORT jboolean JNICALL Java_com_kronamusic_app_KronaNative_takeStart(
    JNIEnv* env, jclass, jstring backing, jint channels, jlong startMs, jint bpm, jstring output, jint mic) {
    std::lock_guard<std::mutex> guard(gTakeLock);
    if (gTake && gTake->active()) return JNI_FALSE;
    gTake.reset(new (std::nothrow) krona::TakeEngine());
    if (!gTake) return JNI_FALSE;
    if (!gTake->start(text(env, backing), channels, startMs, bpm, text(env, output), mic)) { gTake.reset(); return JNI_FALSE; }
    return JNI_TRUE;
}

/** Returns { audio bytes, latency ms, measured (0/1), microphone source, gaps }. */
JNIEXPORT jdoubleArray JNICALL Java_com_kronamusic_app_KronaNative_takeStop(JNIEnv* env, jclass) {
    krona::TakeInfo info;
    {
        std::lock_guard<std::mutex> guard(gTakeLock);
        if (gTake) { info = gTake->stop(); gTake.reset(); }
    }
    const jdouble values[5] = {static_cast<jdouble>(info.dataBytes), info.latencyMs, info.measured ? 1.0 : 0.0,
                               static_cast<jdouble>(info.source), static_cast<jdouble>(info.gaps)};
    jdoubleArray out = env->NewDoubleArray(5);
    if (out) env->SetDoubleArrayRegion(out, 0, 5, values);
    return out;
}

/** Returns { level 0..1, elapsed ms, microphone lost (0/1) } for the meter while recording. */
JNIEXPORT jdoubleArray JNICALL Java_com_kronamusic_app_KronaNative_takeMeter(JNIEnv* env, jclass) {
    jdouble values[3] = {0, 0, 0};
    {
        std::lock_guard<std::mutex> guard(gTakeLock);
        if (gTake) { values[0] = gTake->level(); values[1] = static_cast<jdouble>(gTake->elapsedMs()); values[2] = gTake->micLost() ? 1.0 : 0.0; }
    }
    jdoubleArray out = env->NewDoubleArray(3);
    if (out) env->SetDoubleArrayRegion(out, 0, 3, values);
    return out;
}

}  // extern "C"
