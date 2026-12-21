#pragma once
#include <stdint.h>

/** Load local progress after the wake check. Only the main loop owns this mode. */
void petInit();
bool petActive();
/** Route a short press. True means the pet handled it. */
bool petTap(bool confirm);
/** Switch to the playlist for an explicit playback command. */
void petShowMessages();
/** Advance the active game and draw into the existing display sprite. */
void petFrame(uint32_t now);
/** Save on shutdown or restart, including while the display is off. */
void petSave();
