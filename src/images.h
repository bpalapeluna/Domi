#pragma once
// Custom background images stored in a raw flash partition ("images", subtype 0x40) and drawn straight
// from memory-mapped flash (zero RAM). The partition is IMG_SLOTS slots of IMG_SLOT_SIZE bytes; each slot is
// a 32-byte header {magic, w, h, name[24]} followed by RGB565 pixels or a DGA1 or DGA2 loop. Erased slot = free.
#include <Arduino.h>
#include <vector>
#include "display.h"
#include "landscape.h"

constexpr uint16_t IMG_MAX_DIM = landscape::WIDTH;
constexpr size_t IMG_MAX_PIXELS = landscape::WIDTH * landscape::HEIGHT;
constexpr size_t IMG_SLOTS = 15;
constexpr size_t IMG_SLOT_SIZE = 0x10000;     // 64 KB = one MMU page
constexpr size_t IMG_HEADER_SIZE = 32;

struct CachedImage {
  uint16_t w = 0, h = 0;
};

/** True for [a-z0-9_-]{1,24}. */
bool imageNameValid(const String& name);
/** True if w,h are non-zero and within IMG_MAX_DIM / IMG_MAX_PIXELS. */
bool imageDimsValid(uint32_t w, uint32_t h);
/** Locates the images partition; call once at boot. Returns false (and logs) if missing. */
bool imagesInit();
/** Names of stored images. */
std::vector<String> imageList();
/** Maps the image's slot into the cache (no-op if already mapped). Empty/invalid/unknown name clears. */
void imageCacheLoad(const String& name);
/** Unmaps the cache so the next load re-maps the slot. */
void imageCacheInvalidate();
/** Center mapped pixels and fit older tall images inside the landscape canvas. */
void imageDraw(LGFX_Sprite& g, uint32_t elapsed);
/** Mapped image info, or nullptr. */
const CachedImage* imageCached();

// ---- slot management (used by upload/delete) ----
/** Slot index holding name, or -1. */
int imageSlotFind(const String& name);
/** First free slot, or -1. */
int imageSlotFirstFree();
/** Invalidates the cache and erases the slot. Returns false (and logs) on flash error. */
bool imageSlotErase(int slot);
/** Writes len bytes of pixel data at pixel offset off inside the slot (after the header). */
bool imageSlotWritePixels(int slot, size_t off, const uint8_t* data, size_t len);
/** Writes the header (magic last) so the slot becomes visible. */
bool imageSlotCommit(int slot, const String& name, uint16_t w, uint16_t h);

/** Validate a complete animation from flash and commit its header last. */
bool imageSlotCommitAnimation(int slot, const String& name, size_t bytes);
