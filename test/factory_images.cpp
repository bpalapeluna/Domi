// Host flash and config doubles for a first boot, a retry and a full image bank.
#include "config.h"
#include "images.h"
#include <cstdio>

static AppConfig current;
static String names[2];
static std::vector<uint8_t> slots[2];
static bool failWrite, full;
static int erases, saves;
AppConfig& config() { return current; }
bool configSave(const AppConfig& cfg) {
  assert(cfg.messages.size() == 2);
  for (int i = 0; i < 2; ++i) assert(cfg.messages[i].image == names[i]);
  ++saves;
  return true;
}
int imageSlotFind(const String& name) {
  for (int i = 0; i < 2; ++i) if (name == names[i]) return i;
  return -1;
}
int imageSlotFirstFree() {
  if (full) return -1;
  for (int i = 0; i < 2; ++i) if (names[i].empty()) return i;
  return -1;
}
bool imageSlotErase(int slot) {
  assert(slot >= 0 && slot < 2 && names[slot].empty());
  ++erases;
  slots[slot].clear();
  return true;
}
bool imageSlotWritePixels(int slot, size_t offset, const uint8_t* data, size_t length) {
  auto& bytes = slots[slot];
  assert(offset == bytes.size() && offset + length <= IMG_MAX_PIXELS * 2);
  if (failWrite && slot == 1 && offset > 0) return false;
  bytes.insert(bytes.end(), data, data + length);
  return true;
}
bool imageSlotCommit(int slot, const String& name, uint16_t w, uint16_t h) {
  assert(w == 240 && h == 135 && slots[slot].size() == 64800);
  names[slot] = name;
  return true;
}

int main() {
  assert(!configRestoreDefaults(false));
  assert(!erases && !saves);
  full = true;
  assert(!configRestoreDefaults(true));
  assert(!erases && !saves);
  full = false;
  failWrite = true;
  assert(!configRestoreDefaults(true));
  assert(!saves && erases == 2 && names[1].empty());
  failWrite = false;
  assert(configRestoreDefaults(true));
  assert(saves == 1 && erases == 3);
  assert(configRestoreDefaults(true));
  assert(saves == 2 && erases == 3);
  for (const auto& slot : slots) std::fwrite(slot.data(), 1, slot.size(), stdout);
}
