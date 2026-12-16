// xmas presents: shaded boxes with crossed ribbons and a bow, pop-in 0 -> 1.2 -> 1 (11-12 s).
#include "xmas_internal.h"
#include "xmas_points.h"

constexpr uint32_t POP_MS = 250;

struct Pt { int x, y; };
/** Box face: 4 corner indices (outward winding; bit0 = +x, bit1 = +y, bit2 = +z) and dims along u (a->b) / v (b->c): 0=w 1=h 2=d. */
struct Face { uint8_t i[4]; uint8_t du, dv; };
static const Face FACES[5] = {
    {{2, 6, 7, 3}, 2, 0},   // top
    {{1, 3, 7, 5}, 1, 2},   // +x
    {{0, 4, 6, 2}, 2, 1},   // -x
    {{4, 5, 7, 6}, 0, 1},   // +z
    {{0, 2, 3, 1}, 1, 0},   // -z
};

static inline Pt lerpPt(Pt a, Pt b, float t) { return {a.x + (int)((b.x - a.x) * t), a.y + (int)((b.y - a.y) * t)}; }
static inline Pt facePt(const Pt* p, float u, float v) { return lerpPt(lerpPt(p[0], p[1], u), lerpPt(p[3], p[2], u), v); }

/** Fills the sub-rectangle [u0,u1] x [v0,v1] of a projected face. */
static void fillSub(LGFX_Sprite& g, const Pt* p, float u0, float u1, float v0, float v1, uint16_t c) {
  Pt a = facePt(p, u0, v0), b = facePt(p, u1, v0), cc = facePt(p, u1, v1), d = facePt(p, u0, v1);
  g.fillTriangle(a.x, a.y, b.x, b.y, cc.x, cc.y, c);
  g.fillTriangle(a.x, a.y, cc.x, cc.y, d.x, d.y, c);
}

static inline int area2(const Pt* p) {
  return (p[1].x - p[0].x) * (p[2].y - p[1].y) - (p[1].y - p[0].y) * (p[2].x - p[1].x);
}

/** Draws one face; ribbons run along the full height on sides, in a cross on top. */
static void drawFace(LGFX_Sprite& g, const Pt* p, const Face& f, const int16_t* dim, bool top, uint16_t box, uint16_t rib) {
  float fu = (float)XMAS_RIBBON_HALF / dim[f.du], fv = (float)XMAS_RIBBON_HALF / dim[f.dv];
  fillSub(g, p, 0, 1, 0, 1, box);
  if (top || f.dv == 1) fillSub(g, p, 0.5f - fu, 0.5f + fu, 0, 1, rib);   // strip across u, full along v
  if (top || f.du == 1) fillSub(g, p, 0, 1, 0.5f - fv, 0.5f + fv, rib);  // strip across v, full along u
}

/** Two ribbon loops plus a knot on top of the box. */
static void drawBow(LGFX_Sprite& g, const XmasCam& k, const XmasPresent& p, float sc, int cs, int sn, uint16_t col) {
  int top = p.cy + (int)(p.h / 2 * sc) + (int)(51 * sc);
  for (int side = -1; side <= 1; side += 2) {
    int lx = side * (int)(56 * sc);
    XmasProj q = xmasProject(k, p.cx + ((lx * cs) >> 7), top, p.cz - ((lx * sn) >> 7));
    int r = max(2, (int)(51 * sc) * k.k16 / q.den);
    g.drawCircle(q.sx, q.sy, r, col);
  }
  XmasProj q = xmasProject(k, p.cx, top - 20, p.cz);
  g.fillCircle(q.sx, q.sy, 1, col);
}

/** Draws every present of depth pass `pass` that already appeared. */
void xmasPresents(LGFX_Sprite& g, const XmasCam& k, int pass, uint32_t tl) {
  for (int n = 0; n < XMAS_PRESENT_COUNT; n++) {
    const XmasPresent& p = XMAS_PRESENTS[n];
    if (tl < (uint32_t)p.t0 * 50) continue;
    XmasProj c = xmasProject(k, p.cx, p.cy, p.cz);
    if (xmasBucket(k, c.z1) != pass) continue;
    uint32_t age = tl - (uint32_t)p.t0 * 50;
    float sc = age < POP_MS ? xmasEaseOutBack((float)age / POP_MS) : 1.0f;
    if (sc < 0.15f) continue;
    int cs = (int)xmasSin(p.yaw + 64) - 128, sn = (int)xmasSin(p.yaw) - 128;
    int16_t dim[3] = {p.w, p.h, p.d};
    Pt sp[8];
    for (int i = 0; i < 8; i++) {
      int lx = (i & 1 ? 1 : -1) * (int)(p.w / 2 * sc), ly = (i & 2 ? 1 : -1) * (int)(p.h / 2 * sc), lz = (i & 4 ? 1 : -1) * (int)(p.d / 2 * sc);
      XmasProj q = xmasProject(k, p.cx + ((lx * cs + lz * sn) >> 7), p.cy + ly, p.cz + ((lz * cs - lx * sn) >> 7));
      sp[i] = {q.sx, q.sy};
    }
    int lvl = xmasDepthLevel(c.z1), topSign = 0;
    for (int fi = 0; fi < 5; fi++) {
      const Face& f = FACES[fi];
      Pt fp[4] = {sp[f.i[0]], sp[f.i[1]], sp[f.i[2]], sp[f.i[3]]};
      int a = area2(fp);
      if (fi == 0) topSign = a;
      if (a == 0 || (a > 0) != (topSign > 0)) continue;
      int fl = fi == 0 ? min(7, lvl + 1) : lvl - (fi & 1);
      drawFace(g, fp, f, dim, fi == 0, xmasShade(p.boxMat, fl), xmasShade(p.ribMat, fl));
    }
    drawBow(g, k, p, sc, cs, sn, xmasShade(p.ribMat, min(7, lvl + 1)));
  }
}
