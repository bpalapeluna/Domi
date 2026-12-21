#include "config.h"

/** Shared settings for the two illustrated messages in the web trial. */
static Message postcard(const char* name, const char* text, const char* image) {
  Message m;
  m.name = name;
  m.text = text;
  m.font = "efont";
  m.autoSize = false;
  m.speed = 3;
  m.bg = Bg::Image;
  m.bgColor = 0x101628;
  m.image = image;
  m.duration = 12;
  return m;
}

AppConfig configDefaults() {
  AppConfig cfg;
  Message battery = postcard("Energía del clip", "{bat}%", "domi-p1-battery");
  battery.color = 0x183C3A;
  battery.size = 3;

  Message reading = postcard("Tarde de lluvia", "En mi mundo", "domi-p1-reading");
  reading.color = 0xFFF2C8;
  reading.valign = VAlign::Top;

  cfg.messages = {battery, reading};
  return cfg;
}
