// KRONA K-Tune in C++: the same detector (YIN on decimated frames), pitch marks and
// pitch-synchronous overlap-add as src/lib/studio/autotune.ts, step for step, so a take
// sounds the same whichever engine tunes it. Header-only, no Android headers.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace krona {

/** What the singer sang: pitch per frame and the pitch marks. Depends only on the audio. */
struct VoiceMap { std::vector<float> med; std::vector<int> marks; };
/** scale: 0 chromatic, 1 major, 2 minor. strength 0..1, shift in semitones. */
struct TuneSettings { int key = 0; int scale = 0; double strength = 1; double shift = 0; };

namespace tune_detail {
const int SIZE = 2048, HOP = 512, DEC = 4;
const double PI = 3.14159265358979323846;
inline double jsRound(double x) { return std::floor(x + 0.5); }

/** YIN as in the web detector: 32-bit accumulators on purpose, to land on the same pitch. */
inline double detectPitch(const float* buf, int n, double rate, std::vector<float>& yin) {
    double power = 0;
    for (int i = 0; i < n; i++) power += static_cast<double>(buf[i]) * buf[i];
    if (std::sqrt(power / n) < 0.01) return 0;
    int size = 1; while (size < n) size *= 2; size /= 2;
    const int len = size / 2;
    if (len < 3) return 0;
    yin.assign(static_cast<size_t>(len), 0.f);
    for (int t = 1; t < len; t++) {
        float acc = 0;
        for (int i = 0; i < len; i++) { const double d = static_cast<double>(buf[i]) - buf[i + t]; acc = static_cast<float>(acc + d * d); }
        yin[t] = acc;
    }
    yin[0] = 1; yin[1] = 1;
    double running = 0;
    for (int t = 1; t < len; t++) { running += yin[t]; yin[t] = static_cast<float>(yin[t] * (t / running)); }
    const double threshold = 0.12;
    int tau = 2;
    for (; tau < len; tau++) {
        if (yin[tau] < threshold) { while (tau + 1 < len && yin[tau + 1] < yin[tau]) tau++; break; }
    }
    if (tau == len || !(yin[tau] < threshold)) return 0;
    if (1.0 - yin[tau] < 0.1) return 0;
    const int x0 = tau - 1, x2 = tau + 1 < len ? tau + 1 : tau;
    double better;
    if (x2 == tau) better = yin[tau] <= yin[x0] ? tau : x0;
    else { const double s0 = yin[x0], s1 = yin[tau], s2 = yin[x2]; better = tau + (s2 - s0) / (2 * (2 * s1 - s2 - s0)); }
    const double hz = rate / better;
    return std::isfinite(hz) ? hz : 0;
}
inline double frameFreq(const std::vector<float>& med, double pos) {
    if (med.empty()) return 0;
    const double at = std::max(0.0, std::min(static_cast<double>(med.size() - 1), jsRound((pos - SIZE / 2) / HOP)));
    const double v = med[static_cast<size_t>(at)];
    return v >= 70 && v <= 1000 ? v : 0;
}
inline double snapFrequency(double freq, int key, int scale) {
    static const int CHROMATIC[] = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, MAJOR[] = {0, 2, 4, 5, 7, 9, 11}, MINOR[] = {0, 2, 3, 5, 7, 8, 10};
    if (!(freq > 0)) return freq;
    const int* notes = scale == 1 ? MAJOR : scale == 2 ? MINOR : CHROMATIC;
    const int count = scale == 1 || scale == 2 ? 7 : 12;
    bool allowed[12] = {false};
    for (int i = 0; i < count; i++) allowed[((notes[i] + key) % 12 + 12) % 12] = true;
    const double midi = 69 + 12 * std::log2(freq / 440);
    double best = jsRound(midi), bestDist = INFINITY;
    for (int m = static_cast<int>(std::floor(midi)) - 6; m <= static_cast<int>(std::ceil(midi)) + 6; m++) {
        if (!allowed[((m % 12) + 12) % 12]) continue;
        const double d = std::fabs(m - midi);
        if (d < bestDist) { bestDist = d; best = m; }
    }
    return 440 * std::pow(2.0, (best - 69) / 12);
}
}  // namespace tune_detail

inline VoiceMap analyzeVoice(const float* input, size_t n, int rate) {
    using namespace tune_detail;
    VoiceMap map;
    const long frames = n >= static_cast<size_t>(SIZE) ? static_cast<long>((n - SIZE) / HOP) + 1 : 0;
    std::vector<float> small(SIZE / DEC), raw(static_cast<size_t>(frames)), near(static_cast<size_t>(frames)), yin;
    map.med.assign(static_cast<size_t>(frames), 0.f);
    for (long f = 0; f < frames; f++) {
        const size_t start = static_cast<size_t>(f) * HOP;
        for (size_t i = 0; i < small.size(); i++) small[i] = input[start + i * DEC];
        raw[static_cast<size_t>(f)] = static_cast<float>(detectPitch(small.data(), static_cast<int>(small.size()), static_cast<double>(rate) / DEC, yin));
    }
    std::vector<double> w;
    for (long f = 0; f < frames; f++) {
        w.clear();
        for (long k = f - 2; k <= f + 2; k++) if (k >= 0 && k < frames && raw[static_cast<size_t>(k)] > 0) w.push_back(raw[static_cast<size_t>(k)]);
        std::sort(w.begin(), w.end());
        near[static_cast<size_t>(f)] = raw[static_cast<size_t>(f)] > 0 && !w.empty() ? static_cast<float>(w[w.size() >> 1]) : 0.f;
    }
    for (long f = 0; f < frames; f++) {
        double v = near[static_cast<size_t>(f)];
        if (v > 0) {
            w.clear();
            for (long k = std::max(0L, f - 30); k <= std::min(frames - 1, f + 30); k++) if (near[static_cast<size_t>(k)] > 0) w.push_back(near[static_cast<size_t>(k)]);
            std::sort(w.begin(), w.end());
            const double ref = w[w.size() >> 1];
            while (v < ref * 0.62) v *= 2;
            while (v > ref * 1.62) v /= 2;
        }
        map.med[static_cast<size_t>(f)] = static_cast<float>(v);
    }
    const long total = static_cast<long>(n);
    for (long pos = 0, last = -1; frames && pos < total;) {
        const double freq = frameFreq(map.med, static_cast<double>(pos));
        if (!freq) { pos += HOP; last = -1; continue; }
        const double period = rate / freq;
        const bool chained = last >= 0 && pos - last < 2 * period;
        const long lo = static_cast<long>(jsRound(chained ? last + period * 0.75 : static_cast<double>(pos)));
        const long hi = std::min(total, static_cast<long>(jsRound(chained ? last + period * 1.25 : pos + period)));
        if (lo >= hi) break;
        long mark = lo; float peak = -INFINITY;
        for (long i = lo; i < hi; i++) if (input[i] > peak) { peak = input[i]; mark = i; }
        map.marks.push_back(static_cast<int>(mark)); last = mark; pos = mark + 1;
    }
    return map;
}

/** Same length out as in. `map` must come from analyzeVoice of the same samples. */
inline std::vector<float> tuneVoice(const float* input, size_t n, int rate, const TuneSettings& s, const VoiceMap& map) {
    using namespace tune_detail;
    std::vector<float> out(input, input + n);
    const double amount = std::isfinite(s.strength) ? std::max(0.0, std::min(1.0, s.strength)) : 0;
    const double shift = std::isfinite(s.shift) ? std::max(-24.0, std::min(24.0, s.shift)) : 0;
    const double transpose = std::pow(2.0, shift / 12);
    const bool down = transpose < 1;
    if ((!amount && !shift) || n < static_cast<size_t>(SIZE)) return out;
    const long total = static_cast<long>(n), count = static_cast<long>(map.marks.size());
    const double speed = amount >= 0.9 ? 1 : 0.08 + 0.65 * amount;
    std::fill(out.begin(), out.end(), 0.f);
    std::vector<float> norm(n, 0.f), weightAt(n);
    std::vector<uint8_t> span(down ? n : 0, 0);
    double ratio = transpose; long j = 0; bool fresh = true;
    for (double center = 0; center < total && count;) {
        const double freq = frameFreq(map.med, center);
        if (!freq) { center += HOP; ratio = transpose; fresh = true; continue; }
        const double period = rate / freq;
        while (j + 1 < count && std::fabs(map.marks[static_cast<size_t>(j + 1)] - center) <= std::fabs(map.marks[static_cast<size_t>(j)] - center)) j++;
        const long epoch = map.marks[static_cast<size_t>(j)];
        if (std::fabs(epoch - center) > 1.5 * period) { center += period; fresh = true; continue; }
        if (fresh) { center = static_cast<double>(epoch); fresh = false; }
        const double target = std::pow(2.0, std::log2(snapFrequency(freq, s.key, s.scale) / freq) * amount) * transpose;
        ratio += (target - ratio) * speed;
        const long radius = static_cast<long>(std::ceil(period)), at = static_cast<long>(jsRound(center));
        for (long i = -radius; i <= radius; i++) {
            const long dest = at + i, src = epoch + i;
            if (dest < 0 || dest >= total || src < 0 || src >= total) continue;
            const double weight = 0.5 + 0.5 * std::cos(PI * i / radius);
            out[static_cast<size_t>(dest)] = static_cast<float>(out[static_cast<size_t>(dest)] + input[src] * weight);
            norm[static_cast<size_t>(dest)] = static_cast<float>(norm[static_cast<size_t>(dest)] + weight);
        }
        if (down) {
            const long from = std::max(0L, at - radius), to = std::min(total, at + static_cast<long>(std::ceil(period / ratio)));
            for (long i = from; i < to; i++) span[static_cast<size_t>(i)] = 1;
        }
        center += period / ratio;
    }
    // ~6 ms crossfade between tuned and untouched audio so voiced/unvoiced edges never click.
    const double glide = std::max(1.0, jsRound(rate * 0.006));
    auto voiced = [&](size_t i) { return (down ? span[i] == 1 : norm[i] > 0.25) ? 1.0 : 0.0; };
    double env = 0;
    for (size_t i = 0; i < n; i++) { env += (voiced(i) - env) / glide; weightAt[i] = static_cast<float>(env); }
    env = weightAt[n - 1];
    for (size_t i = n; i-- > 0;) {
        env += (std::min(static_cast<double>(weightAt[i]), voiced(i)) - env) / glide;
        weightAt[i] = static_cast<float>(std::min(static_cast<double>(weightAt[i]), std::max(env, 0.0)));
    }
    for (size_t i = 0; i < n; i++) {
        const double tuned = out[i] / std::max(static_cast<double>(norm[i]), 1.0), w = weightAt[i];
        out[i] = static_cast<float>(tuned * w + input[i] * (1 - w));
    }
    return out;
}

}  // namespace krona
