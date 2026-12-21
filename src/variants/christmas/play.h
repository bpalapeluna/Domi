#pragma once
#include "tiles.h"

namespace christmas {
/** Heal and Play share Happy. Only Play has this duration, even after a menu tap. */
inline bool playing(const pet::Game& game) {
  return game.reaction == pet::Pose::Happy && game.reactionMs && game.elapsed + game.reactionMs == 2800;
}

/** Integer parabola. Zero at each end, height at midpoint. */
inline int arc(int t, int duration, int height) {
  if (t <= 0 || t >= duration) return 0;
  return 4*height*t*(duration-t)/(duration*duration);
}

inline void snowball(LGFX_Sprite& g, int x, int y) {
  g.fillRect(x-4, y-6, 8, 12, 0x405681u);
  g.fillRect(x-6, y-4, 12, 8, 0x405681u);
  g.fillRect(x-4, y-4, 8, 8, 0xADDEF9u);
  g.fillRect(x-4, y-2, 6, 4, 0xFFFFFBu);
  g.fillRect(x-2, y-4, 4, 4, 0xFFFFFBu);
}

/** A twig winds up, tosses the ball and waves after the catch. */
inline void twigs(LGFX_Sprite& g, int ms) {
  constexpr uint32_t bark = 0x693D49u;
  const int rise = ms < 400 ? ms/80 : ms < 800 ? (800-ms)/80 : 0;
  for (int i = 0; i < 6; ++i) {
    g.fillRect(84-2*i, 95-i-i*rise/3, 3, 4, bark);
    g.fillRect(119+2*i, 94-2*i, 3, 4, bark);
  }
  g.fillRect(74, 86-5*rise/3, 3, 6, bark);
  g.fillRect(71, 89-5*rise/3, 4, 3, bark);
  g.fillRect(126, 82, 3, 7, bark);
}

/** Follow through with a bounce, a shower of powder and a floating pixel heart. */
inline void celebration(LGFX_Sprite& g, int t) {
  if (t < 0) return;
  constexpr int8_t spread[] = {-23,-16,-10,-3,5,12,19,23};
  for (int i=0; i<8 && t<460; ++i) {
    int x = 104 + spread[i]*t/460;
    int y = 38 + t/30 - arc(t,460,12+(i%4)*6);
    g.fillRect(x, y, 3, 3, 0xFFFFFFu);
  }
  if (t < 210) return;
  constexpr uint8_t heart[] = {0x36,0x7f,0x7f,0x3e,0x1c,0x08};
  int top = 16-(t-210)/60;
  for (int row=0; row<6; ++row)
    for (int col=0; col<7; ++col)
      if (heart[row] & (1<<col))
        g.fillRect(94+3*col, top+3*row, 3, 3, row==1 && col==1 ? 0xFFCED7u : 0xFF3959u);
}

/** Toss, nose tap at 1.1 s, return arc, then a soft landing on the top hat. */
inline void play(LGFX_Sprite& g, int t) {
  const int jump = arc(t-790,620,30);
  shadow(g, 33, 23-jump/4, 117);
  shadow(g, 104, 26, 118);
  twigs(g,t);
  const int dip = arc(t-1820,280,4);
  paintTile(g, TILES[MOTIONS[SNOWMAN].first], 70, 39+dip, 2);
  if (jump > 0) {
    paintTile(g, TILES[MOTIONS[LEAP].first + (jump > 20)], 1+jump/8, 40-jump, 2);
  } else if (t < 1610) {
    paintTile(g, frame(pet::Pose::Walk,t), 1+jump/8, 40-jump, 2);
  } else {
    paintTile(g, frame(pet::Pose::Happy,t-1610), 2, 40-arc(t-1850,540,13), 2, true);
  }
  if (t < 400) return snowball(g,74,82-t/50);
  if (t < 1100) {
    int dt = t-400;
    return snowball(g,74-5*dt/700,74-16*dt/700-arc(dt,700,43));
  }
  if (t < 1820) {
    int dt = t-1100;
    return snowball(g,69+35*dt/720,58-25*dt/720-arc(dt,720,35));
  }
  celebration(g,t-1820);
}
}  // namespace christmas
