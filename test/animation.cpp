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
  const auto index = [&](uint32_t t) {
    auto frame = movie.at(t);
    return frame.data[frame.size - 3];
  };
  assert(index(0) == 0 && index(99) == 0 && index(100) == 1);
  assert(index(349) == 1 && index(350) == 2 && index(400) == 0 && index(790) == 2);
  for (size_t i=0; i<bytes.size(); ++i) assert(!animation::open(bytes.data(), i, movie));
  for (size_t i : {0,4,6,8,10,15,17,18,26}) {
    bytes[i] ^= 255;
    assert(!valid());
    bytes[i] ^= 255;
  }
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
