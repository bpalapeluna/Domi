// Exercise the actual startup, playlist, shutdown and wake paths around a simulated CPU reset.
#include "rocco_device.h"
#include "../src/rocco_runtime.cpp"
#include "../src/rocco_storage.cpp"

constexpr int HIGH = 1, LOW = 0, MALLOC_CAP_8BIT = 0;
constexpr int ESP_SLEEP_WAKEUP_EXT1 = 3, ESP_EXT1_WAKEUP_ALL_LOW = 0;
constexpr int ESP_PD_DOMAIN_RTC_PERIPH = 0, ESP_PD_DOMAIN_RTC_SLOW_MEM = 1;
constexpr int ESP_PD_DOMAIN_RTC_FAST_MEM = 2, ESP_PD_DOMAIN_XTAL = 3;
constexpr int ESP_PD_OPTION_ON = 1, ESP_PD_OPTION_OFF = 0;
using gpio_num_t = int;
constexpr int GPIO_NUM_12 = 12, GPIO_NUM_15 = 15, RTC_GPIO_MODE_OUTPUT_ONLY = 0;
int rtc_gpio_hold_dis(int) { return ESP_OK; }
int rtc_gpio_deinit(int) { return ESP_OK; }
int rtc_gpio_init(int) { return ESP_OK; }
int rtc_gpio_set_direction(int, int) { return ESP_OK; }
int rtc_gpio_set_level(int, int) { return ESP_OK; }
int rtc_gpio_hold_en(int) { return ESP_OK; }
int rtc_gpio_isolate(int) { return ESP_OK; }

struct Sleeping {};
static bool holding, retainedPower, buttonWake;
int esp_sleep_enable_ext1_wakeup(uint64_t mask, int mode) {
  buttonWake = mask == (1ULL << 35) && mode == ESP_EXT1_WAKEUP_ALL_LOW;
  return ESP_OK;
}
int esp_sleep_pd_config(int domain, int policy) {
  if (domain == ESP_PD_DOMAIN_RTC_SLOW_MEM) retainedPower = policy == ESP_PD_OPTION_ON;
  return ESP_OK;
}
void esp_deep_sleep_start() {
  assert(retainedPower && buttonWake);
  throw Sleeping{};
}
unsigned esp_sleep_get_wakeup_causes() {
  return device::deepSleep ? 1u << ESP_SLEEP_WAKEUP_EXT1 : 0;
}
int digitalRead(int) { return holding ? LOW : HIGH; }
void delay(int ms) { device::now += ms; device::wall += ms; }
struct { unsigned getFreeHeap() { return 0; } } ESP;
unsigned heap_caps_get_largest_free_block(int) { return 0; }
#include "sleep.cpp"
#include "main.cpp"

static int petFrames, playlistFrames;
static Game visible;
void pet::draw(const Game& game, Action, uint32_t, bool error) {
  assert(!error);
  visible = game;
  ++petFrames;
}
AppConfig& config() { static AppConfig value; return value; }
bool configInit(bool) { return true; }
bool displayInit(uint8_t, uint8_t) { return true; }
bool imagesInit() { return true; }
bool powerHoldFeedback() { return false; }
bool otaActive() { return false; }
bool otaPendingBoot() { return false; }
void otaCheckBoot(bool healthy) { assert(healthy); }
void playerInit() {}
void playerConfigChanged() {}
void playerUpdate(uint32_t) {}
void rendererFrame(uint32_t) { ++playlistFrames; }
void displayMessage(const char*) {}
void displaySleep() {}
void bleLoop() {}
void bleStop() {}
void powerUpdate(uint32_t) {}
void powerInit() { powerReleaseHolds(); }

/** Discard ordinary RAM only. RTC memory and committed NVS survive this wake. */
void wake(bool deliberate, int pauseMs) {
  session = {};
  device::now = 0;
  device::wall += pauseMs;
  device::deepSleep = true;
  retainedPower = buttonWake = false;
  holding = deliberate;
  setup();
  holding = false;
  loop();
}

int main() {
  setup(); // New hardware, no NVS key, no synchronized date.
  delay(100);
  loop();
  assert(petFrames == 1 && !device::writes);
  petTap(true);
  petShowMessages();
  delay(1800000);
  loop();
  assert(petFrames == 1 && playlistFrames == 1);
  try { powerSleep(); assert(false); } catch (Sleeping&) {}
  const int saved = device::writes;
  try { wake(false, 900000); assert(false); } catch (Sleeping&) {}
  assert(device::writes == saved && petFrames == 1);
  wake(true, 900000);
  assert(petActive() && petFrames == 2 && visible.food == 96 && visible.joy == 68);
  assert(device::writes == saved + 1);
  try { powerSleep(); assert(false); } catch (Sleeping&) {}
  rocco::retained.startedAt += 30000; // Bad checksum must discard the entire snapshot.
  wake(true, 8 * 3600000);
  petFrame(millis());
  assert(visible.food == 96 && device::writes == saved + 1);
}
