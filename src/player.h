#pragma once
// Which message is shown: playlist cycling, manual navigation, 60 s preview override.
#include "config.h"

void playerInit();
/** Advances the playlist / ends the preview when due. */
void playerUpdate(uint32_t now);
const Message& playerMessage();
/** Increments whenever the visible message (or its resources) changes. */
uint32_t playerGeneration();
/** Milliseconds since the visible message started. */
uint32_t playerElapsed(uint32_t now);
void playerNext();
void playerPrev();
/** Shows message i and cancels any preview. */
void playerGoto(int i);
/** Show m for 60 s without saving. */
void playerPreview(const Message& m);
/** Call after the live config changed (clamps index, restarts the current message). */
void playerConfigChanged();
