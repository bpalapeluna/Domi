#pragma once
// DGA1: independently decodable baseline JPEGs and their millisecond delays, stored in flash.
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace animation {
constexpr uint32_t MAGIC = 0x31414744;
constexpr size_t MAX_BYTES = 65536 - 32;
constexpr size_t HEADER = 12, RECORD = 6;

inline uint16_t little(const uint8_t* p) { return p[0] | (p[1] << 8); }
inline uint16_t big(const uint8_t* p) { return (p[0] << 8) | p[1]; }
inline uint32_t delayMs(const uint8_t* p) { return little(p) | (uint32_t(little(p+2)) << 16); }

struct Frame {
  const uint8_t* data;
  uint16_t size;
};

struct Movie {
  const uint8_t* records = nullptr;
  uint16_t width = 0, height = 0, count = 0;
  uint32_t duration = 0;

  /** Only called on an immutable slot validated by open(). */
  Frame at(uint32_t elapsed) const {
    if (!duration) return {nullptr, 0};
    const auto* record = records;
    uint32_t time = elapsed % duration;
    for (unsigned i = 0; i < count; ++i) {
      const uint16_t length = little(record+4);
      const uint32_t delay = delayMs(record);
      if (time < delay) return {record+RECORD, length};
      time -= delay;
      record += RECORD + length;
    }
    return {nullptr, 0};
  }
};

/** Bound the scan and require a baseline frame with the advertised resolution. */
inline bool jpeg(const uint8_t* p, size_t n, const Movie& m) {
  if (n < 20 || big(p) != 0xffd8 || big(p+n-2) != 0xffd9) return false;
  bool baseline = false;
  for (size_t i = 2; i+4 <= n-2;) {
    if (p[i] != 0xff) return false;
    const auto marker = p[i+1];
    const uint16_t size = big(p+i+2);
    if (size < 2 || i+2+size > n-2) return false;
    if (marker == 0xda) return baseline && size == 12 && i+2+size < n-2;
    if (marker == 0xc0) {
      if (baseline || size != 17 || p[i+4] != 8 || p[i+9] != 3) return false;
      if (big(p+i+5) != m.height || big(p+i+7) != m.width) return false;
      baseline = true;
    } else if (marker != 0xdb && marker != 0xc4 && marker != 0xdd && marker < 0xe0) {
      return false;
    }
    i += 2+size;
  }
  return false;
}

/** Validate every offset before exposing mapped bytes to the renderer. */
inline bool open(const uint8_t* data, size_t bytes, Movie& result) {
  result = {};
  if (!data || bytes < HEADER || bytes > MAX_BYTES || memcmp(data, "DGA1", 4) || little(data+4) != bytes) return false;
  Movie m{data+HEADER, little(data+8), little(data+10), little(data+6), 0};
  if (m.count < 2 || m.count > 96 || m.width < 80 || m.width > 240 || m.width*9 != m.height*16) return false;
  size_t offset = HEADER;
  for (unsigned i = 0; i < m.count; ++i) {
    if (offset+RECORD > bytes) return false;
    const uint32_t delay = delayMs(data+offset);
    const uint16_t size = little(data+offset+4);
    offset += RECORD;
    if (delay < 20 || delay > 393210000 || offset+size > bytes) return false;
    if (!jpeg(data+offset, size, m)) return false;
    m.duration += delay;
    if (m.duration > 393210000) return false; // At most 600 GIF delays of 65535 centiseconds.
    offset += size;
  }
  if (offset != bytes) return false;
  result = m;
  return true;
}
} // namespace animation
