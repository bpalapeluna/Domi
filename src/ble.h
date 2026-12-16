#pragma once
#include <Arduino.h>

/** Open a one-minute discovery window after a physical button press. */
bool bleAdvertise();
/** Drain incoming packets on the display thread. */
void bleLoop();
/** Release the BLE controller before deep sleep. */
void bleStop();
