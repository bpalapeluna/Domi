#include "ble_commands.h"
#include "power.h"
#include "config.h"
#include "display.h"
#include "fonts.h"
#include "images.h"
#include "player.h"
#include "pet.h"
#include "tokens.h"
#include "ota.h"
#include "release.h"

#include <LittleFS.h>

void addImageList(JsonDocument& doc) {
  JsonArray arr = doc["images"].to<JsonArray>();
  for (const String& n : imageList()) arr.add(n);
}

static void fillStatus(JsonObject st) {
  st["version"] = release::VERSION;
  st["ota"] = 1;
  st["gif"] = 2;
  st["batV"] = serialized(String(powerBatteryVolts(), 2));
  st["batPct"] = powerBatteryPct();
  st["usb"] = powerUsb();
  st["fsFree"] = LittleFS.totalBytes() - LittleFS.usedBytes();
  st["fsTotal"] = LittleFS.totalBytes();
  JsonArray imgs = st["images"].to<JsonArray>();
  for (const String& n : imageList()) imgs.add(n);
  st["w"] = displayWidth();
  st["h"] = displayHeight();
  st["uptime"] = millis() / 1000;
  st["clients"] = 1;
}

static void fillState(JsonDocument& doc) {
  configToJson(config(), doc["config"].to<JsonObject>());
  fillStatus(doc["status"].to<JsonObject>());
  JsonArray fonts = doc["fonts"].to<JsonArray>();
  for (size_t i = 0; i < FONT_COUNT; i++) {
    JsonObject f = fonts.add<JsonObject>();
    f["id"] = FONTS[i].id;
    f["label"] = FONTS[i].label;
    f["latin1"] = FONTS[i].latin1;
  }
}

namespace {
struct Upload {
  int slot = -1;
  String name;
  uint16_t width = 0, height = 0;
  size_t received = 0, animationBytes = 0;
  size_t size() const { return animationBytes ? animationBytes : 2u * width * height; }
  bool commit() const {
    if (slot < 0 || received != size()) return false;
    return animationBytes ? imageSlotCommitAnimation(slot, name, animationBytes) :
                            imageSlotCommit(slot, name, width, height);
  }
} upload;
std::vector<String> staged;
uint32_t actionAt;
bool reboot;
constexpr char OK[] = R"({"ok":true})";

String encode(const JsonDocument& doc) {
  String text;
  if (doc.overflowed() || serializeJson(doc, text) != measureJson(doc))
    return R"({"ok":false,"error":"Memoria insuficiente"})";
  return text;
}

String error(const char* description) {
  JsonDocument doc;
  doc["ok"] = false;
  doc["error"] = description;
  return encode(doc);
}

bool inUse(const String& name) {
  for (const auto& m : config().messages)
    if (m.bg == Bg::Image && m.image == name) return true;
  return false;
}

bool prune(const std::vector<String>& names) {
  bool ok = true;
  for (const auto& name : names)
    if (!inUse(name) && !imageSlotErase(imageSlotFind(name))) ok = false;
  return ok;
}

String prepareImage(JsonVariantConst body, bool animated) {
  String name = body["name"] | "";
  uint32_t w = body["w"], h = body["h"], bytes = 0;
  if (animated) {
    bytes = body["bytes"].as<uint32_t>();
    if (!bytes || bytes > IMG_SLOT_SIZE - IMG_HEADER_SIZE) return error("Tamaño de GIF inválido.");
    w = landscape::WIDTH;
    h = landscape::HEIGHT;
  }
  if (!imageNameValid(name) || !imageDimsValid(w, h)) return error("Imagen inválida.");
  if (imageSlotFind(name) >= 0) return error("Usa otro nombre para la imagen.");
  int slot = imageSlotFirstFree();
  if (slot < 0) return error("Sin espacio. Quita un fondo de la lista y guarda primero.");
  if (!imageSlotErase(slot)) return error("No se pudo preparar la memoria.");
  upload = {slot, name, (uint16_t)w, (uint16_t)h, 0, bytes};
  return OK;
}

String save(JsonDocument& doc) {
  auto list = doc["body"]["messages"].as<JsonArrayConst>();
  if (!list.size() || list.size() > MAX_MESSAGES) return error("Se necesitan entre 1 y 20 mensajes.");
  AppConfig next;
  String reason;
  if (!configFromJson(doc["body"], next, reason)) return error(reason.c_str());
  if (next.messages.size() != list.size()) return error("Lista inválida.");
  for (auto& m : next.messages) {
    if (m.bg != Bg::Image) m.image = "";
    else if (imageSlotFind(m.image) < 0) return error("Falta una imagen de la lista.");
  }
  doc.clear();
  if (!configSave(next)) return error("No se pudo guardar la configuración.");
  bool rotate = next.rotation != config().rotation;
  config() = std::move(next);
  if (rotate) displaySetRotation(config().rotation);
  playerConfigChanged();
  staged.clear();
  if (!prune(imageList())) doc["warning"] = "Quedaron imágenes sin usar en el clip.";
  configToJson(config(), doc["config"].to<JsonObject>());
  addImageList(doc);
  doc["w"] = displayWidth();
  doc["h"] = displayHeight();
  return encode(doc);
}

String action(JsonVariantConst body) {
  String cmd = body["cmd"] | "";
  if (cmd == "next" || cmd == "prev" || cmd == "goto") petShowMessages();
  if (cmd == "next") playerNext();
  else if (cmd == "prev") playerPrev();
  else if (cmd == "goto") playerGoto(body["i"].as<int>());
  else if (cmd == "sleep" || cmd == "reboot") {
    reboot = cmd == "reboot";
    actionAt = millis() + 1000;
  } else return error("Acción desconocida.");
  return OK;
}

String updateCommand(const String& op, JsonVariantConst body) {
  if (op == "otaAbort") {
    otaCancel();
    return OK;
  }
  if (op == "otaBegin" && !actionAt && upload.slot < 0 && staged.empty()) return otaBegin(body);
  if (op != "otaEnd") return error("Hay otra operación en curso. Vuelve a conectar el clip.");
  if (!otaFinish()) return error("La actualización está incompleta o dañada.");
  reboot = true;
  actionAt = millis() + 1800;
  return R"({"ok":true,"reboot":true})";
}
} // namespace

void checkPowerAction() {
  if (!actionAt || (int32_t)(millis() - actionAt) < 0) return;
  if (!reboot) return powerSleep();
  petSave();
  ESP.restart();
}

void cancelUpload() {
  upload = {};
  if (!prune(staged)) Serial.println("[ble] failed to release staged photos");
  staged.clear();
}

void appendPixels(const uint8_t* bytes, size_t count) {
  if (upload.slot < 0) return;
  if (upload.received + count > upload.size() ||
      !imageSlotWritePixels(upload.slot, upload.received, bytes, count)) {
    upload.slot = -1;
    return;
  }
  upload.received += count;
}

String finishImage() {
  Upload item = std::move(upload);
  upload = {};
  if (!item.commit()) return error(item.animationBytes ? "GIF incompleto o inválido." : "No se recibió la imagen completa.");
  staged.push_back(item.name);
  return OK;
}

String runCommand(String& json) {
  JsonDocument doc;
  if (deserializeJson(doc, json)) return error("Solicitud inválida.");
  json = String();
  String op = doc["op"] | "";
  if (op != "status") powerTouch();
  JsonVariantConst body = doc["body"];
  if (op.startsWith("ota")) return updateCommand(op, body);
  if (otaActive() || actionAt) return error("El clip está ocupado.");
  if (op == "image" || op == "animation") return prepareImage(body, op == "animation");
  if (op == "config") return save(doc);
  if (op == "action") return action(body);
  if (op == "preview") {
    Message message;
    if (!messageFromJson(body, message)) return error("Mensaje inválido.");
    petShowMessages();
    playerPreview(message);
    return OK;
  }
  if (op == "time") {
    if (!clockSet(body["epoch"].as<uint32_t>())) return error("Hora inválida.");
    int tz = constrain(body["tz"].as<int>(), -840, 840);
    if (tz == config().tz) return OK;
    config().tz = tz;
    if (!configSave()) return error("No se pudo guardar la zona horaria.");
    return OK;
  }
  doc.clear();
  if (op == "state") fillState(doc);
  else if (op == "status") fillStatus(doc["status"].to<JsonObject>());
  else return error("Solicitud desconocida.");
  return encode(doc);
}
