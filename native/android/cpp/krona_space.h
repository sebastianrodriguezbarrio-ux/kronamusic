// KRONA Space (reverb) and Wide (doubler) in C++. Space is the same seeded-noise room the web
// studio feeds to its convolvers (0.7 s and 2.4 s, low-cut, pre-delay, ducking), convolved here
// with an FFT instead of live in the browser. Header-only, no Android headers.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>
#include "krona_fx.h"

namespace krona {

/** wide: doubler level. shortSend/longSend: room sends. pre in seconds, cut in Hz, duck 0..1. */
struct SpaceSettings { double wide = 0, shortSend = 0, longSend = 0, pre = .02, cut = 200, duck = 0; };

/** Iterative radix-2 FFT on separate real/imaginary arrays. */
class Fft {
public:
    explicit Fft(size_t size) : n(size), rev(size), cosT(size / 2), sinT(size / 2) {
        size_t bits = 0; while ((static_cast<size_t>(1) << bits) < n) bits++;
        for (size_t i = 0; i < n; i++) { size_t r = 0; for (size_t b = 0; b < bits; b++) if (i & (static_cast<size_t>(1) << b)) r |= static_cast<size_t>(1) << (bits - 1 - b); rev[i] = r; }
        for (size_t i = 0; i < n / 2; i++) { const double a = -2 * 3.14159265358979323846 * static_cast<double>(i) / static_cast<double>(n); cosT[i] = std::cos(a); sinT[i] = std::sin(a); }
    }
    size_t size() const { return n; }
    void run(std::vector<double>& re, std::vector<double>& im, bool inverse) const {
        for (size_t i = 0; i < n; i++) if (i < rev[i]) { std::swap(re[i], re[rev[i]]); std::swap(im[i], im[rev[i]]); }
        for (size_t len = 2; len <= n; len <<= 1) {
            const size_t half = len / 2, step = n / len;
            for (size_t start = 0; start < n; start += len) {
                for (size_t k = 0; k < half; k++) {
                    const double wr = cosT[k * step], wi = inverse ? -sinT[k * step] : sinT[k * step];
                    const size_t a = start + k, b = a + half;
                    const double xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
                }
            }
        }
        if (inverse) { const double scale = 1.0 / static_cast<double>(n); for (size_t i = 0; i < n; i++) { re[i] *= scale; im[i] *= scale; } }
    }
private:
    size_t n;
    std::vector<size_t> rev;
    std::vector<double> cosT, sinT;
};

/** The web studio's room: seeded noise, darker as it fades. Both channels share one seed stream. */
inline void makeImpulse(int rate, double seconds, std::vector<float>& left, std::vector<float>& right) {
    const size_t len = static_cast<size_t>(std::floor(rate * seconds + 0.5));
    uint32_t seed = static_cast<uint32_t>(0x2f6e2b1 + static_cast<int>(std::floor(seconds * 1000 + 0.5)));
    for (std::vector<float>* channel : {&left, &right}) {
        channel->assign(len, 0.f);
        double smooth = 0;
        for (size_t i = 0; i < len; i++) {
            seed = seed * 1664525u + 1013904223u;
            const double noise = static_cast<double>(static_cast<int32_t>(seed)) / 2147483648.0;
            const double t = static_cast<double>(i) / static_cast<double>(len);
            smooth += (noise - smooth) * (0.75 - 0.5 * t);
            (*channel)[i] = static_cast<float>(smooth * std::exp(-6.9 * t));
        }
    }
}
/** Loudness normalisation the browser applies to a convolver's impulse. */
inline double impulseScale(const std::vector<float>& left, const std::vector<float>& right, int rate) {
    double power = 0;
    for (float v : left) power += static_cast<double>(v) * v;
    for (float v : right) power += static_cast<double>(v) * v;
    power = std::sqrt(power / static_cast<double>(left.size() + right.size()));
    if (!std::isfinite(power) || power < 0.000125) power = 0.000125;
    return 1 / power * 0.00125 * 44100.0 / rate;
}

/** Adds Wide and Space to interleaved stereo in place. The buffer should already include room for the tail. */
inline void applySpace(float* io, size_t frames, int rate, SpaceSettings s) {
    s.wide = fxClamp(s.wide, 0, 2); s.shortSend = fxClamp(s.shortSend, 0, 4); s.longSend = fxClamp(s.longSend, 0, 4);
    s.pre = fxClamp(s.pre, 0, .15); s.cut = fxClamp(s.cut, 40, 600); s.duck = fxClamp(s.duck, 0, 1);
    const bool room = s.shortSend > 0 || s.longSend > 0;
    if (!frames || (!room && s.wide <= 0)) return;

    // Room = both impulses already scaled by their sends, so one convolution does the work of two.
    size_t taps = 0, fftSize = 0, block = 16384;
    std::vector<double> hlr, hli, hrr, hri, zr, zi;
    std::vector<float> carryL, carryR;
    Fft* fft = nullptr;
    if (room) {
        std::vector<float> sl, sr, ll, lr;
        makeImpulse(rate, 0.7, sl, sr);
        const double shortGain = impulseScale(sl, sr, rate) * s.shortSend;
        double longGain = 0;
        if (s.longSend > 0) { makeImpulse(rate, 2.4, ll, lr); longGain = impulseScale(ll, lr, rate) * s.longSend; }
        taps = std::max(sl.size(), ll.size());
        fftSize = 1024; while (fftSize < taps * 2) fftSize *= 2;
        block = fftSize - taps;
        fft = new Fft(fftSize);
        zr.assign(fftSize, 0); zi.assign(fftSize, 0);
        for (size_t i = 0; i < taps; i++) {
            zr[i] = (i < sl.size() ? sl[i] * shortGain : 0) + (i < ll.size() ? ll[i] * longGain : 0);
            zi[i] = (i < sr.size() ? sr[i] * shortGain : 0) + (i < lr.size() ? lr[i] * longGain : 0);
        }
        fft->run(zr, zi, false);
        hlr.resize(fftSize); hli.resize(fftSize); hrr.resize(fftSize); hri.resize(fftSize);
        for (size_t k = 0; k < fftSize; k++) {
            const size_t m = (fftSize - k) % fftSize;
            hlr[k] = (zr[k] + zr[m]) / 2; hli[k] = (zi[k] - zi[m]) / 2;
            hrr[k] = (zi[k] + zi[m]) / 2; hri[k] = (zr[m] - zr[k]) / 2;
        }
        carryL.assign(fftSize, 0.f); carryR.assign(fftSize, 0.f);
    }

    const double q = std::pow(10.0, 0.707 / 20);  // the browser reads a high-pass Q in decibels
    Biquad cutL(Biquad::HighPass, s.cut, q, 0, rate), cutR(Biquad::HighPass, s.cut, q, 0, rate);
    const size_t preLen = static_cast<size_t>(std::floor(s.pre * rate + 0.5));
    const size_t d1 = static_cast<size_t>(std::floor(.017 * rate + 0.5)), d2 = static_cast<size_t>(std::floor(.029 * rate + 0.5));
    std::vector<float> preL(std::max<size_t>(1, preLen), 0.f), preR(std::max<size_t>(1, preLen), 0.f), mid(std::max<size_t>(1, d2), 0.f);
    size_t preAt = 0, midAt = 0;
    std::vector<float> sendL(block), sendR(block), wideL(block), wideR(block);
    const double release = std::exp(-1.0 / (rate * 0.25)), smooth = 1 - std::exp(-1.0 / (rate * 0.02));
    double envelope = 0, gain = 1;

    for (size_t from = 0; from < frames; from += block) {
        const size_t size = std::min(block, frames - from);
        bool sound = false;
        for (size_t i = 0; i < size; i++) {
            const double l = io[(from + i) * 2], r = io[(from + i) * 2 + 1];
            if (s.wide > 0) {
                const size_t len = mid.size();
                wideL[i] = static_cast<float>(mid[(midAt + len - d1) % len] * s.wide);
                wideR[i] = static_cast<float>(mid[midAt] * s.wide);  // oldest sample = d2 frames ago
                mid[midAt] = static_cast<float>((l + r) / 2); midAt = (midAt + 1) % len;
            }
            if (room) {
                double a = cutL.run(l), b = cutR.run(r);
                if (preLen) { const double oa = preL[preAt], ob = preR[preAt]; preL[preAt] = static_cast<float>(a); preR[preAt] = static_cast<float>(b); preAt = (preAt + 1) % preLen; a = oa; b = ob; }
                sendL[i] = static_cast<float>(a); sendR[i] = static_cast<float>(b);
                if (std::fabs(a) > 1e-9 || std::fabs(b) > 1e-9) sound = true;
            }
        }
        if (room && sound) {
            std::fill(zr.begin(), zr.end(), 0.0); std::fill(zi.begin(), zi.end(), 0.0);
            for (size_t i = 0; i < size; i++) { zr[i] = sendL[i]; zi[i] = sendR[i]; }
            fft->run(zr, zi, false);
            // z = left + i*right: split the two spectra, give each its own room, pack them again.
            for (size_t k = 0; k <= fftSize / 2; k++) {
                const size_t m = (fftSize - k) % fftSize;
                const double ar = zr[k], ai = zi[k], br = zr[m], bi = zi[m];
                auto mix = [&](size_t at, double pr, double pi, double qr, double qi) {
                    const double lr = (pr + qr) / 2, li = (pi - qi) / 2, rr = (pi + qi) / 2, ri = (qr - pr) / 2;
                    const double yl_r = lr * hlr[at] - li * hli[at], yl_i = lr * hli[at] + li * hlr[at];
                    const double yr_r = rr * hrr[at] - ri * hri[at], yr_i = rr * hri[at] + ri * hrr[at];
                    zr[at] = yl_r - yr_i; zi[at] = yl_i + yr_r;
                };
                mix(k, ar, ai, br, bi);
                if (m != k) mix(m, br, bi, ar, ai);
            }
            fft->run(zr, zi, true);
            for (size_t i = 0; i < fftSize; i++) { carryL[i] += static_cast<float>(zr[i]); carryR[i] += static_cast<float>(zi[i]); }
        }
        for (size_t i = 0; i < size; i++) {
            double l = io[(from + i) * 2], r = io[(from + i) * 2 + 1];
            if (s.wide > 0) { l += wideL[i]; r += wideR[i]; }
            if (room) {
                // The voice pushes its own room down while it sings, and lets it bloom in the gaps.
                const double key = std::max(std::fabs(sendL[i]), std::fabs(sendR[i])) * s.duck;
                envelope = std::max(key, envelope * release);
                gain += (1 - std::min(0.92, envelope * 3) - gain) * smooth;
                l += carryL[i] * gain; r += carryR[i] * gain;
            }
            io[(from + i) * 2] = static_cast<float>(l); io[(from + i) * 2 + 1] = static_cast<float>(r);
        }
        if (room) {
            // Slide the overlap forward by one block.
            std::copy(carryL.begin() + static_cast<std::ptrdiff_t>(size), carryL.end(), carryL.begin()); std::fill(carryL.end() - static_cast<std::ptrdiff_t>(size), carryL.end(), 0.f);
            std::copy(carryR.begin() + static_cast<std::ptrdiff_t>(size), carryR.end(), carryR.begin()); std::fill(carryR.end() - static_cast<std::ptrdiff_t>(size), carryR.end(), 0.f);
        }
    }
    delete fft;
}

}  // namespace krona
