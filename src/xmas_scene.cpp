// xmas scene: static-ish background (dot grid, perspective floor) and stateless snow.
#include "xmas_internal.h"
#include "xmas_points.h"
#include "util.h"

constexpr int FLOOR_RINGS = 3, FLOOR_SEGS = 24, FLOOR_SPOKES = 12, SNOW_FLAKES = 70;
constexpr uint32_t SNOW_FULL_MS = 2000;

/** Dim rings and spokes on the floor plane, rotating with the camera. */
static void drawFloor(LGFX_Sprite& g, const XmasCam& k, uint16_t col) {
  for (int ring = 1; ring <= FLOOR_RINGS; ring++) {
    int r = ring * 640;   // 2.5 world units per ring
    XmasProj prev{};
    for (int j = 0; j <= FLOOR_SEGS; j++) {
      uint32_t a = j * 256 / FLOOR_SEGS;
      int x = r * ((int)xmasSin(a + 64) - 128) >> 7, z = r * ((int)xmasSin(a) - 128) >> 7;
      XmasProj q = xmasProject(k, x, XMAS_FLOOR_Y, z);
      if (j) g.drawLine(prev.sx, prev.sy, q.sx, q.sy, col);
      prev = q;
    }
  }
  for (int j = 0; j < FLOOR_SPOKES; j++) {
    uint32_t a = j * 256 / FLOOR_SPOKES;
    int cx = (int)xmasSin(a + 64) - 128, cz = (int)xmasSin(a) - 128;
    XmasProj p0 = xmasProject(k, 200 * cx >> 7, XMAS_FLOOR_Y, 200 * cz >> 7);
    XmasProj p1 = xmasProject(k, 1920 * cx >> 7, XMAS_FLOOR_Y, 1920 * cz >> 7);
    g.drawLine(p0.sx, p0.sy, p1.sx, p1.sy, col);
  }
}

void xmasBackground(LGFX_Sprite& g, const Message& m, const XmasCam& k) {
  g.fillScreen(rgb565(m.bgColor));
  uint16_t dot = rgb565(blend888(m.bgColor, 0x3a4660, 31));
  for (int y = 3; y < g.height(); y += 6)
    for (int x = 3; x < g.width(); x += 6) g.drawPixel(x, y, dot);
  drawFloor(g, k, rgb565(blend888(m.bgColor, 0x3a4660, 55)));
}

/** ~70 stateless flakes (hash + time); full density and bright for the first 2 s of the build, then ~45 % and dim. */
void xmasSnow(LGFX_Sprite& g, uint32_t tLoop, uint32_t t) {
  bool full = tLoop < SNOW_FULL_MS;
  int n = full ? SNOW_FLAKES : SNOW_FLAKES * 45 / 100;
  uint16_t col = full ? rgb565(0xe8eef8) : rgb565(0x8f9bb0);
  int w = g.width(), span = g.height() + 6;
  for (int i = 0; i < n; i++) {
    uint32_t hv = hash32(i * 313 + 5);
    int speed = 10 + (hv >> 8) % 30;
    int y = ((t * speed) / 1000 + (hv >> 16)) % span - 3;
    int x = hv % w + ((int)xmasSin(t / 25 + (hv >> 20)) - 128) * 5 / 128;
    g.drawPixel(x, y, col);
    if ((hv >> 4) % 10 >= 4) continue;
    g.drawPixel(x - 1, y, col); g.drawPixel(x + 1, y, col);
    g.drawPixel(x, y - 1, col); g.drawPixel(x, y + 1, col);
  }
}
