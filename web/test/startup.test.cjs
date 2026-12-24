const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {available,cluster}=require('./support-db.cjs');

/** Start the real entry point with an isolated environment and no local file. */
async function startup(env){
  const child=spawn(process.execPath,[require.resolve('../server/server.cjs')],{
    cwd:__dirname,env:{PORT:'0',PUBLIC_ORIGIN:'https://example.test/',
      PANEL_PASSWORD:'x'.repeat(32),DATABASE_URL:'postgres://secret@localhost/db',...env},
    timeout:12000
  });
  let logs='';
  child.stderr.on('data',chunk=>logs+=chunk);
  child.stdout.on('data',chunk=>{logs+=chunk;child.kill();});
  await once(child,'close');
  assert.doesNotMatch(logs,/secret|xxxxx|\.env not found/);
  return logs;
}

test('startup identifies invalid settings without printing values',async()=>{
  assert.match(await startup({PANEL_PASSWORD:'secret'}),/PANEL_PASSWORD.*32/);
  assert.match(await startup({PUBLIC_ORIGIN:'https://example.test/secret'}),/PUBLIC_ORIGIN.*path/);
  assert.match(await startup({DATABASE_URL:'secret'}),/Invalid DATABASE_URL/);
  assert.match(await startup({DATABASE_URL:''}),/Missing DATABASE_URL/);
});

test('environment alone enables support with a root slash',{skip:!available()},async t=>{
  const db=await cluster();
  t.after(db.close);
  assert.match(await startup({DATABASE_URL:db.create('startup')}),/with support panel/);
});

test('production accepts proxy connections and honors an explicit host',async()=>{
  assert.match(await startup({NODE_ENV:'production',DATABASE_URL:''}),/Listening on 0\.0\.0\.0:\d+/);
  assert.match(await startup({NODE_ENV:'production',HOST:'127.0.0.1',DATABASE_URL:''}),/Listening on 127\.0\.0\.1:\d+/);
});
