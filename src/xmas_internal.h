#pragma once
// Shared camera/shading helpers for the xmas scene (xmas*.cpp). Fixed-point: world units * 256.
#include <LovyanGFX.hpp>
#include "config.h"

constexpr int XMAS_CAM256 = 40 * 256;   // camera distance
constexpr int XMAS_LEVELS = 8;          // shade levels per material
constexpr int XMAS_BUCKETS = 3;         // back / middle / front depth passes

/** Per-frame camera. c,s = cos/sin of the yaw * 256; ct,st = tilt * 256; k16 = px/unit * 40 * 16. */
struct XmasCam {
  int cx, cy, k16, c, s, ct, st, yc;
  int bucketEdge;   // z1 threshold (world*256) between buckets
};

/** Projected point: screen pos, rotated depth z1 (world*256) and the perspective denominator. */
struct XmasProj { int sx, sy, z1, den; };

/** Projects a world point (x,y,z in world*256). */
inline XmasProj xmasProject(const XmasCam& k, int x, int y, int z) {
  int x1 = (x * k.c + z * k.s) >> 8, z1 = (z * k.c - x * k.s) >> 8, y1 = y - k.yc;
  int y2 = (y1 * k.ct - z1 * k.st) >> 8, z2 = (y1 * k.st + z1 * k.ct) >> 8;
  int den = (XMAS_CAM256 - z2) << 4;
  return {k.cx + x1 * k.k16 / den, k.cy - y2 * k.k16 / den, z1, den};
}

/** Depth pass (0 back .. 2 front) for a rotated depth z1. */
inline int xmasBucket(const XmasCam& k, int z1) { return z1 < -k.bucketEdge ? 0 : z1 > k.bucketEdge ? 2 : 1; }

/** Shade level 0..7 for depth z1 (brightness ~0.35 back -> 1.0 front). */
inline int xmasDepthLevel(int z1) {
  int dq = constrain(z1 + 1536, 0, 3072);
  return (181240 + 91 * dq) / 61440;
}

/** Pixels per world unit for a w x h sprite (tree fits ~92 % of height, never wider than the sprite). */
float xmasScale(int w, int h);
/** Shaded RGB565 of material m at level 0..7. */
uint16_t xmasShade(uint8_t m, int level);
/** 0..255 sine lookup for phase 0..255. */
uint8_t xmasSin(uint32_t phase);
/** easeOutBack(x), x clamped to 0..1: 0 -> ~1.12 -> 1. */
float xmasEaseOutBack(float x);

// xmas_scene.cpp
void xmasBackground(LGFX_Sprite& g, const Message& m, const XmasCam& k);
void xmasSnow(LGFX_Sprite& g, uint32_t tLoop, uint32_t t);
// xmas_presents.cpp
void xmasPresents(LGFX_Sprite& g, const XmasCam& k, int pass, uint32_t tLoop);
