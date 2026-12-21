#pragma once
// LovyanGFX panel setup, double-buffer sprite and backlight.
#include <LovyanGFX.hpp>

/** Initializes the panel, backlight and sprite. */
bool displayInit(uint8_t rotation, uint8_t brightness);
/** Flip the landscape panel without reallocating the drawing sprite. */
void displaySetRotation(uint8_t rotation);
/** The panel orientation, independent of the unrotated drawing sprite. */
uint8_t displayRotation();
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
