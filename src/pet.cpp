#include "pet.h"
#include "pet_model.h"
#include "player.h"
#include <Preferences.h>

namespace pet {
void draw(const Game& game, Action selected, uint32_t animationMs, bool saveError);
}

namespace {
using namespace pet;
constexpr uint32_t CHECKPOINT_MS = 300000, SETTLE_MS = 1500;
constexpr char KEY[] = "state";
Preferences storage;
Game game;
Action selected = Action::Feed;
bool active = true, initialized = false, saveError = false, pending = false;
uint32_t lastTick, lastSave, changedAt, animationMs;
uint64_t saved;
Pose lastPose = Pose::Idle;

/** Treat a flash failure as a recoverable RAM-only session. */
void load() {
  if (!storage.begin("rocco")) {
    Serial.println("[rocco] NVS unavailable");
    saveError = true;
    return;
  }
  if (!storage.isKey(KEY)) return;
  const auto record = storage.getULong64(KEY);
  if (unpack(game, record)) saved = record;
  else Serial.println("[rocco] invalid save, using defaults");
}

/** Account for the previous state before any input changes it. */
void tick(uint32_t now) {
  const uint32_t delta = now - lastTick;
  lastTick = now;
  if (!active) return;
  advance(game, delta);
  Pose next = pose(game);
  animationMs = next == lastPose ? animationMs + delta : 0;
  lastPose = next;
}
}  // namespace

void petInit() {
  load();
  active = true;
  selected = game.resting ? Action::Rest : Action::Feed;
  lastTick = lastSave = millis();
  initialized = true;
}

bool petActive() { return active; }

void petSave() {
  if (!initialized) return;  // an accidental wake can sleep before loading
  tick(millis());
  pending = false;
  lastSave = lastTick;
  const uint64_t record = pack(game);
  if (record == saved) return;
  saveError = storage.putULong64(KEY, record) != sizeof(record);
  if (saveError) Serial.println("[rocco] could not save progress");
  else saved = record;
}

void petShowMessages() {
  if (!active) return;
  tick(millis());
  active = false;
  petSave();
  playerConfigChanged();  // restart the paused message at its beginning
}

bool petTap(bool confirm) {
  tick(millis());
  if (!active && !confirm) return false;
  if (!active) {
    active = true;
    selected = game.resting ? Action::Rest : Action::Feed;
    petSave();
    return true;
  }
  if (!confirm) {
    selected = Action((unsigned(selected) + 1) % unsigned(Action::Count));
    return true;
  }
  if (selected == Action::Messages) {
    petShowMessages();
    return true;
  }
  act(game, selected);
  animationMs = 0;
  changedAt = lastTick;
  pending = true;
  return true;
}

void petFrame(uint32_t now) {
  tick(now);
  if ((pending && now - changedAt >= SETTLE_MS) || now - lastSave >= CHECKPOINT_MS) petSave();
  draw(game, selected, animationMs, saveError);
}
