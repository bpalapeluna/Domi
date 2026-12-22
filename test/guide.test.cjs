const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync: read} = require('node:fs');
const {runInNewContext} = require('node:vm');

const steps = ['wake', 'care', 'messages', 'velcro', 'charge', 'bluetooth'];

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
  const D = {$, h:(tag,props)=>({...props,setAttribute(k,v){this[k]=v;}}), connect(button,notice){ assert.equal(button,$('#forward')); assert.equal(notice,$('#guide-notice')); $('#guide').close(); $('#desk').open=true; },copyLink(){ $('#link').copied=true; }};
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
    assert.ok(!$('#desk').open);
    if (name==='messages') assert.match($('#instructions').innerHTML,/personalizar.*(aquí|página)/i);
    if (name==='bluetooth') assert.equal($('#guide-title').textContent,'Personaliza tu clip');
    if (name==='velcro') assert.match($('#instructions').innerHTML,/velcro.*180°/is);
    $('#forward').onclick();
  }
  assert.ok($('#desk').open);
  assert.ok(!$('#guide').open);
  assert.ok($('#film').paused);
});

test('an unsupported browser can take the connection step to another device', () => {
  const $ = visit(new Map(),false);
  for (const step of steps) $('#forward').onclick();
  assert.ok($('#link').copied);
  assert.ok($('#guide').open);
  assert.ok(!$('#desk').open);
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
  const model={clip:{position:{},rotation:{}},cable:{position:{}},
    top:{position:{}},bottom:{position:{}}};
  const rig={rotation:{set(){}},position:{set(){}}};
  const camera={updateProjectionMatrix(){}};
  const pose=t=>position(model,rig,camera,'velcro',t);
  const start=pose(0);
  assert.equal(start.profile,1);
  assert.equal(pose(4).rz,180);
  for(let i=1;i<timings.velcro[0]*24;i++) {
    const {turn}=pose(i/24);
    if(turn>0 && turn<180) assert.ok(model.clip.position.z < -25);
  }
  const end=pose(timings.velcro[0]);
  assert.equal(end.profile,-1);
  assert.equal(end.rz,0);
  assert.equal(start.ry,end.ry);
  assert.equal(model.clip.position.z,-12.5);
  assert.equal(model.clip.rotation.z,Math.PI);
});

test('each press makes contact with the correct button and lifts between taps', async () => {
  const {position,timings}=await import('../tools/guide/motion.mjs');
  const model={clip:{position:{},rotation:{}},cable:{position:{}},top:{position:{}},bottom:{position:{}}};
  const rig={rotation:{set(){}},position:{set(){}}};
  for (const name of ['wake','care','messages','charge','bluetooth']) {
    const pose=t=>position(model,rig,{updateProjectionMatrix(){}},name,t);
    for(const {at,key,length} of pose(0).taps) {
      const {finger,hold}=pose(at+length/2);
      assert.equal(finger.key,key);
      assert.equal(finger.lift,0);
      assert.ok(model[key].position.z<1.6);
      if(length>=1) assert.ok(Math.abs(hold-.5)<.01);
      if(name==='messages') assert.match(pose(at+length).cue,key==='top'?/^Arriba/:/^Abajo/);
      const after=pose(at+length+.14).finger;
      assert.ok(!after || after.lift>2);
      assert.equal(model[key].position.z,1.98);
    }
    assert.ok(!pose(timings[name][0]).finger);
  }
});

test('the walkthrough follows live tabs, remembers dismissal and stays out of examples', () => {
  const events={}, nodes={}, storage=new Map();
  const $=s=>nodes[s]??={focus(){},click(){events.tab(s.slice(5));}};
  const D={$,state:{online:true}, on:(event,f)=>events[event]=f};
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  runInNewContext(read('web/tour.js','utf8'),{D,localStorage});
  events.online();
  assert.equal($('#tour').hidden,false);
  assert.match($('#tour-title').textContent,/mensaje/i);
  $('#tour-next').onclick();
  assert.match($('#tour-title').textContent,/foto/i);
  events.tab('ideas');
  assert.match($('#tour-title').textContent,/idea/i);
  $('#tour-next').onclick();
  assert.match($('#tour-title').textContent,/ajustes/i);
  $('#tour-next').onclick();
  assert.ok($('#tour').hidden);
  events.offline();
  events.online();
  assert.ok($('#tour').hidden);
  $('#tour-start').onclick();
  assert.equal($('#tour').hidden,false);
  $('#tour-close').onclick();
  events.offline();
  D.state.online=false;
  D.state.trial=true;
  events.workspace();
  assert.ok($('#tour-start').hidden && $('#tour').hidden);
});

test('cancel and retry share one chooser and open the tour only after state and clock sync', async () => {
  const guide={id:'guide',open:true},notice={},requests=[];
  const button={closest:()=>guide,textContent:'Conectar mi clip'};
  const session={async command(op){
    requests.push(op);
    return {config:{messages:[{}]},status:{images:[]},fonts:[{}]};
  }};
  const ClipBLE={async connect(){
    requests.push('picker');
    if(requests.length===1) throw new DOMException('cancel','NotFoundError');
    return session;
  }};
  const D=runInNewContext(read('web/api.js','utf8')+'\nD',{ClipBLE,DOMException});
  D.workspace=visible=>{assert.ok(visible && D.state.online);guide.open=false;};
  D.on('online',guided=>{assert.ok(guided);requests.push('tour');});
  const first=D.connect(button,notice);
  assert.deepEqual(requests,['picker']);
  await D.connect(button,notice);
  await first;
  assert.ok(guide.open && !button.disabled && !D.state.online);
  assert.match(notice.textContent,/No elegiste/);
  assert.equal(button.textContent,'Conectar mi clip');
  await D.connect(button,notice);
  assert.equal(notice.textContent,'');
  assert.deepEqual(requests,['picker','picker','state','time','tour']);
});

test('when clipboard access is blocked, a readable link returns to pairing', async () => {
  const location={origin:'https://gift.test',pathname:'/'};
  const D=runInNewContext(read('web/api.js','utf8')+'\nD',{navigator:{},location});
  const notice={};
  await D.copyLink(notice);
  assert.ok(notice.textContent.includes('https://gift.test/#conectar'));
});
