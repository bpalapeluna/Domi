const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { sendFirmware } = require('../web/ble.js');
const { validate, verifyImage, newer, TARGET, MAX_SIZE, signedText } = require('../web/firmware.js');
const { nextVersion } = require('../tools/release.cjs');

const read = name => fs.readFileSync('web/firmware/' + name);
const manifest = () => JSON.parse(read('latest.json'));

test('two slots fit both directions and preserve all storage offsets', () => {
  const rows = fs.readFileSync('partitions.csv', 'utf8').trim().split('\n').slice(1)
    .map(line => line.split(',').map(field => field.trim()));
  const regions = rows.map(([name, ,kind, base, length]) => [name,kind,Number(base),Number(length)]);
  assert.deepEqual(regions.filter(r=>r[1].startsWith('ota_')), [
    ['app0','ota_0',0x10000,0x150000], ['app1','ota_1',0x160000,0x160000]
  ]);
  assert.equal(MAX_SIZE, 0x150000);
  assert.deepEqual(regions.filter(r=>r[0]!=='app0' && r[0]!=='app1').map(r=>r.slice(2)), [
    [0x9000,0x5000],[0xe000,0x2000],[0x2c0000,0xf0000],[0x3b0000,0x40000],[0x3f0000,0x10000]
  ]);
});

test('numeric release ordering rejects malformed tags, duplicates and downgrades', () => {
  assert.ok(newer('2.10.0','2.9.99'));
  assert.ok(!newer('2.1.0','2.1.0'));
  assert.ok(!newer('1.10.0','2.1.0'));
  for(const version of ['3','3.4','3.04.1','2.2.2-beta','1000.0.0',null]) {
    assert.ok(!newer(version,'1.0.0'));
  }
  assert.equal(nextVersion('2.2.1'),'2.2.2');
  assert.throws(()=>nextVersion('2.2.1','2.2.0'));
});

test('committed release matches firmware identity and signature, altered bytes fail', async () => {
  const m = validate(manifest());
  const image = read('firmware.bin');
  const header = fs.readFileSync('src/release.h','utf8');
  assert.ok(header.includes('"' + m.version + '"'));
  assert.equal(m.target,TARGET);
  assert.ok(image.includes(Buffer.from(m.version+'\0')));
  const raw = Buffer.from(header.match(/PUBLIC_KEY\[\] = "([0-9a-f]+)"/)[1],'hex');
  assert.ok(image.includes(Buffer.from(raw.toString('hex'))));
  const key = crypto.createPublicKey({format:'jwk', key:{
    kty:'EC', crv:'P-256', x:raw.subarray(1,33).toString('base64url'), y:raw.subarray(33).toString('base64url')
  }});
  const verify = meta => crypto.verify('sha256',Buffer.from(signedText(meta)),
    {key,dsaEncoding:'ieee-p1363'},Buffer.from(meta.signature,'hex'));
  assert.ok(verify(m));
  assert.ok(!verify({...m,version:'99.1.2'}));
  await verifyImage(m,image);
  image[512] ^= 1;
  await assert.rejects(verifyImage(m,image));
  await assert.rejects(verifyImage(m,image.subarray(1)));
  for(const patch of [{target:'other'},{version:'a'},{size:MAX_SIZE+1},{size:-1},{sha256:'0'}, {signature:'bad'}])
    assert.throws(()=>validate({...m,...patch}));
});

function channel(size, failure) {
  const ops=[], parts=[];
  let offset=0, expected=0, ack, page=0;
  const write=async bytes=>{
    assert.ok(bytes.length<=size);
    const b=Buffer.from(bytes);
    if (b[0]===6) {
      assert.equal(b.readUInt32LE(1),offset);
      expected=offset+b.readUInt16LE(5);
      assert.ok(expected-offset<=4096);
    } else if (b[0]===2) {
      if(failure==='disconnect' && offset>4000)throw Error('Desconectado');
      parts.push(b.subarray(1));
      offset+=b.length-1;
    } else if (b[0]===5) {
      page=b.readUInt16LE(1);
      assert.ok(page<ack.length);
    } else {
      assert.equal(b[0],3);
      assert.equal(offset,expected);
      page=0;
      ack=Buffer.from(JSON.stringify({ok:true,received:offset+(failure==='offset'?1:0)}));
    }
  };
  const read=async()=>Uint8Array.of(Number(page+size-1<ack.length),...ack.subarray(page,page+size-1));
  const send=async op=>{
    ops.push(op);
    if(failure==='refused' && op==='otaBegin')return {};
    return {ok:true,reboot:op==='otaEnd'};
  };
  return {run:(m,data,progress)=>sendFirmware(send,write,read,size,m,data,progress),ops,parts};
}

for(const size of [20,180])test('firmware offsets exceed 64 KiB with packet size '+size,async()=>{
  const data=read('firmware.bin');
  const c=channel(size);
  let percent=0;
  await c.run(manifest(),data,n=>{assert.ok(n>=percent && n<=100);percent=n;});
  assert.deepEqual(c.ops,['otaBegin','otaEnd']);
  assert.deepEqual(Buffer.concat(c.parts),data);
  assert.equal(percent,100);
});

for(const failure of ['offset','disconnect','refused'])test('firmware aborts on '+failure,async()=>{
  const c=channel(180,failure);
  await assert.rejects(c.run(manifest(),read('firmware.bin')));
  assert.deepEqual(c.ops,['otaBegin','otaAbort']);
  if(failure==='refused')assert.equal(c.parts.length,0);
});

test('ESP32 receiver keeps the active slot on failed writes, bad images and interrupted transfers', () => {
  const { execFileSync } = require('node:child_process');
  const { join } = require('node:path');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'domi-ota-test-'));
  try {
    for (const name of ['Arduino.h','ArduinoJson.h','esp_partition.h','esp_ota_ops.h','esp_rom_crc.h'])
      fs.writeFileSync(join(dir, name), '// Provided by test/ota_device.cpp\n');
    const binary = join(dir,'test');
    execFileSync(process.env.CXX || 'c++', ['-std=c++17','-Wall','-Wextra','-Werror',
      '-Isrc','-I'+dir,'test/ota_device.cpp','-o',binary]);
    execFileSync(binary);
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('the published firmware includes the font subsets, notices and restoration instructions', () => {
  for (const file of ['domi_fonts.h','COPYRIGHT.txt','IPA_Font_License_Agreement_v1.0.txt','README.md'])
    assert.ok(read('fonts/' + file).length > 100);
});
