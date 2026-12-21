#include "pet_model.h"
#include "landscape.h"
#include "domi_fonts.h"
#include "display.h"
#include "rocco_sprites.h"

namespace pet {
namespace {
constexpr uint32_t INK = 0x20213Bu, CREAM = 0xFFF4D9u, GOLD = 0xFFD065u;
constexpr int SCALE = 4, FIELD = 132;
constexpr RoccoState STATES[] = {ROCCO_IDLE, ROCCO_HAPPY, ROCCO_EAT, ROCCO_SLEEP,
                                 ROCCO_SAD, ROCCO_SICK, ROCCO_WALK, ROCCO_HUNGRY};
constexpr const char* ACTIONS[] = {"Comer", "Jugar", "Pasear", "Dormir", "Curar", "Mensajes"};

/** Draw a stepped cloud or a star with integer edges matching the sprite. */
void skyDetail(LGFX_Sprite& g, int x, int y, bool night) {
  if (night) {
    g.fillRect(x+5, y, 2, 10, CREAM);
    g.fillRect(x+1, y+4, 10, 2, CREAM);
    return;
  }
  g.fillRect(x, y+6, 23, 5, CREAM);
  g.fillRect(x+4, y+3, 15, 4, CREAM);
  g.fillRect(x+7, y, 8, 4, CREAM);
}

/** Shift ground markings beneath running feet without reducing the 4x scale. */
void meadow(LGFX_Sprite& g, int w, bool night, int scroll) {
  g.fillRect(0, 0, w, 96, night ? 0x70699Bu : 0x94DEEDu);
  skyDetail(g, 4, 8, night);
  skyDetail(g, w-27, 29, night);
  g.fillRect(0, 83, w, 16, night ? 0x554E82u : 0x61B698u);
  g.fillRect(0, 88, w, 7, night ? 0x7775A5u : 0xADE28Au);
  g.fillRect(0, 95, w, FIELD-95, night ? 0x676695u : 0x86CF89u);
  for (int i = 0; i < 6; ++i) {
    int x = (i*23 + 126 - scroll) % 126;
    int y = 101 + i%3 * 10;
    g.fillRect(x, y, 6, 3, night ? 0x9289B4u : 0xBFEA96u);
    g.fillRect(x+3, y-3, 3, 3, night ? 0x9289B4u : 0xBFEA96u);
  }
  g.fillRect(w/2-37, 120, 74, 8, night ? 0x484571u : 0x439778u);
  g.fillRect(w/2-29, 128, 58, 2, night ? 0x484571u : 0x439778u);
}

/** Unpack the indexed flash data directly into the shared RGB565 canvas. */
void puppy(LGFX_Sprite& g, int w, Pose state, uint32_t ms) {
  const auto& anim = ROCCO_ANIMS[STATES[unsigned(state)]];
  const uint8_t* frame = anim.frames[(uint64_t(ms) * anim.fps / 1000) % anim.count];
  const bool mirror = state == Pose::Walk && (ms / 2000) % 2;
  for (int i = 0; i < ROCCO_FRAME_W * ROCCO_FRAME_H; ++i) {
    const uint8_t pair = frame[i/2];
    const uint8_t index = (i & 1) ? pair & 15 : pair >> 4;
    if (!index) continue;
    int col = i % ROCCO_FRAME_W;
    if (mirror) col = ROCCO_FRAME_W - 1 - col;
    int x = (w - SCALE * ROCCO_FRAME_W) / 2 + SCALE * col;
    g.fillRect(x, 2 + SCALE * (i / ROCCO_FRAME_W), SCALE, SCALE, ROCCO_PALETTE[index]);
  }
}

const char* status(const Game& game, Pose state) {
  if (state == Pose::Sad && game.energy < 12) return "Cansado";
  constexpr const char* names[] = {"Inquieto", "Feliz", "Comiendo", "Dormido",
                                   "Triste", "Enfermo", "Trotando", "Hambre"};
  return names[unsigned(state)];
}

/** Labels remain visible even when a depleted bar changes color. */
void meter(LGFX_Sprite& g, int x, int y, int w, const char* name, int value, uint32_t color) {
  g.setTextColor(CREAM);
  g.drawString(name, x+5, y);
  int length = w - 72;
  g.fillRect(x+65, y+4, length, 7, 0x454968u);
  if (value) g.fillRect(x+65, y+4, (length*value+99)/100, 7, value <= 25 ? 0xFF716Cu : color);
}

/** A 9-pixel arrow keeps the button positions readable without Unicode glyphs. */
void arrow(LGFX_Sprite& g, int x, int y, bool down) {
  const int sign = down ? 1 : -1;
  for (int i = -4; i <= 4; ++i) {
    const int radius = i < 0 ? 1 : 4 - i;
    g.drawFastHLine(x-radius, y+sign*i, 2*radius+1, GOLD);
  }
}

void controls(LGFX_Sprite& g, int mid, int y) {
  const bool selectDown = landscape::selectPointsDown(displayRotation());
  g.setFont(&lgfx::fonts::Font0);
  g.setTextColor(CREAM);
  arrow(g, mid-39, y, selectDown);
  g.drawString("Elegir", mid-12, y);
  arrow(g, mid+20, y, !selectDown);
  g.drawString("OK", mid+36, y);
}

void panel(LGFX_Sprite& g, const Game& game, Action selected, const char* label) {
  constexpr int x = FIELD, w = landscape::WIDTH - FIELD, h = landscape::HEIGHT;
  constexpr int mid = x + w/2;
  g.fillRect(x, 0, w, h, INK);
  g.setFont(&domi_fonts::pixel);
  g.setTextSize(1);
  g.setTextDatum(lgfx::middle_center);
  g.setTextColor(GOLD);
  g.drawString("Rocco", mid, 10);
  g.setTextColor(CREAM);
  g.drawString(label, mid, 27);
  g.setTextDatum(lgfx::top_left);
  constexpr int top = 36, step = 15;
  meter(g, x, top, w, "Comida", game.food, GOLD);
  meter(g, x, top+step, w, "Ánimo", game.joy, 0xFF98B4u);
  meter(g, x, top+2*step, w, "Energía", game.energy, 0x74D8FFu);
  meter(g, x, top+3*step, w, "Salud", game.health, 0x73E2B1u);
  const char* action = selected == Action::Rest && game.resting ? "Despertar" : ACTIONS[unsigned(selected)];
  g.fillRect(x+5, h-33, w-10, 20, GOLD);
  g.setTextDatum(lgfx::middle_center);
  g.setTextColor(INK);
  g.drawString(action, mid, h-23);
  controls(g, mid, h-7);
}
}  // namespace

void draw(const Game& game, Action selected, uint32_t animationMs, bool saveError) {
  auto& g = displayCanvas();
  if (!g.getBuffer()) return;
  const Pose state = pose(game);
  int scroll = state == Pose::Walk ? (animationMs / 50 * 3) % 126 : 0;
  if ((animationMs / 2000) % 2) scroll = 126 - scroll;
  meadow(g, FIELD, state == Pose::Sleep, scroll);
  g.fillRect(0, FIELD, FIELD, landscape::HEIGHT-FIELD, INK);
  puppy(g, FIELD, state, animationMs);
  panel(g, game, selected, saveError ? "Sin grabar" : status(game, state));
  displayPush();
}
}  // namespace pet
