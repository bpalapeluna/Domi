#pragma once
#include <stdint.h>

namespace pet {
enum class Action : uint8_t { Feed, Play, Walk, Rest, Heal, Messages, Count };
enum class Pose : uint8_t { Idle, Happy, Eat, Sleep, Sad, Sick, Walk, Hungry };

struct Game {
  uint8_t food = 80, joy = 70, energy = 85, health = 100;
  bool resting = false;
  uint32_t minuteMs = 0, napMs = 0;
  Pose reaction = Pose::Idle;
  uint32_t reactionMs = 0, elapsed = 0;
};

/** Advance by active milliseconds only. */
void advance(Game& game, uint32_t ms);
/** Apply care immediately. Rest toggles a nap. */
void act(Game& game, Action action);
/** Resolve short reactions, needs and spontaneous movement in priority order. */
Pose pose(const Game& game);
/** Encode persistent fields, excluding temporary reactions and menu position. */
uint64_t pack(const Game& game);
/** Reject invalid records without modifying live state. */
bool unpack(Game& game, uint64_t data);
}  // namespace pet
