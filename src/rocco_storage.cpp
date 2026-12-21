#include "rocco_storage.h"
#include <Arduino.h>
#include <esp_attr.h>
#include <esp_rom_crc.h>
#include <esp_system.h>
#include <nvs.h>
#include <stddef.h>
#include <sys/time.h>

namespace rocco {
namespace {
constexpr char SPACE[] = "rocco", KEY[] = "state";

/** All fields before the checksum are contiguous and initialized before use. */
struct Snapshot {
  uint64_t record;
  int64_t startedAt;
  uint32_t awayMs;
  uint32_t checksum;
};
static_assert(offsetof(Snapshot, checksum) == 20);
RTC_DATA_ATTR Snapshot retained{};

uint32_t checksum(const Snapshot& snapshot) {
  return esp_rom_crc32_le(0, reinterpret_cast<const uint8_t*>(&snapshot), offsetof(Snapshot, checksum));
}

/** RTC time may start at zero before the phone sets the date. Only differences matter. */
int64_t clockMs() {
  timeval value{};
  if (gettimeofday(&value, nullptr) || value.tv_sec < 0 || value.tv_sec > INT64_MAX / 1000 - 1) {
    Serial.println("[rocco] RTC unavailable");
    return -1;
  }
  return int64_t(value.tv_sec) * 1000 + value.tv_usec / 1000;
}

/** A missing key is a new pet. A failed read or an unknown format must stay intact. */
bool load(uint64_t& saved, pet::Game& game) {
  nvs_handle_t handle;
  esp_err_t error = nvs_open(SPACE, NVS_READWRITE, &handle);
  if (error == ESP_OK) {
    error = nvs_get_u64(handle, KEY, &saved);
    nvs_close(handle);
    if (error == ESP_ERR_NVS_NOT_FOUND) return true;
  }
  if (error != ESP_OK) {
    Serial.printf("[rocco] NVS read failed: %s\n", esp_err_to_name(error));
    return false;
  }
  if (pet::unpack(game, saved)) return true;
  Serial.println("[rocco] invalid or unknown save, writes disabled");
  return false;
}

esp_err_t writeRecord(uint64_t record) {
  nvs_handle_t handle;
  esp_err_t error = nvs_open(SPACE, NVS_READWRITE, &handle);
  if (error != ESP_OK) return error;
  error = nvs_set_u64(handle, KEY, record);
  if (error == ESP_OK) error = nvs_commit(handle);
  nvs_close(handle);
  return error;
}
}  // namespace

std::optional<uint64_t> restore(Storage& storage, Progress& progress) {
  storage.blocked = !load(storage.saved, progress.game);
  const Snapshot snapshot = retained;
  retained = {};
  if (esp_reset_reason() != ESP_RST_DEEPSLEEP) return std::nullopt;
  if (snapshot.checksum != checksum(snapshot) || snapshot.awayMs >= PERIOD_MS ||
      !pet::unpack(progress.game, snapshot.record)) {
    Serial.println("[rocco] invalid sleep snapshot, keeping NVS progress");
    return std::nullopt;
  }
  progress.awayMs = snapshot.awayMs;
  const int64_t now = clockMs();
  if (snapshot.startedAt < 0 || now < snapshot.startedAt) return 0;
  return now - snapshot.startedAt;
}

void checkpoint(Storage& storage, const Progress& progress, uint32_t now) {
  if (storage.blocked) return;
  const uint64_t record = pet::pack(progress.game);
  if (record == storage.saved && !storage.failed) return;
  storage.attemptedAt = now;
  const esp_err_t error = writeRecord(record);
  storage.failed = error != ESP_OK;
  if (storage.failed) Serial.printf("[rocco] NVS save failed: %s\n", esp_err_to_name(error));
  else storage.saved = record;
}

void retain(const Progress& progress) {
  retained = {pet::pack(progress.game), clockMs(), progress.awayMs, 0};
  retained.checksum = checksum(retained);
}
}  // namespace rocco
