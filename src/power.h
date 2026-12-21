#pragma once
// Battery, buttons, idle timeout and deep sleep.
#include <Arduino.h>

constexpr int PIN_BTN_SELECT = 0, PIN_BTN_CONFIRM = 35, PIN_ADC_EN = 14, PIN_BL = 4;

/** Releases deep-sleep pin holds (called by powerInit before touching GPIO4/14). */
void powerReleaseHolds();
/** Releases sleep pin holds, configures pins; call first in setup(). */
void powerInit();
/**
 * After an ext1 (button) wake, requires the confirm button held ~1 s, else goes straight back to sleep.
 * Call early in setup(), after configInit() and before BLE. No-op on normal power-on/reset.
 */
void powerWakeCheck();
/** True while the "Apagando..." hold feedback owns the screen (the renderer must not draw). */
bool powerHoldFeedback();
/** Polls buttons and idle timers. */
void powerUpdate(uint32_t now);
float powerBatteryVolts();
int powerBatteryPct();
bool powerUsb();
/** Marks user activity (resets the sleep timer). */
void powerTouch();
/** True power-off: radios, panel, backlight, battery divider off; ext1 wake on GPIO35 (does not return). */
void powerSleep();
