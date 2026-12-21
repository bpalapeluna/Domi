// Shared controller for both renderers. Keep the archived controller out of the build.
#include "rocco_runtime.h"
#include "rocco_storage.h"
#include "pet.h"
#include "player.h"
#include <algorithm>

namespace pet {
void draw(const Game& game, Action selected, uint32_t animationMs, bool saveError);
}

namespace {
using namespace pet;
using namespace rocco;
constexpr uint32_t RETRY_MS = 5000;
struct Session {
  Progress progress;
  Storage storage;
  Action selected = Action::Feed;
  Pose lastPose = Pose::Idle;
  uint32_t lastTick = 0, animationMs = 0;
  bool active = true, initialized = false;
};
Session session;

/** Both a requested nap and ordinary rest can finish filling the energy bar. */
void recoverEnergy(Game& game, uint64_t ms, int periods) {
  constexpr uint32_t NAP_STEP_MS = 3000;
  const uint64_t total = game.resting ? game.napMs + ms : 0;
  const int steps = std::min<uint64_t>(20, total / NAP_STEP_MS);
  game.energy = std::min(100, game.energy + 5 * (periods + steps));
  if ((steps || periods) && game.energy == 100) game.resting = false;
  game.napMs = game.resting ? total % NAP_STEP_MS : 0;
}

/** One bounded calculation even for months away. Active minutes and health are frozen. */
void advanceAway(Progress& progress, uint64_t ms) {
  auto& game = progress.game;
  const uint64_t total = progress.awayMs + ms;
  const int periods = std::min<uint64_t>(100, total / PERIOD_MS);
  progress.awayMs = total % PERIOD_MS;
  game.food = std::max(0, game.food - 2 * periods);
  game.joy = std::max(0, game.joy - periods);
  recoverEnergy(game, ms, periods);
  game.reactionMs = 0;
  game.elapsed = 0;
}

void showPet() {
  session.active = true;
  session.selected = session.progress.game.resting ? Action::Rest : Action::Feed;
  session.animationMs = 0;
  session.lastPose = pose(session.progress.game);
}

/** Use unsigned deltas while awake, independent of any BLE wall-clock changes. */
void advanceTo(uint32_t now) {
  const uint32_t delta = now - session.lastTick;
  session.lastTick = now;
  if (!session.active) return advanceAway(session.progress, delta);
  Game& game = session.progress.game;
  advance(game, delta);
  const Pose next = pose(game);
  session.animationMs = next == session.lastPose ? session.animationMs + delta : 0;
  session.lastPose = next;
}

void save() {
  checkpoint(session.storage, session.progress, session.lastTick);
}

/** Persist visible changes, never animation time, menu movement or every redraw. */
void update(uint32_t now) {
  const Game before = session.progress.game;
  advanceTo(now);
  const auto& game = session.progress.game;
  const bool changed = game.food != before.food || game.joy != before.joy ||
      game.energy != before.energy || game.health != before.health || game.resting != before.resting;
  const auto& storage = session.storage;
  if (storage.failed && now - storage.attemptedAt < RETRY_MS) return;
  if (changed || storage.failed) save();
}
}  // namespace

void petInit() {
  session = {};
  const auto elapsed = restore(session.storage, session.progress);
  if (elapsed) advanceAway(session.progress, *elapsed);
  session.lastTick = millis();
  session.initialized = true;
  showPet();
  if (elapsed) save();
}

bool petActive() { return session.active; }

void petSave() {
  if (!session.initialized) return;
  advanceTo(millis());
  save();
}

void roccoPrepareSleep() {
  if (!session.initialized) return; // An accidental button wake must preserve the original snapshot.
  petSave();
  if (!session.storage.blocked) retain(session.progress);
}

void petShowMessages() {
  if (!session.active) return;
  petSave();
  session.active = false;
  playerConfigChanged();
}

bool petTap(bool confirm) {
  update(millis());
  if (!session.active && !confirm) return false;
  if (!session.active) {
    showPet();
    return true;
  }
  if (!confirm) {
    session.selected = Action((unsigned(session.selected) + 1) % unsigned(Action::Count));
    return true;
  }
  if (session.selected == Action::Messages) {
    petShowMessages();
    return true;
  }
  auto& game = session.progress.game;
  const uint64_t before = pack(game);
  act(game, session.selected);
  session.animationMs = 0;
  session.lastPose = pose(game);
  if (pack(game) != before) save();
  return true;
}

void roccoBackground(uint32_t now) {
  if (!session.active) update(now);
}

void petFrame(uint32_t now) {
  update(now);
  if (!session.active) return;
  draw(session.progress.game, session.selected, session.animationMs,
       session.storage.blocked || session.storage.failed);
}
