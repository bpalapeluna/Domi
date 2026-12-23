#pragma once
// Memory-backed flash and sprite spy for the real slot code.
#include <cassert>
#include <cstring>
#include <string>
#include <cstdint>
#include <vector>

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
namespace lgfx {
struct swap565_t {};
struct DataWrapper {
  virtual ~DataWrapper() = default;
  virtual int read(uint8_t* buf,uint32_t len) = 0;
  virtual void skip(int32_t offset) = 0;
  virtual bool seek(uint32_t offset) = 0;
  virtual void close() = 0;
  virtual int32_t tell() = 0;
};
}
struct LGFX_Sprite {
  int index=-1;
  int width() { return 240; }
  int height() { return 135; }
  void pushImage(int,int,int,int,const lgfx::swap565_t*) { index=42; }
  template<typename... T> void pushImageRotateZoom(T...) { assert(false); }
  std::vector<uint8_t> stream;
  uint16_t canvas[240*135];
  void* getBuffer() { return canvas; }
  /** Read the whole JPEG in odd sizes, then leave a canvas with dithered and ordinary pixels. */
  bool drawJpg(lgfx::DataWrapper* data,int,int,int,int,int,int,float sx,float sy) {
    assert(sx==1.5f && sy==sx);
    stream.clear();
    uint8_t chunk[13];
    for(unsigned n=1;;n=n%13+2) {
      const int got=data->read(chunk,n>13?13:n);
      if(!got) break;
      stream.insert(stream.end(),chunk,chunk+got);
      assert(data->tell()==int(stream.size()));
    }
    assert(data->seek(1) && data->read(chunk,3)==3 && chunk[0]==stream[1]);
    data->skip(2);
    assert(data->read(chunk,1)==1 && chunk[0]==stream[6]);
    assert(data->seek(~0u) && data->tell()==int(stream.size()) && !data->read(chunk,13));
    index=stream[stream.size()-3];
    const uint16_t pattern[]={0x2000,0x4000,0x1234,0x2100};
    for(int i=0;i<240*135;++i) canvas[i]=pattern[i%4];
    return true;
  }
};
