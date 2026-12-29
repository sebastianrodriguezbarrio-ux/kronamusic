// KRONA N-void: offline spectral suppression, before tuning and room effects.
// No capture callback work, external service, fixed low/high cut or gain boost.
#pragma once
#include "krona_space.h"

namespace krona {
inline std::vector<float> reduceNoise(const float* input, size_t frames, int channels, double amount) {
    std::vector<float> output(input, input + frames * channels);
    amount = fxClamp(amount, 0, 1);
    if (amount == 0 || frames < 32) return output; // Exact bypass.
    constexpr size_t n = 1024, hop = 256, bins = n / 2 + 1;
    Fft fft(n);
    std::vector<double> window(n), re(n), im(n), noise(bins), gain(bins, 1), power(bins), weights(frames);
    for (size_t i = 0; i < n; ++i) window[i] = std::sqrt(.5 - .5 * std::cos(2 * 3.14159265358979323846 * i / n));
    auto spectrum = [&](long long start, int channel) {
        for (size_t i = 0; i < n; ++i) {
            const long long at = start + static_cast<long long>(i);
            re[i] = at >= 0 && at < static_cast<long long>(frames) ? input[at * channels + channel] * window[i] : 0;
            im[i] = 0;
        }
        fft.run(re, im, false);
    };
    // Sample across the entire take: do not assume the first words are noise.
    // Keep only small spectra, not a second spectrogram of a long recording.
    std::vector<std::pair<double, size_t>> candidates;
    const size_t available = frames > n ? frames - n : 0;
    const size_t probes = std::min<size_t>(96, std::max<size_t>(1, frames / hop));
    for (size_t j = 0; j < probes; ++j) {
        const size_t start = probes > 1 ? available * j / (probes - 1) : 0;
        double energy = 0;
        for (size_t i = start; i < std::min(frames, start + n); ++i)
            for (int c = 0; c < channels; ++c) energy += input[i * channels + c] * input[i * channels + c];
        candidates.emplace_back(energy, start);
    }
    std::sort(candidates.begin(), candidates.end());
    const size_t quiet = std::max<size_t>(1, probes / 5);
    for (size_t j = 0; j < quiet; ++j) for (int c = 0; c < channels; ++c) {
        spectrum(static_cast<long long>(candidates[j].second), c);
        for (size_t k = 0; k < bins; ++k) noise[k] += (re[k] * re[k] + im[k] * im[k]) / (quiet * channels);
    }
    std::fill(output.begin(), output.end(), 0.f);
    const double floor = std::pow(10., -18 * amount / 20);
    for (int c = 0; c < channels; ++c) {
        std::fill(weights.begin(), weights.end(), 0.);
        std::fill(gain.begin(), gain.end(), 1.);
        for (long long start = -static_cast<long long>(n - hop); start < static_cast<long long>(frames); start += hop) {
            spectrum(start, c);
            for (size_t k = 0; k < bins; ++k) power[k] = re[k] * re[k] + im[k] * im[k];
            for (size_t k = 0; k < bins; ++k) {
                // Protect narrow voice harmonics, including low fundamentals and high overtones.
                double surrounding = 0; size_t count = 0;
                for (size_t a = k > 8 ? k - 8 : 0; a <= std::min(bins - 1, k + 8); ++a)
                    if (a + 2 < k || a > k + 2) { surrounding += power[a]; ++count; }
                const bool tonal = count && power[k] > 5 * (surrounding / count + 1e-16);
                const double estimate = noise[k] * (tonal ? .015 : 1.15);
                const double target = std::max(floor, std::sqrt(std::max(0., 1 - amount * estimate / (power[k] + 1e-16))));
                gain[k] += (target - gain[k]) * (target > gain[k] ? .8 : .35);
                re[k] *= gain[k]; im[k] *= gain[k];
                if (k > 0 && k < n / 2) { re[n - k] *= gain[k]; im[n - k] *= gain[k]; }
            }
            fft.run(re, im, true);
            for (size_t i = 0; i < n; ++i) {
                const long long at = start + static_cast<long long>(i);
                if (at >= 0 && at < static_cast<long long>(frames)) {
                    output[at * channels + c] += static_cast<float>(re[i] * window[i]);
                    weights[at] += window[i] * window[i];
                }
            }
        }
        for (size_t i = 0; i < frames; ++i) output[i * channels + c] = static_cast<float>(output[i * channels + c] / std::max(1e-12, weights[i]));
    }
    return output;
}
} // namespace krona