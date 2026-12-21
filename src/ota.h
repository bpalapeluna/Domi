#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/** Main loop only. Return JSON replies on the existing GATT channel. */
bool otaActive();
String otaBegin(JsonVariantConst manifest);
bool otaOpenBlock(size_t offset, size_t length);
bool otaAppend(const uint8_t* data, size_t length);
String otaCommitBlock();
bool otaFinish();
void otaCancel();
/** A trial boot must not format or replace the previous installation's settings. */
bool otaPendingBoot();
/** Accept the first boot only after storage and display initialization. */
void otaCheckBoot(bool healthy);
