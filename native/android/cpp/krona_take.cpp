#include "krona_take.h"
#include <chrono>
#include <ctime>

namespace krona {
namespace {

int64_t nowNs() {
    timespec ts{};
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return static_cast<int64_t>(ts.tv_sec) * 1000000000LL + ts.tv_nsec;
}

// Oboe converts rate, channels and sample format when the phone's hardware differs, so the
// callbacks always see 44.1 kHz 16-bit audio: the same format the studio already expects.
void common(oboe::AudioStreamBuilder& b, int channels) {
    b.setSampleRate(kTakeRate)
        ->setChannelCount(channels)
        ->setFormat(oboe::AudioFormat::I16)
        ->setFormatConversionAllowed(true)
        ->setChannelConversionAllowed(true)
        ->setSampleRateConversionQuality(oboe::SampleRateConversionQuality::Medium)
        ->setPerformanceMode(oboe::PerformanceMode::LowLatency)
        ->setSharingMode(oboe::SharingMode::Shared);
}

/** When this stream's first frame crossed the hardware, or INT64_MIN when the phone does not say. */
int64_t streamStartNs(oboe::AudioStream* stream) {
    if (!stream) return INT64_MIN;
    int64_t position = 0, time = 0;
    if (stream->getTimestamp(CLOCK_MONOTONIC, &position, &time) != oboe::Result::OK || position <= 0) return INT64_MIN;
    return time - position * 1000000000LL / kTakeRate;
}

}  // namespace

oboe::DataCallbackResult TakeEngine::Input::onAudioReady(oboe::AudioStream*, void* data, int32_t frames) {
    owner->core->captureInput(static_cast<const int16_t*>(data), frames);
    return oboe::DataCallbackResult::Continue;
}
void TakeEngine::Input::onErrorAfterClose(oboe::AudioStream*, oboe::Result) { owner->lost.store(true); }

oboe::DataCallbackResult TakeEngine::Output::onAudioReady(oboe::AudioStream*, void* data, int32_t frames) {
    owner->core->renderOutput(static_cast<int16_t*>(data), frames);
    return oboe::DataCallbackResult::Continue;
}

bool TakeEngine::start(const std::string& backingPath, int channels, int64_t startMs, int bpm, const std::string& outPath, int mic) {
    if (running.load()) return false;
    core.reset(new TakeCore());
    if (!core->open(backingPath, channels, startMs, bpm, outPath)) { core.reset(); return false; }
    input.owner = this;
    output.owner = this;
    lost.store(false);
    source = -1;
    monitor = core->hasMonitor();
    recStartNs = playStartNs = recCallNs = playCallNs = INT64_MIN;

    // The microphone the artist chose for this phone comes first; a phone that lacks it falls through
    // to the next. The standard one is the default: the unprocessed one arrives far too quiet on many
    // phones and the voice-recognition one is tuned for speech, which thins a singing voice.
    struct Choice { oboe::InputPreset preset; int code; };
    const Choice generic{oboe::InputPreset::Generic, 2}, camcorder{oboe::InputPreset::Camcorder, 3},
        unprocessed{oboe::InputPreset::Unprocessed, 0}, recognition{oboe::InputPreset::VoiceRecognition, 1};
    const Choice order[3][3] = {{generic, camcorder, recognition}, {camcorder, generic, recognition}, {unprocessed, generic, camcorder}};
    const Choice* presets = order[mic == 1 || mic == 2 ? mic : 0];
    for (int i = 0; i < 3 && !inStream; i++) {
        oboe::AudioStreamBuilder b;
        common(b, 1);
        b.setDirection(oboe::Direction::Input)->setInputPreset(presets[i].preset)->setDataCallback(&input)->setErrorCallback(&input);
        if (b.openStream(inStream) == oboe::Result::OK) source = presets[i].code; else inStream.reset();
    }
    if (!inStream) { closeStreams(); core->finish(); core.reset(); return false; }

    if (monitor) {
        oboe::AudioStreamBuilder b;
        common(b, 2);
        b.setDirection(oboe::Direction::Output)->setUsage(oboe::Usage::Media)->setContentType(oboe::ContentType::Music)->setDataCallback(&output);
        // A take without its backing still records; the studio lines it up from the start time.
        if (b.openStream(outStream) != oboe::Result::OK) outStream.reset();
    }

    recCallNs = nowNs();
    if (inStream->requestStart() != oboe::Result::OK) { closeStreams(); core->finish(); core.reset(); return false; }
    if (outStream) {
        playCallNs = nowNs();
        if (outStream->requestStart() != oboe::Result::OK) { outStream->close(); outStream.reset(); playCallNs = INT64_MIN; }
    }
    running.store(true);
    disk = std::thread([this] { diskLoop(); });
    return true;
}

void TakeEngine::diskLoop() {
    int tick = 0;
    while (running.load()) {
        core->pump();
        if (++tick % 15 == 0) readClocks();
        std::this_thread::sleep_for(std::chrono::milliseconds(4));
    }
}

void TakeEngine::readClocks() {
    std::lock_guard<std::mutex> guard(streamLock);
    const int64_t rec = streamStartNs(inStream.get()), play = streamStartNs(outStream.get());
    if (rec != INT64_MIN) recStartNs = rec;
    if (play != INT64_MIN) playStartNs = play;
}

void TakeEngine::closeStreams() {
    std::lock_guard<std::mutex> guard(streamLock);
    if (inStream) { inStream->stop(); inStream->close(); inStream.reset(); }
    if (outStream) { outStream->stop(); outStream->close(); outStream.reset(); }
}

TakeInfo TakeEngine::stop() {
    TakeInfo info;
    if (!core) return info;
    readClocks();
    closeStreams();  // after this no audio callback can run
    running.store(false);
    if (disk.joinable()) disk.join();
    info.gaps = core->gaps();
    info.dataBytes = core->finish();
    info.source = source;
    if (monitor) {
        if (recStartNs != INT64_MIN && playStartNs != INT64_MIN) {
            info.measured = true;
            info.latencyMs = (playStartNs - recStartNs) / 1000000.0;
        } else if (recCallNs != INT64_MIN && playCallNs != INT64_MIN) {
            info.latencyMs = (playCallNs - recCallNs) / 1000000.0;
        }
    }
    core.reset();
    return info;
}

}  // namespace krona
