#include "tokens.h"
#include "config.h"
#include "power.h"
#include <sys/time.h>
#include <time.h>

static const char* const DAYS[] = {"Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"};
constexpr uint32_t MIN_VALID_EPOCH = 1700000000UL;  // Nov 2023

bool clockSet(uint32_t epoch) {
  if (epoch < MIN_VALID_EPOCH) return false;
  struct timeval tv = {(time_t)epoch, 0};
  return settimeofday(&tv, nullptr) == 0;
}

/** Local time (UTC + config tz) or false if the clock was never set. */
static bool localTime(struct tm& out) {
  time_t now = time(nullptr);
  if ((uint32_t)now < MIN_VALID_EPOCH) return false;
  time_t local = now + (time_t)config().tz * 60;
  gmtime_r(&local, &out);
  return true;
}

String expandTokens(const String& text) {
  if (text.indexOf('{') < 0) return text;
  struct tm tmv;
  bool ok = localTime(tmv);
  char b[16];
  String out = text;
  snprintf(b, sizeof b, "%02d:%02d", tmv.tm_hour, tmv.tm_min);
  out.replace("{hora}", ok ? String(b) : String("--:--"));
  snprintf(b, sizeof b, "%02d/%02d", tmv.tm_mday, tmv.tm_mon + 1);
  out.replace("{fecha}", ok ? String(b) : String("--/--"));
  out.replace("{dia}", ok ? String(DAYS[tmv.tm_wday]) : String("---"));
  out.replace("{bat}", String(powerBatteryPct()));
  return out;
}
