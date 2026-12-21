const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const header = readFileSync(resolve(root, 'src/rocco_sprites.h'), 'utf8');
const frames = { idle: 4, happy: 4, eat: 4, sleep: 4, sad: 2, sick: 2, walk: 4, hungry: 2 };

/** Read a generated initializer without needing an ESP32 toolchain. */
function values(name) {
  const match = header.match(new RegExp('ROCCO_' + name + '\\[\\d+\\][^=]*= \\{([^}]+)\\}'));
  assert.ok(match, name);
  return match[1].match(/0x[0-9A-F]+/g).map(Number);
}

test('Rocco has a standalone transparent 32x32 portrait and eight animation strips', () => {
  for (const [file, width, height] of [['rocco', 32, 32], ['rocco_sheet', 128, 256]]) {
    const png = readFileSync(resolve(root, 'assets/rocco', file + '.png'));
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    assert.equal(png[25], 6); // RGBA
  }
});

test('Rocco frames fit the display and each state has distinct poses', () => {
  assert.equal(new Set(values('PALETTE')).size, 16);
  for (const [state, count] of Object.entries(frames)) {
    const poses = new Set();
    for (let i = 0; i < count; i++) {
      const name = state.toUpperCase() + '_' + i;
      const bytes = values(name);
      assert.equal(bytes.length, 512, name);
      assert.ok(bytes.some(Boolean), name);
      poses.add(bytes.join(','));
    }
    assert.equal(poses.size, count, state);
  }
});

test('the standalone preview embeds the current sprite sheet', () => {
  const folder = resolve(root, 'assets/rocco');
  const html = readFileSync(resolve(folder, 'preview.html'), 'utf8');
  const png = readFileSync(resolve(folder, 'rocco_sheet.png'));
  assert.ok(html.includes('data:image/png;base64,' + png.toString('base64')));
});
