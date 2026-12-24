/** The database role owns a dedicated schema. Keep credentials out of HTTP responses and logs. */
const {ConfigurationError}=require('./config.cjs');
const postgres=require('postgres').default;
const {randomBytes,createHash}=require('node:crypto');
const {event,selection}=require('./schema.cjs');
const day=86400000;
const galleryLimitBytes=50_000_000_000;
const key=()=>randomBytes(32).toString('hex');
const hash=token=>createHash('sha256').update(token).digest('hex');

async function migrate(sql){
  await sql.begin(async tx=>{
    await tx`SELECT pg_advisory_xact_lock(1550221046)`;
    await tx`CREATE SCHEMA IF NOT EXISTS domi_support`;
    await tx`REVOKE ALL ON SCHEMA domi_support FROM PUBLIC`;
    await tx`CREATE TABLE IF NOT EXISTS domi_support.grants(
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      digest text UNIQUE NOT NULL, consented bigint NOT NULL,
      version integer NOT NULL, library boolean NOT NULL, expires bigint NOT NULL
    )`;
    await tx`CREATE TABLE IF NOT EXISTS domi_support.events(
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      browser integer NOT NULL REFERENCES domi_support.grants(id) ON DELETE CASCADE,
      at bigint NOT NULL, metrics jsonb NOT NULL
    )`;
    await tx`CREATE TABLE IF NOT EXISTS domi_support.shares(
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      browser integer NOT NULL REFERENCES domi_support.grants(id) ON DELETE CASCADE,
      at bigint NOT NULL, count integer NOT NULL, kind text NOT NULL, bytes integer NOT NULL, payload jsonb NOT NULL
    )`;
    await tx`CREATE INDEX IF NOT EXISTS events_by_time ON domi_support.events(at)`;
    await tx`CREATE INDEX IF NOT EXISTS events_by_browser ON domi_support.events(browser)`;
    await tx`CREATE INDEX IF NOT EXISTS shares_by_browser ON domi_support.shares(browser)`;
    await tx`CREATE INDEX IF NOT EXISTS shares_by_time ON domi_support.shares(at)`;
  });
}

/** Validate the TLS mode without passing potentially sensitive driver options from a URL. */
function connection(databaseUrl){
  const url=URL.parse(databaseUrl);
  if(!url || !['postgresql:','postgres:'].includes(url.protocol) || !url.hostname || url.pathname.length<2)
    throw new ConfigurationError('Invalid DATABASE_URL. Include the PostgreSQL host and database name.');
  const mode=url.searchParams.get('sslmode');
  if(mode && !['require','verify-full','disable'].includes(mode))throw new ConfigurationError('Unsupported DATABASE_URL sslmode. Use require, verify-full or disable.');
  url.search='';
  return postgres(url.href,{max:4,connect_timeout:5,query_timeout:8,idle_timeout:30,
    ssl:mode && mode!=='disable'?{rejectUnauthorized:true}:false,prepare:false,onnotice:()=>{}});
}

async function openStore(databaseUrl,now){
  const sql=connection(databaseUrl);
  const admins=new Map();
  async function sweep(){
    const time=now();
    for(const [token,expires] of admins)if(expires<=time)admins.delete(token);
    await sql`DELETE FROM domi_support.grants WHERE expires<=${time}`;
  }
  try{
    await migrate(sql);
    await sweep();
  }catch(error){await sql.end({timeout:1});throw error;}
  const timer=setInterval(()=>sweep().catch(err=>console.error('Support cleanup failed',err.code||err.name)),60000);
  timer.unref();

  return {
    close(){clearInterval(timer);return sql.end({timeout:3});},
    login(){
      const token=key();
      admins.set(token,now()+8*3600000);
      return token;
    },
    logout(token){admins.delete(token);},
    owner(token){return admins.get(token)>now();},
    enable(library){
      return sql.begin(async tx=>{
        await tx`LOCK TABLE domi_support.grants IN SHARE ROW EXCLUSIVE MODE`;
        const [row]=await tx`SELECT count(*)::int AS n FROM domi_support.grants`;
        if(row.n>=64)return null;
        const token=key();
        await tx`INSERT INTO domi_support.grants (digest,consented,version,library,expires)
          VALUES(${hash(token)},${now()},1,${library},${now()+180*day})`;
        return token;
      });
    },
    async browser(token){
      if(!token)return;
      const [grant]=await sql`SELECT id,library FROM domi_support.grants
        WHERE digest=${hash(token)} AND version=1 AND expires>${now()}`;
      return grant;
    },
    record(id,body){
      const json=event(body);
      return sql`INSERT INTO domi_support.events(browser,at,metrics) VALUES(${id},${now()},${json}::text::jsonb)`;
    },
    send(id,body){
      const json=selection(body);
      const bytes=Buffer.byteLength(json);
      return sql.begin(async tx=>{
        await tx`LOCK TABLE domi_support.shares IN SHARE ROW EXCLUSIVE MODE`;
        // Both quotas are identical. Compare 64-bit sums in PostgreSQL.
        const remaining=galleryLimitBytes-bytes;
        const [usage]=await tx`SELECT
          coalesce(sum(bytes) FILTER(WHERE browser=${id}),0) <= ${remaining}::bigint AS personal,
          coalesce(sum(bytes),0) <= ${remaining}::bigint AS total FROM domi_support.shares`;
        if(!usage.personal || !usage.total)
          throw Object.assign(Error('La galería compartida está llena.'),{status:413});
        const at=now(),kind=body.deletion?'backup':body.items[0].kind;
        const [row]=await tx`INSERT INTO domi_support.shares(browser,at,count,kind,bytes,payload)
          VALUES(${id},${at},${body.items.length},${kind},${bytes},${json}::text::jsonb) RETURNING id`;
        if(body.deletion)return row.id;
        if(body.upload){
          const {activity,name}=body.upload;
          const summary=JSON.stringify({...activity,name,upload:row.id});
          await tx`INSERT INTO domi_support.events(browser,at,metrics)
            VALUES(${id},${at},${summary}::text::jsonb)`;
        }
      });
    },
    /** The browser may confirm a committed backup only once, after local success. */
    deleted(id,{snapshot,ids}){
      return sql.begin(async tx=>{
        const [row]=await tx`SELECT kind,payload->'deletion' AS detail FROM domi_support.shares
          WHERE id=${snapshot} AND browser=${id} FOR UPDATE`;
        if(!row?.detail)return false;
        if(row.kind==='deletion')return true;
        const {activity,names,ids:keys}=row.detail;
        const saved=activity.event==='saved';
        const offset=Number(activity.action==='message-deleted');
        if(ids.some(key=>!keys.slice(offset).includes(key)) || (!saved && ids.length))return false;
        if(saved && !offset && !ids.length)return false;
        const confirmed=saved?names.filter((_,i)=>i<offset || ids.includes(keys[i])):names;
        if(saved)activity.removed=ids.length || undefined;
        const summary=JSON.stringify({...activity,names:confirmed,snapshot});
        await tx`UPDATE domi_support.shares SET kind='deletion' WHERE id=${snapshot}`;
        await tx`INSERT INTO domi_support.events(browser,at,metrics)
          VALUES(${id},${now()},${summary}::text::jsonb)`;
        return true;
      });
    },
    async feed({before=Number.MAX_SAFE_INTEGER,older=Number.MAX_SAFE_INTEGER}={}){
      const rows=await sql`SELECT id,browser,at::float8,metrics FROM domi_support.events
        WHERE id<${before}::bigint ORDER BY id DESC LIMIT 100`;
      const [visit]=await sql`SELECT id,at::float8 FROM domi_support.events
        WHERE metrics->>'event'='visit' ORDER BY id DESC LIMIT 1`;
      const shares=await sql`SELECT id,browser,at::float8,count,kind,
        payload->'upload'->>'name' AS name FROM domi_support.shares
        WHERE id<${older}::bigint ORDER BY id DESC LIMIT 40`;
      return {visit,events:rows.map(({metrics,...row})=>({...row,...metrics})),shares};
    },
    async view(id){
      const [row]=await sql`SELECT payload FROM domi_support.shares WHERE id=${id}::bigint`;
      return row?.payload;
    }
  };
}
module.exports={openStore};
