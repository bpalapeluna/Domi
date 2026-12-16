#pragma once
// Animated backgrounds. Stateless except fire (heat buffer).
#include <LovyanGFX.hpp>
#include "config.h"

/** Resets effect state (call when the shown message changes). */
void effectsReset();
/** Draws the background of m into g; t = ms since the message started. */
void effectsDraw(LGFX_Sprite& g, const Message& m, uint32_t t);
