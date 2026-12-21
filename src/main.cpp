// Domi: setup/loop wiring only. See docs/architecture.md.
#include <Arduino.h>
#include "config.h"
#include "display.h"
#include "images.h"
#include "player.h"
#include "pet.h"
#include "power.h"
#include "renderer.h"
#include "ble.h"

constexpr uint32_t FRAME_MS = 28;  // ~35 fps target

void setup() {
  Serial.begin(115200);
  Serial.println("\n[domi] boot");
  powerInit();
  configInit();
  powerWakeCheck();  // before BLE: accidental button wakes go straight back to sleep
  if (!displayInit(config().rotation, 255)) Serial.println("[domi] display init failed");
  imagesInit();
  playerInit();
  petInit();
  Serial.printf("[domi] heap free=%u largest=%u\n", (unsigned)ESP.getFreeHeap(),
                (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT));
}

void loop() {
  static uint32_t lastFrame = 0;
  uint32_t now = millis();
  powerUpdate(now);
  bleLoop();
  now = millis();
  if (now - lastFrame < FRAME_MS) return;
  lastFrame = now;
  if (!petActive()) playerUpdate(now);
  if (powerHoldFeedback()) return;  // keep "Apagando..." on screen
  if (petActive()) petFrame(now);
  else rendererFrame(now);
}
