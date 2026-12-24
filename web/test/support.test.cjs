const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {available,cluster}=require('./support-db.cjs');
const enabled=available();
let db,serial=0;
before(async()=>{if(enabled)db=await cluster();});
after(()=>db?.close());
const databaseTest=(name,fn)=>test(name,{skip:enabled?false:'Requires Docker with postgres:18.4-alpine3.24. Use pnpm test:postgres.'},fn);
const {createService}=require('../server/server.cjs');

const password=randomBytes(32).toString('hex');
const origin='https://example.test';
const choice={version:1,diagnostics:true,library:true};
const visit={event:'visit'};
const shot={items:[{kind:'screen',position:2,text:'¡Feliz Navidad!',bg:'solid',duration:8}]};

async function setup(t) {
  let now=Date.now();
  const databaseUrl=db.create('suite'+(++serial));
  const server=await createService({origin,password,databaseUrl,now:()=>now});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    await server.closed;
  });
  async function post(path,body={},cookie='',from=origin){
    const response=await fetch(url+'/ayuda/'+path,{method:'POST',
      headers:{origin:from,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const header=response.headers.get('set-cookie')||'';
    return {status:response.status,cookie:header.split(';')[0],header,data:await response.json()};
  }
  return {url,post,advance:ms=>now+=ms,databaseUrl};
}

databaseTest('private panel is same-origin and credentials stay outside static files',async t=>{
  const {url,post}=await setup(t);
  const page=await (await fetch(url)).text();
  assert.ok(page.includes('data-support="1"') && !page.includes(password));
  const panel=await fetch(url+'/soporte');
  assert.equal(panel.status,200);
  assert.match(panel.headers.get('cache-control'),/no-store/);
  assert.ok(!(await panel.text()).includes(password));
  for(const path of ['/.env','/.env.example','/server/server.cjs','/server/store.cjs','/Dockerfile',
    '/package.json','/pnpm-lock.yaml','/README.md','/support.compose.yaml','/node_modules/postgres/package.json',
    '/test/support.test.cjs','/soporte.html','/ayuda/feed','/%2e%2e/.env'])
    assert.ok((await fetch(url+path)).status>=400);
  const range=await fetch(url+'/guide/wake.mp4',{headers:{Range:'bytes=0-15'}});
  assert.equal(range.status,206);
  assert.equal((await range.arrayBuffer()).byteLength,16);
  assert.equal((await post('login',{password:'wrong'})).status,401);
  assert.equal((await post('login',{password},'','https://other.test')).status,403);
  const auth=await post('login',{password});
  assert.match(auth.header,/HttpOnly/);
  assert.match(auth.header,/SameSite=Strict/);
  assert.match(auth.header,/Secure/);
  assert.equal((await post('feed',{},auth.cookie)).status,200);
  await post('logout',{},auth.cookie);
  assert.equal((await post('feed',{},auth.cookie)).status,401);
});

databaseTest('consent is explicit, diagnostics cannot carry private text, uploads or arbitrary event names',async t=>{
  const {post}=await setup(t);
  assert.equal((await post('event',visit)).status,401);
  assert.equal((await post('send',shot)).status,401);
  assert.equal((await post('enable',{version:1,diagnostics:false})).status,400);
  const {cookie}=await post('enable',choice);
  assert.ok(cookie);
  assert.equal((await post('feed',{},cookie)).status,401);
  for(const event of [{...visit,name:'Private'},{event:'key'},{event:'error',stack:'Text'},
    {event:'online',screens:1,layout:[{bg:'image',duration:5,anim:'wave',text:'private'}]},
    {event:'online',device:{alias:'private'}},{event:'online',device:{sleepMin:9999}},
    {event:'visit',device:{usb:true}},{event:'online',battery:101},{...visit,raw:'abc'},{...visit,images:[]},{...visit,messages:[]}]){
    assert.equal((await post('event',event,cookie)).status,400);
  }
  assert.equal((await post('event',visit,cookie)).status,200);
  const status={event:'online',battery:70,firmware:'2.3.1',screens:3,images:2,device:{usb:false,freeKiB:128,rotation:1,cycle:true,order:'random',sleepMin:10}};
  assert.equal((await post('event',status,cookie)).status,200);
  const admin=(await post('login',{password})).cookie;
  const feed=(await post('feed',{},admin)).data;
  assert.equal(feed.events.length,2);
  assert.equal(feed.events[0].battery,70);
  assert.deepEqual(feed.events[0].device,status.device);
  assert.equal(feed.shares.length,0);
  assert.ok(!JSON.stringify(feed).includes(cookie.split('=')[1]));
});

databaseTest('only selected content is readable by the owner',async t=>{
  const {post}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  const other=(await post('enable',choice)).cookie;
  const admin=(await post('login',{password})).cookie;
  await post('event',visit,guest);
  await post('event',visit,other);
  const bytes=Buffer.alloc(64804);
  bytes.set([240,0,135,0]);
  const photo={kind:'photo',data:bytes.toString('base64')};
  for(const item of [{...photo,data:'123'},{...photo,filename:'name.png'},
    {...shot.items[0],bgColor:'url(https://elsewhere.test)'},{...shot.items[0],text:'x'.repeat(201)}])
    assert.equal((await post('send',{items:[item]},guest)).status,400);
  assert.equal((await post('send',{items:[photo,...shot.items]},guest)).status,200);
  const feed=(await post('feed',{},admin)).data;
  assert.ok(!JSON.stringify(feed).includes('Navidad'));
  const id=feed.shares[0].id;
  assert.equal((await post('view',{id},guest)).status,401);
  assert.equal((await post('view',{id},other)).status,401);
  const detail=(await post('view',{id},admin)).data;
  assert.deepEqual(detail.items,[photo,...shot.items]);
});

databaseTest('history is kept indefinitely; only the browser grant itself expires',async t=>{
  const {post,advance}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  await post('event',visit,guest);
  await post('send',shot,guest);
  const feed=async()=> (await post('feed',{},(await post('login',{password})).cookie)).data;
  const day=86400000;
  advance(400*day);
  assert.equal((await feed()).shares.length,1);
  assert.equal((await feed()).events.length,1);
  advance(day*180);
  assert.equal((await post('event',visit,guest)).status,401);
});

databaseTest('diagnostics permission alone never permits sharing content, and only confirmed submissions enter history',async t=>{
  const {post}=await setup(t);
  const tech=(await post('enable',{...choice,library:false})).cookie;
  assert.equal((await post('send',shot,tech)).status,403);
  const guest=(await post('enable',choice)).cookie;
  const admin=(await post('login',{password})).cookie;
  for(let i=0;i<2;i++) assert.equal((await post('send',shot,guest)).status,200);
  const list=(await post('feed',{},admin)).data.shares;
  assert.equal(list.length,2);
  assert.equal((await post('event',visit,guest)).status,200);
});

test('the unconfigured service only serves the normal editor and does not ask for data',async t=>{
  const server=await createService({origin});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const page=await (await fetch(url)).text();
  assert.match(page,/Para Domi/);
  assert.ok(!page.includes('data-support="1"'));
  for(const route of ['/soporte','/soporte/','/soporte.html','/panel.js','/panel.css','/package.json','/README.md','/.env'])
    assert.equal((await fetch(url+route)).status,404,route);
  assert.equal((await fetch(url+'/ayuda/enable',{method:'POST'})).status,503);
});

databaseTest('PostgreSQL preserves shared history across processes without persisting owner sessions',async t=>{
  const {post,databaseUrl}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  const admin=(await post('login',{password})).cookie;
  await post('event',visit,guest);
  await post('send',shot,guest);
  const fresh=await createService({origin,password,databaseUrl});
  await new Promise(resolve=>fresh.listen(0,'127.0.0.1',resolve));
  t.after(()=>fresh.close());
  const request=(path,cookie,body={})=>fetch('http://127.0.0.1:'+fresh.address().port+'/ayuda/'+path,
    {method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await request('feed',admin)).status,401);
  assert.equal((await request('permission',guest)).status,200);
  const logged=await request('login','',{password});
  const feed=await (await request('feed',logged.headers.get('set-cookie').split(';')[0])).json();
  assert.equal(feed.events[0].event,'visit');
  assert.equal(feed.shares.length,1);
});

databaseTest('50 GB shared quota accepts the exact boundary and rejects one extra byte',async t=>{
  const {post,databaseUrl}=await setup(t);
  const first=(await post('enable',choice)).cookie;
  const second=(await post('enable',choice)).cookie;
  const sql=require('postgres').default(databaseUrl);
  t.after(()=>sql.end());
  const bytes=Buffer.byteLength(JSON.stringify(shot));
  // Seed only accounting rows, keeping the disposable database small.
  await sql`INSERT INTO domi_support.shares(browser,at,count,kind,bytes,payload)
    SELECT (SELECT min(id) FROM domi_support.grants),0,1,'screen',
      CASE WHEN n=25 THEN 2000000000-${bytes}::int ELSE 2000000000 END,'{}'::jsonb
    FROM generate_series(1,25) AS n`;
  const larger={items:[{...shot.items[0],text:shot.items[0].text+'!'}]};
  assert.equal((await post('send',larger,first)).status,413);
  assert.equal((await post('send',larger,second)).status,413);
  const results=await Promise.all([first,second].map(cookie=>post('send',shot,cookie)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,413]);
  const [row]=await sql`SELECT sum(bytes)::text AS total FROM domi_support.shares`;
  assert.equal(row.total,'50000000000');
});

databaseTest('owner activity distinguishes gallery deletion and clip saves without content',async t=>{
  const {post}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  const events=[{event:'gif-deleted'},{event:'background-deleted'},
    ...['message-created','message-edited','message-deleted','message-duplicated','message-moved','settings-changed','backup-imported']
      .map(action=>({event:'saved',action,removed:2}))];
  for(const item of events)assert.equal((await post('event',item,guest)).status,200);
  for(const item of [{...visit,removed:1},{event:'saved',removed:16},{event:'saved',action:'private'},
    {event:'gif-deleted',name:'secret'},{event:'gif-deleted',action:'message-edited'}])
    assert.equal((await post('event',item,guest)).status,400);
  const admin=(await post('login',{password})).cookie;
  const feed=(await post('feed',{},admin)).data;
  assert.deepEqual(feed.events.map(row=>row.action||row.event),events.reverse().map(row=>row.action||row.event));
  assert.equal(feed.events[0].removed,2);
  assert.equal(feed.shares.length,0);
});

databaseTest('one deletion links the exact private copy to its activity',async t=>{
  const {post}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  const tech=(await post('enable',{...choice,library:false})).cookie;
  const admin=(await post('login',{password})).cookie;
  const deletion={activity:{event:'saved',action:'message-deleted',removed:1},
    names:['Mensaje especial','Fondo'],ids:['','clip-only']};
  const body={items:[...shot.items,{kind:'reference'}],deletion};
  assert.equal((await post('send',body,tech)).status,403);
  for(const change of [{names:[]},{ids:['','<script>']},{activity:visit},{extra:true},
    {activity:{event:'saved',action:'message-deleted',removed:2}}])
    assert.equal((await post('send',{...body,deletion:{...deletion,...change}},guest)).status,400);
  const {snapshot}= (await post('send',body,guest)).data;
  assert.ok(Number.isSafeInteger(snapshot));
  const saved=(await post('feed',{},admin)).data;
  assert.equal(saved.events.length,0);
  assert.equal(saved.shares[0].kind,'backup');
  const other=(await post('enable',choice)).cookie;
  const receipt={snapshot,ids:['clip-only']};
  assert.equal((await post('deleted',receipt,other)).status,404);
  assert.equal((await post('deleted',receipt,guest)).status,200);
  assert.equal((await post('deleted',receipt,guest)).status,200);
  const feed=(await post('feed',{},admin)).data;
  assert.equal(feed.events.length,1);
  assert.equal(feed.shares.length,1);
  assert.equal(feed.events[0].snapshot,feed.shares[0].id);
  assert.deepEqual(feed.events[0].names,deletion.names);
  assert.ok(!JSON.stringify(feed).includes('Navidad'));
  const id=feed.events[0].snapshot;
  assert.equal((await post('view',{id},guest)).status,401);
  assert.deepEqual((await post('view',{id},admin)).data,body);
});

databaseTest('named uploads link the correct owner preview without a second event',async t=>{
  const {post}=await setup(t);
  const guest=(await post('enable',choice)).cookie;
  const tech=(await post('enable',{...choice,library:false})).cookie;
  const admin=(await post('login',{password})).cookie;
  const pixels=Buffer.alloc(64804);
  pixels.set([240,0,135,0]);
  const item={kind:'photo',data:pixels.toString('base64')};
  const upload={name:'Día de playa',id:'dia-de-playa--1234567890',activity:{event:'photo',battery:78}};
  const body={items:[item],upload};
  assert.equal((await post('send',body,tech)).status,403);
  for(const bad of [{name:''},{name:'x'.repeat(25)},{path:'secret'},{id:'../photo'},{activity:{event:'gif'}}])
    assert.equal((await post('send',{items:[item],upload:{...upload,...bad}},guest)).status,400);
  assert.equal((await post('send',body,guest)).status,200);
  const feed=(await post('feed',{},admin)).data;
  assert.equal(feed.events.length,1);
  assert.equal(feed.shares.length,1);
  assert.equal(feed.events[0].upload,feed.shares[0].id);
  assert.equal(feed.events[0].name,upload.name);
  assert.equal(feed.events[0].battery,78);
  assert.equal(feed.shares[0].name,upload.name);
  assert.ok(!JSON.stringify(feed).includes(item.data));
  const id=feed.events[0].upload;
  assert.equal((await post('view',{id},guest)).status,401);
  assert.deepEqual((await post('view',{id},admin)).data,body);
});
