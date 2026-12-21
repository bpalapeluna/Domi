#include "ota_verify.h"
#include "ota_policy.h"
#include "release.h"
#include <psa/crypto.h>
#include <cstring>
#include <cstdio>

namespace {
int digit(char ch) {
  if (ch >= '0' && ch <= '9') return ch - '0';
  return ch >= 'a' && ch <= 'f' ? ch - 'a' + 10 : -1;
}

template <size_t N>
bool decode(const char* hex, uint8_t (&out)[N]) {
  if (!hex || strlen(hex) != 2 * N) return false;
  for (size_t i = 0; i < N; ++i) {
    int a = digit(hex[2*i]), b = digit(hex[2*i+1]);
    if (a < 0 || b < 0) return false;
    out[i] = (a << 4) | b;
  }
  return true;
}

/** Import a volatile P-256 verification key. The private key stays on the publisher's Mac. */
bool verify(const char* message, size_t length, const uint8_t (&signature)[64]) {
  uint8_t point[65];
  if (!decode(release::PUBLIC_KEY, point) || psa_crypto_init() != PSA_SUCCESS) return false;
  psa_key_attributes_t attributes = PSA_KEY_ATTRIBUTES_INIT;
  const auto algorithm = PSA_ALG_ECDSA(PSA_ALG_SHA_256);
  psa_set_key_type(&attributes, PSA_KEY_TYPE_ECC_PUBLIC_KEY(PSA_ECC_FAMILY_SECP_R1));
  psa_set_key_bits(&attributes, 256);
  psa_set_key_usage_flags(&attributes, PSA_KEY_USAGE_VERIFY_MESSAGE);
  psa_set_key_algorithm(&attributes, algorithm);
  psa_key_id_t key = 0;
  const auto imported = psa_import_key(&attributes, point, sizeof(point), &key);
  psa_reset_key_attributes(&attributes);
  if (imported != PSA_SUCCESS) return false;
  const auto result = psa_verify_message(key, algorithm, reinterpret_cast<const uint8_t*>(message),
                                         length, signature, sizeof(signature));
  return psa_destroy_key(key) == PSA_SUCCESS && result == PSA_SUCCESS;
}
}  // namespace

bool otaAuthorize(JsonVariantConst m, uint8_t (&digest)[32]) {
  const char* version = m["version"] | "";
  const char* hash = m["sha256"] | "";
  const char* notes = m["notes"].as<const char*>();
  if (strcmp(m["target"] | "", ota::TARGET) || !notes || strlen(notes) > 240) return false;
  if (ota::versionNumber(version) <= ota::versionNumber(release::VERSION)) return false;
  const uint32_t size = m["size"] | 0u;
  if (size < 256 || size > ota::MAX_IMAGE) return false;
  uint8_t signature[64];
  if (!decode(hash, digest) || !decode(m["signature"] | "", signature)) return false;
  char message[384];
  int n = snprintf(message, sizeof(message), "%s\n%s\n%u\n%s\n%s", ota::TARGET, version,
                   unsigned(size), hash, notes);
  return n > 0 && size_t(n) < sizeof(message) && verify(message, n, signature);
}

bool otaCheckImage(const esp_partition_t* slot, size_t size, const uint8_t* digest, uint8_t* buffer) {
  psa_hash_operation_t hash = PSA_HASH_OPERATION_INIT;
  if (psa_hash_setup(&hash, PSA_ALG_SHA_256) != PSA_SUCCESS) return false;
  for (size_t pos = 0; pos < size; pos += ota::BLOCK) {
    size_t n = size - pos < ota::BLOCK ? size - pos : ota::BLOCK;
    if (esp_partition_read(slot, pos, buffer, n) != ESP_OK || psa_hash_update(&hash, buffer, n) != PSA_SUCCESS) {
      psa_hash_abort(&hash);
      return false;
    }
  }
  return psa_hash_verify(&hash, digest, 32) == PSA_SUCCESS;
}
