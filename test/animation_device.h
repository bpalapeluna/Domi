#pragma once
// Memory-backed flash and sprite spy for the real slot code.
#include <cassert>
#include <cstring>
#include <string>
#include <cstdint>

using String = std::string;
using esp_err_t = int;
using esp_partition_t = int;
using esp_partition_mmap_handle_t = unsigned;
using esp_partition_subtype_t = int;
constexpr int ESP_OK=0, ESP_PARTITION_TYPE_DATA=1, ESP_PARTITION_MMAP_DATA=2;
inline uint8_t storage[15*65536];
inline int partition;
inline unsigned mappings;
inline struct Console { void println(const char*){} void printf(const char*,...){} } Serial;
inline int* esp_partition_find_first(int,int,const char*) { return &partition; }
inline int esp_partition_read(const int*,size_t start,void* data,size_t size) {
  assert(start+size <= sizeof storage);
  memcpy(data,storage+start,size);
  return 0;
}
inline int esp_partition_write(const int*,size_t start,const void* data,size_t size) {
  assert(start+size <= sizeof storage);
  memcpy(storage+start,data,size);
  return 0;
}
inline int esp_partition_erase_range(const int*,size_t start,size_t size) {
  assert(!mappings && start+size <= sizeof storage);
  memset(storage+start,0xff,size);
  return 0;
}
inline int esp_partition_mmap(const int*,size_t start,size_t size,int,const void** out,unsigned* handle) {
  assert(start+size <= sizeof storage);
  *out=storage+start;
  *handle=++mappings;
  return 0;
}
inline void esp_partition_munmap(unsigned handle) { assert(handle && mappings); --mappings; }
namespace lgfx { struct swap565_t {}; }
struct LGFX_Sprite {
  int index=-1;
  int width() { return 240; }
  int height() { return 135; }
  void pushImage(int,int,int,int,const lgfx::swap565_t*) { index=42; }
  template<typename... T> void pushImageRotateZoom(T...) { assert(false); }
  bool drawJpg(const uint8_t* data,unsigned size,int,int,int,int,int,int,float sx,float sy) {
    assert(sx==1.5f && sy==sx);
    index=data[size-3];
    return true;
  }
};
