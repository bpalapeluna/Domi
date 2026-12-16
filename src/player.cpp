#include "player.h"

constexpr uint32_t PREVIEW_MS = 60000;

static int g_index = 0;
static Message g_preview;
static bool g_previewing = false;
static uint32_t g_previewUntil = 0, g_shownAt = 0, g_gen = 1;

static int count() { return (int)config().messages.size(); }

static void show(int i) {
  g_index = constrain(i, 0, count() - 1);
  g_previewing = false;
  g_shownAt = millis();
  g_gen++;
}

void playerInit() { show(config().current); }

const Message& playerMessage() { return g_previewing ? g_preview : config().messages[g_index]; }
uint32_t playerGeneration() { return g_gen; }
uint32_t playerElapsed(uint32_t now) { return now - g_shownAt; }

void playerNext() {
  int n = count();
  if (n < 2) return show(g_index);
  if (!config().randomOrder) return show((g_index + 1) % n);
  int i = g_index;
  while (i == g_index) i = esp_random() % n;
  show(i);
}

void playerPrev() { show((g_index + count() - 1) % count()); }
void playerGoto(int i) { show(i); }

void playerPreview(const Message& m) {
  g_preview = m;
  g_previewing = true;
  g_previewUntil = millis() + PREVIEW_MS;
  g_shownAt = millis();
  g_gen++;
}

void playerConfigChanged() { show(g_index); }

void playerUpdate(uint32_t now) {
  if (g_previewing) {
    if ((int32_t)(now - g_previewUntil) >= 0) show(g_index);
    return;
  }
  if (!config().cycle || count() < 2) return;
  if (now - g_shownAt >= (uint32_t)playerMessage().duration * 1000UL) playerNext();
}
