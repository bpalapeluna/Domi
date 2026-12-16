#pragma once
#include <Arduino.h>

/** Handle one complete JSON request or a streamed RGB565 upload. */
String runCommand(String& json);
void appendPixels(const uint8_t* bytes, size_t count);
String finishImage();
void cancelUpload();
void checkPowerAction();
