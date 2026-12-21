const test = require('node:test');
const assert = require('node:assert/strict');
const { exchange, neededImages } = require('../web/ble.js');

test('editor normalizes old rotations and keeps the horizontal flip', () => {
  const source = require('node:fs').readFileSync('web/api.js', 'utf8');
  const normalize = require('node:vm').runInNewContext(source + '\nD.landscapeConfig');
  for (const rotation of [0, 1, 2, 3, 4, -1, null, '3', undefined]) {
    const config = normalize({ rotation, messages: [{text: '¡Hola!'}] });
    assert.equal(config.rotation, rotation === 3 ? 3 : 1);
    assert.equal(config.messages[0].text, '¡Hola!');
  }
});

test('only referenced photos are sent once', () => {
  const photo = { bg: 'image', image: 'rocco' };
  assert.deepEqual(neededImages([photo, photo, {bg:'solid',image:'old'}]), ['rocco']);
});

for (const size of [20, 180]) test('binary transfer and paged UTF-8 at ' + size, async () => {
  const data = Buffer.alloc(64800, 211);
  const reply = Buffer.from(JSON.stringify({text:'ñ🌲'.repeat(260)}));
  const chunks = [];
  let offset = 0;
  const write = async packet => {
    assert.ok(packet.length <= size);
    if (packet[0] === 2) chunks.push(packet.slice(1));
    if (packet[0] === 5) offset = packet[1] + 256 * packet[2];
  };
  const read = async () => Uint8Array.of(offset + size - 1 < reply.length ? 1 : 0,
    ...reply.subarray(offset, offset + size - 1));
  assert.deepEqual(await exchange(write, read, size, data, true), JSON.parse(reply));
  assert.deepEqual(Buffer.concat(chunks), data);
});
test('device errors propagate', async () => {
  const reply = Buffer.from('{"ok":false,"error":"Sin espacio"}');
  await assert.rejects(exchange(async()=>{}, async()=>Uint8Array.of(0,...reply), 180, new Uint8Array()), /Sin espacio/);
});

test('oversized JSON fails before writing to the device', async () => {
  await assert.rejects(exchange(assert.fail, assert.fail, 180, new Uint8Array(20481)), /demasiado grande/);
});

test('malformed response cannot loop through empty pages', async () => {
  await assert.rejects(exchange(async()=>{}, async()=>Uint8Array.of(1), 20, Uint8Array.of(1)), /inválida/);
});

test('the static site and firmware agree on BLE identifiers and assets', () => {
  const fs = require('node:fs');
  const firmware = fs.readFileSync('src/ble.cpp', 'utf8');
  for (let n = 1; n <= 3; n++)
    assert.ok(firmware.includes('fc6d000' + n + '-1480-47bc-a9ad-be69c301bc62'));
  assert.doesNotMatch(fs.readFileSync('platformio.ini', 'utf8'), /embed_txtfiles|web\//);
  for (const [, name] of fs.readFileSync('web/index.html', 'utf8').matchAll(/src="([^"]+)"/g))
    assert.ok(fs.existsSync('web/' + name.split('?')[0]));
});
