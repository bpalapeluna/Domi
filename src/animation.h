#pragma once
// Loops of independently decodable baseline JPEGs and their millisecond delays, stored in flash.
// DGA1 stores whole JPEGs. DGA2 stores their common start once plus, per frame, the rest and a mask of
// flat background pixels to repaint with one exact RGB565 colour.
#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace animation {
constexpr uint32_t MAGIC = 0x31414744; // "DGA1": the flash slot type marker for DGA1 and DGA2 payloads.
constexpr size_t MAX_BYTES = 65536 - 32;
constexpr size_t CANVAS = 240 * 135;

inline uint16_t little(const uint8_t* p) { return p[0] | (p[1] << 8); }
inline uint32_t delayMs(const uint8_t* p) { return little(p) | (uint32_t(little(p+2)) << 16); }

/** One JPEG (shared prefix, then its own tail) and the mask applied once it is decoded. */
struct Frame {
  const uint8_t* prefix;
  size_t prefixSize;
  const uint8_t* data;
  uint16_t size;
  const uint8_t* mask;
  uint16_t maskSize;

  size_t length() const { return prefixSize + size; }
  uint8_t operator[](size_t i) const { return i < prefixSize ? prefix[i] : data[i-prefixSize]; }
  uint16_t big(size_t i) const { return ((*this)[i] << 8) | (*this)[i+1]; }
};

struct Movie {
  const uint8_t* records = nullptr;
  const uint8_t* prefix = nullptr;
  uint16_t prefixSize = 0, fill = 0;
  uint8_t stride = 6; // Record header bytes: DGA2 adds the mask length.
  uint16_t width = 0, height = 0, count = 0;
  uint32_t duration = 0;

  /** The record at this address as a frame. */
  Frame frame(const uint8_t* record) const {
    const uint16_t size = little(record+4), mask = stride == 8 ? little(record+6) : 0;
    return {prefix, prefixSize, record+stride, size, record+stride+size, mask};
  }

  /** Only called on an immutable slot validated by open(). */
  Frame at(uint32_t elapsed) const {
    if (!duration) return {};
    const auto* record = records;
    uint32_t time = elapsed % duration;
    for (unsigned i = 0; i < count; ++i) {
      const auto found = frame(record);
      const uint32_t delay = delayMs(record);
      if (time < delay) return found;
      time -= delay;
      record = found.mask + found.maskSize;
    }
    return {};
  }
};

/** Bound the scan and require a baseline frame with the advertised resolution. */
inline bool jpeg(const Frame& p, const Movie& m) {
  const size_t n = p.length();
  if (n < 20 || p.big(0) != 0xffd8 || p.big(n-2) != 0xffd9) return false;
  bool baseline = false;
  for (size_t i = 2; i+4 <= n-2;) {
    if (p[i] != 0xff) return false;
    const auto marker = p[i+1];
    const uint16_t size = p.big(i+2);
    if (size < 2 || i+2+size > n-2) return false;
    if (marker == 0xda) return baseline && size == 12 && i+2+size < n-2;
    if (marker == 0xc0) {
      if (baseline || size != 17 || p[i+4] != 8 || p[i+9] != 3) return false;
      if (p.big(i+5) != m.height || p.big(i+7) != m.width) return false;
      baseline = true;
    } else if (marker != 0xdb && marker != 0xc4 && marker != 0xdd && marker < 0xe0) {
      return false;
    }
    i += 2+size;
  }
  return false;
}

/** Walk alternating keep/fill runs. An empty mask is valid; otherwise the runs must cover the canvas exactly. */
template <typename Visit>
bool runs(const uint8_t* mask, size_t bytes, Visit visit) {
  size_t at = 0, run = 0;
  bool filled = false;
  for (size_t i = 0; i < bytes; ++i) {
    run += mask[i];
    if (mask[i] == 255) continue;
    if (run > CANVAS-at) return false;
    visit(at, run, filled);
    at += run;
    run = 0;
    filled = !filled;
  }
  return !bytes || (at == CANVAS && mask[bytes-1] < 255);
}

/** Finish a decoded 240x135 canvas of byte-swapped RGB565: repaint the masked background with its exact
 *  colour and turn TJpgDec's dithered black (0x0020, 0x0040) back into black. */
inline void finish(uint16_t* canvas, uint16_t fill, const uint8_t* mask, size_t bytes) {
  const uint16_t colour = static_cast<uint16_t>((fill << 8) | (fill >> 8));
  const auto visit = [&](size_t at, size_t n, bool filled) {
    if (filled) std::fill_n(canvas+at, n, colour);
    else std::replace_if(canvas+at, canvas+at+n, [](uint16_t p) { return p == 0x2000 || p == 0x4000; }, 0);
  };
  if (!bytes) visit(0, CANVAS, false);
  else runs(mask, bytes, visit);
}

/** Validate every offset before exposing mapped bytes to the renderer. */
inline bool open(const uint8_t* data, size_t bytes, Movie& result) {
  result = {};
  if (!data || bytes < 16 || bytes > MAX_BYTES || little(data+4) != bytes) return false;
  Movie m;
  if (!memcmp(data, "DGA2", 4)) {
    m.stride = 8;
    m.fill = little(data+12);
    m.prefixSize = little(data+14);
    m.prefix = data+16;
  } else if (memcmp(data, "DGA1", 4)) return false;
  m.count = little(data+6);
  m.width = little(data+8);
  m.height = little(data+10);
  if (m.count < 2 || m.count > 96 || m.width < 80 || m.width > 240 || m.width*9 != m.height*16) return false;
  size_t offset = m.stride == 8 ? 16u + m.prefixSize : 12u;
  if (offset > bytes) return false;
  m.records = data+offset;
  for (unsigned i = 0; i < m.count; ++i) {
    if (offset+m.stride > bytes) return false;
    const uint32_t delay = delayMs(data+offset);
    const auto frame = m.frame(data+offset);
    offset += m.stride + frame.size + frame.maskSize;
    if (delay < 20 || delay > 393210000 || offset > bytes) return false;
    if (!jpeg(frame, m) || !runs(frame.mask, frame.maskSize, [](size_t, size_t, bool) {})) return false;
    m.duration += delay;
    if (m.duration > 393210000) return false; // At most 600 GIF delays of 65535 centiseconds.
  }
  if (offset != bytes) return false;
  result = m;
  return true;
}
} // namespace animation
