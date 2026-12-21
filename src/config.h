#pragma once
// AppConfig / Message data model (see docs/architecture.md) and persistence.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>
#include "landscape.h"

enum class TextMode : uint8_t { Solid, Gradient, Rainbow };
enum class Align : uint8_t { Left, Center, Right };
enum class VAlign : uint8_t { Top, Middle, Bottom };
enum class Anim : uint8_t {
  None, ScrollLeft, ScrollRight, ScrollUp, ScrollDown, Blink, Pulse,
  Typewriter, Bounce, Shake, Wave, Zoom, SlideIn
};
enum class Bg : uint8_t {
  Solid, GradientH, GradientV, Image, Stars, Hearts, Confetti, Matrix,
  Plasma, Rainbow, Fire, Snow, Bubbles, Xmas
};

constexpr size_t MAX_MESSAGES = 20;
constexpr size_t MAX_TEXT_BYTES = 200;

struct Message {
  String name = "Mensaje";
  String text = "";
  String font = "sans_b";
  uint8_t size = 2;
  bool autoSize = true;
  TextMode textMode = TextMode::Solid;
  uint32_t color = 0xFFFFFF, color2 = 0xFF00AA;
  uint8_t outline = 0;
  uint32_t outlineColor = 0x000000;
  bool shadow = false;
  Align align = Align::Center;
  VAlign valign = VAlign::Middle;
  Anim anim = Anim::None;
  uint8_t speed = 5;
  Bg bg = Bg::Solid;
  uint32_t bgColor = 0x000000, bgColor2 = 0x3300FF;
  String image = "";
  uint16_t duration = 10;
};

struct AppConfig {
  uint8_t brightness = 255;  // always normalized to 255
  uint8_t rotation = landscape::NORMAL;
  bool cycle = true;
  bool randomOrder = false;
  uint16_t sleepMin = 0;
  int16_t tz = -180;
  uint16_t current = 0;
  std::vector<Message> messages;
};

/** Parses + normalizes a Message from JSON. Returns false if v is not an object. */
bool messageFromJson(JsonVariantConst v, Message& out);
void messageToJson(const Message& m, JsonObject out);

/** Parses + normalizes a full config. On failure fills err (Spanish) and returns false. */
bool configFromJson(JsonVariantConst v, AppConfig& out, String& err);
void configToJson(const AppConfig& c, JsonObject out);

/** The two factory postcards, in playback order. */
AppConfig configDefaults();
/** Restore missing or unreadable settings, writing images before JSON only outside OTA trials. */
bool configRestoreDefaults(bool allowRepair);

/** Global live config. */
AppConfig& config();

/** Mount LittleFS. Permit formatting or saving defaults only outside an OTA trial. */
bool configInit(bool allowRepair);
/** Persists the live config to /config.json. */
bool configSave(const AppConfig& value = config());
