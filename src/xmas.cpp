#include "xmas.h"
#include "xmas_internal.h"
#include "xmas_points.h"
#include "util.h"
#include <math.h>

// Timeline (ms): 12 s build plays once, then the finished tree stays; rotation, twinkle and light snow keep running on total t.
constexpr uint32_t BUILD_MS = 12000, ROT_MS = 20000, FADE_MS = 300, POP_MS = 250;
constexpr float TILT = 0.25f;

static uint8_t sinTab[256];
static uint16_t shadeLut[64][XMAS_LEVELS];   // 1 KB; built once
static bool ready = false;

static void initTables() {
  if (ready) return;
  for (int i = 0; i < 256; i++) sinTab[i] = (uint8_t)(127.5f + 127.5f * sinf(i * 6.2831853f / 256.0f));
  for (int m = 0; m < XMAS_MAT_COUNT; m++)
    for (int l = 0; l < XMAS_LEVELS; l++) {
      uint16_t c = XMAS_PALETTE[m];
      int f = 38 + 218 * l / 7, r = ((c >> 11) & 31) * f >> 8, gg = ((c >> 5) & 63) * f >> 8, b = (c & 31) * f >> 8;
      shadeLut[m][l] = (r << 11) | (gg << 5) | b;
    }
  ready = true;
}

uint8_t xmasSin(uint32_t phase) { return sinTab[phase & 255]; }
uint16_t xmasShade(uint8_t m, int level) { return shadeLut[m][constrain(level, 0, XMAS_LEVELS - 1)]; }

float xmasEaseOutBack(float x) {
  x = constrain(x, 0.0f, 1.0f) - 1.0f;
  return 1.0f + 3.5f * x * x * x + 2.5f * x * x;
}

float xmasScale(int w, int h) {
  float units = (XMAS_TOP_Y - XMAS_FLOOR_Y) / 256.0f;
  return fminf(0.92f * h / units, 0.97f * w / 12.76f);
}

/** Builds the frame camera: yaw from total time, fixed tilt, tree centred. */
static XmasCam makeCam(const LGFX_Sprite& g, uint32_t t) {
  float th = 6.2831853f * (t % ROT_MS) / ROT_MS;
  XmasCam k;
  k.c = lroundf(cosf(th) * 256); k.s = lroundf(sinf(th) * 256);
  k.ct = lroundf(cosf(TILT) * 256); k.st = lroundf(sinf(TILT) * 256);
  k.k16 = lroundf(xmasScale(g.width(), g.height()) * 40 * 16);
  k.cx = g.width() / 2; k.cy = g.height() / 2 - g.height() / 60;
  k.yc = (XMAS_TOP_Y + XMAS_FLOOR_Y) / 2;
  k.bucketEdge = 2 * 256;
  return k;
}

/** Number of points already visible (array is sorted by t0). */
static int visibleCount(uint32_t tl) {
  int lo = 0, hi = XMAS_COUNT;
  while (lo < hi) {
    int mid = (lo + hi) / 2;
    if ((uint32_t)XMAS_POINTS[mid].t0 * 50 <= tl) lo = mid + 1; else hi = mid;
  }
  return lo;
}

static inline void plot(LGFX_Sprite& g, int x, int y, uint16_t c) {
  if ((unsigned)x < (unsigned)g.width() && (unsigned)y < (unsigned)g.height()) g.drawPixel(x, y, c);
}

/** Fade-in: shade scaled down for points younger than FADE_MS. */
static inline int fadeLevel(int lvl, uint32_t age) { return age < FADE_MS ? (int)(lvl * age / FADE_MS) : lvl; }

/** Twinkling light: 1 px core plus a dim plus-shaped glow when bright. */
static void drawLight(LGFX_Sprite& g, const XmasProj& q, uint8_t mat, int i, uint32_t t, uint32_t age) {
  uint32_t hv = hash32(i);
  float sv = xmasSin(t * (2 + (hv & 3)) / 25 + ((hv >> 8) & 255)) / 255.0f;
  float d = constrain(q.z1 + 1536, 0, 3072) / 3072.0f;
  float b = (0.62f + 0.38f * (0.2f + 0.8f * sv)) * (0.6f + 0.4f * d);
  int lvl = fadeLevel((int)(b * 7 + 0.5f), age);
  plot(g, q.sx, q.sy, xmasShade(mat, lvl));
  if (lvl < 6) return;
  uint16_t glow = xmasShade(mat, 2);
  plot(g, q.sx - 1, q.sy, glow); plot(g, q.sx + 1, q.sy, glow);
  plot(g, q.sx, q.sy - 1, glow); plot(g, q.sx, q.sy + 1, glow);
}

/** One depth pass over all visible tree points: 1 px each, shaded by depth. */
static void drawPoints(LGFX_Sprite& g, const XmasCam& k, int pass, uint32_t tl, uint32_t t, int nVis) {
  for (int i = 0; i < nVis; i++) {
    const XmasPoint& p = XMAS_POINTS[i];
    if (xmasBucket(k, (p.z * k.c - p.x * k.s) >> 8) != pass) continue;
    XmasProj q = xmasProject(k, p.x, p.y, p.z);
    uint32_t age = tl - (uint32_t)p.t0 * 50;
    if (p.mat >= XMAS_MAT_LIGHT_FIRST && p.mat <= XMAS_MAT_LIGHT_LAST) { drawLight(g, q, p.mat, i, t, age); continue; }
    plot(g, q.sx, q.sy, xmasShade(p.mat, fadeLevel(xmasDepthLevel(q.z1), age)));
  }
}

/** Ornament balls: filled circle sized by perspective, 1 px highlight, pop-in. */
static void drawOrnaments(LGFX_Sprite& g, const XmasCam& k, int pass, uint32_t tl) {
  for (int i = 0; i < XMAS_ORNAMENT_COUNT; i++) {
    const XmasOrnament& o = XMAS_ORNAMENTS[i];
    if (tl < (uint32_t)o.t0 * 50) continue;
    XmasProj q = xmasProject(k, o.x, o.y, o.z);
    if (xmasBucket(k, q.z1) != pass) continue;
    uint32_t age = tl - (uint32_t)o.t0 * 50;
    float sc = age < POP_MS ? xmasEaseOutBack((float)age / POP_MS) : 1.0f;
    int r = (int)(o.r * sc) * k.k16 / q.den;
    if (sc < 0.15f) continue;
    r = max(1, r);
    int lvl = xmasDepthLevel(q.z1);
    g.fillCircle(q.sx, q.sy, r, xmasShade(o.mat, lvl));
    if (r >= 2) plot(g, q.sx - (r + 1) / 3, q.sy - (r + 1) / 3, xmasShade(XMAS_MAT_HILITE, lvl));
  }
}

/** Gold star on top: 10-vertex polygon fan, pop-in then twinkle; billboard (always faces the camera). */
static void drawStar(LGFX_Sprite& g, const XmasCam& k, uint32_t tl, uint32_t t) {
  static const int8_t V[10][2] = {{0, -64}, {38, -52}, {61, -20}, {61, 20}, {38, 52},
                                  {0, 64}, {-38, 52}, {-61, 20}, {-61, -20}, {-38, -52}};
  if (tl < (uint32_t)XMAS_STAR_T0 * 50) return;
  uint32_t age = tl - (uint32_t)XMAS_STAR_T0 * 50;
  float sc = age < POP_MS ? xmasEaseOutBack((float)age / POP_MS) : 1.0f;
  XmasProj q = xmasProject(k, 0, XMAS_STAR_Y, 0);
  int R = (int)(XMAS_STAR_R * sc) * k.k16 / q.den;
  if (R < 1) return;
  int lvl = 4 + (xmasSin(t / 12) * 4 >> 8), px[10], py[10];
  uint16_t c = xmasShade(XMAS_MAT_STAR, lvl);
  for (int j = 0; j < 10; j++) {
    int r = (j & 1) ? R * 9 / 20 : R;
    px[j] = q.sx + (V[j][0] * r >> 6); py[j] = q.sy + (V[j][1] * r >> 6);
  }
  for (int j = 0; j < 10; j++) g.fillTriangle(q.sx, q.sy, px[j], py[j], px[(j + 1) % 10], py[(j + 1) % 10], c);
  plot(g, q.sx, q.sy, xmasShade(XMAS_MAT_HILITE, 7));
}

void xmasDraw(LGFX_Sprite& g, const Message& m, uint32_t t) {
  initTables();
  uint32_t tl = t < BUILD_MS ? t : BUILD_MS;
  XmasCam k = makeCam(g, t);
  xmasBackground(g, m, k);
  xmasSnow(g, tl, t);
  int nVis = visibleCount(tl);
  for (int pass = 0; pass < XMAS_BUCKETS; pass++) {
    drawPoints(g, k, pass, tl, t, nVis);
    drawOrnaments(g, k, pass, tl);
    xmasPresents(g, k, pass, tl);
  }
  drawStar(g, k, tl, t);
}
