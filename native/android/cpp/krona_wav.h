// Finishes a recorded take on disk: 44-byte header for 16-bit mono PCM plus 5 ms fades,
// byte for byte what KronaAudioEngine.java writes. No Android headers, so tests can run it.
#pragma once
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <vector>

namespace krona {

constexpr int kWavHeaderBytes = 44;

inline void putLe(uint8_t* p, uint32_t v, int bytes) { for (int i = 0; i < bytes; i++) p[i] = static_cast<uint8_t>(v >> (8 * i)); }

/** `file` is opened for update and already holds 44 placeholder bytes followed by `dataBytes` of PCM. */
inline bool finishWav(std::FILE* file, int64_t dataBytes, int rate) {
    uint8_t h[kWavHeaderBytes] = {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'A', 'V', 'E', 'f', 'm', 't', ' '};
    putLe(h + 4, static_cast<uint32_t>(dataBytes + 36), 4);
    putLe(h + 16, 16, 4); putLe(h + 20, 1, 2); putLe(h + 22, 1, 2);
    putLe(h + 24, static_cast<uint32_t>(rate), 4); putLe(h + 28, static_cast<uint32_t>(rate * 2), 4);
    putLe(h + 32, 2, 2); putLe(h + 34, 16, 2);
    h[36] = 'd'; h[37] = 'a'; h[38] = 't'; h[39] = 'a';
    putLe(h + 40, static_cast<uint32_t>(dataBytes), 4);
    if (std::fseek(file, 0, SEEK_SET) != 0 || std::fwrite(h, 1, sizeof h, file) != sizeof h) return false;

    const int64_t total = dataBytes / 2;
    const int fade = static_cast<int>(std::min<int64_t>(rate * 5 / 1000, total / 4));
    if (fade <= 0) return std::fflush(file) == 0;
    std::vector<int16_t> buf(static_cast<size_t>(fade));
    const size_t n = buf.size();
    // Start: silence to full level.
    if (std::fseek(file, kWavHeaderBytes, SEEK_SET) != 0 || std::fread(buf.data(), 2, n, file) != n) return false;
    for (int i = 0; i < fade; i++) buf[static_cast<size_t>(i)] = static_cast<int16_t>(buf[static_cast<size_t>(i)] * (i / static_cast<float>(fade)));
    if (std::fseek(file, kWavHeaderBytes, SEEK_SET) != 0 || std::fwrite(buf.data(), 2, n, file) != n) return false;
    // End: full level to silence.
    const long tail = static_cast<long>(kWavHeaderBytes + (total - fade) * 2);
    if (std::fseek(file, tail, SEEK_SET) != 0 || std::fread(buf.data(), 2, n, file) != n) return false;
    for (int i = 0; i < fade; i++) buf[static_cast<size_t>(i)] = static_cast<int16_t>(buf[static_cast<size_t>(i)] * ((fade - 1 - i) / static_cast<float>(fade)));
    if (std::fseek(file, tail, SEEK_SET) != 0 || std::fwrite(buf.data(), 2, n, file) != n) return false;
    return std::fflush(file) == 0;
}

}  // namespace krona
