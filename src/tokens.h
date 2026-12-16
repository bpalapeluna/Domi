#pragma once
// Wall-clock handling and {hora}/{fecha}/{bat}/{dia} token expansion.
#include <Arduino.h>

/** Sets system time from the phone (epoch seconds) and stores tz minutes. Returns false on bad epoch. */
bool clockSet(uint32_t epoch);
/** Replaces tokens in text. */
String expandTokens(const String& text);
