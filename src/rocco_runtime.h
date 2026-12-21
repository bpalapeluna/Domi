#pragma once
#include <stdint.h>

/** Advance quiet time without drawing over the playlist. */
void roccoBackground(uint32_t now);
/** Commit progress and retain a timestamp before deep sleep. Safe before petInit(). */
void roccoPrepareSleep();
