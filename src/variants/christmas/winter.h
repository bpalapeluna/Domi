#pragma once
#include "tiles.h"

namespace christmas {
constexpr uint32_t SNOW = 0xF6FCFFu, ICE = 0xCBE7FCu, LIGHT = 0xFFDF79u;

inline void sparkle(LGFX_Sprite& g, int x, int y, int radius, uint32_t color) {
  g.fillRect(x-radius, y, 2*radius+2, 2, color);
  g.fillRect(x, y-radius, 2, 2*radius+2, color);
}

/** Foreground fir with snow on three tiers, alternating bulbs and a gold star. */
inline void tree(LGFX_Sprite& g, uint32_t ms) {
  g.fillRect(13, 77, 6, 15, 0x67425Au);
  for (int level=0; level<3; ++level) {
    const int top = 36+level*14;
    for (int i=0; i<6+level; ++i) {
      int half = (i+1)*2;
      g.fillRect(16-half, top+3*i, half, 3, 0x188676u);
      g.fillRect(16, top+3*i, half, 3, 0x105165u);
      if (i > 0) g.fillRect(16-half, top+3*i, 2, 3, 0x5FD4BDu);
    }
    const int edge = 12+2*level, y=top+3*(5+level);
    g.fillRect(16-edge, y, 2*edge, 3, ICE);
    g.fillRect(19-edge, y-2, edge-1, 4, SNOW);
    g.fillRect(19, y, 4, 4, SNOW);
  }
  constexpr int bulbs[][2] = {{13,44},{18,48},{10,59},{18,62},{12,71},{4,79},{15,81}};
  for (int i=0; i<7; ++i) {
    const bool on = ((ms/560+i)%3) == 0;
    const uint32_t bulb = i%2 ? 0xFF4056u : LIGHT;
    g.fillRect(bulbs[i][0], bulbs[i][1], 4, 4, bulb);
    if (on) g.fillRect(bulbs[i][0],bulbs[i][1],2,2,SNOW);
  }
  sparkle(g,15,32,6,LIGHT);
  g.fillRect(13,30,6,6,0xFFBC3Eu);
  sparkle(g,15,32,2,0xFFF7ACu);
}

/** The warm window stays visible beyond the puppy's right ear. */
inline void cabin(LGFX_Sprite& g, uint32_t ms) {
  g.fillRect(103,66,27,26,0x884559u);
  g.fillRect(121,48,6,18,0x693D57u);
  g.fillRect(120,48,8,3,SNOW);
  for (int i=0;i<7;++i) {
    const int w=2+i*2;
    g.fillRect(116-w,54+i*2,w*2,5,0x563053u);
    g.fillRect(116-w,52+i*2,w*2,3,SNOW);
  }
  g.fillRect(100,67,32,3,0x562D47u);
  g.fillRect(113,73,14,14,0x61354Du);
  g.fillRect(115,75,10,10,0xFFB938u);
  g.fillRect(115,75,10,4,LIGHT);
  g.fillRect(119,75,2,10,0xB35938u);
  g.fillRect(115,79,10,2,0xB35938u);
  g.fillRect(112,87,16,3,SNOW);
  for (int i=0; i<3; ++i) {
    int offset = ((ms/240+i*3)%10)*2;
    g.fillRect(121-offset/3,43-offset,4+offset/4,3,0xCECDE5u);
  }
}

inline void twilight(LGFX_Sprite& g, bool night, uint32_t ms) {
  constexpr uint32_t evening[] = {0x344589,0x435DAB,0x607ECD,0x859ADE,0xCAB3E1u,0xFFCCBAu};
  constexpr uint32_t midnight[] = {0x191C4C,0x262E68,0x343F83,0x475398,0x5865A8,0x6873AE};
  const auto* sky = night ? midnight : evening;
  for (int i=0; i<6; ++i) g.fillRect(0,14*i,FIELD,14,sky[i]);
  constexpr int moon[][2] = {{5,9},{3,7},{1,7},{0,6},{0,7},{0,8},{1,11},{2,14},{4,16},{6,14}};
  for (int row=0; row<10; ++row) {
    const int left=moon[row][0];
    g.fillRect(103+left, 4+2*row, moon[row][1]-left, 2, 0xFFF4CEu);
  }
  sparkle(g,29,13,ms/660%2 ? 3 : 2,SNOW);
  sparkle(g,92,24,2,LIGHT);
  for (int x=0; x<FIELD; x+=3) {
    int a=(x+15)%42;
    int top=57+(a<21 ? a : 42-a);
    g.fillRect(x,top,3,88-top,night ? 0x414E87u : 0x848DC9u);
    g.fillRect(x,top,3,4,night ? 0x909DD5u : 0xCDD8FAu);
  }
  g.fillRect(0,80,FIELD,14,0x526AA4u);
}

/** Two snow speeds with a gentle lateral drift. Keep flakes behind the sprites. */
inline void snowfall(LGFX_Sprite& g, uint32_t ms) {
  for (int i=0; i<45; ++i) {
    int y = (i*43 + ms/(i%3==0 ? 34 : 59))%100;
    int x = 3+(i*73+ms/175+(y/10)%4)%124;
    if (i%13==0 && y>2) sparkle(g,x,y,2,SNOW);
    else g.fillRect(x,y,2,2,i%3 ? ICE : SNOW);
  }
}

inline void winter(LGFX_Sprite& g, pet::Pose state, uint32_t ms) {
  bool night = state==pet::Pose::Sleep;
  twilight(g,night,ms);
  tree(g,ms);
  cabin(g,ms);
  g.fillRect(0,93,FIELD,39,night ? 0x9AAFE6u : ICE);
  g.fillRect(0,90,32,7,SNOW);
  g.fillRect(32,93,64,6,SNOW);
  g.fillRect(96,91,36,6,SNOW);
  g.fillRect(3,99,15,3,SNOW);
  g.fillRect(110,101,22,3,SNOW);
  int drift = state==pet::Pose::Walk ? (ms/40)%124 : 0;
  if (ms/2000%2) drift=124-drift;
  for (int i=0; i<10; ++i) {
    int x=(124+i*37-drift)%124;
    g.fillRect(x,105+i%4*7,7,2,i%2 ? SNOW : 0x95BCEDu);
  }
  snowfall(g,ms);
}
}  // namespace christmas
