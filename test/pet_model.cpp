#include <cassert>
#include "landscape.h"
#include "pet_model.h"

using namespace pet;

static void buttonPositions() {
  static_assert(landscape::WIDTH == 240 && landscape::HEIGHT == 135);
  for (int rotation = -1; rotation <= 256; ++rotation) {
    auto normalized = landscape::normalize(rotation);
    assert(normalized == (rotation == 3 ? 3 : 1));
    assert(landscape::selectPointsDown(normalized) == (rotation != 3));
  }
}

static void actions() {
  Game g;
  assert(pose(g) == Pose::Idle);
  g.food = 10;
  assert(pose(g) == Pose::Hungry);
  act(g, Action::Feed);
  assert(pose(g) == Pose::Eat && g.food > 25);
  advance(g, 4000);
  assert(pose(g) == Pose::Idle);
  g.joy = 10;
  assert(pose(g) == Pose::Sad);
  int before = g.energy;
  act(g, Action::Play);
  assert(pose(g) == Pose::Happy && g.joy > 25 && g.energy < before);
  act(g, Action::Walk);
  assert(pose(g) == Pose::Walk);
  advance(g, 7000);
  g.health = 5;
  assert(pose(g) == Pose::Sick);
  act(g, Action::Play);
  assert(pose(g) == Pose::Sick);
  act(g, Action::Heal);
  assert(g.health > 25 && pose(g) == Pose::Happy);
  act(g, Action::Rest);
  assert(pose(g) == Pose::Sleep);
  advance(g, 21000);  // Seven nap steps restore the 35 missing points.
  assert(g.energy == 100 && !g.resting);
  for (int i = 0; i < 30; ++i) act(g, Action::Feed);
  assert(g.food == 100);
}

static void timing() {
  Game g;
  advance(g, 9000);
  assert(pose(g) == Pose::Walk);
  advance(g, 50999);
  assert(g.food == Game{}.food);
  advance(g, 1);
  assert(g.food < Game{}.food && g.joy < Game{}.joy);
  advance(g, 90 * 60000);
  assert(g.food == 0 && g.health == 0 && pose(g) == Pose::Sick);
  act(g, Action::Feed);
  act(g, Action::Heal);
  act(g, Action::Rest);
  advance(g, 3000);
  assert(g.energy > 0);
  act(g, Action::Rest);
  assert(!g.resting);
  Game steps, single;
  act(steps, Action::Rest);
  act(single, Action::Rest);
  for (int i = 0; i < 6100; i++) advance(steps, 10);
  advance(single, 61000);
  assert(pack(steps) == pack(single));
}

static void storage() {
  Game g, copy;
  g.health = 22;
  g.energy = 0;
  act(g, Action::Rest);
  advance(g, 12345);
  const auto data = pack(g);
  assert(unpack(copy, data));
  assert(copy.resting && pack(copy) == data);
  assert(!unpack(copy, 0));
  assert(!unpack(copy, UINT64_MAX));
  assert(!unpack(copy, data | 127)); // invalid food
  assert(pack(copy) == data);
}

int main() {
  buttonPositions();
  actions();
  timing();
  storage();
}
