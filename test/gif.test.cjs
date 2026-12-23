const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

function library() {
  const D={};
  for (const name of ['gif','mask','animation'])
    vm.runInNewContext(fs.readFileSync('web/'+name+'.js','utf8'),
      {D, Uint8Array,Uint32Array,DataView,ArrayBuffer,btoa,Image:class {decode(){return Promise.resolve();}}});
  return D;
}

/** A minimal 160x90 marker sequence: isolates the container checks from the JPEG decoder. */
const marker=i=>Uint8Array.of(255,216,255,192,0,17,8,0,90,0,160,3,1,34,0,2,17,1,3,17,1,
  255,218,0,12,3,1,0,2,17,3,17,0,63,0,i,255,217);
const clip=()=>[100,250,50].map((delay,i)=>({delay,bytes:marker(i)}));

/** Hand-built payload from before DGA2, still stored on clips and in galleries. */
function dga1(frames) {
  const head=Buffer.alloc(12);
  const records=frames.map(({delay,bytes})=>{
    const record=Buffer.alloc(6);
    record.writeUInt32LE(delay,0);
    record.writeUInt16LE(bytes.length,4);
    return Buffer.concat([record,bytes]);
  });
  const size=12+records.reduce((n,r)=>n+r.length,0);
  head.write('DGA1');
  [size,frames.length,160,90].forEach((v,i)=>head.writeUInt16LE(v,4+2*i));
  return Uint8Array.from(Buffer.concat([head,...records])).buffer;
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
  const {animation,mask}=library();
  const path=fs.mkdtempSync(join(tmpdir(),'domi-gif-'));
  t.after(()=>fs.rmSync(path,{recursive:true,force:true}));
  const exe=join(path,'animation');
  for(const file of ['Arduino.h','LovyanGFX.hpp','esp_partition.h']) fs.writeFileSync(join(path,file),'');
  execFileSync(process.env.CXX||'c++',['-std=c++17','-Isrc','-Wall','-Wextra','-Werror',
    '-I'+path,'-include','test/animation_device.h','src/images.cpp','test/animation.cpp','-o',exe]);
  const {rle}=mask;
  const flags=new Uint8Array(32400);
  flags.fill(1,10,310); // Longer than 255 and crossing the first row.
  const frames=clip();
  frames[0].mask=rle(flags);
  frames[2].mask=rle(new Uint8Array(32400).fill(1));
  execFileSync(exe,[],{input:Buffer.from(animation.pack(frames,160,90,0x1234))});
  execFileSync(exe,[],{input:Buffer.from(dga1(clip()))});
});

test('mask runs round trip and reject totals other than the whole canvas',()=>{
  const {rle,unrle}=library().mask;
  const flags=new Uint8Array(32400);
  flags.fill(1,0,4); flags.fill(1,200,900); flags.fill(1,32000);
  const mask=rle(flags);
  assert.deepEqual(Array.from(mask.slice(0,3)),[0,4,196]);
  assert.deepEqual(unrle(mask),flags);
  assert.equal(rle(new Uint8Array(32400)).length,0);
  assert.ok(unrle(new Uint8Array(0)).every(v=>!v));
  for (const bad of [mask.slice(0,-1),Uint8Array.of(...mask,1),Uint8Array.of(...mask,255),Uint8Array.of(5)])
    assert.equal(unrle(bad),null);
});

test('flat backgrounds are found, near black becomes black and short runs are kept',()=>{
  const {background,flat}=library().mask;
  const px=new Uint8Array(240*135*4).fill(200);
  assert.deepEqual(Array.from(background([px])),[200,200,200]);
  px.fill(5);
  assert.deepEqual(Array.from(background([px])),[0,0,0]);
  px.fill(90,4*3,4*240); // Row 0: three flat pixels, then character.
  px.fill(17,4*240,4*245); // Row 1: within 12 of black is still flat.
  const found=flat(px,[5,5,5]);
  assert.equal(found[0],0);
  assert.equal(found[240],1);
  assert.equal(found.reduce((n,v)=>n+v,0),32400-240);
  const noise=Uint8Array.from({length:240*135*4},(_,i)=>(i*2654435761>>>13)&255);
  assert.equal(background([noise]),null);
});

test('DGA2 shares the JPEG start, keeps the exact size and still unpacks DGA1',async()=>{
  const {animation,mask}=library();
  const buffer=animation.pack(clip(),160,90);
  const view=new DataView(buffer), prefix=view.getUint16(14,true);
  assert.equal(prefix,marker(0).length-3);
  assert.equal(buffer.byteLength,16+prefix+3*(8+3));
  assert.equal(animation.level(buffer),2);
  assert.equal(animation.level(dga1(clip())),1);
  assert.equal(animation.level(new ArrayBuffer(64804)),0);
  for (const payload of [buffer,dga1(clip())]) {
    const frames=await animation.unpack(payload);
    assert.deepEqual(Array.from(frames,f=>f.delay),[100,250,50]);
    assert.equal(frames[1].img.src,'data:image/jpeg;base64,'+Buffer.from(marker(1)).toString('base64'));
    assert.throws(()=>animation.unpack(payload.slice(0,-1)));
  }
  const masked=clip();
  masked[0].mask=mask.rle(new Uint8Array(32400).fill(1));
  const bad=animation.pack(masked,160,90);
  new Uint8Array(bad)[16+prefix+8+3]^=1;
  assert.throws(()=>animation.unpack(bad));
});

test('the editor tour calls out animated GIFs and the gallery workflow',()=>{
  const tour=fs.readFileSync('web/tour.js','utf8');
  assert.match(tour,/GIFs? animados?/i);
  assert.match(tour,/Añadir a la galería.*Usar como fondo/);
});

test('only capable firmware receives GIFs, and the wire keeps all their bytes',async()=>{
  const {animation}=library();
  const payloads={old:dga1(clip()),luna:animation.pack(clip(),160,90)};
  const buffer=payloads.luna;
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
  await session.upload('old',payloads.old,()=>{});
  assert.deepEqual(messages.at(-1),Buffer.from(payloads.old));
  const events=[];
  const node={classList:{add(){},remove(){}}};
  const ClipBLE={...ble,connect:async()=>({
    command:async(op,body)=>{events.push(op);return {config:body||{messages:[{}]},fonts:[{}],status:{images:[]},images:['luna']};},
    upload:async()=>events.push('upload')
  })};
  const source=['api','mask','animation'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n');
  const D=vm.runInNewContext(source+'\nD',{ClipBLE,DOMException,DataView,document:{body:node,querySelector:()=>node}});
  D.workspace=D.toast=()=>{};
  await D.connect({closest:()=>({id:'guide'})},{});
  for (const name of Object.keys(payloads)) D.photos.set(name,{buffer:payloads[name],frames:[{},{}]});
  const save=(gif,name)=>{
    D.state.status={gif,images:[]};
    return D.saveConfig({messages:[{bg:'image',image:name}]});
  };
  for (const [gif,name] of [[undefined,'old'],[1,'luna']]) {
    events.length=0;
    assert.equal(await save(gif,name),false);
    assert.match(D.lastError,/actualiza/i);
    assert.deepEqual(events,[]);
  }
  for (const [gif,name] of [[1,'old'],[2,'old'],[2,'luna']]) {
    events.length=0;
    assert.ok(await save(gif,name));
    assert.deepEqual(events,['upload','config']);
  }
});
