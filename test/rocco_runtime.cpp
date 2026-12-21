#include "pet.h"
#include "rocco_runtime.h"
#include "pet_model.h"
#include "rocco_device.h"

using namespace device;
using namespace pet;
static Game screen;
static Action menu;
static bool warning;
static int draws;
void playerConfigChanged() {}

namespace pet {
void draw(const Game& current, Action selected, uint32_t, bool error) {
  screen = current;
  menu = selected;
  warning = error;
  ++draws;
}
}

/** Simulate one draw or a long pause in the main loop. */
static void frame(uint32_t delta = 0) {
  now += delta;
  wall += delta;
  if (petActive()) petFrame(now);
  else roccoBackground(now);
}

static void start(Game from = {}) {
  now = 0;
  wall = 1000;
  deepSleep = readFailure = writeFailure = commitFailure = clockFailure = false;
  flash = pack(from);
  exists = true;
  commits = writes = 0;
  petInit();
  frame();
  assert(pack(screen) == flash && petActive() && !warning);
}

static Game savedGame() {
  Game saved;
  assert(exists && unpack(saved, flash));
  return saved;
}

static void care() {
  start();
  assert(petTap(true));
  assert(savedGame().food == 100 && commits == 1);
  frame(2800);
  petTap(true); // Already full. A reaction does not need a flash write.
  assert(writes == 1);
  petTap(false);
  petTap(true);
  assert(savedGame().energy == 77 && savedGame().joy == 100 && commits == 2);
  now = 0;
  petInit(); // Lose power before any frame has drawn the new reaction.
  frame();
  assert(menu == Action::Feed && screen.energy == 77 && !screen.reactionMs);
  for (int i = 0; i < 3; ++i) petTap(false);
  petTap(true);
  assert(savedGame().resting);
  frame(2999);
  assert(commits == 3);
  frame(1);
  assert(savedGame().energy == 82);
  frame(12000);
  assert(!savedGame().resting && savedGame().energy == 100);
}

static void checkpoints() {
  start();
  for (int i = 0; i < 5999; ++i) frame(10);
  assert(!writes);
  frame(10);
  assert(savedGame().food == 78 && commits == 1);
  frame(123);
  petSave();
  petSave();
  assert(savedGame().minuteMs == 123 && commits == 2);
  now = UINT32_MAX - 100;
  petInit();
  frame(59877);
  assert(savedGame().food == 76 && savedGame().minuteMs == 0);
}

static void failures() {
  start();
  writeFailure = true;
  petTap(true);
  frame();
  assert(warning && screen.food == 100 && savedGame().food == 80);
  writeFailure = false;
  for (int i = 0; i < 49; ++i) frame(100);
  assert(writes == 1);
  frame(100);
  assert(!warning && savedGame().food == 100 && commits == 1);
  commitFailure = true;
  petTap(false);
  petTap(true);
  frame();
  assert(warning && savedGame().energy == 85);
  commitFailure = false;
  petSave();
  frame();
  assert(!warning && savedGame().energy == 77);
  const auto original = flash;
  readFailure = true;
  petInit();
  petTap(true);
  frame(60000);
  petSave();
  assert(warning && flash == original);
  readFailure = false;
  flash = UINT64_MAX;
  petInit();
  frame(120000);
  petSave();
  assert(warning && flash == UINT64_MAX);
}

constexpr uint32_t HALF_HOUR = 1800000;

/** Supply elapsed RTC time but reset the CPU clock, as on a deep-sleep wake. */
static void bootAfter(int64_t elapsed, bool sleepWake = true) {
  wall += elapsed;
  now = 0;
  deepSleep = sleepWake;
  petInit();
  frame();
  assert(petActive());
}

static void sleep() {
  Game before;
  before.energy = 11;
  before.minuteMs = 59000;
  before.health = 42;
  start(before);
  roccoPrepareSleep();
  bootAfter(16 * HALF_HOUR);
  assert(screen.food == 48 && screen.joy == 54 && screen.energy == 91);
  assert(screen.health == 42 && screen.minuteMs == 59000 && !screen.resting);
  assert(pack(screen) == flash && commits == 1);
  frame(1000);
  assert(screen.food == 46 && screen.health == 43 && screen.energy == 90);

  before.resting = true;
  before.napMs = 2300;
  start(before);
  roccoPrepareSleep();
  bootAfter(700);
  assert(screen.energy == 16 && screen.napMs == 0 && menu == Action::Rest);
  roccoPrepareSleep();
  bootAfter(60000);
  assert(screen.energy == 100 && !screen.resting && menu == Action::Feed);
}

static void messages() {
  start();
  frame(137);
  petShowMessages();
  const int initialDraws = draws;
  assert(!petActive() && !petTap(false) && savedGame().minuteMs == 137);
  for (int i = 0; i < 180; ++i) frame(10000);
  assert(draws == initialDraws && savedGame().food == 78 && commits == 2);
  wall += 1700000000000LL; // BLE sets the date while Messages is running.
  frame(HALF_HOUR - 1);
  roccoPrepareSleep();
  bootAfter(1);
  assert(screen.food == 76 && screen.joy == 68 && screen.energy == 95);
  assert(screen.minuteMs == 137);
  petShowMessages();
  frame(HALF_HOUR / 2);
  assert(petTap(true) && petActive());
  frame(500);
  petShowMessages();
  frame(HALF_HOUR / 2);
  assert(petTap(true));
  frame();
  assert(screen.food == 74 && screen.energy == 100 && screen.minuteMs == 637);
}

static void napBoundary() {
  Game game;
  game.energy = 95;
  start(game);
  petShowMessages();
  frame(HALF_HOUR - 1);
  petTap(true);
  for (int i = 0; i < 3; ++i) petTap(false);
  petTap(true);
  roccoPrepareSleep();
  bootAfter(1);
  assert(screen.energy == 100 && !screen.resting && screen.napMs == 0);
}

static void clocks() {
  start();
  roccoPrepareSleep();
  bootAfter(16 * HALF_HOUR, false);
  assert(screen.food == 80 && !commits);
  roccoPrepareSleep();
  bootAfter(-500);
  assert(screen.food == 80 && !commits);
  roccoPrepareSleep();
  clockFailure = true;
  bootAfter(HALF_HOUR);
  assert(screen.food == 80 && !commits);
  clockFailure = false;
  roccoPrepareSleep();
  bootAfter(365LL * 24 * 2 * HALF_HOUR);
  assert(screen.food == 0 && screen.joy == 0 && screen.energy == 100);
  assert(screen.health == 100 && commits == 1);
}

static void recovery() {
  start();
  writeFailure = true;
  petTap(true);
  roccoPrepareSleep();
  assert(savedGame().food == 80);
  writeFailure = false;
  bootAfter(HALF_HOUR);
  assert(screen.food == 98 && savedGame().food == 98 && !warning);
  bootAfter(HALF_HOUR); // No new shutdown, so the old snapshot cannot be replayed.
  assert(screen.food == 98 && commits == 1);
}

int main(int argc, char** argv) {
  assert(argc == 2);
  std::string name = argv[1];
  if (name == "care") return care(), 0;
  if (name == "checkpoints") return checkpoints(), 0;
  if (name == "failures") return failures(), 0;
  if (name == "sleep") return sleep(), napBoundary(), 0;
  if (name == "messages") return messages(), 0;
  if (name == "clocks") return clocks(), 0;
  if (name == "recovery") return recovery(), 0;
  return 1;
}
