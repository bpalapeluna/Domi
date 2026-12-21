// Drive the real OTA state machine against RAM-backed ESP-IDF and Arduino test doubles.
#include <cassert>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
#include "ota_policy.h"

using String = std::string;
String operator+(String prefix, size_t number) { return prefix + std::to_string(number); }
struct { void println(const char*) {} } Serial;
struct JsonVariantConst {
  uint32_t size;
  JsonVariantConst operator[](const char*) const { return *this; }
  template <class T> T as() const { return size; }
};
using esp_err_t = int;
using esp_ota_handle_t = uint32_t;
using esp_ota_img_states_t = int;
constexpr int ESP_OK = 0, ESP_OTA_IMG_PENDING_VERIFY = 1;
constexpr size_t OTA_WITH_SEQUENTIAL_WRITES = 0xffffffff;
struct esp_partition_t { size_t size; };
esp_partition_t active{ota::MAX_IMAGE}, spare{ota::MAX_IMAGE};
const esp_partition_t* nextSlot = &spare;
std::vector<uint8_t> flash;
bool authorized = true, badWrite = false, badImage = false, validHash = true;
int begins = 0, aborts = 0, switches = 0, confirms = 0, rollbacks = 0, state = 0;

bool otaAuthorize(JsonVariantConst, uint8_t (&)[32]) { return authorized; }
bool otaCheckImage(const esp_partition_t* slot, size_t size, const uint8_t*, uint8_t*) {
  assert(slot == &spare && flash.size() == size);
  return validHash;
}
void petSave() {}
void powerTouch() {}
const esp_partition_t* esp_ota_get_next_update_partition(const esp_partition_t*) { return nextSlot; }
const esp_partition_t* esp_ota_get_running_partition() { return &active; }
int esp_ota_begin(const esp_partition_t* slot, size_t size, esp_ota_handle_t* handle) {
  assert(slot == &spare && size == OTA_WITH_SEQUENTIAL_WRITES);
  *handle = ++begins;
  flash.clear();
  return ESP_OK;
}
int esp_ota_write(esp_ota_handle_t, const uint8_t* bytes, size_t size) {
  if (badWrite) return -1;
  flash.insert(flash.end(), bytes, bytes + size);
  return ESP_OK;
}
int esp_ota_abort(esp_ota_handle_t) { ++aborts; return ESP_OK; }
int esp_ota_end(esp_ota_handle_t) { return badImage ? -1 : ESP_OK; }
int esp_ota_set_boot_partition(const esp_partition_t* slot) {
  assert(slot == &spare && validHash && !badImage);
  ++switches;
  return ESP_OK;
}
int esp_ota_get_state_partition(const esp_partition_t*, int* result) { *result = state; return ESP_OK; }
int esp_ota_mark_app_valid_cancel_rollback() { ++confirms; return ESP_OK; }
int esp_ota_mark_app_invalid_rollback_and_reboot() { ++rollbacks; return ESP_OK; }

uint32_t esp_rom_crc32_le(uint32_t crc, const uint8_t* data, uint32_t length) {
  crc = ~crc;
  for (uint32_t i=0; i<length; i++) {
    crc ^= data[i];
    for (int j=0; j<8; j++) crc = (crc>>1) ^ ((crc&1) ? 0xedb88320U : 0);
  }
  return ~crc;
}

#include "ota.cpp"

bool success(const String& json) { return json.find("\"ok\":true") != String::npos; }
void receiveImage() {
  std::vector<uint8_t> bytes(4200, 0x42);
  assert(success(otaBegin({4200})));
  assert(!otaOpenBlock(1, 4096) && !otaOpenBlock(0, 4095));
  assert(otaOpenBlock(0, 4096) && !otaOpenBlock(0, 4096));
  assert(otaAppend(bytes.data(), 100) && !otaAppend(bytes.data(), 4000));
  assert(otaAppend(bytes.data() + 100, 3996));
  assert(otaCommitBlock() == R"({"ok":true,"received":4096})");
  assert(!otaOpenBlock(0, 4096) && !otaOpenBlock(4096, 105));
  assert(otaOpenBlock(4096, 104) && otaAppend(bytes.data() + 4096, 104));
  assert(otaCommitBlock() == R"({"ok":true,"received":4200})");
  assert(flash == bytes && !switches);
}

/** A dropped packet never reaches flash. Retrying preserves the previous committed block. */
void burstTransfer() {
  std::vector<uint8_t> bytes(4200,0x42);
  const auto checksum = esp_rom_crc32_le(0,bytes.data(),4096);
  assert(otaBegin({4200}).find("\"fast\":1")!=String::npos);
  assert(otaCommitBurst(0,checksum)==R"({"retry":0})");
  otaBurst(0,bytes.data(),128);
  otaBurst(129,bytes.data(),128);
  assert(otaCommitBurst(0,checksum)==R"({"retry":0})" && flash.empty());
  otaBurst(0,bytes.data(),4096);
  assert(otaCommitBurst(0,checksum+1)==R"({"retry":0})" && flash.empty());
  for (size_t i=0; i<4096; i+=128) otaBurst(i,bytes.data()+i,128);
  assert(otaCommitBurst(0,checksum)==R"({"end":4096})" && flash.size()==4096);
  otaBurst(4096,bytes.data(),105);
  assert(otaCommitBurst(4096,0)==R"({"retry":4096})" && flash.size()==4096);
  assert(otaOpenBlock(4096,104) && otaAppend(bytes.data(),104));
  assert(success(otaCommitBlock()) && flash==bytes);
  otaCancel();
  assert(success(otaBegin({4200})));
  otaBurst(0,bytes.data(),4096);
  assert(!success(otaCommitBurst(4096,checksum)) && !otaActive() && flash.empty());
}

int main() {
  assert(ota::versionNumber("2.10.0") > ota::versionNumber("2.9.999"));
  for (auto invalid : {"", "1.2", "1.02.0", "1.2.3a", "1.2.1000", "1..2"})
    assert(ota::versionNumber(invalid) == -1);
  authorized = false;
  assert(!success(otaBegin({500})));
  authorized = true;
  nextSlot = &active;
  assert(!success(otaBegin({500})));
  nextSlot = &spare;
  assert(!success(otaBegin({ota::MAX_IMAGE + 1})) && begins == 0);
  assert(success(otaBegin({500})) && otaOpenBlock(0, 500));
  assert(!success(otaCommitBlock()) && !otaActive());
  assert(success(otaBegin({500})) && !otaFinish());
  assert(success(otaBegin({500})));
  otaCancel();
  otaCancel();
  assert(!otaActive() && aborts == 3);
  const uint8_t bytes[500]{};
  badWrite = true;
  assert(success(otaBegin({500})) && otaOpenBlock(0, 500) && otaAppend(bytes, 500));
  assert(!success(otaCommitBlock()) && aborts == 4);
  badWrite = false;
  badImage = true;
  receiveImage();
  assert(!otaFinish() && !switches && aborts == 4);
  badImage = false;
  validHash = false;
  receiveImage();
  assert(!otaFinish() && !switches);
  validHash = true;
  burstTransfer();
  receiveImage();
  assert(otaFinish() && switches == 1 && !otaActive());
  assert(verifyRollbackLater() && !otaPendingBoot());
  otaCheckBoot(false);
  assert(!confirms && !rollbacks);
  state = ESP_OTA_IMG_PENDING_VERIFY;
  assert(otaPendingBoot());
  otaCheckBoot(false);
  assert(rollbacks == 1 && !confirms);
  otaCheckBoot(true);
  assert(rollbacks == 1 && confirms == 1);
}
