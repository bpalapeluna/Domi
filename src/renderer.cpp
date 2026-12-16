#include "renderer.h"
#include "display.h"
#include "effects.h"
#include "images.h"
#include "player.h"
#include "text_render.h"
#include "tokens.h"

/** Renders the current message into the sprite and pushes it to the panel. */
void rendererFrame(uint32_t now) {
  static uint32_t lastGen = 0;
  static uint32_t lastTry = 0;
  static String cached;
  static uint32_t cachedSec = UINT32_MAX;
  LGFX_Sprite& g = displayCanvas();
  if (!g.getBuffer()) return;
  const Message& m = playerMessage();
  if (playerGeneration() != lastGen) {  // message changed: reload resources once
    lastGen = playerGeneration();
    effectsReset();
    if (m.bg == Bg::Image) imageCacheLoad(m.image);
    lastTry = now;
    cachedSec = UINT32_MAX;
  }
  // Retry a failed/invalidated image load, at most once per second (avoids hammering LittleFS).
  if (m.bg == Bg::Image && !imageCached() && now - lastTry >= 1000) {
    lastTry = now;
    imageCacheLoad(m.image);
  }
  if (now / 1000 != cachedSec) {  // tokens refresh once per second
    cachedSec = now / 1000;
    cached = expandTokens(m.text);
  }
  uint32_t t = playerElapsed(now);
  effectsDraw(g, m, t);
  textDraw(g, m, cached, t);
  displayPush();
}
