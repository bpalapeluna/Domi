#include "ble.h"
#include "ble_commands.h"
#include "power.h"
#include "ota.h"
#include <NimBLEDevice.h>

namespace {
constexpr char SERVICE[] = "fc6d0001-1480-47bc-a9ad-be69c301bc62";
constexpr char RX_UUID[] = "fc6d0002-1480-47bc-a9ad-be69c301bc62";
constexpr char TX_UUID[] = "fc6d0003-1480-47bc-a9ad-be69c301bc62";
constexpr size_t LIMIT = 180, MAX_JSON = 20480;
struct Packet {
  uint8_t bytes[LIMIT];
  uint8_t length;
  uint8_t capacity;
};
QueueHandle_t inbox;
NimBLECharacteristic* output;
String request, reply;
enum class Mode { Idle, Json, Pixels, Firmware, Burst, Failed };
Mode mode = Mode::Idle;
size_t expected;
uint32_t lastPacket;

/** The main loop owns flash. A missed burst fragment invalidates just its block. */
class Input : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* ch, NimBLEConnInfo& info) override {
    auto value = ch->getValue();
    if (!value.size() || value.size() > LIMIT) return;
    Packet p{};
    p.length = value.size();
    p.capacity = std::min<int>(LIMIT, info.getMTU() - 3);
    memcpy(p.bytes, value.data(), p.length);
    if (p.bytes[0] == 3 || p.bytes[0] == 5 || p.bytes[0] == 8 || !p.bytes[0]) {
      uint8_t busy = 2;
      output->setValue(&busy, 1);
    }
    if (!xQueueSend(inbox, &p, pdMS_TO_TICKS(1500))) Serial.println("[ble] packet dropped");
  }
} input;

class Session : public NimBLEServerCallbacks {
  void onDisconnect(NimBLEServer*, NimBLEConnInfo&, int) override {
    Packet reset{{255}, 1, 20};
    if (!xQueueSend(inbox, &reset, pdMS_TO_TICKS(1500))) Serial.println("[ble] reset failed");
  }
} session;

void resetSession() {
  request = String();
  reply = String();
  mode = Mode::Idle;
  otaCancel();
  cancelUpload();
  uint8_t empty = 2;
  output->setValue(&empty, 1);
}

void page(size_t offset, size_t capacity) {
  if (offset >= reply.length()) {
    reply = R"({"ok":false,"error":"Respuesta inválida"})";
    offset = 0;
  }
  size_t count = std::min(capacity - 1, reply.length() - offset);
  uint8_t data[LIMIT];
  data[0] = offset + count < reply.length();
  memcpy(data + 1, reply.c_str() + offset, count);
  output->setValue(data, count + 1);
}

/** Ask for a 15 ms connection interval while updating. The central can keep its own. */
void requestThroughput() {
  auto* server = NimBLEDevice::getServer();
  if (!server->getConnectedCount()) return;
  const auto peer = server->getPeerInfo(uint8_t(0));
  if (peer.getConnInterval() > 12 || peer.getConnLatency())
    server->updateConnParams(peer.getConnHandle(), 12, 12, 0, 400);
}

void finish(size_t capacity) {
  const bool updating = otaActive();
  if (mode == Mode::Json && request.length() == expected) reply = runCommand(request);
  else if (mode == Mode::Pixels) reply = finishImage();
  else if (mode == Mode::Firmware) reply = otaCommitBlock();
  else {
    otaCancel();
    reply = R"({"ok":false,"error":"Transferencia incompleta"})";
  }
  mode = Mode::Idle;
  request = String();
  page(0, capacity);
  if (!updating && otaActive()) requestThroughput();
}

void append(const uint8_t* data, size_t n) {
  if (mode == Mode::Pixels) return appendPixels(data, n);
  if (mode == Mode::Firmware) {
    if (!otaAppend(data, n)) mode = Mode::Failed;
    return;
  }
  if (mode != Mode::Json || request.length() + n > expected ||
      !request.concat(reinterpret_cast<const char*>(data), n)) mode = Mode::Failed;
}

/** The ESP32 is little-endian. Packet fields may be unaligned. */
uint32_t little32(const uint8_t* data) {
  uint32_t value;
  memcpy(&value, data, sizeof(value));
  return value;
}

void firmwarePacket(const Packet& p) {
  const uint8_t* b = p.bytes;
  if (b[0] == 6) {
    const bool valid = p.length == 7 && mode == Mode::Idle;
    mode = valid && otaOpenBlock(little32(b+1), b[5]+256u*b[6]) ? Mode::Firmware : Mode::Failed;
    return;
  }
  const bool ready = otaActive() && (mode == Mode::Idle || mode == Mode::Burst);
  if (b[0] == 7) {
    mode = ready && p.length > 5 ? Mode::Burst : Mode::Failed;
    if (mode == Mode::Burst) otaBurst(little32(b+1), b+5, p.length-5);
    return;
  }
  if (!ready || p.length != 9) {
    mode = Mode::Failed;
    return finish(p.capacity);
  }
  reply = otaCommitBurst(little32(b+1), little32(b+5));
  mode = Mode::Idle;
  page(0,p.capacity);
}

void handle(const Packet& p) {
  const uint8_t* b = p.bytes;
  size_t n = p.length - 1;
  if (b[0] >= 6 && b[0] <= 8) return firmwarePacket(p);
  switch (b[0]) {
    case 0: output->setValue(&p.capacity, 1); break;
    case 1:
      reply = String();
      request = String();
      expected = n == 2 ? b[1] + 256u * b[2] : 0;
      mode = expected && expected <= MAX_JSON && request.reserve(expected) ? Mode::Json : Mode::Failed;
      break;
    case 4: mode = otaActive() ? Mode::Failed : Mode::Pixels; break;
    case 2: append(b + 1, n); break;
    case 3: finish(p.capacity); break;
    case 5: page(n == 2 ? b[1] + 256u * b[2] : 65535, p.capacity); break;
    default: resetSession();
  }
}
} // namespace

bool bleAdvertise() {
  if (!output) {
    if (!inbox) inbox = xQueueCreate(6, sizeof(Packet));
    if (!inbox || !NimBLEDevice::init("Domi-Clip")) {
      Serial.println("[ble] init failed");
      return false;
    }
    auto server = NimBLEDevice::createServer();
    server->setCallbacks(&session, false);
    server->advertiseOnDisconnect(false);
    auto service = server->createService(SERVICE);
    output = service->createCharacteristic(TX_UUID, NIMBLE_PROPERTY::READ, LIMIT);
    service->createCharacteristic(RX_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR, LIMIT)
      ->setCallbacks(&input);
    server->start();
    auto advertising = NimBLEDevice::getAdvertising();
    advertising->addServiceUUID(SERVICE);
    advertising->enableScanResponse(true);
    advertising->setName("Domi-Clip");
  }
  if (NimBLEDevice::getServer()->getConnectedCount()) return true;
  auto advertising = NimBLEDevice::getAdvertising();
  if (advertising->isAdvertising()) advertising->stop();
  return advertising->start(60000);
}

void bleLoop() {
  if (!output) return;
  Packet packet;
  for (int i = 0; i < 6 && xQueueReceive(inbox, &packet, 0); ++i) {
    lastPacket = millis();
    if (packet.bytes[0] == 2 && mode == Mode::Pixels) powerTouch();
    handle(packet);
  }
  if (millis() - lastPacket > 30000 && (mode != Mode::Idle || reply.length() || otaActive())) resetSession();
  checkPowerAction();
}

void bleStop() {
  otaCancel();
  cancelUpload();
  if (output && !NimBLEDevice::deinit(true)) Serial.println("[ble] shutdown failed");
}
