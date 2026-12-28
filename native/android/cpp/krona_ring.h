// Lock-free queue for exactly one writer thread and one reader thread. The audio callback
// never waits on a lock, the disk or memory: that is what keeps the sound from breaking up.
#pragma once
#include <algorithm>
#include <atomic>
#include <cstddef>
#include <cstring>
#include <vector>

namespace krona {

template <typename T>
class Ring {
public:
    /** `capacity` must be a power of two. */
    explicit Ring(size_t capacity) : buf(capacity), mask(capacity - 1) {}
    size_t readable() const { return head.load(std::memory_order_acquire) - tail.load(std::memory_order_acquire); }
    size_t writable() const { return buf.size() - readable(); }
    /** Copies up to `n` items in; returns how many fitted. */
    size_t write(const T* src, size_t n) {
        const size_t h = head.load(std::memory_order_relaxed);
        n = std::min(n, buf.size() - (h - tail.load(std::memory_order_acquire)));
        const size_t at = h & mask, first = std::min(n, buf.size() - at);
        std::memcpy(buf.data() + at, src, first * sizeof(T));
        std::memcpy(buf.data(), src + first, (n - first) * sizeof(T));
        head.store(h + n, std::memory_order_release);
        return n;
    }
    /** Copies up to `n` items out; returns how many were available. */
    size_t read(T* dst, size_t n) {
        const size_t t = tail.load(std::memory_order_relaxed);
        n = std::min(n, head.load(std::memory_order_acquire) - t);
        const size_t at = t & mask, first = std::min(n, buf.size() - at);
        std::memcpy(dst, buf.data() + at, first * sizeof(T));
        std::memcpy(dst + first, buf.data(), (n - first) * sizeof(T));
        tail.store(t + n, std::memory_order_release);
        return n;
    }
private:
    std::vector<T> buf;
    size_t mask;
    std::atomic<size_t> head{0}, tail{0};
};

}  // namespace krona
