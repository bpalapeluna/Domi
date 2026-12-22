const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

function library() {
  const D={};
  for (const name of ['gif','animation'])
    vm.runInNewContext(fs.readFileSync('web/'+name+'.js','utf8'),{D, Uint8Array,DataView,ArrayBuffer});
  return D;
}

test('GIF parsing keeps frame rectangles, timing, disposal and transparency',()=>{
  const {gif}=library();
  const bytes=fs.readFileSync('assets/rocco/gif/idle.gif');
  const info=gif.parse(bytes);
  assert.ok(info.frames.length>=2);
  assert.ok(info.frames.every(f=>f.delay>0));
  assert.ok(info.frames.every(f=>f.x+f.w<=info.width && f.y+f.h<=info.height));
  const sample=Buffer.from(bytes);
  const start=sample.indexOf(Buffer.from([33,249,4]));
  assert.ok(start>=0);
  sample[start+3]=13;
  sample.writeUInt16LE(37,start+4);
  const first=gif.parse(sample).frames[0];
  assert.equal(first.delay,370);
  assert.equal(first.disposal,3);
  assert.ok(first.transparent);
  assert.throws(()=>gif.parse(bytes.subarray(0,bytes.length/2)));
  sample.writeUInt16LE(65535,6);
  assert.throws(()=>gif.parse(sample));
});

test('sampling fits one flash slot and keeps the total duration of a loop',()=>{
  const {animation}=library();
  const frames=Array.from({length:100},(_,i)=>({delay:i*10+50,bytes:new Uint8Array(2048).fill(i)}));
  const selected=animation.sample(frames,25);
  assert.equal(selected.length,25);
  assert.equal(selected[0].bytes[0],0);
  assert.equal(selected.reduce((s,f)=>s+f.delay,0),frames.reduce((s,f)=>s+f.delay,0));
  assert.equal(frames[0].delay,50);
  assert.ok(animation.pack(selected,160,90).byteLength<=65504);
  assert.throws(()=>animation.pack(frames,160,90));
  assert.throws(()=>animation.pack([frames[0]],160,90));
});

test('the device reads the browser sequence, loops on time and rejects damaged or partial data',t=>{
  const {animation}=library();
  const path=fs.mkdtempSync(join(tmpdir(),'domi-gif-'));
  t.after(()=>fs.rmSync(path,{recursive:true,force:true}));
  const exe=join(path,'animation');
  for(const file of ['Arduino.h','LovyanGFX.hpp','esp_partition.h']) fs.writeFileSync(join(path,file),'');
  execFileSync(process.env.CXX||'c++',['-std=c++17','-Isrc','-Wall','-Wextra','-Werror',
    '-I'+path,'-include','test/animation_device.h','src/images.cpp','test/animation.cpp','-o',exe]);
  // Minimal marker sequences isolate the container checks from the JPEG decoder.
  const frames=[100,250,50].map((delay,i)=>({delay, bytes:Uint8Array.of(
    255,216,255,192,0,17,8,0,90,0,160,3,1,34,0,2,17,1,3,17,1,
    255,218,0,12,3,1,0,2,17,3,17,0,63,0,i,255,217)}));
  const input=Buffer.from(animation.pack(frames,160,90));
  execFileSync(exe,[],{input});
});

test('the editor tour calls out animated GIFs and the gallery workflow',()=>{
  const tour=fs.readFileSync('web/tour.js','utf8');
  assert.match(tour,/GIFs? animados?/i);
  assert.match(tour,/Añadir a la galería.*Usar como fondo/);
});

test('only capable firmware receives GIFs, and the wire keeps all DGA1 bytes',async()=>{
  const {animation}=library();
  const buffer=animation.pack([1,2,3].map(i=>({bytes:Uint8Array.of(i),delay:150})),160,90);
  const messages=[];
  let packets=[],reply=Uint8Array.of(180),binary=false;
  const rx={async writeValueWithResponse(data){
    if(data[0]===1 || data[0]===4) { packets=[];binary=data[0]===4; }
    if(data[0]===2) packets.push(data.subarray(1));
    if(data[0]!==3) return;
    const body=Buffer.concat(packets);
    messages.push(binary?body:JSON.parse(body.toString()));
    reply=Uint8Array.of(0,...Buffer.from('{"ok":true}'));
  }};
  const service={getCharacteristic:id=>id.startsWith('fc6d0002')?rx:{readValue:()=>new DataView(reply.buffer)}};
  const device={addEventListener(){},gatt:{connect:()=>({getPrimaryService:()=>service})}};
  const ble=vm.runInNewContext(fs.readFileSync('web/ble.js','utf8')+'\nClipBLE',{
    navigator:{bluetooth:{requestDevice:()=>device}}, TextEncoder,TextDecoder,Uint8Array,DataView
  });
  const session=await ble.connect(()=>{});
  await session.upload('luna',buffer,()=>{});
  assert.deepEqual(messages,[{op:'animation',body:{name:'luna',bytes:buffer.byteLength}},Buffer.from(buffer)]);
  const events=[];
  const config={messages:[{bg:'image',image:'luna'}]};
  const node={classList:{add(){},remove(){}}};
  const ClipBLE={...ble,connect:async()=>({
    command:async op=>{events.push(op);return {config,fonts:[{}],status:{images:[]},images:['luna']};},
    upload:async()=>events.push('upload')
  })};
  const D=vm.runInNewContext(fs.readFileSync('web/api.js','utf8')+'\nD',{ClipBLE,DOMException,document:{body:node,querySelector:()=>node}});
  D.workspace=D.toast=()=>{};
  await D.connect({closest:()=>({id:'guide'})},{});
  D.photos.set('luna',{buffer,frames:[{},{}]});
  assert.equal(await D.saveConfig(config),false);
  assert.match(D.lastError,/actualiza/i);
  assert.deepEqual(events,['state','time']);
  D.state.status.gif=1;
  assert.ok(await D.saveConfig(config));
  assert.ok(await D.saveConfig(config));
  assert.deepEqual(events,['state','time','upload','config','config']);
});
