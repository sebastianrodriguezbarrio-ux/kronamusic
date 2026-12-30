// One prepared track, start to finish, outside the WebView: K-Tune -> the eight track effects ->
// Wide and Space. The take stays here between renders, so moving a knob only re-runs the maths
// instead of sending the audio again, and the pitch analysis is done once per take.
// Header-only, no Android headers.
#pragma once
#include <cstddef>
#include <new>
#include <vector>
#include "krona_fx.h"
#include "krona_space.h"
#include "krona_tune.h"
#include "krona_noise.h"

namespace krona {

class StudioJob {
public:
    static constexpr int PARAMS = 24;
    /** Starts receiving a take. Replaces whatever take was held before. */
    bool begin(int newId, int newRate, int newChannels, long long newFrames) {
        clear();
        if (!TrackFx::validRate(newRate) || (newChannels != 1 && newChannels != 2) || newFrames <= 0 || newFrames > static_cast<long long>(newRate) * 60 * 15) return false;
        try { src.reserve(static_cast<size_t>(newFrames) * static_cast<size_t>(newChannels)); } catch (const std::bad_alloc&) { return false; }
        id = newId; rate = newRate; channels = newChannels; frames = static_cast<size_t>(newFrames);
        return true;
    }
    bool append(int forId, const float* data, size_t count) {
        if (forId != id || !data || src.size() + count > frames * static_cast<size_t>(channels)) return false;
        src.insert(src.end(), data, data + count);
        return true;
    }
    bool holds(int forId, int forRate, int forChannels, long long forFrames) const {
        return id >= 0 && forId == id && forRate == rate && forChannels == channels && forFrames == static_cast<long long>(frames) && src.size() == frames * static_cast<size_t>(channels);
    }
    /** params: strength, shift, key, scale, [12 track effects], wide, short, long, pre, cut, duck, tail frames.
     *  Returns the frames of the result, -1 when this take is not held (send it again), -2 on bad input. */
    long long run(int forId, int forRate, int forChannels, long long forFrames, const double* p, int count) {
        if (!holds(forId, forRate, forChannels, forFrames)) return -1;
        if (!p || (count != PARAMS && count != 23)) return -2;
        for (int i = 0; i < count; i++) if (!std::isfinite(p[i])) return -2;
        const size_t tail = static_cast<size_t>(fxClamp(p[22], 0, rate * 6.0));
        const size_t total = frames + tail;
        try {
            if (out.size() != total * 2) out.resize(total * 2);
            std::fill(out.begin(), out.end(), 0.f);
            const double noiseAmount = count == PARAMS ? fxClamp(p[23], 0, 1) : 0;
            if (noiseAmount > 0 && noiseAmount != cleanedAmount) {
                cleanedSrc = reduceNoise(src.data(), frames, channels, noiseAmount); cleanedAmount = noiseAmount;
            }
            const auto& cleaned = noiseAmount > 0 ? cleanedSrc : src;
            if (noiseAmount != mappedNoise) { mapped = false; mappedNoise = noiseAmount; }
            const bool tuning = p[0] > 0 || p[1] != 0;
            if (tuning) {
                // One voice in, one voice out: both sides get the same tuned voice.
                if (!mapped) {
                    mono.resize(frames);
                    for (size_t i = 0; i < frames; i++) mono[i] = channels == 2 ? cleaned[i * 2] / 2 + cleaned[i * 2 + 1] / 2 : cleaned[i];
                    map = analyzeVoice(mono.data(), frames, rate);
                    mapped = true;
                }
                TuneSettings t; t.strength = p[0]; t.shift = p[1]; t.key = static_cast<int>(p[2]); t.scale = static_cast<int>(p[3]);
                const std::vector<float> tuned = tuneVoice(mono.data(), frames, rate, t, map);
                for (size_t i = 0; i < frames; i++) out[i * 2] = out[i * 2 + 1] = tuned[i];
            } else {
                for (size_t i = 0; i < frames; i++) { out[i * 2] = cleaned[i * static_cast<size_t>(channels)]; out[i * 2 + 1] = cleaned[i * static_cast<size_t>(channels) + static_cast<size_t>(channels) - 1]; }
            }
            FxSettings f;
            f.gate = p[4]; f.saturation = p[5]; f.phone = p[6]; f.deess = p[7]; f.low = p[8]; f.mid = p[9]; f.high = p[10];
            f.comp = p[11]; f.limit = p[12]; f.delayTime = p[13]; f.delayFeedback = p[14]; f.delayMix = p[15];
            TrackFx(rate, f).process(out.data(), out.size());
            SpaceSettings s;
            s.wide = p[16]; s.shortSend = p[17]; s.longSend = p[18]; s.pre = p[19]; s.cut = p[20]; s.duck = p[21];
            applySpace(out.data(), total, rate, s);
        } catch (const std::bad_alloc&) { out.clear(); out.shrink_to_fit(); return -2; }
        return static_cast<long long>(total);
    }
    /** Copies `count` frames of the last result as interleaved stereo. */
    bool read(int forId, long long offset, float* dst, size_t count) const {
        if (forId != id || !dst || offset < 0 || (static_cast<size_t>(offset) + count) * 2 > out.size()) return false;
        std::copy(out.begin() + offset * 2, out.begin() + (offset + static_cast<long long>(count)) * 2, dst);
        return true;
    }
    void clear() {
        id = -1; rate = 0; channels = 0; frames = 0; mapped = false;
        std::vector<float>().swap(src); std::vector<float>().swap(out); std::vector<float>().swap(cleanedSrc); std::vector<float>().swap(mono); cleanedAmount = -1; mappedNoise = -1; map = VoiceMap();
    }
private:
    int id = -1, rate = 0, channels = 0;
    size_t frames = 0;
    bool mapped = false;
    double mappedNoise = -1;
    double cleanedAmount = -1;
    std::vector<float> cleanedSrc, mono;
    std::vector<float> src, out;
    VoiceMap map;
};

}  // namespace krona
