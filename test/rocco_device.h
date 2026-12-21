#pragma once
// Host doubles for the Arduino clock, ESP32 reset cause, RTC memory and flash.
#include <cassert>
#include <cstdint>
#include <cstring>
#include <string>
#include <sys/time.h>
using String = std::string;
struct JsonVariantConst {};
struct JsonObject {};
struct LGFX_Sprite {};
inline struct Console {
  void begin(int) {}
  void println(const char*) {}
  void printf(const char*, ...) {}
} Serial;

namespace device {
inline uint32_t now;
inline int64_t wall;
inline bool deepSleep, clockFailure;
inline bool exists, readFailure, writeFailure, commitFailure;
inline uint64_t flash, pending;
inline int writes, commits;
}
inline uint32_t millis() { return device::now; }
inline int readClock(timeval* out, void*) {
  out->tv_sec = device::wall / 1000;
  out->tv_usec = (device::wall % 1000) * 1000;
  return device::clockFailure ? -1 : 0;
}
#define gettimeofday readClock
#define RTC_DATA_ATTR
constexpr int ESP_RST_DEEPSLEEP = 8;
inline int esp_reset_reason() { return device::deepSleep ? ESP_RST_DEEPSLEEP : 1; }

using nvs_handle_t = unsigned;
using esp_err_t = int;
constexpr int ESP_OK = 0, ESP_ERR_NVS_NOT_FOUND = 1, NVS_READWRITE = 2;
inline const char* esp_err_to_name(int) { return "simulated"; }
inline int nvs_open(const char* space, int, unsigned* handle) {
  assert(std::string(space) == "rocco");
  *handle = 1;
  return ESP_OK;
}
inline int nvs_get_u64(unsigned, const char* key, uint64_t* value) {
  assert(std::string(key) == "state");
  if (device::readFailure) return -1;
  if (!device::exists) return ESP_ERR_NVS_NOT_FOUND;
  *value = device::flash;
  return ESP_OK;
}
inline int nvs_set_u64(unsigned, const char* key, uint64_t value) {
  assert(std::string(key) == "state");
  ++device::writes;
  if (device::writeFailure) return -1;
  device::pending = value;
  return ESP_OK;
}
inline int nvs_commit(unsigned) {
  if (device::commitFailure) return -1;
  ++device::commits;
  device::flash = device::pending;
  device::exists = true;
  return ESP_OK;
}
inline void nvs_close(unsigned) {}

inline uint32_t esp_rom_crc32_le(uint32_t crc, const uint8_t* data, uint32_t length) {
  crc = ~crc;
  while (length--) {
    crc ^= *data++;
    for (int i = 0; i < 8; ++i) crc = (crc >> 1) ^ ((crc & 1) ? 0xedb88320U : 0);
  }
  return ~crc;
}
