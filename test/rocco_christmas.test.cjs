const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const fs = require('node:fs');

const read = name => fs.readFileSync(name,'utf8');
const sprites = 'src/variants/christmas/sprites.h';

test('Christmas preserves all original Rocco files byte for byte', () => {
  const files = [...fs.readdirSync('assets/rocco',{recursive:true})
    .filter(n=>/\.(gif|html|png)$/.test(n)).map(n=>'assets/rocco/'+n),
    'src/pet.cpp','src/pet.h','src/pet_model.cpp','src/pet_model.h','src/pet_render.cpp','src/rocco_sprites.h',
    'tools/pixelart/rocco_art.py','tools/pixelart/rocco_sprites.py','web/rocco.png'];
  const hash = createHash('sha256');
  for (const file of files.sort()) {
    if (!fs.statSync(file).isFile()) continue;
    const digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    hash.update(digest+'  '+file+'\n');
  }
  assert.equal(hash.digest('hex'),'96fb789d95d8cfea5fe4e6907c0086a51c72d62200d65cb5274c04b25b4c3c32');
});

test('all Christmas tiles match their editable pixels and fit in the sprite bank', () => {
  execFileSync('python3',['-B','tools/pixelart/rocco_christmas.py','--check']);
});

function frames(file, pattern) {
  return Array.from(read(file).matchAll(pattern), match =>
    Buffer.from(match[1].match(/0x[0-9a-f]+/ig).map(Number)));
}

test('the Christmas OTA includes only the selected edition', t => {
  if (!read('platformio.ini').includes('+<variants/christmas/>')) return t.skip('Different edition selected');
  const original = frames('src/rocco_sprites.h', /ROCCO_[A-Z]+_\d+\[512\] PROGMEM = \{([^}]+)\}/g);
  const winter = frames(sprites, /TILE_\d+\[\] = \{([^}]+)\}/g);
  const image = fs.readFileSync('web/firmware/firmware.bin');
  assert.equal(original.length,26);
  assert.equal(winter.length,29); // 26 classic poses, two new jump poses and the snowman.
  for (const tile of original) assert.ok(!image.includes(tile),'Original Rocco tile in the Christmas image');
  for (const tile of winter) assert.ok(image.includes(tile),'Christmas tile missing from OTA');
});

test('snowball play uses the original reaction time and keeps the panel and controls identical', () => {
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(),'rocco-christmas-'));
  try {
    const cxx = process.env.CXX || 'c++';
    const flags = ['-std=c++17','-Wall','-Wextra','-Werror','-Isrc','-I'+dir,'-Itest'];
    fs.writeFileSync(join(dir,'LovyanGFX.hpp'),'#include "rocco_canvas.h"\n');
    fs.writeFileSync(join(dir,'domi_fonts.h'),'#include "rocco_canvas.h"\n');
    const original = join(dir,'base.o');
    execFileSync(cxx,[...flags,'-Ddraw=originalDraw','-c','src/pet_render.cpp','-o',original]);
    const binary = join(dir,'check');
    execFileSync(cxx,[...flags,'test/rocco_christmas.cpp','src/variants/christmas/render.cpp',
      'src/pet_model.cpp',original,'-o',binary]);
    execFileSync(binary);
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
