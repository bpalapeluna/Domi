#include "text_render.h"
#include "fonts.h"
#include "util.h"
#include <math.h>

constexpr int MAX_LINES = 8;  // extra lines are dropped

struct Block {
  String line[MAX_LINES];
  int w[MAX_LINES] = {0};
  int n = 0, maxW = 0, lineH = 0, totalH = 0, chars = 0;
};

/** Per-frame animation result. */
struct Pose {
  float scaleMul = 1.0f;
  bool visible = true;
  int reveal = 1 << 30;  // max characters shown (typewriter)
  bool wave = false;
};

static int countChars(const String& s) {
  int n = 0;
  for (const uint8_t* p = (const uint8_t*)s.c_str(); *p; p += utf8Len(*p)) n++;
  return n;
}

static String utf8Prefix(const String& s, int nChars) {
  const uint8_t* p = (const uint8_t*)s.c_str();
  int bytes = 0;
  for (int i = 0; i < nChars && p[bytes]; i++) bytes += utf8Len(p[bytes]);
  return s.substring(0, bytes);
}

static void splitLines(const String& s, Block& b) {
  int start = 0;
  while (b.n < MAX_LINES) {
    int nl = s.indexOf('\n', start);
    b.line[b.n++] = (nl < 0) ? s.substring(start) : s.substring(start, nl);
    if (nl < 0) break;
    start = nl + 1;
  }
}

/** Measures all lines with the current font/size set on g. */
static void measure(LGFX_Sprite& g, Block& b) {
  b.lineH = g.fontHeight();
  b.maxW = 0;
  b.chars = 0;
  for (int i = 0; i < b.n; i++) {
    b.w[i] = g.textWidth(b.line[i]);
    b.maxW = max(b.maxW, b.w[i]);
    b.chars += countChars(b.line[i]);
  }
  b.totalH = b.lineH * b.n;
}

static bool scrollsH(Anim a) { return a == Anim::ScrollLeft || a == Anim::ScrollRight; }
static bool scrollsV(Anim a) { return a == Anim::ScrollUp || a == Anim::ScrollDown; }

/** Scale before animation: fixed size or largest size that fits (only along non-scrolling axes). */
static float baseScale(LGFX_Sprite& g, const Message& m, Block& b) {
  if (!m.autoSize) return m.size;
  g.setTextSize(1.0f);
  measure(g, b);
  int pad = m.outline + (m.shadow ? 2 : 0) + 1;
  float s = 8.0f;
  if (!scrollsH(m.anim) && b.maxW > 0) s = min(s, (g.width() - 2 * pad) / (float)b.maxW);
  if (!scrollsV(m.anim) && b.totalH > 0) s = min(s, (g.height() - 2 * pad) / (float)b.totalH);
  if (m.anim == Anim::Bounce) s *= 0.7f;
  return max(floorf(s * 4) / 4, 0.25f);
}

static Pose poseFor(const Message& m, uint32_t t, int chars) {
  Pose p;
  float ph = t * (0.002f + 0.0008f * m.speed);
  switch (m.anim) {
    case Anim::Pulse: p.scaleMul = 1.0f + 0.15f * sinf(ph * 2); break;
    case Anim::Zoom: p.scaleMul = 0.4f + 0.6f * (0.5f + 0.5f * sinf(ph)); break;
    case Anim::Blink: p.visible = ((t / (1100 - m.speed * 100)) & 1) == 0; break;
    case Anim::Wave: p.wave = true; break;
    case Anim::Typewriter: {
      int cps = 3 + m.speed * 2;
      p.reveal = (int)((t * (uint32_t)cps / 1000) % (uint32_t)(chars + cps * 3 / 2 + 1));
      break;
    }
    default: break;
  }
  return p;
}

/** Triangle wave in [0, range]. */
static int triangle(uint32_t pos, int range) {
  if (range <= 0) return 0;
  int m = pos % (2 * range);
  return m > range ? 2 * range - m : m;
}

/** Block top-left from alignment + positional animation. */
static void place(LGFX_Sprite& g, const Message& m, const Block& b, uint32_t t, int pad, int& bx, int& by) {
  int W = g.width(), H = g.height();
  bx = m.align == Align::Left ? pad : m.align == Align::Right ? W - b.maxW - pad : (W - b.maxW) / 2;
  by = m.valign == VAlign::Top ? pad : m.valign == VAlign::Bottom ? H - b.totalH - pad : (H - b.totalH) / 2;
  uint32_t pps = 20 + m.speed * 20, pos = t * pps / 1000;
  switch (m.anim) {
    case Anim::ScrollLeft: bx = W - (int)(pos % (W + b.maxW)); break;
    case Anim::ScrollRight: bx = -b.maxW + (int)(pos % (W + b.maxW)); break;
    case Anim::ScrollUp: by = H - (int)(pos % (H + b.totalH)); break;
    case Anim::ScrollDown: by = -b.totalH + (int)(pos % (H + b.totalH)); break;
    case Anim::Shake: {
      int a = 1 + m.speed / 3;
      uint32_t hv = hash32(t / 40);
      bx += (int)(hv % (2 * a + 1)) - a;
      by += (int)((hv >> 8) % (2 * a + 1)) - a;
      break;
    }
    case Anim::Bounce:
      bx = 1 + triangle(t * m.speed * 12 / 1000, W - b.maxW - 2);
      by = 1 + triangle(t * m.speed * 9 / 1000, H - b.totalH - 2);
      break;
    case Anim::SlideIn: {
      float p = min(1.0f, t / (float)(1200 - m.speed * 100)), e = 1 - (1 - p) * (1 - p) * (1 - p);
      bx += (int)((1 - e) * W);
      break;
    }
    default: break;
  }
}

struct Pass {
  int dx, dy;
  bool flat;
  uint32_t flatColor;
};

/** Color of the glyph at index idx (x offset within the line) for the message text mode. */
static uint32_t glyphColor(const Message& m, uint32_t t, int idx, int xOff, int lw) {
  if (m.textMode == TextMode::Rainbow) return hueRgb((idx * 22 + t / 8) & 255);
  if (m.textMode == TextMode::Gradient) return blend888(m.color, m.color2, constrain(xOff * 255 / max(lw, 1), 0, 255));
  return m.color;
}

/** Draws one line; budget = characters still allowed to appear (typewriter). */
static void drawLine(LGFX_Sprite& g, const Message& m, const Pose& pose, const Pass& ps, const String& s, int x,
                     int y, int lw, int lineH, uint32_t t, int budget) {
  bool perChar = !ps.flat && m.textMode != TextMode::Solid;
  if (!perChar && !pose.wave) {
    g.setTextColor(ps.flat ? ps.flatColor : m.color);
    g.drawString(budget >= countChars(s) ? s : utf8Prefix(s, budget), x + ps.dx, y + ps.dy);
    return;
  }
  int cx = x, idx = 0;
  for (const char* p = s.c_str(); *p && idx < budget; idx++) {
    char buf[5] = {0};
    int len = utf8Len((uint8_t)*p);
    memcpy(buf, p, len);
    int dy = pose.wave ? (int)(sinf(t * (0.004f + 0.001f * m.speed) + idx * 0.8f) * lineH * 0.18f) : 0;
    g.setTextColor(ps.flat ? ps.flatColor : glyphColor(m, t, idx, cx - x, lw));
    g.drawString(buf, cx + ps.dx, y + dy + ps.dy);
    cx += g.textWidth(buf);
    p += len;
  }
}

static void drawBlock(LGFX_Sprite& g, const Message& m, const Pose& pose, const Pass& ps, const Block& b, int bx,
                      int by, uint32_t t) {
  int budget = pose.reveal;
  for (int i = 0; i < b.n; i++) {
    int x = m.align == Align::Left ? bx : m.align == Align::Right ? bx + b.maxW - b.w[i] : bx + (b.maxW - b.w[i]) / 2;
    drawLine(g, m, pose, ps, b.line[i], x, by + i * b.lineH, b.w[i], b.lineH, t, budget);
    budget -= countChars(b.line[i]);
    if (budget <= 0) break;
  }
}

void textDraw(LGFX_Sprite& g, const Message& m, const String& text, uint32_t t) {
  if (text.length() == 0) return;  // background-only message
  const FontDef* fd = findFont(m.font);
  if (!fd) fd = &FONTS[0];
  Block b;
  splitLines(fd->latin1 ? text : transliterate(text), b);
  g.setFont(fd->font);
  g.setTextDatum(lgfx::textdatum_t::top_left);
  float base = baseScale(g, m, b);
  Pose pose = poseFor(m, t, countChars(text));
  if (!pose.visible) return;
  g.setTextSize(max(base * pose.scaleMul, 0.25f));
  measure(g, b);
  int pad = m.outline + (m.shadow ? 2 : 0) + 1, bx, by;
  place(g, m, b, t, pad, bx, by);
  if (m.shadow) drawBlock(g, m, pose, {2, 2, true, 0x000000}, b, bx, by, t);
  int o = m.outline;
  for (int dy = -o; o && dy <= o; dy += o)
    for (int dx = -o; dx <= o; dx += o)
      if (dx || dy) drawBlock(g, m, pose, {dx, dy, true, m.outlineColor}, b, bx, by, t);
  drawBlock(g, m, pose, {0, 0, false, 0}, b, bx, by, t);
}
