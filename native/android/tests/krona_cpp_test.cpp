// Desktop test of the C++ engine parts that need no phone:
//   g++ -std=c++17 -O2 -Wall -Wextra -I native/android/cpp native/android/tests/krona_cpp_test.cpp -o /tmp/krona_cpp_test -lpthread
// Mirrors KronaTrackFxTest.java so both engines are held to the same behaviour.
#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>
#include "krona_fx.h"
#include "krona_take_core.h"

using namespace krona;
static const int RATE = 44100;
static void check(bool ok, const char* name) { if (!ok) { std::printf("FAIL %s\n", name); std::exit(1); } std::printf("OK %s\n", name); }
static std::vector<float> sine(double hz, double amp) {
    std::vector<float> out(RATE * 2);
    for (int i = 0; i < RATE; i++) out[i * 2] = out[i * 2 + 1] = static_cast<float>(amp * std::sin(i * 2 * 3.14159265358979323846 * hz / RATE));
    return out;
}
static double rms(const std::vector<float>& a) { double s = 0; for (size_t i = RATE; i < a.size(); i++) s += a[i] * a[i]; return std::sqrt(s / (a.size() - RATE)); }
static std::vector<float> render(std::vector<float> a, FxSettings s) { TrackFx fx(RATE, s); fx.process(a.data(), a.size()); return a; }

static void effects() {
    const auto dry = sine(1000, .1);
    check(dry == render(dry, FxSettings()), "dry keeps samples unchanged below safety ceiling");
    FxSettings s; s.mid = 6;
    check(rms(render(dry, s)) / rms(dry) > 1.9, "EQ boosts mid band");
    s = FxSettings(); s.gate = 1;
    check(rms(render(std::vector<float>(RATE * 2, .0001f), s)) < .000001, "gate closes on quiet background");
    s = FxSettings(); s.saturation = 1;
    check(rms(render(dry, s)) > rms(dry) * 2, "saturation adds drive");
    s = FxSettings(); s.phone = 1; const auto bass = sine(50, .1);
    check(rms(render(bass, s)) < rms(bass) * .1, "phone removes low frequencies");
    s = FxSettings(); s.deess = 1; const auto esses = sine(6500, .1);
    check(rms(render(esses, s)) < rms(esses) * .3, "de-esser reduces 6.5 kHz");
    s = FxSettings(); s.comp = 1; const auto loud = sine(1000, .5);
    check(rms(render(loud, s)) < rms(loud) * .6, "compressor reduces loud dynamics");
    s = FxSettings(); s.limit = 1; double peak = 0;
    for (float n : render(loud, s)) peak = std::max(peak, static_cast<double>(std::fabs(n)));
    check(peak <= std::pow(10, -12.0 / 20) + .000001, "limiter respects knob ceiling");
    s = FxSettings(); s.delayMix = .5; s.delayTime = .01; s.delayFeedback = .5;
    std::vector<float> impulse(2000, 0.f); impulse[0] = .1f; const auto echo = render(impulse, s);
    check(std::fabs(echo[882] - .05) < .000001 && std::fabs(echo[1764] - .025) < .000001, "delay preserves time and feedback");
    bool rightSilent = true; for (size_t i = 1; i < echo.size(); i += 2) if (echo[i] != 0) rightSilent = false;
    check(rightSilent, "stereo channels stay separate");
    s = FxSettings(); s.comp = .5; s.gate = .3; s.high = 3; s.delayMix = .3;
    const auto whole = render(dry, s); auto split = dry; TrackFx engine(RATE, s);
    for (size_t from = 0; from < split.size(); from += 2000) engine.process(split.data() + from, std::min<size_t>(2000, split.size() - from));
    check(whole == split, "DSP state survives arbitrary chunk boundaries");
    float bad[2] = {NAN, INFINITY}; TrackFx(RATE, FxSettings()).process(bad, 2);
    check(bad[0] == 0 && bad[1] == 0, "invalid samples cannot poison the chain");
    check(!TrackFx::validRate(100) && TrackFx::validRate(48000), "sample rate is validated before creating a processor");
}

// A take driven the way the phone drives it: two "audio" threads call in small bursts while
// the disk thread pumps. The recorded file must hold every sample, in order, with no gaps.
static void take(const std::string& dir) {
    const std::string backingPath = dir + "/backing.pcm", outPath = dir + "/take.wav";
    const int frames = RATE * 3;
    std::vector<int16_t> backing(frames * 2);
    for (int i = 0; i < frames; i++) { backing[i * 2] = static_cast<int16_t>(i % 20000); backing[i * 2 + 1] = static_cast<int16_t>(-(i % 20000)); }
    std::FILE* f = std::fopen(backingPath.c_str(), "wb"); std::fwrite(backing.data(), 2, backing.size(), f); std::fclose(f);

    TakeCore core;
    check(core.open(backingPath, 2, 1000, 0, outPath) && core.hasMonitor(), "take opens with its backing");
    std::atomic<bool> run{true};
    std::thread disk([&] { while (run.load()) { core.pump(); std::this_thread::sleep_for(std::chrono::milliseconds(4)); } });
    std::vector<int16_t> heard, mic(frames);
    for (int i = 0; i < frames; i++) mic[i] = static_cast<int16_t>((i * 7) % 30000 - 15000);
    std::thread out([&] {
        int16_t buf[192 * 2];
        for (int done = 0; done < RATE * 2; done += 192) { core.renderOutput(buf, 192); heard.insert(heard.end(), buf, buf + 384); std::this_thread::sleep_for(std::chrono::microseconds(300)); }
    });
    std::thread in([&] {
        for (int done = 0; done < frames; done += 240) { core.captureInput(mic.data() + done, std::min(240, frames - done)); std::this_thread::sleep_for(std::chrono::microseconds(300)); }
    });
    out.join(); in.join(); run.store(false); disk.join();
    check(core.elapsedMs() == 3000, "elapsed time follows captured audio");
    check(core.gaps() == 0, "audio threads never found a queue empty or full");
    const int64_t bytes = core.finish();
    check(bytes == frames * 2, "every recorded sample reaches the file");

    bool backingOk = true;  // started 1 s in; the file ends after 2 s, then silence
    for (int i = 0; i < RATE * 2 && backingOk; i++) backingOk = heard[i * 2] == backing[(RATE + i) * 2] && heard[i * 2 + 1] == backing[(RATE + i) * 2 + 1];
    check(backingOk, "backing plays from the requested position, sample for sample");

    f = std::fopen(outPath.c_str(), "rb"); std::vector<uint8_t> wav(44 + bytes); const size_t got = std::fread(wav.data(), 1, wav.size() + 1, f); std::fclose(f);
    check(got == wav.size() && !std::memcmp(wav.data(), "RIFF", 4) && !std::memcmp(wav.data() + 8, "WAVEfmt ", 8) && !std::memcmp(wav.data() + 36, "data", 4), "take is a complete WAV file");
    uint32_t rate, size; std::memcpy(&rate, wav.data() + 24, 4); std::memcpy(&size, wav.data() + 40, 4);
    check(rate == 44100 && size == bytes && wav[22] == 1 && wav[34] == 16, "header says 44.1 kHz 16-bit mono with the right length");
    const int16_t* pcm = reinterpret_cast<const int16_t*>(wav.data() + 44);
    bool same = true; for (int i = 220; i < frames - 220 && same; i++) same = pcm[i] == mic[i];
    check(same, "recorded audio is identical outside the 5 ms fades");
    check(pcm[0] == 0 && std::abs(pcm[frames - 1]) <= std::abs(mic[frames - 1]) / 100 + 1, "take fades in and out");

    // Metronome only: clicks at each beat, accent on the first of four, silence between.
    TakeCore click;
    check(click.open("", 2, 0, 120, outPath) && click.hasMonitor(), "metronome alone still counts as monitor");
    std::vector<int16_t> bar(RATE * 2 * 2); click.renderOutput(bar.data(), RATE * 2);
    int peakAt0 = 0, peakAtBeat = 0, between = 0;
    for (int i = 0; i < 2205; i++) { peakAt0 = std::max(peakAt0, std::abs(bar[i * 2])); peakAtBeat = std::max(peakAtBeat, std::abs(bar[(22050 + i) * 2])); }
    for (int i = 4000; i < 22000; i++) between = std::max(between, std::abs(bar[i * 2]));
    check(peakAt0 > 3000 && peakAtBeat > 3000 && between == 0, "metronome clicks on the beat and is silent between");
    click.finish();

    TakeCore none;
    check(none.open("", 2, 0, 0, outPath) && !none.hasMonitor(), "no backing and no metronome means no monitor");
    check(none.finish() == 0, "an empty take reports zero bytes");
    check(!TakeCore().open("", 3, 0, 0, outPath), "invalid channel count is refused");
}

int main(int argc, char** argv) {
    effects();
    take(argc > 1 ? argv[1] : "/tmp");
    std::printf("ALL OK\n");
    return 0;
}
