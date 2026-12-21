// Defaults, global config instance and LittleFS persistence.
#include "config.h"
#include <LittleFS.h>

static const char* CONFIG_PATH = "/config.json";
static AppConfig g_config;

AppConfig& config() { return g_config; }

/** Builds a sample message; fields not listed keep their defaults. */
static Message sample(const char* name, const char* text, const char* font) {
  Message m;
  m.name = name;
  m.text = text;
  m.font = font;
  m.duration = 8;
  return m;
}

AppConfig configDefaults() {
  AppConfig c;
  Message hola = sample("Hola", "Hola!", "sans_b");
  hola.bg = Bg::Hearts; hola.bgColor = 0x2A0A1F; hola.bgColor2 = 0xFF4D88;
  hola.anim = Anim::Pulse; hola.outline = 2; hola.textMode = TextMode::Gradient;
  hola.color = 0xFFFFFF; hola.color2 = 0xFFB3D1;

  Message scroll = sample("Arcoiris", "Hola mundo, soy Domi!", "sans_b");
  scroll.textMode = TextMode::Rainbow; scroll.anim = Anim::ScrollLeft; scroll.speed = 6;
  scroll.bg = Bg::Stars; scroll.bgColor = 0x05051A; scroll.outline = 1;

  Message clock = sample("Reloj", "{hora}", "seg7");
  clock.color = 0x00FFB0; clock.bg = Bg::Matrix; clock.bgColor2 = 0x00AA55; clock.outline = 2;

  Message nice = sample("Genial", "\xC2\xA1" "Eres\ngenial!", "ipa_sans");
  nice.anim = Anim::Wave; nice.textMode = TextMode::Rainbow; nice.bg = Bg::Confetti;
  nice.bgColor = 0x10002A; nice.outline = 2;

  c.messages = {hola, scroll, clock, nice};
  return c;
}

bool configInit(bool allowRepair) {
  if (!LittleFS.begin(allowRepair)) {
    Serial.println("[config] LittleFS mount failed");
    g_config = configDefaults();
    return false;
  }
  File f = LittleFS.open(CONFIG_PATH, "r");
  if (!f) {
    Serial.println("[config] no config.json, using defaults");
    g_config = configDefaults();
    return allowRepair && configSave();
  }
  JsonDocument doc;
  DeserializationError e = deserializeJson(doc, f);
  f.close();
  String err;
  if (e || !configFromJson(doc.as<JsonVariantConst>(), g_config, err)) {
    Serial.printf("[config] invalid config.json (%s %s), using defaults\n", e.c_str(), err.c_str());
    g_config = configDefaults();
    return allowRepair && configSave();
  }
  return true;
}

bool configSave(const AppConfig& value) {
  JsonDocument doc;
  configToJson(value, doc.to<JsonObject>());
  if (doc.overflowed()) return false;
  const char* temporary = "/config.tmp";
  File f = LittleFS.open(temporary, "w");
  if (!f) return false;
  size_t written = serializeJson(doc, f);
  f.close();
  if (!written || written != measureJson(doc)) return false;
  return LittleFS.rename(temporary, CONFIG_PATH);
}
