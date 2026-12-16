#pragma once
// Font table exposed to the UI (ids/labels/latin1) and text transliteration.
#include <Arduino.h>
#include <LovyanGFX.hpp>
#include "util.h"

struct FontDef {
  const char* id;
  const char* label;
  bool latin1;  // true = has real glyphs for a e i o u n inverted ?/! (Spanish)
  const lgfx::IFont* font;
};

extern const FontDef FONTS[];
extern const size_t FONT_COUNT;

/** Returns the font with this id, or nullptr if unknown. */
const FontDef* findFont(const String& id);

/** Replaces accents with ASCII (a, n, ...), drops inverted ?/!, keeps "\n". Other non-ASCII is dropped. */
String transliterate(const String& in);
