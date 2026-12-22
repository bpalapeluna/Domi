const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync: read} = require('node:fs');
const {runInNewContext} = require('node:vm');

const steps = ['wake', 'care', 'messages', 'velcro', 'wear', 'charge', 'bluetooth'];

/** Use the actual guide with the smallest DOM needed to test its lifecycle. */
function visit(storage = new Map(), compatible = true) {
  const nodes = new Map();
  const $ = name => {
    if (nodes.has(name)) return nodes.get(name);
    const node = {
      showModal(){this.open = true;}, close(){this.open = false; this.onclose?.();},
      focus(){}, play(){this.paused = false; return Promise.resolve();},
      pause(){this.paused = true;}, load(){}, removeAttribute(key){delete this[key];},
      replaceChildren(...children){this.children = children;},
      setAttribute(key,value){this[key] = value;},
    };
    nodes.set(name,node);
    return node;
  };
  const window = {isSecureContext:true};
  const localStorage = {getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v)};
  const navigator = compatible ? {bluetooth:{requestDevice(){assert.fail('unexpected discovery');}}} : {};
  const D = {$, h:(tag,props)=>({...props,setAttribute(k,v){this[k]=v;}}), trial:{enter(){ $('#trial').open=true; }}};
  runInNewContext(read('web/guide.js','utf8'), {D, window, navigator, localStorage, matchMedia:()=>({matches:true})});
  return $;
}

test('first visit, dismissal, replay and a blocked storage provider', () => {
  const storage = new Map();
  const $ = visit(storage);
  assert.ok($('#guide').open);
  assert.ok($('#film').paused);
  $('#guide').close();
  assert.equal(storage.size,1);
  const again = visit(storage);
  assert.ok(!again('#guide').open);
  assert.ok(!again('#film').src);
  again('.help').onclick();
  assert.ok(again('#guide').open);
  assert.match(again('#film').src,/wake/);
  const blocked = visit({get(){throw Error('blocked');},set(){throw Error('blocked');}});
  blocked('#guide').close();
  blocked('.help').onclick();
  assert.ok(blocked('#guide').open);
});

test('all chapters have fast-start video, still and directions without requiring Bluetooth', () => {
  const $ = visit();
  for (const name of steps) {
    const film = $('#film');
    assert.match(film.src,new RegExp('/'+name+'[.]mp4'));
    const bytes = read('web/'+film.src.split('?')[0]);
    assert.ok(bytes.includes('avc1') && bytes.indexOf('moov') < bytes.indexOf('mdat'));
    assert.ok(read('web/'+film.poster.split('?')[0]).length>1000);
    assert.ok($('#guide-title').textContent.length>3);
    assert.ok($('#instructions').innerHTML.length>40);
    if (name==='velcro') assert.match($('#instructions').innerHTML,/velcro.*180°/is);
    $('#forward').onclick();
  }
  assert.ok($('#pairing').open);
  assert.ok(!$('#guide').open);
  assert.ok($('#film').paused);
});

test('an unsupported browser can finish in the trial without device access', () => {
  const $ = visit(new Map(),false);
  for (const step of steps) $('#forward').onclick();
  assert.ok($('#trial').open);
  assert.ok(!$('#pairing').open);
});

test('a failed video keeps the directions, manual navigation and next video usable', () => {
  const $=visit(), film=$('#film'), chapters=$('#chapters');
  chapters.value='3';
  chapters.onchange();
  film.error={code:4};
  film.onerror();
  assert.equal($('#film-error').hidden,false);
  assert.match($('#instructions').innerHTML,/velcro/);
  $('#back').onclick();
  assert.match(film.src,/messages/);
  assert.equal($('#film-error').hidden,true);
  chapters.value='-1';
  chapters.onchange();
  assert.match(film.src,/messages/);
});

test('only the clamp turns, clear of the board, then returns to the fastener', async () => {
  const {position,timings}=await import('../tools/guide/motion.mjs');
  const model={clip:{position:{},rotation:{}},hinge:{rotation:{}},cable:{position:{}},
    hair:{position:{set(){}},scale:{}},top:{position:{}},bottom:{position:{}}};
  const rig={rotation:{set(){}},position:{set(){}}};
  const camera={updateProjectionMatrix(){}};
  const pose=t=>position(model,rig,camera,'velcro',t);
  const start=pose(0);
  for(let i=1;i<timings.velcro[0]*24;i++) {
    const {turn}=pose(i/24);
    if(turn>0 && turn<180) assert.ok(model.clip.position.z < -25);
  }
  const end=pose(timings.velcro[0]);
  assert.equal(start.rx,end.rx);
  assert.equal(start.ry,end.ry);
  assert.equal(model.clip.position.z,-12.5);
  assert.equal(model.clip.rotation.z,Math.PI);
});
