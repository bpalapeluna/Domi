#include "effects.h"
#include "images.h"
#include "xmas.h"
#include "util.h"
#include <math.h>

static uint8_t sinTab[256];       // 0..255 sine
static uint16_t palRainbow[256];  // RGB565
static uint16_t palFire[256];
static bool tablesReady = false;

static void initTables() {
  if (tablesReady) return;
  for (int i = 0; i < 256; i++) {
    sinTab[i] = (uint8_t)(127.5f + 127.5f * sinf(i * 6.2831853f / 256.0f));
    palRainbow[i] = rgb565(hueRgb(i));
    int r = min(255, i * 3), gr = constrain((i - 85) * 3, 0, 255), b = constrain((i - 170) * 3, 0, 255);
    palFire[i] = rgb565(((uint32_t)r << 16) | (gr << 8) | b);
  }
  tablesReady = true;
}

// ---- gradients / image -------------------------------------------------

static void gradient(LGFX_Sprite& g, const Message& m, bool horizontal) {
  int n = horizontal ? g.width() : g.height();
  for (int i = 0; i < n; i++) {
    uint16_t c = rgb565(blend888(m.bgColor, m.bgColor2, i * 255 / max(1, n - 1)));
    if (horizontal) g.drawFastVLine(i, 0, g.height(), c);
    else g.drawFastHLine(0, i, g.width(), c);
  }
}

static void image(LGFX_Sprite& g, const Message& m) {
  g.fillScreen(rgb565(m.bgColor));
  const CachedImage* img = imageCached();
  if (!img) return;
  imageDraw(g, (g.width() - img->w) / 2, (g.height() - img->h) / 2);
}

// ---- particles (stateless: position derived from hash + time) -----------

static void stars(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  for (uint32_t i = 0; i < 50; i++) {
    uint32_t hv = hash32(i * 7919 + 1);
    int x = hv % g.width(), y = (hv >> 10) % g.height();
    uint8_t v = sinTab[(t / (6 + (hv & 7)) + (hv >> 20)) & 255];
    uint16_t c = rgb565(blend888(m.bgColor, 0xFFFFFF, v));
    g.drawPixel(x, y, c);
    if (v > 200) { g.drawPixel(x - 1, y, c); g.drawPixel(x + 1, y, c); g.drawPixel(x, y - 1, c); g.drawPixel(x, y + 1, c); }
  }
}

static void heart(LGFX_Sprite& g, int x, int y, int r, uint16_t c) {
  g.fillCircle(x - r / 2, y, (r + 1) / 2 + 1, c);
  g.fillCircle(x + r / 2, y, (r + 1) / 2 + 1, c);
  g.fillTriangle(x - r - 1, y + r / 4, x + r + 1, y + r / 4, x, y + r + r / 3, c);
}

static void hearts(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  uint16_t c1 = rgb565(m.bgColor2), c2 = rgb565(blend888(m.bgColor2, 0xFFFFFF, 90));
  for (uint32_t i = 0; i < 12; i++) {
    uint32_t hv = hash32(i * 131 + 7);
    int r = 3 + (hv >> 8) % 5, span = g.height() + 4 * r;
    int pos = ((t * (12 + (hv >> 12) % 20)) / 1000 + (hv >> 16)) % span;
    int x = hv % g.width() + ((int)sinTab[(t / 12 + (hv >> 20)) & 255] - 128) * 6 / 128;
    heart(g, x, g.height() + 2 * r - pos, r, (i & 1) ? c1 : c2);
  }
}

static void confetti(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  for (uint32_t i = 0; i < 40; i++) {
    uint32_t hv = hash32(i * 977 + 3);
    int span = g.height() + 12;
    int y = ((t * (25 + (hv >> 12) % 40)) / 1000 + (hv >> 16)) % span - 6;
    int x = hv % g.width() + ((int)sinTab[(t / 10 + (hv >> 20)) & 255] - 128) * 8 / 128;
    bool flat = ((t / 150 + i) & 1);
    g.fillRect(x, y, flat ? 5 : 2, flat ? 2 : 5, rgb565(hueRgb((hv >> 8) & 255)));
  }
}

static void snow(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  for (uint32_t i = 0; i < 55; i++) {
    uint32_t hv = hash32(i * 313 + 5);
    int s = 1 + (hv >> 8) % 3, span = g.height() + 6;
    int y = ((t * (10 + s * 8)) / 1000 + (hv >> 16)) % span - 3;
    int x = hv % g.width() + ((int)sinTab[(t / 20 + (hv >> 20)) & 255] - 128) * 5 / 128;
    g.fillCircle(x, y, s - 1 + (s > 1), 0xFFFF);
  }
}

static void bubbles(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  uint16_t c = rgb565(m.bgColor2), hi = rgb565(blend888(m.bgColor2, 0xFFFFFF, 160));
  for (uint32_t i = 0; i < 14; i++) {
    uint32_t hv = hash32(i * 57 + 11);
    int r = 3 + (hv >> 8) % 9, span = g.height() + 2 * r + 4;
    int y = g.height() + r - ((t * (14 + (hv >> 12) % 24)) / 1000 + (hv >> 16)) % span;
    int x = hv % g.width() + ((int)sinTab[(t / 15 + (hv >> 20)) & 255] - 128) * 8 / 128;
    g.drawCircle(x, y, r, c);
    g.drawPixel(x - r / 2, y - r / 2, hi);
  }
}

// ---- matrix rain --------------------------------------------------------

static void matrix(LGFX_Sprite& g, const Message& m, uint32_t t) {
  g.fillScreen(rgb565(m.bgColor));
  int rows = g.height() / 8 + 1;
  for (int col = 0; col < g.width() / 8; col++) {
    uint32_t hv = hash32(col * 4099 + 13);
    int trail = 6 + hv % 8, speed = 30 + (hv >> 8) % 70;
    int head = ((t * speed) / 8000 + (hv >> 16)) % (rows + trail);
    for (int k = 0; k < trail; k++) {
      int row = head - k;
      if (row < 0 || row >= rows) continue;
      uint32_t c = (k == 0) ? blend888(m.bgColor2, 0xFFFFFF, 170) : blend888(m.bgColor, m.bgColor2, 255 - k * 255 / trail);
      int x = col * 8 + 1, y = row * 8 + 1;
      g.fillRect(x, y, 5, 6, rgb565(c));
      uint32_t bits = hash32(col * 31 + row * 7 + ((t / 220) * (k == 0 ? 1 : 0)));
      g.fillRect(x + (bits & 3), y + ((bits >> 2) & 3), 1 + ((bits >> 4) & 1), 2, rgb565(m.bgColor));
    }
  }
}

// ---- plasma / rainbow / fire ---------------------------------------------

static void plasma(LGFX_Sprite& g, uint32_t t) {
  const int cell = 4;
  for (int cy = 0; cy * cell < g.height(); cy++)
    for (int cx = 0; cx * cell < g.width(); cx++) {
      int v = sinTab[(cx * 5 + t / 9) & 255] + sinTab[(cy * 7 + 255 - (t / 11 & 255)) & 255] +
              sinTab[((cx + cy) * 4 + t / 7) & 255];
      g.fillRect(cx * cell, cy * cell, cell, cell, palRainbow[(v / 3 + t / 20) & 255]);
    }
}

static void rainbowBg(LGFX_Sprite& g, uint32_t t) {
  for (int x = 0; x < g.width(); x++) g.drawFastVLine(x, 0, g.height(), palRainbow[(x * 2 + t / 6) & 255]);
}

constexpr int FIRE_CELL = 3;
constexpr int FIRE_MAX = 80 * 80;
static uint8_t heat[FIRE_MAX + 128];

void effectsReset() { memset(heat, 0, sizeof heat); }

static void fire(LGFX_Sprite& g, const Message& m) {
  int fw = (g.width() + FIRE_CELL - 1) / FIRE_CELL, fh = (g.height() + FIRE_CELL - 1) / FIRE_CELL;
  if (fw * fh > FIRE_MAX) return;
  for (int x = 0; x < fw; x++) heat[(fh - 1) * fw + x] = (random(100) < 85) ? 150 + random(106) : 0;
  for (int y = 0; y < fh - 1; y++)
    for (int x = 0; x < fw; x++) {
      int below = (y + 1) * fw, below2 = min(y + 2, fh - 1) * fw;
      int sum = heat[below + max(x - 1, 0)] + heat[below + x] + heat[below + min(x + 1, fw - 1)] + heat[below2 + x];
      heat[y * fw + x] = max(0, sum / 4 - (int)random(0, 9));
    }
  g.fillScreen(rgb565(m.bgColor));
  for (int y = 0; y < fh; y++)
    for (int x = 0; x < fw; x++) {
      uint8_t v = heat[y * fw + x];
      if (v > 20) g.fillRect(x * FIRE_CELL, y * FIRE_CELL, FIRE_CELL, FIRE_CELL, palFire[v]);
    }
}

void effectsDraw(LGFX_Sprite& g, const Message& m, uint32_t t) {
  initTables();
  switch (m.bg) {
    case Bg::GradientH: gradient(g, m, true); break;
    case Bg::GradientV: gradient(g, m, false); break;
    case Bg::Image: image(g, m); break;
    case Bg::Stars: stars(g, m, t); break;
    case Bg::Hearts: hearts(g, m, t); break;
    case Bg::Confetti: confetti(g, m, t); break;
    case Bg::Matrix: matrix(g, m, t); break;
    case Bg::Plasma: plasma(g, t); break;
    case Bg::Rainbow: rainbowBg(g, t); break;
    case Bg::Fire: fire(g, m); break;
    case Bg::Snow: snow(g, m, t); break;
    case Bg::Bubbles: bubbles(g, m, t); break;
    case Bg::Xmas: xmasDraw(g, m, t); break;
    default: g.fillScreen(rgb565(m.bgColor)); break;
  }
}
