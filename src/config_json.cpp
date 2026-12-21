// JSON <-> struct conversion with validation/clamping at the boundary.
#include "config.h"
#include "fonts.h"
#include "images.h"

static const char* const ANIMS[] = {"none", "scroll_left", "scroll_right", "scroll_up", "scroll_down", "blink",
                                    "pulse", "typewriter", "bounce", "shake", "wave", "zoom", "slide_in"};
static const char* const BGS[] = {"solid", "gradient_h", "gradient_v", "image", "stars", "hearts", "confetti",
                                  "matrix", "plasma", "rainbow", "fire", "snow", "bubbles", "xmas"};
static const char* const MODES[] = {"solid", "gradient", "rainbow"};
static const char* const ALIGNS[] = {"left", "center", "right"};
static const char* const VALIGNS[] = {"top", "middle", "bottom"};

/** Index of s in names, or def. */
template <size_t N>
static int indexOf(const char* const (&names)[N], const String& s, int def) {
  for (size_t i = 0; i < N; i++)
    if (s == names[i]) return (int)i;
  return def;
}

/** Integer field clamped to [lo, hi], default def when missing/not a number. */
static long intIn(JsonObjectConst o, const char* key, long lo, long hi, long def) {
  JsonVariantConst v = o[key];
  if (!v.is<long>() && !v.is<double>()) return def;
  return constrain(v.as<long>(), lo, hi);
}

static bool boolIn(JsonObjectConst o, const char* key, bool def) {
  JsonVariantConst v = o[key];
  return v.is<bool>() ? v.as<bool>() : def;
}

/** String field truncated to maxBytes without cutting a UTF-8 sequence. */
static String strIn(JsonObjectConst o, const char* key, size_t maxBytes, const String& def) {
  JsonVariantConst v = o[key];
  if (!v.is<const char*>()) return def;
  String s = v.as<const char*>();
  if (s.length() <= maxBytes) return s;
  size_t cut = maxBytes;
  while (cut > 0 && (((uint8_t)s[cut]) & 0xC0) == 0x80) cut--;
  return s.substring(0, cut);
}

/** "#RRGGBB" (or "RRGGBB") -> 0xRRGGBB, def if malformed. */
static uint32_t colorIn(JsonObjectConst o, const char* key, uint32_t def) {
  JsonVariantConst v = o[key];
  if (!v.is<const char*>()) return def;
  const char* s = v.as<const char*>();
  if (*s == '#') s++;
  if (strlen(s) != 6) return def;
  char* end = nullptr;
  uint32_t c = strtoul(s, &end, 16);
  return (*end == 0) ? c : def;
}

static String hex(uint32_t c) {
  char b[8];
  snprintf(b, sizeof b, "#%06X", (unsigned)(c & 0xFFFFFF));
  return String(b);
}

bool messageFromJson(JsonVariantConst v, Message& m) {
  if (!v.is<JsonObjectConst>()) return false;
  JsonObjectConst o = v.as<JsonObjectConst>();
  Message d;
  m.name = strIn(o, "name", 24, d.name);
  m.text = strIn(o, "text", MAX_TEXT_BYTES, d.text);  // empty text is valid (background only)
  String font = strIn(o, "font", 24, d.font);
  m.font = findFont(font) ? font : d.font;
  m.size = intIn(o, "size", 1, 8, d.size);
  m.autoSize = boolIn(o, "autoSize", d.autoSize);
  m.textMode = (TextMode)indexOf(MODES, strIn(o, "textMode", 12, ""), 0);
  m.color = colorIn(o, "color", d.color);
  m.color2 = colorIn(o, "color2", d.color2);
  m.outline = intIn(o, "outline", 0, 3, 0);
  m.outlineColor = colorIn(o, "outlineColor", d.outlineColor);
  m.shadow = boolIn(o, "shadow", false);
  m.align = (Align)indexOf(ALIGNS, strIn(o, "align", 8, ""), 1);
  m.valign = (VAlign)indexOf(VALIGNS, strIn(o, "valign", 8, ""), 1);
  m.anim = (Anim)indexOf(ANIMS, strIn(o, "anim", 16, ""), 0);
  m.speed = intIn(o, "speed", 1, 10, d.speed);
  m.bg = (Bg)indexOf(BGS, strIn(o, "bg", 16, ""), 0);
  m.bgColor = colorIn(o, "bgColor", d.bgColor);
  m.bgColor2 = colorIn(o, "bgColor2", d.bgColor2);
  String img = strIn(o, "image", 24, "");
  m.image = imageNameValid(img) ? img : "";
  m.duration = intIn(o, "duration", 1, 3600, d.duration);
  return true;
}

void messageToJson(const Message& m, JsonObject o) {
  o["name"] = m.name;
  o["text"] = m.text;
  o["font"] = m.font;
  o["size"] = m.size;
  o["autoSize"] = m.autoSize;
  o["textMode"] = MODES[(int)m.textMode];
  o["color"] = hex(m.color);
  o["color2"] = hex(m.color2);
  o["outline"] = m.outline;
  o["outlineColor"] = hex(m.outlineColor);
  o["shadow"] = m.shadow;
  o["align"] = ALIGNS[(int)m.align];
  o["valign"] = VALIGNS[(int)m.valign];
  o["anim"] = ANIMS[(int)m.anim];
  o["speed"] = m.speed;
  o["bg"] = BGS[(int)m.bg];
  o["bgColor"] = hex(m.bgColor);
  o["bgColor2"] = hex(m.bgColor2);
  o["image"] = m.image;
  o["duration"] = m.duration;
}

bool configFromJson(JsonVariantConst v, AppConfig& c, String& err) {
  if (!v.is<JsonObjectConst>()) {
    err = "El JSON de configuración no es válido.";
    return false;
  }
  JsonObjectConst o = v.as<JsonObjectConst>();
  AppConfig d;
  c.brightness = 255;  // always max; field kept for backward compatibility
  c.rotation = landscape::normalize(o["rotation"] | int(d.rotation));
  c.cycle = boolIn(o, "cycle", d.cycle);
  c.randomOrder = strIn(o, "order", 8, "seq") == "random";
  c.sleepMin = intIn(o, "sleepMin", 0, 1440, d.sleepMin);
  c.tz = intIn(o, "tz", -840, 840, d.tz);
  c.messages.clear();
  JsonArrayConst arr = o["messages"].as<JsonArrayConst>();
  for (JsonVariantConst mv : arr) {
    Message m;
    if (c.messages.size() < MAX_MESSAGES && messageFromJson(mv, m)) c.messages.push_back(m);
  }
  if (c.messages.empty()) c.messages.push_back(Message());
  c.current = constrain((long)o["current"].as<long>(), 0L, (long)c.messages.size() - 1);
  return true;
}

void configToJson(const AppConfig& c, JsonObject o) {
  o["v"] = 1;
  o["brightness"] = c.brightness;
  o["rotation"] = landscape::normalize(c.rotation);
  o["cycle"] = c.cycle;
  o["order"] = c.randomOrder ? "random" : "seq";
  o["sleepMin"] = c.sleepMin;
  o["tz"] = c.tz;
  o["current"] = c.current;
  JsonArray arr = o["messages"].to<JsonArray>();
  for (const Message& m : c.messages) messageToJson(m, arr.add<JsonObject>());
}
