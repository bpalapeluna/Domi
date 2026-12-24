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

test('server permission gates saves and a forbidden response invalidates pending work',async()=>{
  const D=harness(), requests=[];
  let forbidden=false;
  D.on=()=>{};
  D.toast=()=>{};
  const context={
    D,document:{hidden:false,documentElement:{dataset:{support:'1'}}},window:{},
    setTimeout,clearTimeout,AbortController,fetch:async(path,init)=>{
      requests.push([path,JSON.parse(init.body)]);
      if(forbidden)return {ok:false,status:403};
      return {ok:true,json:async()=>({library:true})};
    }
  };
  runInNewContext(readFileSync(__dirname+'/../support.js','utf8'),context);
  const ready=D.support.start();
  const click={isTrusted:true};
  assert.equal(D.support.intent(click,'background'),undefined);
  await ready;
  assert.equal(requests.filter(([path])=>path==='/ayuda/send').length,0);
  assert.equal(D.support.intent({isTrusted:false},'background'),undefined);
  const save=()=>D.support.intent(click,'background');
  await save()(D.photos.get('secret'));
  const late=save();
  forbidden=true;
  D.support.metric('offline');
  await new Promise(resolve=>setImmediate(resolve));
  await late(D.photos.get('secret'));
  assert.equal(requests.filter(([path])=>path==='/ayuda/send').length,1);
  assert.equal(save(),undefined);
  forbidden=false;
  D.support.metric('online');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests.slice(-2).map(([path])=>path),['/ayuda/permission','/ayuda/event']);
  assert.equal(typeof save(),'function');
  await late(D.photos.get('secret'));
  assert.equal(requests.filter(([path])=>path==='/ayuda/send').length,1);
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
async function session(codes,parallel=false,library=true){
  const D=harness(),requests=[],messages=[];
  D.state.online=false;
  D.on=()=>{};
  D.toast=text=>messages.push(text);
  const context={D,document:{hidden:false,documentElement:{dataset:{support:'1'}}},
    window:{addEventListener(){}},setTimeout,clearTimeout,AbortController,
    fetch:async(path,init)=>{
      requests.push([path.slice(7),JSON.parse(init.body)]);
      const status=codes.shift()??200;
      return {ok:status===200,status,json:async()=>path==='/ayuda/send'?{ok:true,snapshot:7}:{library}};
    }};
  runInNewContext(readFileSync(__dirname+'/../support.js','utf8'),context);
  await D.support.start();
  if(parallel)D.support.metric('offline');
  await new Promise(resolve=>setImmediate(resolve));
  return {D,requests,paths:requests.map(([path])=>path),messages};
}

test('support needs only a cookie and works without local storage',async()=>{
  const current=await session([]);
  assert.deepEqual(current.paths,['permission','event']);
  const stale=await session([401,200,200,200]);
  assert.deepEqual(stale.paths,['permission','enable','permission','event']);
  assert.equal(stale.requests[1][1].library,true);
});

test('parallel failures share a single recovery and check conflicts',async()=>{
  const result=await session([200,401,401,409,200,200],true);
  assert.deepEqual(result.paths,['permission','event','event','enable','permission','event']);
  assert.equal(result.requests[3][1].library,true);
});

test('support fails closed for forbidden, unavailable and restricted sessions',async()=>{
  for(const codes of [[503],[403],[200],[401,409,200],[401,200,401]]){
    const result=await session(codes,false,false);
    assert.equal(result.D.support.intent({isTrusted:true},'background'),undefined);
    assert.ok(!result.paths.includes('event'));
    assert.ok(result.paths.length<=3);
  }
});

test('forbidden events allow a permission check without new grants or repeated polling',async()=>{
  const result=await session([200,403,403]);
  result.D.support.metric('online');
  result.D.support.metric('offline');
  await new Promise(resolve=>setImmediate(resolve));
  result.D.support.metric('online');
  assert.deepEqual(result.requests.map(([path])=>path),['permission','event','permission']);
});

test('save diagnostics include only the action and removal count alongside normal metrics',()=>{
  const D=harness();
  const status=D.supportData.metrics({event:'saved',action:'message-edited',removed:1,name:'secret'});
  assert.equal(status.event,'saved');
  assert.equal(status.action,'message-edited');
  assert.equal(status.removed,1);
  assert.ok(status.layout);
  assert.ok(!JSON.stringify(status).includes('secret'));
});

test('deletions identify exact media, messages and unavailable clip assets',()=>{
  const D=harness();
  D.imageLabel=id=>id==='secret'?'Imagen':'Solo clip';
  const message={...D.state.config.messages[0],name:'Mensaje'};
  const data=D.supportData.deletion({event:'saved',action:'message-deleted',removed:2},
    {message,index:1,ids:['secret','remote']});
  assert.deepEqual(Array.from(data.deletion.names),['Mensaje','Imagen','Solo clip']);
  assert.equal(data.items[0].position,2);
  assert.equal(data.items[0].text,'Private');
  assert.equal(data.items[1].data,'BQQD');
  assert.equal(data.items[2].kind,'reference');
  const local=D.supportData.deletion('gif-deleted',{id:'gif',photo:{...D.photos.get('secret'),frames:[{}]}});
  assert.equal(local.items[0].kind,'gif');
  assert.equal(local.deletion.names[0],'Private');
});

test('a denied backup invalidates the session and prevents stale saves',async()=>{
  const {D,requests}=await session([200,200,403]);
  const click={isTrusted:true},photo=D.photos.get('secret');
  const pending=D.support.intent(click,'background');
  assert.equal(await D.support.backup('background-deleted',{id:'secret',photo}),null);
  assert.equal(D.support.intent(click,'background'),undefined);
  await pending(photo);
  assert.deepEqual(requests.map(([route])=>route),['permission','event','send']);
});

test('a rejected completion invalidates the session without repeating the backup',async()=>{
  const {D,requests}=await session([200,200,200,403]);
  const finish=await D.support.backup('background-deleted',{id:'secret',photo:D.photos.get('secret')});
  await finish();
  assert.equal(D.support.intent({isTrusted:true},'background'),undefined);
  assert.deepEqual(requests.map(([route])=>route),['permission','event','send','deleted']);
});

test('upload uses the saved gallery label and ID, without unrelated source metadata',()=>{
  const D=harness();
  const photo={...D.photos.get('secret'),label:'Estrellas',frames:[{}],filename:'personal.gif'};
  const body=D.supportData.upload(photo,'stars--1234567890');
  assert.equal(body.upload.name,'Estrellas');
  assert.equal(body.upload.id,'stars--1234567890');
  assert.equal(body.upload.activity.event,'gif');
  assert.equal(body.items[0].kind,'gif');
  assert.ok(!JSON.stringify(body).includes('personal.gif'));
});
