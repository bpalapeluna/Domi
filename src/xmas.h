#pragma once
// Pixel-resolution 3D rotating Christmas tree background (bg "xmas").
#include <LovyanGFX.hpp>
#include "config.h"

/** Draws the whole scene (background, snow, tree, presents, star) into g; t = ms since message start. */
void xmasDraw(LGFX_Sprite& g, const Message& m, uint32_t t);
