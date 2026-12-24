const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const valid = {bytes: Buffer.from('valid').toString('base64')};

/** Mount the real file input with a canvas spy and the site's restriction on blob: images. */
function editor(createImageBitmap) {
  const drawn = [], errors = [];
  let input, finish, addButton;
  const ctx = {
    fillRect() {}, getImageData() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    drawImage(img) { drawn.push(img); }
  };
  const D = {
    PALETTE: [], state:{}, backgrounds:{render(){}}, on() {}, toast: message => errors.push(message),
    h(tag, attrs, label, button) {
      if (attrs.class === 'add-image') addButton = button;
      if (attrs.type === 'file') input = attrs;
      if (tag === 'button' && String(label).includes('Listo')) finish = attrs.onclick;
      return { replaceChildren() {}, addEventListener() {}, getContext: () => ctx };
    }
  };
  function FileReader() {
    this.readAsDataURL = file => {
      if (file.unreadable) return this.onerror();
      this.result = 'data:image/png;base64,' + file.bytes;
      this.onload();
    };
  }
  function Image() {
    Object.defineProperty(this, 'src', {set: value => {
      if (value !== 'data:image/png;base64,' + valid.bytes) return this.onerror();
      this.width = 16;
      this.height = 9;
      this.onload();
    }});
  }
  const URL = {createObjectURL: () => 'blob:blocked', revokeObjectURL() {}};
  runInNewContext(readFileSync('web/draw.js', 'utf8'), { D, URL, Image, FileReader, createImageBitmap });
  D.draw.mount({append() {}});
  return { drawn, errors, addButton, finish: () => finish(), async select(file) {
    const target = {files: [file], value: 'photo.png'};
    input.onchange({target});
    assert.equal(target.value, '');
    await new Promise(resolve => setImmediate(resolve));
  }};
}

test('photos reach the canvas without a blob URL and release their bitmap after editing', async () => {
  let closed = 0;
  const bitmap = {width: 16, height: 9, close: () => closed++};
  const ui = editor(async () => bitmap);
  await ui.select(valid);
  assert.deepEqual(ui.errors, []);
  assert.deepEqual(ui.drawn, [bitmap]);
  assert.equal(closed, 0);
  ui.finish();
  assert.equal(closed, 1);
});

test('data URL fallback works without a bitmap decoder and preserves the canvas on errors', async () => {
  const ui = editor();
  await ui.select(valid);
  assert.equal(ui.drawn.length, 1);
  assert.deepEqual(ui.errors, []);
  await ui.select({bytes:'broken'});
  await ui.select({unreadable:true});
  assert.equal(ui.errors.length, 2);
  assert.equal(ui.drawn.length, 1);
});

test('a slow decode cannot replace a newer photo that needed the fallback', async () => {
  let resolveFirst, closed = false;
  const first = new Promise(resolve => { resolveFirst = resolve; });
  const ui = editor(file => file === valid ? Promise.reject(Error('Unsupported format')) : first);
  await ui.select({bytes:'slow'});
  await ui.select(valid);
  assert.equal(ui.drawn.length, 1);
  resolveFirst({close() { closed = true; }});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, true);
  assert.equal(ui.drawn.length, 1);
  assert.deepEqual(ui.errors, []);
});

test('gallery button has a label on mount and after successful or failed decoding', async () => {
  const ui = editor();
  const checkButton = () => {
    assert.equal(ui.addButton.textContent, 'Añadir a la galería');
    assert.equal(ui.addButton.disabled, false);
  };
  checkButton();
  await ui.select(valid);
  checkButton();
  await ui.select({unreadable:true});
  checkButton();
});
