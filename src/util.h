#pragma once
// Small shared helpers: hashing, colors, UTF-8.
#include <Arduino.h>

/** Cheap integer hash used for stateless pseudo-random particles. */
inline uint32_t hash32(uint32_t x) {
  x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16;
  return x;
}

/** Linear blend of two 0xRRGGBB colors, t in 0..255 (0 = a, 255 = b). */
inline uint32_t blend888(uint32_t a, uint32_t b, uint8_t t) {
  uint32_t out = 0;
  for (int s = 16; s >= 0; s -= 8) {
    int ca = (a >> s) & 255, cb = (b >> s) & 255;
    out |= (uint32_t)(ca + (cb - ca) * t / 255) << s;
  }
  return out;
}

/** Fully saturated rainbow color for hue 0..255, as 0xRRGGBB. */
inline uint32_t hueRgb(uint8_t h) {
  uint8_t region = h / 43, f = (h - region * 43) * 6, r, g, b;
  switch (region) {
    case 0: r = 255; g = f; b = 0; break;
    case 1: r = 255 - f; g = 255; b = 0; break;
    case 2: r = 0; g = 255; b = f; break;
    case 3: r = 0; g = 255 - f; b = 255; break;
    case 4: r = f; g = 0; b = 255; break;
    default: r = 255; g = 0; b = 255 - f; break;
  }
  return ((uint32_t)r << 16) | ((uint32_t)g << 8) | b;
}

/** RGB888 -> RGB565. */
inline uint16_t rgb565(uint32_t c) {
  return ((c >> 8) & 0xF800) | ((c >> 5) & 0x07E0) | ((c >> 3) & 0x001F);
}

/** Byte length of the UTF-8 sequence starting with lead byte c. */
inline int utf8Len(uint8_t c) {
  if (c < 0x80) return 1;
  if ((c >> 5) == 6) return 2;
  if ((c >> 4) == 14) return 3;
  if ((c >> 3) == 30) return 4;
  return 1;
}
