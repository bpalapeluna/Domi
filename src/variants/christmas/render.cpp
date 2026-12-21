// Christmas-only replacement renderer. The original panel and labels are unchanged.
#include "landscape.h"
#include "domi_fonts.h"
#include "play.h"
#include "winter.h"

namespace pet {
namespace {
constexpr uint32_t INK = 0x20213Bu, CREAM = 0xFFF4D9u, GOLD = 0xFFD065u;
constexpr int FIELD = christmas::FIELD;
constexpr const char* ACTIONS[] = {"Comer", "Jugar", "Pasear", "Dormir", "Curar", "Mensajes"};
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
  christmas::winter(g, state, game.elapsed);
  g.fillRect(0, FIELD, FIELD, landscape::HEIGHT-FIELD, INK);
  if (christmas::playing(game)) {
    christmas::play(g, game.elapsed);
  } else {
    const bool flip = state == Pose::Walk && (animationMs/2000)%2;
    christmas::shadow(g, FIELD/2, 32, 121);
    christmas::paintTile(g, christmas::frame(state, animationMs), 18, 1, 3, flip);
  }
  panel(g, game, selected, saveError ? "Sin grabar" : status(game, state));
  displayPush();
}
}  // namespace pet
