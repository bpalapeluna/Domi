#pragma once
#include "pet_model.h"
#include <optional>

namespace rocco {
constexpr uint32_t PERIOD_MS = 30 * 60 * 1000;

/** Durable progress is still the original packed game. Only sleep keeps partial away time. */
struct Progress {
  pet::Game game;
  uint32_t awayMs = 0;
};

struct Storage {
  uint64_t saved = 0;
  uint32_t attemptedAt = 0;
  bool blocked = false, failed = false;
};

/** Load the original NVS key and return elapsed time only for a verified sleep snapshot. */
std::optional<uint64_t> restore(Storage& storage, Progress& progress);
/** Commit a changed record synchronously. Never overwrite an unreadable save. */
void checkpoint(Storage& storage, const Progress& progress, uint32_t now);
/** Keep the last state and time across button wakes, including an accidental wake. */
void retain(const Progress& progress);
}  // namespace rocco
