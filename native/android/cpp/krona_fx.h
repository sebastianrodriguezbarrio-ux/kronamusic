// Per-track effects of the KRONA studio in C++. Same maths, order and constants as
// KronaTrackFx.java, which stays as the fallback when this library cannot load.
// Header-only and free of Android headers so it also builds and runs on a desktop for tests.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <vector>

namespace krona {

struct FxSettings {
    double gate = 0, saturation = 0, phone = 0, deess = 0, low = 0, mid = 0, high = 0, comp = 0, limit = 0;
    double delayTime = .25, delayFeedback = .25, delayMix = 0;
};

inline double fxClamp(double n, double lo, double hi) { return std::isfinite(n) ? std::max(lo, std::min(hi, n)) : lo; }

/** RBJ biquad: same frequencies and Q as the web track rack. */
class Biquad {
public:
    enum Kind { HighPass, LowPass, Peak, LowShelf, HighShelf };
    Biquad() = default;
    Biquad(Kind kind, double hz, double q, double db, int rate) {
        const double pi = 3.14159265358979323846;
        const double w = 2 * pi * std::min(hz, rate * .45) / rate, c = std::cos(w), s = std::sin(w);
        const double A = std::pow(10.0, db / 40), alpha = s / (2 * q), beta = 2 * std::sqrt(A) * alpha;
        double B0, B1, B2, A0, A1, A2;
        if (kind == Peak) {
            B0 = 1 + alpha * A; B1 = -2 * c; B2 = 1 - alpha * A;
            A0 = 1 + alpha / A; A1 = -2 * c; A2 = 1 - alpha / A;
        } else if (kind == LowShelf) {
            B0 = A * ((A + 1) - (A - 1) * c + beta); B1 = 2 * A * ((A - 1) - (A + 1) * c); B2 = A * ((A + 1) - (A - 1) * c - beta);
            A0 = (A + 1) + (A - 1) * c + beta; A1 = -2 * ((A - 1) + (A + 1) * c); A2 = (A + 1) + (A - 1) * c - beta;
        } else if (kind == HighShelf) {
            B0 = A * ((A + 1) + (A - 1) * c + beta); B1 = -2 * A * ((A - 1) + (A + 1) * c); B2 = A * ((A + 1) + (A - 1) * c - beta);
            A0 = (A + 1) - (A - 1) * c + beta; A1 = 2 * ((A - 1) - (A + 1) * c); A2 = (A + 1) - (A - 1) * c - beta;
        } else {
            const bool hp = kind == HighPass;
            B0 = (1 + (hp ? c : -c)) / 2; B1 = hp ? -(1 + c) : 1 - c; B2 = B0;
            A0 = 1 + alpha; A1 = -2 * c; A2 = 1 - alpha;
        }
        b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0;
    }
    inline double run(double x) { const double y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; }
private:
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
};

/** Stateful stereo chain: filters, envelopes and echoes survive every chunk. */
class TrackFx {
public:
    static bool validRate(int rate) { return rate >= 8000 && rate <= 192000; }

    TrackFx(int rate, FxSettings s) : fx(s) {
        fx.gate = amount(fx.gate); fx.saturation = amount(fx.saturation); fx.phone = amount(fx.phone);
        fx.deess = amount(fx.deess); fx.comp = amount(fx.comp); fx.limit = amount(fx.limit); fx.delayMix = amount(fx.delayMix);
        fx.delayFeedback = fxClamp(fx.delayFeedback, 0, .85); fx.delayTime = fxClamp(fx.delayTime, .001, 2);
        fx.low = fxClamp(fx.low, -24, 24); fx.mid = fxClamp(fx.mid, -24, 24); fx.high = fxClamp(fx.high, -24, 24);
        for (int c = 0; c < 2; c++) {
            filters[c][0] = Biquad(Biquad::HighPass, 350, .707, 0, rate);
            filters[c][1] = Biquad(Biquad::LowPass, 3200, .707, 0, rate);
            filters[c][2] = Biquad(Biquad::Peak, 6500, 2, -12 * fx.deess, rate);
            filters[c][3] = Biquad(Biquad::LowShelf, 200, .707, fx.low, rate);
            filters[c][4] = Biquad(Biquad::Peak, 1000, 1, fx.mid, rate);
            filters[c][5] = Biquad(Biquad::HighShelf, 4000, .707, fx.high, rate);
        }
        if (fx.delayMix > 0) {
            const size_t len = static_cast<size_t>(std::max(1.0, std::floor(fx.delayTime * rate + .5)));
            echo[0].assign(len, 0.f); echo[1].assign(len, 0.f);
        }
        tanh3 = std::tanh(3.0);
        gateDecay = std::exp(-1.0 / (rate * .06)); gateOpen = smooth(rate, .003); gateClose = 1 - gateDecay;
        attack = smooth(rate, .005); release = smooth(rate, .15);
        limitAttack = smooth(rate, .001); limitRelease = smooth(rate, .05);
        threshold = std::pow(10.0, -30 * fx.comp / 20); ratio = 1 + 7 * fx.comp;
        makeup = std::pow(10.0, 6 * fx.comp / 20);
        ceiling = std::pow(10.0, (-1.5 - 10.5 * fx.limit) / 20);
        gateThreshold = fx.gate > 0 ? std::pow(10.0, (-65 + 40 * fx.gate) / 20) : 0;
    }

    /** In-place interleaved stereo; `count` is the number of samples and must be even. */
    void process(float* samples, size_t count) {
        const bool hasEcho = !echo[0].empty();
        for (size_t i = 0; i + 1 < count; i += 2) {
            double l = std::isfinite(samples[i]) ? samples[i] : 0;
            double r = std::isfinite(samples[i + 1]) ? samples[i + 1] : 0;
            envelope = std::max(std::max(std::fabs(l), std::fabs(r)), envelope * gateDecay);
            const double target = gateThreshold == 0 || envelope >= gateThreshold ? 1 : 0;
            gateGain += (target - gateGain) * (target > 0 ? gateOpen : gateClose);
            l = serial(l * gateGain, 0); r = serial(r * gateGain, 1);
            double peak = std::max(std::fabs(l), std::fabs(r));
            const double cg = fx.comp > 0 && peak > threshold ? std::pow(peak / threshold, 1 / ratio - 1) : 1;
            compression += (cg - compression) * (cg < compression ? attack : release);
            l *= compression * makeup; r *= compression * makeup;
            peak = std::max(std::fabs(l), std::fabs(r));
            const double lg = peak > ceiling ? std::pow(peak / ceiling, 1.0 / 20 - 1) : 1;
            limiting += (lg - limiting) * (lg < limiting ? limitAttack : limitRelease);
            // Safety catches transients faster than the envelope without integer clipping.
            l = fxClamp(l * limiting, -ceiling, ceiling); r = fxClamp(r * limiting, -ceiling, ceiling);
            if (hasEcho) {
                const double dl = echo[0][cursor], dr = echo[1][cursor];
                echo[0][cursor] = static_cast<float>(l + dl * fx.delayFeedback);
                echo[1][cursor] = static_cast<float>(r + dr * fx.delayFeedback);
                l += dl * fx.delayMix; r += dr * fx.delayMix;
                cursor = (cursor + 1) % echo[0].size();
            }
            samples[i] = static_cast<float>(l); samples[i + 1] = static_cast<float>(r);
        }
    }

private:
    static double smooth(int rate, double seconds) { return 1 - std::exp(-1.0 / (rate * seconds)); }
    static double amount(double n) { return fxClamp(n, 0, 1); }
    inline double serial(double x, int c) {
        if (fx.saturation > 0) x = x * (1 - fx.saturation) + std::tanh(3 * x) / tanh3 * fx.saturation;
        if (fx.phone > 0) x = x * (1 - fx.phone) + filters[c][1].run(filters[c][0].run(x)) * fx.phone;
        if (fx.deess > 0) x = filters[c][2].run(x);
        if (fx.low != 0) x = filters[c][3].run(x);
        if (fx.mid != 0) x = filters[c][4].run(x);
        if (fx.high != 0) x = filters[c][5].run(x);
        return x;
    }

    FxSettings fx;
    Biquad filters[2][6];
    std::vector<float> echo[2];
    size_t cursor = 0;
    double envelope = 0, gateGain = 1, compression = 1, limiting = 1;
    double tanh3 = 1, gateDecay = 0, gateOpen = 0, gateClose = 0, attack = 0, release = 0, limitAttack = 0, limitRelease = 0;
    double threshold = 1, ratio = 1, makeup = 1, ceiling = 1, gateThreshold = 0;
};

}  // namespace krona
