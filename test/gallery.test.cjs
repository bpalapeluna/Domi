const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {webcrypto}=require('node:crypto');
const {neededImages}=require('../web/ble.js');

/** Mimic separate browser loads, transaction completion, failed commits and structured cloning. */
function database() {
  const rows=new Map();
  const storage={rows};
  function transaction() {
    const tx={objectStore:()=>({
      getAll:()=>complete(()=>[...rows.values()].map(v=>structuredClone(v))),
      add:record=>complete(()=>{
        const copy=structuredClone(record);
        if([...rows.values()].some(r=>r.slug===copy.slug)) throw new DOMException('duplicate','ConstraintError');
        rows.set(copy.id,copy);
      }),
      delete:id=>complete(()=>rows.delete(id))
    })};
    function complete(fn) {
      const request={};
      queueMicrotask(()=>{
        try {
          if(storage.fail) throw new DOMException('full','QuotaExceededError');
          request.result=fn();
          tx.oncomplete();
        } catch(error) {
          tx.error=error;
          tx.onabort();
        }
      });
      return request;
    }
    return tx;
  }
  storage.open=()=>{
    const request={result:{transaction,close(){}}};
    queueMicrotask(()=>request.onsuccess());
    return request;
  };
  return storage;
}

async function start(indexedDB) {
  const node={classList:{add(){},remove(){}}};
  const source=['api','mask','animation','gallery'].map(n=>readFileSync('web/'+n+'.js','utf8')).join('\n');
  const commands=[],sent=[];
  const ClipBLE={neededImages,connect:async()=>({
    upload:async(id,buffer)=>sent.push({id,buffer}),
    command:async(op,cfg)=>{
      commands.push(op);
      if(op==='state') return {config:{messages:[{}]},status:{images:[],gif:1},fonts:[{}]};
      if(op==='config') return {config:cfg,images:neededImages(cfg.messages)};
    },
  })};
  const D=runInNewContext(source+'\nD',{indexedDB,ClipBLE,crypto:webcrypto,DOMException,
    ArrayBuffer,DataView,Uint8Array,Uint32Array,setTimeout,clearTimeout,btoa,Image:class {decode(){return Promise.resolve();}},
    document:{body:node,querySelector:()=>node}});
  D.postcards={lookup:()=>null};
  D.toast=D.workspace=()=>{};
  D.ask=async()=>true;
  await D.gallery.ready;
  await D.connect({closest:()=>({id:'pairing'})},{});
  D.support={metric(){},backup:async()=>async()=>{}};
  return {D,commands,sent};
}

function photo(value) {
  const bytes=new Uint8Array(64804);
  bytes.set([240,0,135,0,value]);
  return {buffer:bytes.buffer,thumb:'data:image/png;base64,AAAA'};
}
const cfg=ids=>({messages:ids.map(image=>({bg:'image',image}))});

test('ten local backgrounds survive reload, two go to the clip and swapping keeps all ten',async()=>{
  const store=database();
  const {D,sent}=await start(store);
  const ids=[];
  for(let i=0;i<10;i++) ids.push(await D.gallery.add('Fondo '+i,photo(i)));
  assert.equal(store.rows.size,10);
  assert.deepEqual(sent,[]);
  assert.ok(await D.saveConfig(cfg([ids[2],ids[5],ids[2]])));
  assert.deepEqual(sent.map(x=>x.id),[ids[2],ids[5]]);
  assert.ok(await D.saveConfig(cfg([ids[5],ids[8]])));
  assert.deepEqual(sent.map(x=>x.id),[ids[2],ids[5],ids[8]]);
  assert.equal(D.state.status.images.length,2);
  const next=await start(store);
  assert.equal(next.D.images().length,10);
  assert.ok(await next.D.saveConfig(cfg([ids[2]])));
  assert.deepEqual(next.sent[0].buffer,photo(2).buffer);
  await next.D.gallery.remove(ids[7]);
  const again=await start(store);
  assert.equal(again.D.photos.size,9);
  assert.ok(!again.D.photos.has(ids[7]));
});

test('GIF frame timing and bytes survive a page close without storing DOM objects',async()=>{
  const store=database();
  const {D}=await start(store);
  const frames=[120,260].map(delay=>({delay,img:{decode(){}}}));
  const buffer=D.animation.pack(frames.map(f=>({...f,bytes:Uint8Array.of(255,216,1,255,217)})),160,90);
  const id=await D.gallery.add('Mis estrellas',{buffer,frames});
  const {D:next}=await start(store);
  const restored=next.photos.get(id);
  assert.deepEqual(restored.buffer,buffer);
  assert.deepEqual(Array.from(restored.frames,f=>f.delay),[120,260]);
  assert.equal(next.imageLabel(id),'Mis estrellas');
});

test('storage errors never claim persistence, discard records or prevent local use',async()=>{
  const store=database(), {D}=await start(store);
  const id=await D.gallery.add('Sol',photo(1));
  await assert.rejects(D.gallery.add('Sol',photo(2)),/nombre/);
  store.fail=true;
  await assert.rejects(D.gallery.remove(id),/borrar|eliminar/i);
  assert.ok(D.photos.has(id));
  const tmp=await D.gallery.add('Luna',photo(3));
  assert.ok(D.photos.get(tmp).temporary);
  assert.equal(store.rows.size,1);
  store.fail=false;
  store.rows.set('bad',{id:'bad',slug:'bad',label:'bad',buffer:new ArrayBuffer(4)});
  const next=await start(store);
  assert.equal(next.D.photos.size,1);
  assert.ok(next.D.photos.has(id));
});

test('other phones retain independent galleries and warn before dropping a clip-only image',async()=>{
  const one=await start(database());
  const remote=await one.D.gallery.add('Rocco',photo(1));
  const {D,sent}=await start(database());
  D.state.status.images=[remote];
  const local=await D.gallery.add('Rocco',photo(2));
  assert.match(local,/^[a-z0-9_-]{1,24}$/);
  assert.notEqual(local,remote);
  assert.equal(D.photos.has(remote),false);
  assert.equal(D.images().length,2);
  let warning;
  D.ask=async message=>{warning=message;return false;};
  assert.equal(await D.saveConfig(cfg([local])),false);
  assert.match(warning,/sin copia en este navegador/i);
  assert.deepEqual(sent,[]);
  assert.deepEqual(D.state.status.images,[remote]);
  D.ask=async()=>true;
  assert.ok(await D.saveConfig(cfg([local])));
  assert.deepEqual(sent,[{id:local,buffer:photo(2).buffer}]);
  assert.ok(one.D.photos.has(remote));
});

test('a malformed animation does not block remaining backgrounds or erase their bytes',async()=>{
  const store=database(), {D}=await start(store);
  const gif=D.animation.pack([0,1].map(()=>({delay:100,bytes:Uint8Array.of(255,216,1,255,217)})),160,90);
  const id=await D.gallery.add('Olas',{buffer:gif,frames:[]});
  const next=await D.gallery.add('Flores',photo(2));
  new DataView(store.rows.get(id).buffer).setUint16(16,65535,true);
  const after=await start(store);
  assert.match(after.D.gallery.warning,/leer/);
  assert.deepEqual([...after.D.photos.keys()],[next]);
  assert.equal(store.rows.size,2);
});

test('gallery deletion captures the exact item only after a successful removal',async()=>{
  const store=database(),{D}=await start(store),events=[];
  D.support={backup:async(event,{id,photo})=>async()=>events.push([event,id,photo.label])};
  const image=await D.gallery.add('Private',photo(1));
  const gif=await D.gallery.add('Animated',{...photo(2),frames:[{}]});
  store.fail=true;
  await assert.rejects(D.gallery.remove(image));
  assert.deepEqual(events,[]);
  store.fail=false;
  await D.gallery.remove(image);
  await D.gallery.remove(image);
  await D.gallery.remove(gif);
  assert.deepEqual(events,[['background-deleted',image,'Private'],['gif-deleted',gif,'Animated']]);
});

test('only confirmed clip removals count and cancelled saves stay out of activity',async()=>{
  const {D}=await start(database()),events=[];
  D.support={backup:async(event,{ids})=>async()=>events.push(JSON.parse(JSON.stringify({...event,ids})))};
  const image=await D.gallery.add('Private',photo(1));
  D.state.status.images=[image,'old'];
  D.ask=async()=>false;
  assert.equal(await D.saveConfig(cfg([image]),'message-deleted'),false);
  assert.deepEqual(events,[]);
  D.ask=async()=>true;
  assert.ok(await D.saveConfig(cfg([image]),'message-deleted'));
  assert.deepEqual(events,[{event:'saved',action:'message-deleted',removed:1,ids:['old']}]);
});

test('missing backup receipt blocks gallery deletion and clip mutations',async()=>{
  const store=database(),{D,commands}=await start(store);
  const id=await D.gallery.add('Prueba',photo(1));
  D.state.status.images=[id];
  D.support={backup:async()=>null,metric(){}};
  assert.equal(await D.gallery.remove(id),false);
  assert.ok(D.photos.has(id) && store.rows.has(id));
  assert.equal(await D.saveConfig({messages:[{bg:'solid'}]},'message-edited'),false);
  assert.ok(!commands.includes('config'));
  D.support=undefined;
  assert.equal(await D.gallery.remove(id),false);
  assert.ok(store.rows.has(id));
});
