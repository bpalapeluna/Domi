#include "display.h"
#include "pet_model.h"
#include "variants/christmas/play.h"

namespace pet {
void originalDraw(const Game&, Action, uint32_t, bool);
void draw(const Game&, Action, uint32_t, bool);
}
using namespace pet;

static LGFX_Sprite canvas;
static uint8_t rotation;
static int pushes;
void displayPush() { ++pushes; }
uint8_t displayRotation() { return rotation; }
LGFX_Sprite& displayCanvas() { return canvas; }

void comparePanel(const Game& game, Action selected, uint32_t ms, bool error = false) {
  const auto saved = pack(game);
  canvas = {};
  originalDraw(game,selected,ms,error);
  const auto base = canvas;
  canvas = {};
  pushes = 0;
  draw(game,selected,ms,error);
  assert(pack(game)==saved);
  assert(pushes==1 && base.labels==canvas.labels);
  for (int i=0;i<240*135;i++) {
    if (i%240>=132 || i/240>=132) assert(base.pixels[i]==canvas.pixels[i]);
    else assert(canvas.pixels[i]!=0);
  }
  assert(base.pixels!=canvas.pixels);
}

int main() {
  for (int r : {1,3}) {
    rotation=r;
    Game game;
    for (unsigned i=0;i<unsigned(Action::Count);i++) comparePanel(game,Action(i),0);
    for (unsigned i=0;i<=unsigned(Pose::Hungry);i++) {
      game.reaction=Pose(i);
      game.reactionMs=1500;
      for (unsigned ms=0;ms<4100;ms+=80) {
        game.elapsed=ms;
        comparePanel(game,Action::Feed,ms);
      }
    }
    comparePanel(game,Action::Feed,0,true);
    game={};
    act(game,Action::Play);
    for (int ms=0;ms<2800;ms+=20) {
      assert(christmas::playing(game));
      comparePanel(game,Action::Walk,ms);
      advance(game,20);
    }
    assert(!christmas::playing(game));
    act(game,Action::Heal);
    assert(pose(game)==Pose::Happy && !christmas::playing(game));
    game.energy=0;
    act(game,Action::Play);
    assert(!christmas::playing(game));
  }
}
