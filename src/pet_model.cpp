#include "pet_model.h"
#include <algorithm>

namespace pet {
namespace {
constexpr uint32_t MINUTE = 60000, NAP_STEP = 3000;
constexpr uint64_t VERSION = 1;
constexpr int LOW = 25;

/** Apply signed changes without unsigned wrapping. */
void change(uint8_t& value, int amount) {
  value = std::clamp(value + amount, 0, 100);
}

/** A well cared for puppy slowly recovers. Neglect never permanently ends play. */
void minute(Game& g) {
  change(g.food, -2);
  change(g.joy, -1);
  if (!g.resting) change(g.energy, -1);
  if (!g.food || !g.joy) change(g.health, -3);
  else if (g.food > LOW && g.joy > LOW) change(g.health, 1);
}

/** End a nap when the energy bar fills. */
void recover(Game& g) {
  g.napMs = 0;
  change(g.energy, 5);
  g.resting = g.energy < 100;
}

void react(Game& g, Pose next, uint32_t ms) {
  g.reaction = next;
  g.reactionMs = ms;
  g.elapsed = 0;
}
}  // namespace

void advance(Game& g, uint32_t ms) {
  g.elapsed += ms;
  g.reactionMs -= std::min(g.reactionMs, ms);
  // Process events chronologically even when a transfer delayed the main loop.
  while (ms) {
    uint32_t step = std::min(ms, MINUTE - g.minuteMs);
    if (g.resting) step = std::min(step, NAP_STEP - g.napMs);
    g.minuteMs += step;
    if (g.resting) g.napMs += step;
    ms -= step;
    if (g.minuteMs == MINUTE) {
      minute(g);
      g.minuteMs = 0;
    }
    if (g.napMs == NAP_STEP) recover(g);
  }
}

void act(Game& g, Action action) {
  if (action == Action::Messages || action == Action::Count) return;
  const bool sleep = action == Action::Rest && !g.resting;
  g.resting = sleep;
  g.napMs = 0;
  react(g, Pose::Idle, 0);
  if (action == Action::Rest) return;
  if (action == Action::Feed) {
    change(g.food, 35);
    return react(g, Pose::Eat, 3200);
  }
  if (action == Action::Heal) {
    change(g.health, 55);
    return react(g, Pose::Happy, 2200);
  }
  if (g.health <= LOW || g.food <= LOW || g.energy < 12) return;
  const bool walk = action == Action::Walk;
  change(g.joy, walk ? 25 : 35);
  change(g.energy, walk ? -12 : -8);
  change(g.food, walk ? -6 : -4);
  react(g, walk ? Pose::Walk : Pose::Happy, walk ? 6000 : 2800);
}

Pose pose(const Game& g) {
  if (g.resting) return Pose::Sleep;
  if (g.reactionMs) return g.reaction;
  if (g.health <= LOW) return Pose::Sick;
  if (g.food <= LOW) return Pose::Hungry;
  if (g.joy <= LOW || g.energy < 12) return Pose::Sad;
  return g.elapsed % 14000 >= 8000 && g.elapsed % 14000 < 12000 ? Pose::Walk : Pose::Idle;
}

uint64_t pack(const Game& g) {
  return g.food | (uint64_t(g.joy) << 7) | (uint64_t(g.energy) << 14) |
         (uint64_t(g.health) << 21) | (uint64_t(g.resting) << 29) |
         (uint64_t(g.minuteMs) << 30) | (uint64_t(g.napMs) << 46) | (VERSION << 58);
}

bool unpack(Game& g, uint64_t data) {
  if ((data >> 58) != VERSION || ((data >> 28) & 1)) return false;
  Game saved;
  saved.food = data & 127;
  saved.joy = (data >> 7) & 127;
  saved.energy = (data >> 14) & 127;
  saved.health = (data >> 21) & 127;
  saved.resting = (data >> 29) & 1;
  saved.minuteMs = (data >> 30) & 65535;
  saved.napMs = (data >> 46) & 4095;
  if (saved.food > 100 || saved.joy > 100 || saved.energy > 100 || saved.health > 100) return false;
  if (saved.minuteMs >= MINUTE || saved.napMs >= NAP_STEP || (!saved.resting && saved.napMs)) return false;
  g = saved;
  return true;
}
}  // namespace pet
