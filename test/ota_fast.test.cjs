const test = require('node:test');
const assert = require('node:assert/strict');
const { crc32 } = require('node:zlib');
const fs = require('node:fs');
const { sendFirmware, connect } = require('../web/ble.js');
const image = fs.readFileSync('web/firmware/firmware.bin');
const release = JSON.parse(fs.readFileSync('web/firmware/latest.json'));
const { transferEstimate } = require('../web/firmware.js');

test('time remaining uses only confirmed bytes and does not include download time',()=>{
  assert.equal(transferEstimate(0,1000000,0),'Midiendo velocidad…');
  assert.equal(transferEstimate(4096,1000000,600),'Midiendo velocidad…');
  assert.equal(transferEstimate(850000,1000000,1200000),'0,7 kB/s · Faltan aprox. 3 min 32 s');
  assert.equal(transferEstimate(800000,1000000,40000),'20,0 kB/s · Faltan aprox. 10 s');
  assert.equal(transferEstimate(1000000,1000000,41000),'');
});

/** Simulate GATT loss, bandwidth changes, and flash acknowledgments independently of the sender. */
function transport(size, fault = '') {
  let reply, written = 0, received = [], fastPackets = 0, confirmed = 0, retries = 0;
  let consistent = true, burst = 0, maximum = 0, page = 0;
  const operations = [], progress = [];
  const send = async op => {
    operations.push(op);
    if (op === 'otaEnd') assert.equal(written,image.length);
    return {ok:true, fast: fault==='legacy' ? undefined : 1, reboot:op==='otaEnd'};
  };
  function finish(fast, checksum) {
    const bytes=Buffer.concat(received);
    const expected=image.subarray(written,written+4096);
    consistent &&= bytes.equals(expected) && (!fast || crc32(bytes)===checksum);
    if (consistent) {
      written+=bytes.length;
      reply = fast ? {end:written} : {ok:true,received:written};
    } else {
      assert.ok(fast);
      retries++;
      reply = {retry:written};
    }
    received=[]; consistent=true; page=0;
  }
  const packet = async (data,ack) => {
    const b=Buffer.from(data);
    assert.ok(b.length<=size);
    if (ack) { confirmed++; burst=0; }
    else { assert.equal(b[0],7); maximum=Math.max(maximum,++burst); }
    if (b[0]===7) {
      fastPackets++;
      if (!ack && fault==='unsupported') throw Error('Sin soporte');
      if (fault==='drop' && fastPackets===33) return;
      if (fault==='loss' && received.length===0) return;
      const offset=b.readUInt32LE(1);
      consistent &&= offset===written+received.reduce((n,p)=>n+p.length,0);
      if (fault==='corrupt' && fastPackets===27) b[5]^=1;
      received.push(b.subarray(5));
      return;
    }
    if (b[0]===8) {
      assert.equal(b.length,9);
      assert.equal(b.readUInt32LE(1),written);
      finish(true,b.readUInt32LE(5));
      if (fault==='stale') reply={end:written+1};
      return;
    }
    if (b[0]===6) { assert.equal(b.readUInt32LE(1),written); return; }
    if (b[0]===2) { received.push(b.subarray(1)); return; }
    if (b[0]===5) { page=b.readUInt16LE(1); return; }
    assert.equal(b[0],3);
    finish(false);
  };
  const read = async () => {
    confirmed++;
    const data=Buffer.from(JSON.stringify(reply));
    return Uint8Array.of(Number(page+size-1<data.length),...data.subarray(page,page+size-1));
  };
  return {
    run:async () => {
      await sendFirmware(send,b=>packet(b,true),read,size,release,image,
        (percent,detail)=>progress.push({percent,...detail}),b=>packet(b,false));
      return {written,fastPackets,confirmed,retries,maximum,progress};
    }, operations,
  };
}

for (const size of [20,180]) test('fast OTA limits unacknowledged bursts and confirms complete blocks at '+size,async t=>{
  const fast=await transport(size).run();
  const slow=await transport(size,'legacy').run();
  assert.equal(fast.written,image.length);
  assert.equal(slow.fastPackets,0);
  assert.ok(fast.fastPackets>0 && fast.maximum<=24);
  assert.ok(fast.confirmed*8<slow.confirmed);
  assert.equal(fast.progress.at(-1).percent,100);
  assert.equal(fast.progress.at(-1).received,image.length);
  assert.equal(fast.progress.at(-1).size,size);
  t.diagnostic('GATT response operations (legacy, fast): '+slow.confirmed+', '+fast.confirmed);
});

for (const failure of ['drop','corrupt','unsupported','loss']) test('only uncommitted blocks retry on '+failure, async()=>{
  const c=transport(180,failure);
  const result=await c.run();
  assert.ok(result.retries>0 && result.retries<=4);
  assert.equal(result.written,image.length);
  assert.deepEqual(c.operations,['otaBegin','otaEnd']);
  const points=result.progress.map(p=>p.received).filter(Boolean);
  assert.deepEqual(points,Array.from({length:Math.ceil(image.length/4096)},(_,i)=>Math.min((i+1)*4096,image.length)));
});

test('unexpected fast checkpoint aborts before reboot',async()=>{
  const c=transport(180,'stale');
  await assert.rejects(c.run());
  assert.deepEqual(c.operations,['otaBegin','otaAbort']);
});

test('query the packet budget again after the OS negotiates a larger MTU', async t=>{
  let queries=0, max=0, reply;
  const rx={properties:{writeWithoutResponse:false},writeValueWithResponse:async b=>{
    if(b[0]===0) {reply=Uint8Array.of(++queries===1?20:180);return;}
    max=Math.max(max,b.length);
    if(b[0]===3)reply=Uint8Array.of(0,...Buffer.from('{"ok":false,"error":"Stop"}'));
  }};
  const service={getCharacteristic:async id=>id.startsWith('fc6d0002')?rx:{readValue:async()=>new DataView(reply.buffer)}};
  const device={addEventListener(){},gatt:{connect:async()=>({getPrimaryService:async()=>service})}};
  const before=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{value:{bluetooth:{requestDevice:async()=>device}},configurable:true});
  t.after(()=>{if(before)Object.defineProperty(globalThis,'navigator',before);else delete globalThis.navigator;});
  const clip=await connect(()=>{});
  await assert.rejects(clip.install(release,image),/Stop/);
  assert.equal(queries,2);
  assert.equal(max,180);
});
