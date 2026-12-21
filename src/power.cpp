#include "power.h"
#include "config.h"
#include "display.h"
#include "player.h"
#include "pet.h"
#include "ble.h"

constexpr int PIN_BAT = 34;
constexpr uint32_t DEBOUNCE_MS = 30, LONG_MS = 1000, BAT_PERIOD_MS = 2000;
constexpr uint32_t OFF_HINT_MS = 500, OFF_HOLD_MS = 2000;  // confirm button feedback and power-off

static float g_batV = 0;
static uint32_t g_lastActivity = 0, g_lastBat = 0;

struct Button {
  int pin;
  bool down = false, longFired = false;
  uint32_t changedAt = 0, pressedAt = 0;
};
enum class Press { None, Short, Long };

/** Debounced press detector; Long fires once while held, Short on release. */
static Press pollButton(Button& b, uint32_t now) {
  bool raw = digitalRead(b.pin) == LOW;
  if (raw != b.down && now - b.changedAt >= DEBOUNCE_MS) {
    b.changedAt = now;
    b.down = raw;
    if (raw) { b.pressedAt = now; b.longFired = false; }
    else if (!b.longFired) return Press::Short;
  }
  if (b.down && !b.longFired && now - b.pressedAt >= LONG_MS) {
    b.longFired = true;
    return Press::Long;
  }
  return Press::None;
}

static void readBattery() {
  digitalWrite(PIN_ADC_EN, HIGH);
  uint32_t sum = 0;
  for (int i = 0; i < 8; i++) sum += analogReadMilliVolts(PIN_BAT);
  g_batV = sum / 8.0f * 2.0f / 1000.0f;
}

float powerBatteryVolts() { return g_batV; }
bool powerUsb() { return g_batV > 4.4f; }

int powerBatteryPct() {
  // Piecewise LiPo discharge curve (V -> %).
  static const float v[] = {3.30f, 3.50f, 3.65f, 3.73f, 3.80f, 3.90f, 4.00f, 4.10f, 4.20f};
  static const int p[] = {0, 5, 15, 30, 50, 70, 85, 95, 100};
  if (g_batV <= v[0]) return 0;
  for (int i = 1; i < 9; i++)
    if (g_batV <= v[i]) return p[i - 1] + (int)((g_batV - v[i - 1]) / (v[i] - v[i - 1]) * (p[i] - p[i - 1]));
  return 100;
}

void powerTouch() { g_lastActivity = millis(); }

void powerInit() {
  powerReleaseHolds();  // must precede any use of GPIO4/14 (holds survive deep sleep)
  pinMode(PIN_BTN_SELECT, INPUT_PULLUP);
  pinMode(PIN_BTN_CONFIRM, INPUT);  // GPIO35 has no internal pull-up; board provides one
  pinMode(PIN_ADC_EN, OUTPUT);
  analogReadResolution(12);
  readBattery();
  powerTouch();
}

static bool g_feedback = false;
static uint32_t noticeUntil;
bool powerHoldFeedback() { return g_feedback || (noticeUntil && (int32_t)(noticeUntil - millis()) > 0); }

/** Show feedback before shutdown and cancel on early release. */
static void handleConfirmHold(const Button& b, uint32_t now) {
  uint32_t held = b.down ? now - b.pressedAt : 0;
  if (held >= OFF_HOLD_MS) powerSleep();
  if (held >= OFF_HINT_MS) {
    powerTouch();
    if (!g_feedback) displayMessage("Apagando...");
    g_feedback = true;
  } else {
    g_feedback = false;
  }
}

/** Route taps by mode. Never convert a wake or cancelled power-off hold to an action. */
static void handleButtons(uint32_t now) {
  static Button selectButton{PIN_BTN_SELECT}, confirmButton{PIN_BTN_CONFIRM};
  static bool waitForRelease = true;
  if (waitForRelease && digitalRead(PIN_BTN_CONFIRM) == LOW) return;
  waitForRelease = false;
  const Press selectPress = pollButton(selectButton, now);
  const Press confirmPress = pollButton(confirmButton, now);
  if (selectPress == Press::Long) {
    displayMessage(bleAdvertise() ? "Domi-Clip" : "Error BLE");
    powerTouch();
    noticeUntil = millis() + 1500;
  }
  if (selectPress == Press::Short && !confirmButton.down) {
    powerTouch();
    if (!petTap(false)) playerNext();
  }
  if (confirmPress == Press::Short && now - confirmButton.pressedAt < OFF_HINT_MS && !selectButton.down) {
    powerTouch();
    petTap(true);
  }
  handleConfirmHold(confirmButton, now);
}

void powerUpdate(uint32_t now) {
  handleButtons(now);
  if (now - g_lastBat >= BAT_PERIOD_MS) {
    g_lastBat = now;
    readBattery();
  }
  uint32_t sleepMs = (uint32_t)config().sleepMin * 60000UL;
  if (sleepMs && millis() - g_lastActivity >= sleepMs) powerSleep();
}
