#include "fonts.h"


// Built-in LovyanGFX fonts. Only the IPA/efont U8g2 families contain Latin-1 glyphs
// (verified by parsing the font tables); every GFXfont/Font0-8 is ASCII only.
const FontDef FONTS[] = {
    {"ipa_sans", "Sans (acentos)", true, &lgfx::fonts::lgfxJapanGothicP_32},
    {"ipa_serif", "Serif (acentos)", true, &lgfx::fonts::lgfxJapanMinchoP_32},
    {"efont", "Pixel (acentos)", true, &lgfx::fonts::efontJA_16_b},
    {"sans", "Sans", false, &lgfx::fonts::FreeSans12pt7b},
    {"sans_b", "Sans negrita", false, &lgfx::fonts::FreeSansBold12pt7b},
    {"sans_i", "Sans cursiva", false, &lgfx::fonts::FreeSansOblique12pt7b},
    {"serif", "Serif", false, &lgfx::fonts::FreeSerif12pt7b},
    {"serif_b", "Serif negrita", false, &lgfx::fonts::FreeSerifBold12pt7b},
    {"serif_i", "Serif cursiva", false, &lgfx::fonts::FreeSerifItalic12pt7b},
    {"mono", "Mono", false, &lgfx::fonts::FreeMono12pt7b},
    {"mono_b", "Mono negrita", false, &lgfx::fonts::FreeMonoBold12pt7b},
    {"orbitron", "Orbitron", false, &lgfx::fonts::Orbitron_Light_24},
    {"orbitron_l", "Orbitron grande", false, &lgfx::fonts::Orbitron_Light_32},
    {"thin", "Roboto fina", false, &lgfx::fonts::Roboto_Thin_24},
    {"satisfy", "Satisfy (manuscrita)", false, &lgfx::fonts::Satisfy_24},
    {"yellowtail", "Yellowtail (manuscrita)", false, &lgfx::fonts::Yellowtail_32},
    {"dejavu", "DejaVu", false, &lgfx::fonts::DejaVu18},
    {"font2", "Clásica pequeña", false, &lgfx::fonts::Font2},
    {"font4", "Clásica mediana", false, &lgfx::fonts::Font4},
    {"seg7", "Digital 7 segmentos (números)", false, &lgfx::fonts::Font7},
    {"tiny", "Pixel diminuta", false, &lgfx::fonts::TomThumb},
};
const size_t FONT_COUNT = sizeof(FONTS) / sizeof(FONTS[0]);

const FontDef* findFont(const String& id) {
  for (size_t i = 0; i < FONT_COUNT; i++)
    if (id == FONTS[i].id) return &FONTS[i];
  return nullptr;
}

/** ASCII replacement for a 2-byte UTF-8 Latin-1 letter (lead 0xC3), 0 = drop. */
static char latinBase(uint8_t second) {
  static const char* map = "AAAAAAACEEEEIIIIDNOOOOO*OUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty";
  if (second < 0x80 || second > 0xBF) return 0;
  char c = map[second - 0x80];
  return (c == '*' || c == '/') ? 0 : c;
}

String transliterate(const String& in) {
  String out;
  out.reserve(in.length());
  const uint8_t* p = (const uint8_t*)in.c_str();
  while (*p) {
    if (*p < 0x80) { out += (char)*p; p++; continue; }
    if (p[0] == 0xC3 && p[1]) {
      char c = latinBase(p[1]);
      if (c) out += c;
    }
    int len = utf8Len(*p);
    for (int i = 0; i < len && *p; i++) p++;
  }
  return out;
}
