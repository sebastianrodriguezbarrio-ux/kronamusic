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
#include "krona_studio.h"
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

// K-Tune, Space, Wide and the prepared-track job. Sample-for-sample parity of K-Tune with the web
// tuner and of Space with the browser's convolver is checked separately against their real output.
static void studio() {
    const double pi = 3.14159265358979323846;
    // A voice-like tone 40 cents sharp of A3 must come out on A3 (220 Hz) with the same length.
    const int n = RATE * 2; std::vector<float> voice(n);
    for (int i = 0; i < n; i++) { const double ph = 2 * pi * 225.2 * i / RATE; voice[i] = static_cast<float>(.4 * std::sin(ph) + .2 * std::sin(2 * ph + 1) + .1 * std::sin(3 * ph + 2)); }
    const VoiceMap map = analyzeVoice(voice.data(), voice.size(), RATE);
    check(!map.marks.empty() && std::fabs(map.med[map.med.size() / 2] - 225.2) < 2, "K-Tune hears the sung pitch");
    auto cycles = [&](const std::vector<float>& a) { int c = 0; double low = 0, before = 0;
        for (int i = RATE / 2; i < RATE * 3 / 2; i++) { low += (a[i] - low) * .05; if (before <= 0 && low > 0) c++; before = low; } return c; };
    TuneSettings t;
    const auto tuned = tuneVoice(voice.data(), voice.size(), RATE, t, map);
    check(tuned.size() == voice.size() && std::abs(cycles(tuned) - 220) <= 1 && std::abs(cycles(voice) - 225) <= 1, "K-Tune moves the voice onto the note and keeps its length");
    t.strength = 0; t.shift = 12;
    check(std::abs(cycles(tuneVoice(voice.data(), voice.size(), RATE, t, map)) - 450) <= 3, "octave layer doubles the pitch");
    t.shift = 0;
    check(tuneVoice(voice.data(), voice.size(), RATE, t, map) == voice, "K-Tune at zero leaves the take untouched");
    const std::vector<float> hush(RATE, 0.f);
    check(analyzeVoice(hush.data(), hush.size(), RATE).marks.empty(), "silence has no pitch");

    // Space: one click in, the room out; the click itself is untouched and silence stays silent.
    std::vector<float> click(RATE * 2 * 4, 0.f); click[0] = .5f; click[1] = .5f;
    SpaceSettings sp; sp.shortSend = .5; sp.pre = 0;
    auto wet = click; applySpace(wet.data(), wet.size() / 2, RATE, sp);
    double early = 0, late = 0, ring = 0;
    for (int i = 100; i < RATE / 10; i++) early = std::max(early, static_cast<double>(std::fabs(wet[i * 2])));
    for (int i = RATE * 6 / 10; i < RATE * 7 / 10; i++) late = std::max(late, static_cast<double>(std::fabs(wet[i * 2])));
    for (int i = RATE; i < RATE * 4; i++) ring = std::max(ring, static_cast<double>(std::fabs(wet[i * 2])));
    check(early > 1e-4 && late < early * .05 && ring < 1e-6, "short room decays within 0.7 s");
    sp.shortSend = 0; sp.longSend = .5;
    auto hall = click; applySpace(hall.data(), hall.size() / 2, RATE, sp);
    double far = 0; for (int i = RATE; i < RATE * 2; i++) far = std::max(far, static_cast<double>(std::fabs(hall[i * 2])));
    check(far > 1e-6, "long room still sounds after a second");
    bool differ = false; for (int i = 200; i < 2000 && !differ; i++) differ = hall[i * 2] != hall[i * 2 + 1];
    check(differ, "room is stereo");
    std::vector<float> none(RATE * 2, 0.f); auto still = none; sp.wide = .5; applySpace(still.data(), still.size() / 2, RATE, sp);
    check(still == none, "silence in, silence out");
    auto same = click; applySpace(same.data(), same.size() / 2, RATE, SpaceSettings());
    check(same == click, "Space and Wide off change nothing");
    SpaceSettings wd; wd.wide = .5; auto wide = click; applySpace(wide.data(), wide.size() / 2, RATE, wd);
    check(std::fabs(wide[750 * 2] - .25) < 1e-6 && wide[750 * 2 + 1] == 0 && std::fabs(wide[1279 * 2 + 1] - .25) < 1e-6 && wide[1279 * 2] == 0, "Wide adds 17 ms left and 29 ms right");
    // Loud singing pushes its own room down.
    std::vector<float> sung(RATE * 2 * 2); for (int i = 0; i < RATE * 2; i++) sung[i * 2] = sung[i * 2 + 1] = static_cast<float>(.5 * std::sin(2 * pi * 440 * i / RATE));
    SpaceSettings open; open.longSend = .5; SpaceSettings ducked = open; ducked.duck = 1;
    auto a = sung, b = sung; applySpace(a.data(), a.size() / 2, RATE, open); applySpace(b.data(), b.size() / 2, RATE, ducked);
    double wa = 0, wb = 0; for (size_t i = RATE; i < a.size(); i++) { wa += std::fabs(a[i] - sung[i]); wb += std::fabs(b[i] - sung[i]); }
    check(wb < wa * .3, "ducking lowers the room while the voice sings");

    // Prepared track: the take is sent once and re-rendered with new knobs without sending it again.
    StudioJob job; double p[StudioJob::PARAMS] = {0};
    p[13] = .25; p[14] = .25; p[19] = .02; p[20] = 200;
    check(job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == -1, "a take that was never sent is reported missing");
    check(!job.begin(7, 100, 1, n) && !job.begin(7, RATE, 3, n) && job.begin(7, RATE, 1, n), "bad takes are refused");
    check(job.append(7, voice.data(), n / 2) && job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == -1, "an incomplete take cannot be rendered");
    check(!job.append(8, voice.data(), 10) && job.append(7, voice.data() + n / 2, n - n / 2) && !job.append(7, voice.data(), 1), "takes cannot overflow or mix");
    check(job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == n, "dry render keeps the length");
    std::vector<float> got(n * 2); check(job.read(7, 0, got.data(), n) && !job.read(7, 1, got.data(), n) && !job.read(9, 0, got.data(), n), "result is read back within bounds only");
    bool dry = true; for (int i = 0; i < n && dry; i++) dry = got[i * 2] == voice[i] && got[i * 2 + 1] == voice[i];
    check(dry, "mono take comes back on both sides, unchanged");
    p[0] = 1; p[18] = .4; p[22] = RATE * 4;
    check(job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == n + RATE * 4, "tuned render with Space grows a tail, without re-sending the take");
    std::vector<float> full((n + RATE * 4) * 2); check(job.read(7, 0, full.data(), n + RATE * 4), "tail is readable");
    double tailPeak = 0; for (int i = n + 1000; i < n + RATE; i++) tailPeak = std::max(tailPeak, static_cast<double>(std::fabs(full[i * 2])));
    std::vector<float> frontMono(RATE * 2); for (int i = 0; i < RATE * 2; i++) frontMono[i] = full[i * 2];
    check(tailPeak > 1e-5 && std::abs(cycles(frontMono) - 220) <= 2, "the result is tuned and the room rings after the voice ends");
    p[21] = NAN; check(job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == -2, "invalid knobs are refused");
    job.clear(); p[21] = 0; check(job.run(7, RATE, 1, n, p, StudioJob::PARAMS) == -1, "a cleared take is gone");
}

static void noiseReduction() {
    const size_t frames = RATE * 3;
    std::vector<float> noisy(frames), voice(frames);
    uint32_t seed = 123;
    for (size_t i = 0; i < frames; ++i) {
        seed = seed * 1664525u + 1013904223u;
        const double t = static_cast<double>(i) / RATE;
        voice[i] = t > 1 && t < 2.5 ? static_cast<float>(.17 * std::sin(t * 2 * 3.14159265358979323846 * 180) + .08 * std::sin(t * 2 * 3.14159265358979323846 * 360) + .04 * std::sin(t * 2 * 3.14159265358979323846 * 6000)) : 0;
        noisy[i] = voice[i] + static_cast<float>(static_cast<int32_t>(seed) / 2147483648. * .015);
    }
    check(reduceNoise(noisy.data(), frames, 1, 0) == noisy, "N-void at zero is sample-identical bypass");
    const auto mild = reduceNoise(noisy.data(), frames, 1, .35), cleaned = reduceNoise(noisy.data(), frames, 1, 1);
    double before = 0, after = 0, mid = 0;
    for (size_t i = RATE / 4; i < RATE * 3 / 4; ++i) { before += noisy[i] * noisy[i]; after += cleaned[i] * cleaned[i]; mid += mild[i] * mild[i]; }
    std::printf("N-void noise ratio %.3f, mild %.3f\n", std::sqrt(after / before), std::sqrt(mid / before));
    check(after < before * .4 && after < mid && mid < before, "N-void reduces steady background, with adjustable intensity");
    auto amplitude = [&](const std::vector<float>& a, double hz) { double s = 0, c = 0; const size_t from = RATE * 5 / 4, end = RATE * 9 / 4; for (size_t i = from; i < end; ++i) { const double phase = i * 2 * 3.14159265358979323846 * hz / RATE; s += a[i] * std::sin(phase); c += a[i] * std::cos(phase); } return 2 * std::sqrt(s * s + c * c) / (end - from); };
    for (double hz : {180., 360., 6000.}) check(amplitude(cleaned, hz) / amplitude(voice, hz) > .9, "N-void preserves low and high voice harmonics in a noisy take");
    std::vector<float> silent(frames * 2, 0.f);
    check(reduceNoise(silent.data(), frames, 2, 1) == silent, "N-void silence stays silent on both channels");
    std::vector<float> stereo(frames * 2); for (size_t i = 0; i < frames; ++i) { stereo[i * 2] = noisy[i]; stereo[i * 2 + 1] = -noisy[i]; }
    const auto two = reduceNoise(stereo.data(), frames, 2, .6);
    bool valid = two.size() == stereo.size(); for (size_t i = 0; i < frames; ++i) valid = valid && std::isfinite(two[i * 2]) && std::fabs(two[i * 2] + two[i * 2 + 1]) < 1e-6;
    check(valid, "N-void preserves length, channel polarity and finite samples");
    StudioJob job; double p[StudioJob::PARAMS] = {0};
    check(job.begin(55, RATE, 1, frames) && job.append(55, noisy.data(), frames), "N-void take uploaded once");
    p[23] = 1;
    check(job.run(55, RATE, 1, frames, p, 24) == static_cast<long long>(frames), "N-void renders in StudioJob without adding latency or tail");
    std::vector<float> result(frames * 2); job.read(55, 0, result.data(), frames);
    check(std::fabs(result[RATE] - cleaned[RATE / 2]) < 1e-6, "StudioJob applies N-void before the other effects");
    check(job.run(55, RATE, 1, frames, p, 23) == static_cast<long long>(frames), "legacy 23-parameter job remains accepted");
    job.read(55, 0, result.data(), frames);
    check(result[RATE] == noisy[RATE / 2], "legacy jobs and bypass restore the original take");
}

int main(int argc, char** argv) {
    noiseReduction();
    effects();
    studio();
    take(argc > 1 ? argv[1] : "/tmp");
    std::printf("ALL OK\n");
    return 0;
}
