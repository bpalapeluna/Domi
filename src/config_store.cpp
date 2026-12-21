// Global config instance and LittleFS persistence.
#include "config.h"
#include <LittleFS.h>

static const char* CONFIG_PATH = "/config.json";
static AppConfig g_config;

AppConfig& config() { return g_config; }

bool configInit(bool allowRepair) {
  if (!LittleFS.begin(allowRepair)) {
    Serial.println("[config] LittleFS mount failed");
    g_config = configDefaults();
    return false;
  }
  File f = LittleFS.open(CONFIG_PATH, "r");
  if (!f) {
    Serial.println("[config] no config.json, using defaults");
    return configRestoreDefaults(allowRepair);
  }
  JsonDocument doc;
  DeserializationError e = deserializeJson(doc, f);
  f.close();
  String err;
  if (e || !configFromJson(doc.as<JsonVariantConst>(), g_config, err)) {
    Serial.printf("[config] invalid config.json (%s %s), using defaults\n", e.c_str(), err.c_str());
    return configRestoreDefaults(allowRepair);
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
