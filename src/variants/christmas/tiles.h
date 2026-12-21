#pragma once
#include "display.h"
#include "pet_model.h"
#include "sprites.h"

namespace christmas {
constexpr int FIELD = 132;
constexpr int LEAP = unsigned(pet::Pose::Hungry)+1, SNOWMAN = LEAP+1;
static_assert(SNOWMAN+1 == sizeof(MOTIONS)/sizeof(Motion));

/** Each row starts with left and right transparent margins. 0xff skips an empty row. */
inline void paintTile(LGFX_Sprite& g, const Tile& tile, int x, int y, int scale, bool flip = false) {
  const uint8_t* data = tile.pixels;
  for (int row = 0; row < HEIGHT; ++row) {
    const uint8_t margins = *data++;
    if (margins == 0xff) continue;
    const int start = margins >> 4, end = WIDTH - (margins & 15);
    for (int col = start; col < end; ++col) {
      const uint8_t pair = data[(col-start)/2];
      const uint8_t index = (col-start) % 2 ? pair & 15 : pair >> 4;
      if (!index) continue;
      const int px = flip ? WIDTH-1-col : col;
      g.fillRect(x+px*scale, y+row*scale, scale, scale, tile.palette[index]);
    }
    data += (end-start+1)/2;
  }
}

/** Reuse the original cadence and direction changes with the precomposed frames. */
inline const Tile& frame(pet::Pose state, uint32_t ms) {
  const auto& motion = MOTIONS[unsigned(state)];
  return TILES[motion.first + (uint64_t(ms)*motion.fps/1000) % motion.count];
}

inline void shadow(LGFX_Sprite& g, int mid, int half, int y) {
  g.fillRect(mid-half, y, half*2, 4, 0x88AFDFu);
  g.fillRect(mid-half+5, y+4, half*2-10, 2, 0xB4D5F1u);
}
}  // namespace christmas
