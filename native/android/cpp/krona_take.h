// A studio take on the phone: Oboe plays the backing and records the microphone on the
// system's real-time audio threads, with TakeCore doing the work that needs no Android.
#pragma once
#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <oboe/Oboe.h>
#include "krona_take_core.h"

namespace krona {

struct TakeInfo {
    int64_t dataBytes = 0;
    double latencyMs = 0;   // how long the take ran before the backing was heard
    bool measured = false;  // true when both audio clocks answered
    int source = -1;        // 0 unprocessed, 1 voice recognition, 2 plain microphone, 3 camcorder
    int64_t gaps = 0;       // times the audio thread found a queue empty or full
};

class TakeEngine {
public:
    ~TakeEngine() { stop(); }
    /** mic: the artist's choice for this phone. 0 standard, 1 video (camcorder), 2 unprocessed. */
    bool start(const std::string& backingPath, int channels, int64_t startMs, int bpm, const std::string& outPath, int mic = 0);
    TakeInfo stop();
    bool active() const { return running.load(); }
    bool micLost() const { return lost.load(); }
    float level() const { return core ? core->currentLevel() : 0.f; }
    int64_t elapsedMs() const { return core ? core->elapsedMs() : 0; }

private:
    struct Input : oboe::AudioStreamDataCallback, oboe::AudioStreamErrorCallback {
        TakeEngine* owner = nullptr;
        oboe::DataCallbackResult onAudioReady(oboe::AudioStream*, void* data, int32_t frames) override;
        void onErrorAfterClose(oboe::AudioStream*, oboe::Result) override;
    };
    struct Output : oboe::AudioStreamDataCallback {
        TakeEngine* owner = nullptr;
        oboe::DataCallbackResult onAudioReady(oboe::AudioStream*, void* data, int32_t frames) override;
    };
    void diskLoop();
    void readClocks();
    void closeStreams();

    std::unique_ptr<TakeCore> core;
    Input input;
    Output output;
    std::shared_ptr<oboe::AudioStream> inStream, outStream;
    std::mutex streamLock;  // the disk thread reads the clocks while stop() closes the streams
    std::thread disk;
    std::atomic<bool> running{false}, lost{false};
    int source = -1;
    bool monitor = false;
    int64_t recStartNs = INT64_MIN, playStartNs = INT64_MIN, recCallNs = INT64_MIN, playCallNs = INT64_MIN;
};

}  // namespace krona
