#include "ota.h"
#include "ota_policy.h"
#include "ota_verify.h"
#include "pet.h"
#include "power.h"
#include <esp_ota_ops.h>
#include <esp_rom_crc.h>
#include <memory>
#include <new>

namespace {
struct Transfer {
  const esp_partition_t* slot = nullptr;
  esp_ota_handle_t handle = 0;
  std::unique_ptr<uint8_t[]> buffer;
  size_t total = 0, written = 0, expected = 0, used = 0;
  bool invalidBurst = false;
  uint8_t digest[32]{};
};
Transfer transfer;

String fail(const char* reason) {
  otaCancel();
  return String("{\"ok\":false,\"error\":\"") + reason + "\"}";
}
}  // namespace

bool otaActive() { return transfer.slot != nullptr; }

void otaCancel() {
  if (otaActive() && esp_ota_abort(transfer.handle) != ESP_OK) Serial.println("[ota] abort failed");
  transfer = {};
}

String otaBegin(JsonVariantConst manifest) {
  if (otaActive()) return fail("Ya hay una actualización en curso.");
  if (!otaAuthorize(manifest, transfer.digest)) return fail("Firma, versión o modelo incorrecto.");
  auto slot = esp_ota_get_next_update_partition(nullptr);
  const size_t size = manifest["size"].as<uint32_t>();
  if (!slot || slot == esp_ota_get_running_partition() || size > slot->size)
    return fail("El clip necesita una instalación inicial por USB.");
  transfer.buffer.reset(new (std::nothrow) uint8_t[ota::BLOCK]);
  if (!transfer.buffer) return fail("Memoria insuficiente. Reinicia el clip.");
  petSave();
  if (esp_ota_begin(slot, OTA_WITH_SEQUENTIAL_WRITES, &transfer.handle) != ESP_OK)
    return fail("No se pudo preparar la actualización.");
  transfer.slot = slot;
  transfer.total = size;
  powerTouch();
  return R"({"ok":true,"fast":1})";
}

bool otaOpenBlock(size_t offset, size_t length) {
  if (!otaActive() || transfer.expected || !ota::blockFits(transfer.total, transfer.written, offset, length))
    return false;
  transfer.expected = length;
  return true;
}

bool otaAppend(const uint8_t* data, size_t length) {
  if (!otaActive() || !length || length > transfer.expected - transfer.used) return false;
  memcpy(transfer.buffer.get() + transfer.used, data, length);
  transfer.used += length;
  powerTouch();
  return true;
}

static String commit(bool fast) {
  if (!otaActive() || !transfer.expected || transfer.used != transfer.expected)
    return fail("Bloque de actualización incompleto.");
  if (esp_ota_write(transfer.handle, transfer.buffer.get(), transfer.used) != ESP_OK)
    return fail("No se pudo escribir la actualización.");
  transfer.written += transfer.used;
  transfer.expected = transfer.used = 0;
  if (fast) return String("{\"end\":") + transfer.written + "}";
  return String("{\"ok\":true,\"received\":") + transfer.written + "}";
}

String otaCommitBlock() { return commit(false); }

/** Ignore the rest of a damaged burst until the acknowledged checkpoint arrives. */
void otaBurst(size_t offset, const uint8_t* data, size_t length) {
  if (!otaActive() || transfer.invalidBurst) return;
  const size_t remaining = transfer.total - transfer.written;
  if (!transfer.expected) transfer.expected = remaining < ota::BLOCK ? remaining : ota::BLOCK;
  if (offset != transfer.written + transfer.used || !otaAppend(data, length))
    transfer.invalidBurst = true;
}

/** Never write a partial or corrupt block. Both short replies fit the minimum ATT budget. */
String otaCommitBurst(size_t offset, uint32_t checksum) {
  if (!otaActive() || offset != transfer.written || offset >= transfer.total)
    return fail("Posición de actualización incorrecta.");
  if (!transfer.invalidBurst && transfer.used && transfer.used == transfer.expected &&
      esp_rom_crc32_le(0, transfer.buffer.get(), transfer.used) == checksum)
    return commit(true);
  transfer.expected = transfer.used = 0;
  transfer.invalidBurst = false;
  return String("{\"retry\":") + transfer.written + "}";
}

bool otaFinish() {
  if (!otaActive() || transfer.expected || transfer.written != transfer.total) {
    otaCancel();
    return false;
  }
  const esp_err_t result = esp_ota_end(transfer.handle);
  // esp_ota_end consumes the handle even on error. Never abort it after this point.
  bool ok = result == ESP_OK &&
            otaCheckImage(transfer.slot, transfer.total, transfer.digest, transfer.buffer.get()) &&
            esp_ota_set_boot_partition(transfer.slot) == ESP_OK;
  transfer = {};
  return ok;
}

/** Defer the Arduino core's automatic confirmation until our startup checks run. */
extern "C" bool verifyRollbackLater() { return true; }

bool otaPendingBoot() {
  esp_ota_img_states_t state;
  return esp_ota_get_state_partition(esp_ota_get_running_partition(), &state) == ESP_OK &&
         state == ESP_OTA_IMG_PENDING_VERIFY;
}

void otaCheckBoot(bool healthy) {
  if (!otaPendingBoot()) return;
  if (healthy && esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) return;
  Serial.println("[ota] startup failed, rolling back");
  if (esp_ota_mark_app_invalid_rollback_and_reboot() != ESP_OK)
    Serial.println("[ota] rollback unavailable");
}
