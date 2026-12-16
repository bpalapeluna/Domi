#pragma once
// LovyanGFX panel setup, double-buffer sprite and backlight.
#include <LovyanGFX.hpp>

/** Initializes the panel, backlight and sprite. */
bool displayInit(uint8_t rotation, uint8_t brightness);
/** Changes rotation and recreates the sprite for the new size. */
bool displaySetRotation(uint8_t rotation);
void displaySetBrightness(uint8_t brightness);
LGFX_Sprite& displayCanvas();
/** Pushes the sprite to the panel. */
void displayPush();
/** Draws centered text (ASCII) straight onto the panel via the sprite. */
void displayMessage(const char* text);
/** Backlight off + panel sleep. */
void displaySleep();
int displayWidth();
int displayHeight();
