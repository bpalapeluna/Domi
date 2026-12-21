// Domi: setup/loop wiring only. See docs/architecture.md.
#include <Arduino.h>
#include "config.h"
#include "display.h"
#include "images.h"
#include "player.h"
#include "pet.h"
#include "rocco_runtime.h"
#include "power.h"
#include "renderer.h"
#include "ble.h"
#include "ota.h"

constexpr uint32_t FRAME_MS = 28;  // ~35 fps target

void setup() {
  Serial.begin(115200);
  Serial.println("\n[domi] boot");
  powerInit();
  const bool imagesReady = imagesInit();  // First boot installs postcard backgrounds before saving JSON.
  const bool configReady = configInit(!otaPendingBoot());
  powerWakeCheck();  // before BLE: accidental button wakes go straight back to sleep
  const bool displayReady = displayInit(config().rotation, 255);
  if (!displayReady) Serial.println("[domi] display init failed");
  playerInit();
  petInit();
  otaCheckBoot(configReady && displayReady && imagesReady);
  Serial.printf("[domi] heap free=%u largest=%u\n", (unsigned)ESP.getFreeHeap(),
                (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT));
}

void loop() {
  static uint32_t lastFrame = 0;
  uint32_t now = millis();
  powerUpdate(now);
  bleLoop();
  now = millis();
  // Leave time to drain BLE bursts while retaining live feedback on the display.
  if (now - lastFrame < (otaActive() ? 150u : FRAME_MS)) return;
  lastFrame = now;
  if (!petActive()) {
    roccoBackground(now);
    playerUpdate(now);
  }
  if (powerHoldFeedback()) return;  // keep "Apagando..." on screen
  if (petActive()) petFrame(now);
  else rendererFrame(now);
}
