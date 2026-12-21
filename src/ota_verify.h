#pragma once
#include <ArduinoJson.h>
#include <esp_partition.h>

/** Verify signed release metadata before erasing any flash. */
bool otaAuthorize(JsonVariantConst manifest, uint8_t (&digest)[32]);
/** Compare the inactive slot with the signed digest, using the existing transfer buffer. */
bool otaCheckImage(const esp_partition_t* slot, size_t size, const uint8_t* digest, uint8_t* buffer);
