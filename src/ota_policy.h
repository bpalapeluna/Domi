#pragma once
#include <stdint.h>
#include <stddef.h>

namespace ota {
constexpr size_t MAX_IMAGE = 0x150000, BLOCK = 4096;
constexpr char TARGET[] = "domi-t-display-v1";

/** Parse exactly three 0..999 components. Malformed tags never authorize an update. */
inline int versionNumber(const char* p) {
  if (!p) return -1;
  int value = 0;
  for (int i = 0; i < 3; ++i) {
    const char* start = p;
    int part = 0;
    while (*p >= '0' && *p <= '9') {
      if (p - start >= 3) return -1;
      part = part * 10 + *p++ - '0';
    }
    if (start == p || (p - start > 1 && *start == '0')) return -1;
    if (*p != (i == 2 ? '\0' : '.')) return -1;
    ++p;
    value = value * 1000 + part;
  }
  return value;
}

/** Require contiguous complete blocks, with just the last one allowed to be short. */
inline bool blockFits(size_t total, size_t received, size_t offset, size_t length) {
  if (!total || total > MAX_IMAGE || received >= total || offset != received) return false;
  const size_t left = total - received;
  return length == (left < BLOCK ? left : BLOCK);
}
}  // namespace ota
