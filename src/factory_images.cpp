// Seed normal, removable image slots only when creating the factory playlist.
#include "config.h"
#include "images.h"
#include "factory_art.h"

namespace {
/** Expand the RGB565 runs in two-row blocks instead of allocating a full display buffer. */
bool writePixels(int slot, const uint8_t* runs, size_t length) {
  constexpr size_t total = IMG_MAX_PIXELS * 2;
  uint8_t block[landscape::WIDTH * 4];
  size_t used = 0, offset = 0;
  if (length % 3) return false;
  for (size_t i = 0; i < length; i += 3) {
    if (!runs[i] || offset + used + 2u * runs[i] > total) return false;
    for (int n = 0; n < runs[i]; ++n) {
      block[used++] = runs[i + 1];
      block[used++] = runs[i + 2];
      if (used < sizeof block) continue;
      if (!imageSlotWritePixels(slot, offset, block, used)) return false;
      offset += used;
      used = 0;
    }
  }
  if (offset + used != total) return false;
  return !used || imageSlotWritePixels(slot, offset, block, used);
}

/** A committed image can be reused after an interrupted first boot. Never replace a used slot. */
template <size_t N>
bool install(const String& name, const uint8_t (&runs)[N]) {
  if (imageSlotFind(name) >= 0) return true;
  const int slot = imageSlotFirstFree();
  return slot >= 0 && imageSlotErase(slot) && writePixels(slot, runs, N) &&
         imageSlotCommit(slot, name, landscape::WIDTH, landscape::HEIGHT);
}
}  // namespace

bool configRestoreDefaults(bool allowRepair) {
  config() = configDefaults();
  if (!allowRepair) return false;
  const auto& messages = config().messages;
  if (!install(messages[0].image, factory_art::battery) ||
      !install(messages[1].image, factory_art::reading)) {
    Serial.println("[config] could not install default images, retrying on next boot");
    return false;
  }
  return configSave();
}
