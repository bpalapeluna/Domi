// Deep sleep: retain only the RTC snapshot and clock needed to catch up on button wake.
#include "power.h"
#include "rocco_runtime.h"
#include "config.h"
#include "display.h"
#include "ble.h"
#include <driver/rtc_io.h>
#include <esp_bt.h>
#include <esp_sleep.h>

constexpr uint32_t WAKE_HOLD_MS = 1000, WAKE_HINT_MS = 400, RELEASE_WAIT_MS = 10000;
// Pins whose level/isolation is latched during deep sleep (all are RTC GPIOs).
constexpr gpio_num_t HELD_LOW[] = {(gpio_num_t)PIN_BL, (gpio_num_t)PIN_ADC_EN};
constexpr gpio_num_t ISOLATED[] = {GPIO_NUM_12, GPIO_NUM_15};  // unused pins: cut leakage

static void logIf(esp_err_t e, const char* what) {
  if (e != ESP_OK) Serial.printf("[power] %s failed: %s\n", what, esp_err_to_name(e));
}

void powerReleaseHolds() {
  for (gpio_num_t p : HELD_LOW) { logIf(rtc_gpio_hold_dis(p), "hold_dis"); rtc_gpio_deinit(p); }
  for (gpio_num_t p : ISOLATED) { logIf(rtc_gpio_hold_dis(p), "isolate release"); rtc_gpio_deinit(p); }
}

/** Drives an RTC GPIO low and latches it so it cannot float during deep sleep. */
static void holdLow(gpio_num_t p) {
  logIf(rtc_gpio_init(p), "rtc_gpio_init");
  logIf(rtc_gpio_set_direction(p, RTC_GPIO_MODE_OUTPUT_ONLY), "rtc set_direction");
  logIf(rtc_gpio_set_level(p, 0), "rtc set_level");
  logIf(rtc_gpio_hold_en(p), "rtc hold_en");
}

/** Wait for confirm release so ext1 ALL_LOW does not wake immediately. */
static void waitRelease() {
  uint32_t t0 = millis();
  while (digitalRead(PIN_BTN_CONFIRM) == LOW && millis() - t0 < RELEASE_WAIT_MS) delay(10);
  if (digitalRead(PIN_BTN_CONFIRM) == LOW) Serial.println("[power] button still held, sleeping anyway");
  delay(50);  // debounce the release
}

void powerSleep() {
  Serial.println("[power] power off");
  roccoPrepareSleep();
  bleStop();
  displaySleep();             // backlight PWM 0 + ST7789 sleep-in; screen is blank while waiting
  for (gpio_num_t p : HELD_LOW) holdLow(p);
  for (gpio_num_t p : ISOLATED) logIf(rtc_gpio_isolate(p), "rtc_gpio_isolate");
  waitRelease();
  logIf(esp_sleep_enable_ext1_wakeup(1ULL << PIN_BTN_CONFIRM, ESP_EXT1_WAKEUP_ALL_LOW), "ext1 wakeup");
  // ext1 needs no RTC peripherals; GPIO35 relies on the board's external pull-up.
  logIf(esp_sleep_pd_config(ESP_PD_DOMAIN_RTC_PERIPH, ESP_PD_OPTION_OFF), "pd RTC_PERIPH");
  // Keep RTC_DATA_ATTR and the RTC timer calibration through accidental button wakes.
  logIf(esp_sleep_pd_config(ESP_PD_DOMAIN_RTC_SLOW_MEM, ESP_PD_OPTION_ON), "pd RTC_SLOW_MEM");
  logIf(esp_sleep_pd_config(ESP_PD_DOMAIN_RTC_FAST_MEM, ESP_PD_OPTION_OFF), "pd RTC_FAST_MEM");
  logIf(esp_sleep_pd_config(ESP_PD_DOMAIN_XTAL, ESP_PD_OPTION_OFF), "pd XTAL");
  esp_deep_sleep_start();
}

void powerWakeCheck() {
  if (!(esp_sleep_get_wakeup_causes() & (1u << ESP_SLEEP_WAKEUP_EXT1))) return;  // normal power-on/reset
  uint32_t t0 = millis(), highSince = 0;
  bool hint = false;
  while (millis() - t0 < WAKE_HOLD_MS) {
    uint32_t now = millis();
    if (digitalRead(PIN_BTN_CONFIRM) == HIGH) {
      if (!highSince) highSince = now;
      if (now - highSince >= 30) {  // released for good (ignores contact bounce)
        Serial.println("[power] accidental wake, back to sleep");
        powerSleep();
      }
    } else {
      highSince = 0;
    }
    if (!hint && now - t0 >= WAKE_HINT_MS) {
      hint = true;
      displayInit(config().rotation, 255);
      displayMessage("Encendiendo...");
    }
    delay(5);
  }
}
