const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {createHash} = require('node:crypto');

function startup() {
  const source = ['api','trial'].map(name => readFileSync('web/' + name + '.js','utf8')).join('\n');
  const node = {classList:{remove(){},toggle(){}}, close(){}, focus(){}};
  const document = {body:node, querySelector:()=>node};
  const D = runInNewContext(source+'\nD', {document,TextEncoder,DOMException});
  D.toast = () => {};
  return D;
}

test('Domi can try the editor without touching the real playlist or photo map', async () => {
  const D = startup();
  const photos = D.photos, saved = D.newMessage({text:'En el clip'});
  photos.set('original',{});
  D.state.config = {messages:[saved]};
  D.trial.enter();
  assert.equal(D.state.online,false);
  assert.equal(D.state.trial,true);
  assert.equal(D.images().length,0);
  D.photos.set('local',{});
  const cfg = D.clone(D.state.config);
  cfg.messages[0].text = 'Solo en esta pestaña';
  assert.equal(await D.saveConfig(cfg),true);
  cfg.messages[0].text = 'Otra cosa';
  assert.equal(D.state.config.messages[0].text,'Solo en esta pestaña');
  D.trial.leave();
  assert.equal(D.state.trial,false);
  assert.equal(D.photos,photos);
  assert.deepEqual([...photos.keys()],['original']);
  assert.equal(saved.text,'En el clip');
  assert.equal(await D.saveConfig(cfg),false);
  D.trial.enter();
  assert.equal(D.state.config.messages[0].text,'Solo en esta pestaña');
  assert.equal(D.images()[0],'local');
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
