const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');

function harness(enabled=true){
  const D={state:{online:true,trial:false,status:{version:'2.3.1',batPct:61,images:['secret']},
    config:{messages:[{text:'Private',bg:'image',image:'secret',duration:15,anim:'none'}]}},
    photos:new Map([['secret',{buffer:Uint8Array.of(5,4,3).buffer,label:'Private'}]]),
    postcards:{lookup:()=>null}};
  const context={D,document:{documentElement:{dataset:enabled?{support:'1'}:{}}},btoa};
  runInNewContext(readFileSync(__dirname+'/../support-data.js','utf8'),context);
  return D;
}

test('standalone static deployment has no support component',()=>{
  const D=harness(false);
  assert.equal(D.supportData,undefined);
  assert.ok(!readFileSync(__dirname+'/../index.html','utf8').includes('data-support="1"'));
});

test('connection metrics contain no device text, image IDs, drafts, or file contents',()=>{
  const D=harness();
  const data=D.supportData.metrics('online');
  assert.deepEqual(JSON.parse(JSON.stringify(data)),{event:'online',battery:61,firmware:'2.3.1',
    images:1,screens:1,layout:[{bg:'image',duration:15,anim:'none'}]});
  D.state.trial=true;
  assert.deepEqual(Object.keys(D.supportData.metrics('draw')),['event']);
});

test('a shared screen includes its prepared pixels, without browser metadata or unrelated images',()=>{
  const D=harness();
  const selected=D.supportData.screen(D.state.config.messages[0],0);
  assert.equal(selected.text,'Private');
  assert.equal(selected.position,1);
  assert.equal(selected.art.data,'BQQD');
  assert.ok(!JSON.stringify(selected).includes('secret'));
  D.photos.clear();
  const missing=D.supportData.screen(D.state.config.messages[0],0);
  assert.ok(!missing.art && !missing.card);
  D.state.online=false;
  assert.throws(()=>D.supportData.screen(D.state.config.messages[0],0));
});

test('only operational settings are shared with connection and save snapshots',()=>{
  const D=harness();
  Object.assign(D.state.status,{usb:true,fsFree:65536,fsTotal:131072,uptime:123});
  Object.assign(D.state.config,{sleepMin:5,rotation:3,cycle:true,order:'random',tz:42});
  const result=D.supportData.metrics('online');
  assert.deepEqual(JSON.parse(JSON.stringify(result.device)),{
    usb:true,freeKiB:64,sleepMin:5,rotation:3,cycle:true,order:'random'
  });
  assert.equal(D.supportData.metrics('draw').device,undefined);
});

test('a single gallery choice enables labeled saves only and a storage change invalidates pending work',async()=>{
  const D=harness(), requests=[],listeners={};
  let stored,actions;
  D.on=()=>{};
  D.toast=()=>{};
  D.supportConsent={mount(api){actions=api;},display(){}};
  const context={
    D,document:{hidden:false},window:{addEventListener(key,fn){listeners[key]=fn;}},
    localStorage:{getItem:()=>stored,setItem:(_,value)=>{stored=value;}},
    setTimeout,clearTimeout,AbortController,fetch:async(path,init)=>{
      requests.push([path,JSON.parse(init.body)]);
      return {ok:true,json:async()=>({library:true})};
    }
  };
  runInNewContext(readFileSync(__dirname+'/../support.js','utf8'),context);
  D.support.start(()=>{});
  D.support.metric('visit');
  assert.deepEqual(requests,[]);
  const click={isTrusted:true};
  assert.equal(D.support.intent(click,'background'),undefined);
  await actions.enable(true);
  assert.equal(stored,'library');
  assert.equal(requests.filter(([path])=>path==='/ayuda/send').length,0);
  assert.equal(D.support.intent({isTrusted:false},'background'),undefined);
  const save=()=>D.support.intent(click,'background');
  await save()(D.photos.get('secret'));
  const late=save();
  stored='off';
  listeners.storage({key:'domi.support.v1'});
  await late(D.photos.get('secret'));
  assert.equal(requests.filter(([path])=>path==='/ayuda/send').length,1);
  assert.equal(save(),undefined);
});

test('the web directory is a standalone deployment with its own runtime and dependencies',()=>{
  const {join}=require('node:path');
  const root=join(__dirname,'..');
  const read=filename=>readFileSync(join(root,filename),'utf8');
  const pkg=JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies.postgres);
  assert.ok(read('pnpm-lock.yaml').includes('postgres@'+pkg.dependencies.postgres));
  assert.match(pkg.scripts.start,/server\/server\.cjs/);
  assert.match(read('Dockerfile'),/EXPOSE 8080/);
  assert.match(read('soporte.html'),/panel\.js/);
  assert.match(read('.env.example'),/^DATABASE_URL=$/m);
  assert.match(read('.dockerignore'),/^\*\*$/m);
});

/** Simulate expired cookies, parallel requests and a second tab renewing first. */
async function session(saved,codes,parallel=false){
  const D=harness(),requests=[],messages=[];
  D.state.online=false;
  D.on=()=>{};
  D.toast=text=>messages.push(text);
  const context={D,document:{hidden:false,documentElement:{dataset:{support:'1'}}},
    window:{addEventListener(){}},setTimeout,clearTimeout,AbortController,
    localStorage:{getItem:()=>saved,setItem:(_,value)=>{saved=value;}},
    fetch:async(path,init)=>{
      requests.push([path.slice(7),JSON.parse(init.body)]);
      const status=codes.shift()??200;
      return {ok:status===200,status,json:async()=>({library:!saved.endsWith('tech')})};
    }};
  for(const file of ['support-consent','support'])
    runInNewContext(readFileSync(__dirname+'/../'+file+'.js','utf8'),context);
  D.support.start(()=>{});
  if(parallel)D.support.metric('offline');
  await new Promise(resolve=>setImmediate(resolve));
  return {D,requests,paths:requests.map(([path])=>path),messages,saved};
}

test('stale grant renews once and verifies scope before retrying the visit',async()=>{
  const result=await session('library',[401,200,200,200]);
  assert.deepEqual(result.paths,['event','enable','permission','event']);
  assert.equal(result.requests.at(-1)[1].event,'visit');
  assert.equal(result.D.support.library(),true);
  assert.deepEqual(result.messages,[]);
});

test('parallel failures share recovery and a conflicting registration requires verification',async()=>{
  const result=await session('tech',[401,401,409,200,200],true);
  assert.deepEqual(result.paths,['event','event','enable','permission','event']);
  assert.equal(result.requests[2][1].library,false);
  assert.equal(result.saved,'tech');
});

test('expired preferences recover, disabled and forbidden sessions stay inactive',async()=>{
  assert.deepEqual((await session('expired-tech',[])).paths,['enable','permission','event']);
  assert.deepEqual((await session('off',[])).paths,[]);
  assert.deepEqual((await session('library',[403])).paths,['event']);
  assert.deepEqual((await session('library',[401,200,200,401])).paths,['event','enable','permission','event']);
  assert.deepEqual((await session('library',[401,200,401])).paths,['event','enable','permission']);
});
