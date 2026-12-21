#pragma once
#include <stdint.h>

namespace landscape {
constexpr int WIDTH = 240, HEIGHT = 135;
constexpr uint8_t NORMAL = 1, INVERTED = 3;

/** Old settings and unrecognized rotations always use normal landscape. */
constexpr uint8_t normalize(int rotation) {
  return rotation == INVERTED ? INVERTED : NORMAL;
}

/** GPIO0 selects and GPIO35 confirms. Only the arrows move on a half turn. */
constexpr bool selectPointsDown(uint8_t rotation) {
  return rotation != INVERTED;
}
}  // namespace landscape
