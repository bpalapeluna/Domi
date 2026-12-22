const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {runInNewContext} = require('node:vm');
const {createHash} = require('node:crypto');

function startup() {
  const source = ['api','postcards','trial'].map(name => readFileSync('web/' + name + '.js','utf8')).join('\n');
  const node = {classList:{remove(){},toggle(){}}, close(){}, focus(){}};
  const document = {body:node, querySelector:()=>node};
  const D = runInNewContext(source+'\nD', {document,TextEncoder,DOMException,Image:class {}});
  D.toast = () => {};
  return D;
}

/** Compile the real first-boot playlist and compare its fields with the live trial defaults. */
test('a fresh clip and the trial match the battery and rainy afternoon postcards in order', t => {
  const D = startup();
  D.trial.enter();
  const messages = D.state.config.messages;
  assert.equal(messages.length, 2);
  assert.equal(messages[0].text,'{bat}%');
  assert.equal(messages[1].text,'En mi mundo');
  for (const [i,key] of ['domi-p1-battery','domi-p1-reading'].entries())
    assert.deepEqual(messages[i], D.postcards.message(D.postcards.lookup(key)));
  const dir = mkdtempSync(join(tmpdir(), 'domi-defaults-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  for (const file of ['Arduino.h','ArduinoJson.h']) writeFileSync(join(dir,file), '');
  const exe = join(dir,'playlist');
  const enums = {anim:'Anim',bg:'Bg',textMode:'TextMode',align:'Align',valign:'VAlign'};
  function expected(key, value) {
    if (Object.hasOwn(enums,key))
      return enums[key]+'::'+value.replace(/(^|_)([a-z])/g,(_,prefix,c)=>c.toUpperCase());
    if (/^#[\da-f]{6}$/i.test(value)) return '0x'+value.slice(1);
    return JSON.stringify(value);
  }
  const checks = messages.flatMap((message,i) => Object.entries(message).map(([key,value]) =>
    `assert(cfg.messages[${i}].${key} == ${expected(key,value)});`
  ));
  const input = `#include "config.h"
    int main() {
      const auto cfg = configDefaults();
      assert(cfg.cycle && !cfg.randomOrder && cfg.current == 0);
      assert(cfg.messages.size() == 2);
      ${checks.join('\n')}
    }`;
  execFileSync(process.env.CXX || 'c++', [
    '-std=c++17','-Isrc','-I'+dir,'-include','test/rocco_device.h',
    'src/config_defaults.cpp','-x','c++','-','-o',exe,
  ], {input});
  execFileSync(exe);
});

test('examples share saved backgrounds without writing the real playlist', async () => {
  const D = startup();
  const photos = D.photos, saved = D.newMessage({text:'En el clip'});
  photos.set('original',{});
  D.state.config = {messages:[saved]};
  D.trial.enter();
  assert.equal(D.state.online,false);
  assert.equal(D.state.trial,true);
  assert.deepEqual([...D.images()],['original']);
  D.photos.set('local',{});
  const cfg = D.clone(D.state.config);
  cfg.messages[0].text = 'Solo en esta pestaña';
  assert.equal(await D.saveConfig(cfg),true);
  cfg.messages[0].text = 'Otra cosa';
  assert.equal(D.state.config.messages[0].text,'Solo en esta pestaña');
  D.trial.leave();
  assert.equal(D.state.trial,false);
  assert.equal(D.photos,photos);
  assert.deepEqual([...photos.keys()],['original','local']);
  assert.equal(saved.text,'En el clip');
  assert.equal(await D.saveConfig(cfg),false);
  D.trial.enter();
  assert.equal(D.state.config.messages[0].text,'Solo en esta pestaña');
  assert.deepEqual([...D.images()],['original','local']);
});

test('trial respects device limits and cannot take over an active clip', async () => {
  const D = startup();
  D.state.online = true;
  D.trial.enter();
  assert.ok(!D.state.trial);
  D.state.online = false;
  D.trial.enter();
  for (const messages of [[],Array(21).fill(D.newMessage()),[D.newMessage({text:'á'.repeat(101)})]]) {
    assert.equal(await D.saveConfig({messages}),false);
  }
  assert.ok(D.state.config.messages.length);
});

test('the gift uses the original Rocco frames and cache-safe local scripts and styles', () => {
  const file = path => readFileSync('web/'+path);
  assert.deepEqual(file('rocco-sheet.png'),readFileSync('assets/rocco/rocco_sheet.png'));
  const html = file('index.html').toString();
  const assets = [...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))(?:\?v=([^"]+))?"/g)];
  assert.ok(assets.length >= 9);
  for (const [,name,version] of assets)
    assert.equal(version,createHash('sha256').update(file(name)).digest('hex').slice(0,12),name);
});
