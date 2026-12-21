#pragma once
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <string>

namespace lgfx {
namespace fonts { inline int Font0 = 0; }
constexpr int middle_center = 1, top_left = 2;
inline unsigned long millis() { return 12345; }
}
namespace domi_fonts { inline int pixel = 1; }

/** Host-only display that checks all paint bounds and records the UI. */
struct LGFX_Sprite {
  std::array<uint32_t, 240*135> pixels{};
  std::string labels;
  void* getBuffer() { return pixels.data(); }
  void setFont(const int*) {}
  void setTextDatum(int) {}
  void setTextSize(int) {}
  void setTextColor(uint32_t) {}
  void drawString(const char* text, int x, int y) {
    labels += std::to_string(x)+","+std::to_string(y)+text;
  }
  void fillRect(int x, int y, int width, int height, uint32_t color) {
    assert(x>=0 && y>=0 && width>0 && height>0 && x+width<=240 && y+height<=135);
    assert(x>=132 || x+width<=132);
    for (int i=0;i<height;i++) std::fill_n(pixels.begin()+(y+i)*240+x,width,color);
  }
  void drawFastHLine(int x, int y, int width, uint32_t color) { fillRect(x,y,width,1,color); }
};
