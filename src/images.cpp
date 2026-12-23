#include "images.h"
#include "animation.h"
#include <esp_partition.h>

constexpr uint32_t IMG_MAGIC = 0x494D4F44;  // 'DOMI' little-endian

struct SlotHeader {
  uint32_t magic;
  uint16_t w, h;
  char name[24];
};
static_assert(sizeof(SlotHeader) == IMG_HEADER_SIZE, "slot header must be 32 bytes");

static_assert(landscape::WIDTH * landscape::HEIGHT == animation::CANVAS);

static const esp_partition_t* g_part = nullptr;
static esp_partition_mmap_handle_t g_map = 0;
static const uint8_t* g_pixels = nullptr;
static CachedImage g_img;
static animation::Movie g_movie;
static String g_name;

bool imageNameValid(const String& n) {
  if (n.length() < 1 || n.length() > 24) return false;
  for (size_t i = 0; i < n.length(); i++) {
    char c = n[i];
    bool ok = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-';
    if (!ok) return false;
  }
  return true;
}

bool imageDimsValid(uint32_t w, uint32_t h) {
  return w > 0 && h > 0 && w <= IMG_MAX_DIM && h <= IMG_MAX_DIM && w * h <= IMG_MAX_PIXELS;
}

bool imagesInit() {
  g_part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, (esp_partition_subtype_t)0x40, "images");
  if (!g_part) Serial.println("[img] images partition not found");
  return g_part != nullptr;
}

/** Reads and validates slot's header. Returns false for free/corrupt slots. */
static bool readHeader(size_t slot, SlotHeader& h) {
  if (!g_part) return false;
  if (esp_partition_read(g_part, slot * IMG_SLOT_SIZE, &h, sizeof h) != ESP_OK) {
    Serial.printf("[img] header read failed slot %u\n", (unsigned)slot);
    return false;
  }
  if (h.magic == animation::MAGIC) return h.w == landscape::WIDTH && h.h == landscape::HEIGHT;
  return h.magic == IMG_MAGIC && imageDimsValid(h.w, h.h);
}

/** Copies the (possibly non-terminated) 24-byte name field into a String. */
static String headerName(const SlotHeader& h) { return String(h.name, (unsigned)strnlen(h.name, sizeof h.name)); }

std::vector<String> imageList() {
  std::vector<String> out;
  SlotHeader h;
  for (size_t i = 0; i < IMG_SLOTS; i++)
    if (readHeader(i, h)) out.push_back(headerName(h));
  return out;
}

int imageSlotFind(const String& name) {
  SlotHeader h;
  for (size_t i = 0; i < IMG_SLOTS; i++)
    if (readHeader(i, h) && headerName(h) == name) return (int)i;
  return -1;
}

int imageSlotFirstFree() {
  if (!g_part) return -1;
  uint32_t magic;
  for (size_t i = 0; i < IMG_SLOTS; i++) {
    if (esp_partition_read(g_part, i * IMG_SLOT_SIZE, &magic, 4) != ESP_OK) continue;
    if (magic == 0xFFFFFFFF) return (int)i;
  }
  return -1;
}

void imageCacheInvalidate() {
  if (g_map) esp_partition_munmap(g_map);
  g_map = 0;
  g_pixels = nullptr;
  g_img = CachedImage();
  g_movie = {};
  g_name = "";
}

const CachedImage* imageCached() { return g_img.w ? &g_img : nullptr; }

void imageCacheLoad(const String& name) {
  if (name == g_name && g_img.w) return;
  imageCacheInvalidate();
  if (!imageNameValid(name)) return;
  int slot = imageSlotFind(name);
  if (slot < 0) { Serial.printf("[img] %s not found\n", name.c_str()); return; }
  SlotHeader h;
  if (!readHeader(slot, h)) return;
  const void* ptr = nullptr;
  esp_err_t e = esp_partition_mmap(g_part, slot * IMG_SLOT_SIZE, IMG_SLOT_SIZE, ESP_PARTITION_MMAP_DATA, &ptr, &g_map);
  if (e != ESP_OK) {
    Serial.printf("[img] mmap %s failed: %d\n", name.c_str(), (int)e);
    g_map = 0;
    return;
  }
  g_pixels = (const uint8_t*)ptr + IMG_HEADER_SIZE;
  if (h.magic == animation::MAGIC && !animation::open(g_pixels, animation::little(g_pixels+4), g_movie)) {
    Serial.println("[img] invalid animation");
    imageCacheInvalidate();
    return;
  }
  g_img.w = h.w; g_img.h = h.h; g_name = name;
  Serial.printf("[img] mapped %s %ux%u slot %d\n", name.c_str(), h.w, h.h, slot);
}

namespace {
/** Streams a frame's shared JPEG prefix and then its own tail, without joining them in RAM. */
struct FrameStream : lgfx::DataWrapper {
  animation::Frame frame;
  uint32_t position = 0;
  explicit FrameStream(const animation::Frame& f) : frame(f) {}
  int read(uint8_t* buf, uint32_t len) override {
    len = std::min<uint32_t>(len, frame.length()-position);
    const uint32_t head = position < frame.prefixSize ? std::min<uint32_t>(len, frame.prefixSize-position) : 0;
    if (head) memcpy(buf, frame.prefix+position, head);
    if (len > head) memcpy(buf+head, frame.data+(position+head-frame.prefixSize), len-head);
    position += len;
    return len;
  }
  bool seek(uint32_t offset) override { position = std::min<uint32_t>(offset, frame.length()); return true; }
  void skip(int32_t offset) override { seek(position+offset); }
  void close() override {}
  int32_t tell() override { return position; }
};
} // namespace

/** Decode the frame due now, then restore its flat background and true black. */
static bool drawFrame(LGFX_Sprite& g, uint32_t elapsed) {
  const auto frame = g_movie.at(elapsed);
  if (!frame.data) return false;
  FrameStream stream(frame);
  const float scale = float(g.width()) / g_movie.width;
  if (!g.drawJpg(&stream, 0, 0, g.width(), g.height(), 0, 0, scale, scale)) return false;
  auto* canvas = static_cast<uint16_t*>(g.getBuffer());
  if (canvas && g.width() == landscape::WIDTH && g.height() == landscape::HEIGHT)
    animation::finish(canvas, g_movie.fill, frame.mask, frame.maskSize);
  return true;
}

void imageDraw(LGFX_Sprite& g, uint32_t elapsed) {
  if (!g_img.w) return;
  if (g_movie.duration) {
    if (!drawFrame(g, elapsed)) {
      Serial.println("[img] animation decode failed");
      imageCacheInvalidate();
    }
    return;
  }
  const auto* pixels = reinterpret_cast<const lgfx::swap565_t*>(g_pixels);
  const int w = g_img.w, h = g_img.h;
  if (h <= g.height()) {
    g.pushImage((g.width()-w)/2, (g.height()-h)/2, w, h, pixels);
    return;
  }
  const float scale = float(g.height()) / h;
  g.pushImageRotateZoom(g.width()/2.f, g.height()/2.f, w/2.f, h/2.f, 0, scale, scale, w, h, pixels);
}

bool imageSlotErase(int slot) {
  if (!g_part || slot < 0 || slot >= (int)IMG_SLOTS) return false;
  imageCacheInvalidate();  // the slot may be mapped; never erase under a live mapping
  esp_err_t e = esp_partition_erase_range(g_part, slot * IMG_SLOT_SIZE, IMG_SLOT_SIZE);
  if (e != ESP_OK) Serial.printf("[img] erase slot %d failed: %d\n", slot, (int)e);
  return e == ESP_OK;
}

bool imageSlotWritePixels(int slot, size_t off, const uint8_t* data, size_t len) {
  if (!g_part || slot < 0 || slot >= (int)IMG_SLOTS) return false;
  if (off > IMG_SLOT_SIZE - IMG_HEADER_SIZE || len > IMG_SLOT_SIZE - IMG_HEADER_SIZE - off) return false;
  esp_err_t e = esp_partition_write(g_part, slot * IMG_SLOT_SIZE + IMG_HEADER_SIZE + off, data, len);
  if (e != ESP_OK) Serial.printf("[img] write slot %d failed: %d\n", slot, (int)e);
  return e == ESP_OK;
}

static bool commit(int slot, const String& name, uint16_t w, uint16_t h, uint32_t magic) {
  if (!g_part || slot < 0 || slot >= (int)IMG_SLOTS || !imageDimsValid(w, h)) return false;
  SlotHeader hd;
  memset(&hd, 0, sizeof hd);
  hd.w = w; hd.h = h;
  strncpy(hd.name, name.c_str(), sizeof hd.name);
  size_t base = slot * IMG_SLOT_SIZE;
  // Everything after the magic first, magic last: a partial commit leaves the slot "free".
  esp_err_t e = esp_partition_write(g_part, base + 4, (const uint8_t*)&hd + 4, sizeof hd - 4);
  if (e == ESP_OK) {
    hd.magic = magic;
    e = esp_partition_write(g_part, base, &hd, 4);
  }
  if (e != ESP_OK) Serial.printf("[img] commit slot %d failed: %d\n", slot, (int)e);
  return e == ESP_OK;
}

bool imageSlotCommit(int slot, const String& name, uint16_t w, uint16_t h) {
  return commit(slot, name, w, h, IMG_MAGIC);
}

bool imageSlotCommitAnimation(int slot, const String& name, size_t bytes) {
  static_assert(animation::MAX_BYTES == IMG_SLOT_SIZE - IMG_HEADER_SIZE);
  if (!g_part || slot < 0 || slot >= (int)IMG_SLOTS || !imageNameValid(name)) return false;
  const void* ptr = nullptr;
  esp_partition_mmap_handle_t handle;
  if (esp_partition_mmap(g_part, slot * IMG_SLOT_SIZE, IMG_SLOT_SIZE, ESP_PARTITION_MMAP_DATA, &ptr, &handle) != ESP_OK)
    return false;
  animation::Movie movie;
  const bool valid = animation::open(static_cast<const uint8_t*>(ptr) + IMG_HEADER_SIZE, bytes, movie);
  esp_partition_munmap(handle);
  return valid && commit(slot, name, landscape::WIDTH, landscape::HEIGHT, animation::MAGIC);
}
