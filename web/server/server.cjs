/** Same-origin HTTP entry point. Terminate HTTPS at the deployment proxy. */
const http=require('node:http');
const {timingSafeEqual,createHash}=require('node:crypto');
const {openStore}=require('./store.cjs');
const {check,fields,integer}=require('./schema.cjs');
const {serve}=require('./static.cjs');

const validateOrigin=origin=>{
  const url=new URL(origin);
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if(url.origin!==origin || !(url.protocol==='https:' || local && url.protocol==='http:'))
    throw Error('Set PUBLIC_ORIGIN to the exact HTTPS origin without a path.');
};
function reply(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
const deny=(status=401)=>{throw Object.assign(Error('No autorizado.'),{status});};
const digest=value=>createHash('sha256').update(value).digest();

async function read(req,max){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')deny(415);
  if(Number(req.headers['content-length'])>max)deny(413);
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>max)deny(413);
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString());}
  catch{deny(400);}
}

/** Bounds are global to this single-gift service. Never trust an arbitrary forwarded IP. */
function limiter(now){
  const buckets=new Map();
  return (name,max)=>{
    const interval=Math.floor(now()/60000);
    if(buckets.get(name)?.interval!==interval)buckets.set(name,{interval,count:0});
    if(++buckets.get(name).count>max)deny(429);
  };
}

function cookies(req,res,secure){
  const prefix=secure?'__Host-clip-':'clip-';
  const get=key=>{
    const name=prefix+key+'=';
    return (req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith(name))?.slice(name.length)||'';
  };
  const set=(key,value,age)=>res.setHeader('Set-Cookie',prefix+key+'='+value+
    '; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(secure?'; Secure':''));
  return {owner:get('owner'),token:get('share'),set};
}

async function ownerRoute(store,path,body,owner){
  if(!store.owner(owner))deny();
  if(path==='view'){
    fields(body,['id']);
    check(integer(body.id,1,Number.MAX_SAFE_INTEGER));
    return await store.view(body.id)||deny(404);
  }
  fields(body,['older','before']);
  for(const cursor of Object.values(body))check(integer(cursor,1,Number.MAX_SAFE_INTEGER));
  return store.feed(body);
}

async function visitorRoute(store,path,body,{token,set},limit){
  if(path==='enable'){
    limit('join',12);
    fields(body,['version','diagnostics','library']);
    check(body.version===1 && body.diagnostics===true && typeof body.library==='boolean');
    if(await store.browser(token))deny(409);
    const value=await store.enable(body.library);
    if(!value)deny(429);
    set('share',value,180*86400);
    return {ok:true};
  }
  const grant=await store.browser(token);
  if(!grant)deny();
  if(path==='permission')return {library:Boolean(grant.library)};
  if(path==='event'){
    limit('events',300);
    await store.record(grant.id,body);
  } else if(path==='send'){
    if(!grant.library)deny(403);
    limit('send',40);
    await store.send(grant.id,body);
  } else deny(404);
  return {ok:true};
}

function apiHandler({origin,password,now},store){
  const secret=digest(password);
  const limit=limiter(now);
  return async(req,res,path)=>{
    if(req.method!=='POST')deny(405);
    if(req.headers.origin!==origin)deny(403);
    const jar=cookies(req,res,origin.startsWith('https://'));
    if(path==='send' && !await store.browser(jar.token))deny();
    const body=await read(req,path==='send'?1900000:4096);
    if(path==='login'){
      limit('login',10);
      if(typeof body?.password!=='string' || !timingSafeEqual(secret,digest(body.password)))deny();
      jar.set('owner',store.login(),8*3600);
      return {ok:true};
    }
    if(path==='logout'){
      store.logout(jar.owner);
      jar.set('owner','',0);
      return {ok:true};
    }
    if(path==='feed' || path==='view')return ownerRoute(store,path,body,jar.owner);
    return visitorRoute(store,path,body,jar,limit);
  };
}

async function configure({origin,password,databaseUrl,now=Date.now}){
  if(!origin||!password||!databaseUrl)return;
  validateOrigin(origin);
  if(!password || password.length<32 || password.length>256)
    throw Error('Set PANEL_PASSWORD to a private random value of 32 to 256 characters.');
  const store=await openStore(databaseUrl,now);
  return {api:apiHandler({origin,password,now},store),close:store.close};
}

/** The public editor must remain usable during initial setup or a failed DB connection. */
async function createService(options){
  const support=await configure(options).catch(error=>{
    console.error('Support disabled. Check PUBLIC_ORIGIN, PANEL_PASSWORD and PostgreSQL.',error.code||error.name);
  });
  const server=http.createServer({requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; form-action 'self'");
    try{
      const path=req.url.split('?')[0];
      if(!path.startsWith('/ayuda/'))return serve(req,res,path,Boolean(support));
      if(!support)deny(503);
      const data=await support.api(req,res,path.slice(7));
      reply(res,200,data);
    }catch(error){
      if(res.headersSent)return res.destroy();
      if(!error.status)console.error('Support request failed',error.code||error.name);
      reply(res,error.status||500,{error:error.status===413?'Superaste el espacio para compartir.':'No se pudo completar la solicitud.'});
    }
  });
  server.supportEnabled=Boolean(support);
  server.closed=new Promise(resolve=>server.on('close',()=>resolve(support?.close())));
  return server;
}
module.exports={createService};
if(require.main===module){
  process.umask(0o077);
  const {PUBLIC_ORIGIN:origin,PANEL_PASSWORD:password,DATABASE_URL:databaseUrl,PORT='8080',HOST='127.0.0.1'}=process.env;
  createService({origin,password,databaseUrl}).then(server=>{
    server.listen(Number(PORT),HOST,()=>console.log('Gift editor on port '+PORT+
      (server.supportEnabled?' with support panel.':' without support. Configure and restart to enable.')));
  });
}
