// One studio take without any Android dependency: the audio callbacks only touch memory
// (two lock-free queues), and a normal thread moves audio between those queues and the disk.
// krona_take.cpp connects this to the phone's audio through Oboe; tests drive it directly.
#pragma once
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>
#include "krona_ring.h"
#include "krona_wav.h"

namespace krona {

constexpr int kTakeRate = 44100;

class TakeCore {
public:
    TakeCore() : playRing(1 << 17), recRing(1 << 16), ioBuf(8192) {}
    ~TakeCore() { closeFiles(); }
    TakeCore(const TakeCore&) = delete;
    TakeCore& operator=(const TakeCore&) = delete;

    /** Backing is headerless 16-bit PCM at 44.1 kHz (1 or 2 channels); an empty path means no backing. */
    bool open(const std::string& backingPath, int channels, int64_t startMs, int bpm, const std::string& outPath) {
        closeFiles();
        if (channels != 1 && channels != 2) return false;
        backingChannels = channels;
        const int64_t startFrame = (startMs < 0 ? 0 : startMs) * kTakeRate / 1000;
        playFrame = startFrame;
        beatFrames = bpm > 0 ? kTakeRate * 60.0 / bpm : 0.0;
        if (!backingPath.empty()) {
            backing = std::fopen(backingPath.c_str(), "rb");
            if (backing && std::fseek(backing, static_cast<long>(startFrame * channels * 2), SEEK_SET) != 0) { std::fclose(backing); backing = nullptr; }
        }
        out = std::fopen(outPath.c_str(), "w+b");
        if (!out) { closeFiles(); return false; }
        std::setvbuf(out, nullptr, _IOFBF, 1 << 16);
        const uint8_t blank[kWavHeaderBytes] = {};
        if (std::fwrite(blank, 1, sizeof blank, out) != sizeof blank) { closeFiles(); return false; }
        dataBytes = 0;
        fillPlay();  // the first sound is already waiting when the output starts
        return true;
    }
    bool hasMonitor() const { return backingOpened() || beatFrames > 0; }

    /** Audio thread, output: interleaved 16-bit stereo. Never blocks. */
    void renderOutput(int16_t* dst, int frames) {
        const size_t want = static_cast<size_t>(frames) * 2;
        const size_t got = playRing.read(dst, want);
        for (size_t i = got; i < want; i++) dst[i] = 0;
        if (got < want && !backingDone.load(std::memory_order_relaxed)) playGaps.fetch_add(1, std::memory_order_relaxed);
        if (beatFrames > 0) {
            const double clickFrames = kTakeRate * 0.05, twoPi = 6.283185307179586;
            for (int f = 0; f < frames; f++) {
                const int64_t frame = playFrame + f;
                const int64_t beat = static_cast<int64_t>(std::floor(frame / beatFrames));
                const double into = frame - beat * beatFrames;
                if (into >= clickFrames) continue;
                const double t = into / kTakeRate;
                const float click = static_cast<float>(6500.0 * std::sin(twoPi * (beat % 4 == 0 ? 1600.0 : 1000.0) * t) * std::exp(-106.0 * t));
                dst[f * 2] = clip(dst[f * 2] + click);
                dst[f * 2 + 1] = clip(dst[f * 2 + 1] + click);
            }
        }
        playFrame += frames;
    }

    /** Audio thread, input: 16-bit mono. Never blocks; audio that does not fit is counted, not waited for. */
    void captureInput(const int16_t* src, int frames) {
        const size_t n = static_cast<size_t>(frames);
        if (recRing.write(src, n) < n) recDrops.fetch_add(1, std::memory_order_relaxed);
        double sum = 0;
        for (size_t i = 0; i < n; i++) { const double s = src[i] / 32768.0; sum += s * s; }
        if (n) level.store(static_cast<float>(std::fmin(1.0, std::sqrt(sum / n) * 3.0)), std::memory_order_relaxed);
        captured.fetch_add(frames, std::memory_order_relaxed);
    }

    /** Disk thread: tops the backing queue up and writes what the microphone left. */
    void pump() { fillPlay(); drainRec(); }

    /** After both audio streams have stopped: writes the rest, the header and the fades. Returns the audio bytes. */
    int64_t finish() {
        drainRec();
        int64_t bytes = 0;
        if (out && !diskError && finishWav(out, dataBytes, kTakeRate)) bytes = dataBytes;
        closeFiles();
        level.store(0.f, std::memory_order_relaxed);
        return bytes;
    }

    float currentLevel() const { return level.load(std::memory_order_relaxed); }
    int64_t elapsedMs() const { return captured.load(std::memory_order_relaxed) * 1000 / kTakeRate; }
    int64_t gaps() const { return playGaps.load(std::memory_order_relaxed) + recDrops.load(std::memory_order_relaxed); }
    bool failedDisk() const { return diskError; }

private:
    static int16_t clip(float v) { return static_cast<int16_t>(std::lround(std::fmax(-32768.f, std::fmin(32767.f, v)))); }
    bool backingOpened() const { return backing != nullptr || playRing.readable() > 0; }
    void fillPlay() {
        while (backing) {
            size_t frames = std::min(playRing.writable() / 2, ioBuf.size() / 2);
            if (frames == 0) return;
            frames = std::fread(ioBuf.data(), static_cast<size_t>(backingChannels) * 2, frames, backing);
            if (frames == 0) { std::fclose(backing); backing = nullptr; backingDone.store(true, std::memory_order_relaxed); return; }
            if (backingChannels == 1) for (size_t i = frames; i-- > 0;) ioBuf[i * 2] = ioBuf[i * 2 + 1] = ioBuf[i];
            playRing.write(ioBuf.data(), frames * 2);
        }
    }
    void drainRec() {
        if (!out) return;
        for (size_t n; (n = recRing.read(ioBuf.data(), ioBuf.size())) > 0;) {
            if (diskError) continue;  // keep the queue empty even when the disk refuses
            if (std::fwrite(ioBuf.data(), 2, n, out) != n) diskError = true; else dataBytes += static_cast<int64_t>(n) * 2;
        }
    }
    void closeFiles() {
        if (backing) { std::fclose(backing); backing = nullptr; }
        if (out) { std::fclose(out); out = nullptr; }
    }

    Ring<int16_t> playRing, recRing;
    std::vector<int16_t> ioBuf;
    std::FILE* backing = nullptr;
    std::FILE* out = nullptr;
    int backingChannels = 2;
    int64_t playFrame = 0, dataBytes = 0;
    double beatFrames = 0;
    bool diskError = false;
    std::atomic<bool> backingDone{false};
    std::atomic<float> level{0.f};
    std::atomic<int64_t> captured{0}, playGaps{0}, recDrops{0};
};

}  // namespace krona
