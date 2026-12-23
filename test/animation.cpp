#include "animation.h"
#include "images.h"
#include <cassert>
#include <iostream>
#include <iterator>
#include <vector>

int main() {
  std::vector<uint8_t> bytes(std::istreambuf_iterator<char>(std::cin), {});
  animation::Movie movie;
  const auto valid = [&] { return animation::open(bytes.data(), bytes.size(), movie); };
  assert(valid());
  assert(movie.width == 160 && movie.height == 90 && movie.duration == 400);
  const bool v2 = bytes[3] == '2';
  const auto index = [&](uint32_t t) {
    auto frame = movie.at(t);
    return frame.data[frame.size - 3];
  };
  assert(index(0) == 0 && index(99) == 0 && index(100) == 1);
  assert(index(349) == 1 && index(350) == 2 && index(400) == 0 && index(790) == 2);
  for (size_t i=0; i<bytes.size(); ++i) assert(!animation::open(bytes.data(), i, movie));
  for (size_t i : {0,3,4,6,8,10}) {
    bytes[i] ^= 255;
    assert(!valid());
    bytes[i] ^= 255;
  }
  // First frame: delay and the JPEG's frame header, wherever the format puts them.
  assert(valid());
  auto first = movie.at(0);
  const size_t record = movie.records - bytes.data();
  const size_t jpeg = v2 ? 16 : record + movie.stride;
  for (size_t i : {record+3, jpeg, jpeg+3, jpeg+8}) {
    bytes[i] ^= 255;
    assert(!valid());
    bytes[i] ^= 255;
  }
  if (v2) {
    assert(valid() && movie.fill == 0x1234 && first.maskSize);
    const size_t end = first.mask + first.maskSize - bytes.data() - 1;
    for (int delta : {1,-1}) { // Runs that overshoot or fall short of the canvas.
      bytes[end] += delta;
      assert(!valid());
      bytes[end] -= delta;
    }
    const uint8_t last = bytes[end];
    bytes[end] = 255; // A dangling continuation byte.
    assert(!valid());
    bytes[end] = last;
  }
  assert(valid());
  memset(storage,0xff,sizeof storage);
  assert(imagesInit() && imageSlotFirstFree()==0);
  assert(imageSlotErase(0));
  assert(imageSlotWritePixels(0,0,bytes.data(),bytes.size()-1));
  assert(!imageSlotCommitAnimation(0,"clip",bytes.size()));
  assert(imageList().empty() && !mappings);
  assert(imageSlotWritePixels(0,bytes.size()-1,bytes.data()+bytes.size()-1,1));
  assert(imageSlotCommitAnimation(0,"clip",bytes.size()));
  assert(imageSlotFirstFree()==1 && imageSlotFind("clip")==0);
  assert(imageSlotCommit(1,"photo",240,135));
  LGFX_Sprite screen;
  imageCacheLoad("clip");
  imageDraw(screen,100);
  assert(screen.index==1);
  // The decoder saw prefix + tail, and only dithered black changed where the mask keeps the JPEG.
  const auto drawn = [&](uint32_t t, size_t from, size_t to) {
    imageDraw(screen,t);
    assert(valid());
    const auto frame = movie.at(t);
    std::vector<uint8_t> whole(frame.prefix, frame.prefix+frame.prefixSize);
    whole.insert(whole.end(), frame.data, frame.data+frame.size);
    assert(screen.stream == whole);
    for (size_t i=0; i<animation::CANVAS; ++i) {
      const uint16_t cleaned[] = {0, 0, 0x1234, 0x2100};
      assert(screen.canvas[i] == (i>=from && i<to ? 0x3412 : cleaned[i%4]));
    }
  };
  drawn(0, 10, v2 ? 310 : 10);
  drawn(100, 0, 0);
  drawn(350, 0, v2 ? animation::CANVAS : 0);
  imageCacheInvalidate();
  assert(!mappings && imagesInit());
  imageCacheLoad("photo");
  imageDraw(screen,150);
  assert(screen.index==42);
  imageCacheLoad("clip");
  imageDraw(screen,750);
  assert(screen.index==2 && mappings==1);
  assert(imageSlotErase(0) && !mappings && imageSlotFind("photo")==1);
  bytes.back() = 0;
  assert(!valid());
}
