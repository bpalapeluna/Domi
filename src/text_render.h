#pragma once
// Text layout, text animations and text styling (solid/gradient/rainbow, outline, shadow).
#include <LovyanGFX.hpp>
#include "config.h"

/** Draws already-expanded text of message m over the current sprite content. t = ms since message start. */
void textDraw(LGFX_Sprite& g, const Message& m, const String& text, uint32_t t);
