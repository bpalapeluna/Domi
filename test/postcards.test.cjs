const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {neededImages} = require('../web/ble.js');

function app() {
  const source = ['api','draw','postcard-art','postcard-scenes','postcards']
    .map(name=>readFileSync('web/'+name+'.js','utf8')).join('\n');
  return runInNewContext(source+'\nD',{TextEncoder,Image:class {}});
}

test('every postcard fits the 240 by 135 screen with the actual 8 by 16 Latin pixel font',()=>{
  const D=app(), cards=D.postcards;
  const messages=cards.groups.flatMap(g=>g.items).map(cards.message);
  assert.equal(messages.length,16);
  assert.equal(new Set(messages.map(m=>m.name)).size,16);
  assert.ok(messages.some(m=>m.name.includes('Rocco') && m.text==='¡Choca esos 5!'));
  assert.equal(cards.lookup('domi-p1-cherries'),undefined);
  assert.equal(neededImages(messages).length,15);
  assert.ok(messages.some(m=>m.bg==='xmas' && m.duration>=12));
  for (const m of messages) {
    assert.ok(D.bytes(m.name)<=24 && D.bytes(m.text)<=200);
    if (m.bg!=='image') continue;
    assert.ok(cards.lookup(m.image));
    assert.match(m.image,/^[a-z0-9_-]{1,24}$/);
    assert.equal(m.font,'efont');
    assert.equal(m.autoSize,false);
    assert.equal(cards.captionWarning(m),'');
    const sample=m.text.replace('{dia}','Miércoles').replace('{fecha}','31/12').replace('{hora}','23:59').replace('{bat}','100');
    assert.doesNotMatch(sample,/[^\u0000-\u00ff]|[{}]/);
    const lines=sample.split('\n');
    for (const line of lines) assert.ok(line.length*8*m.size+2*(m.outline+1)<=240,line);
    assert.ok(lines.length*16*m.size+2*(m.outline+1)<=135);
  }
});

test('postcard editing warns about overflow only for fixed pixel captions',()=>{
  const cards=app().postcards;
  const draft=cards.message(cards.groups[0].items[0]);
  draft.text='123456789012345';
  assert.match(cards.captionWarning(draft),/14/);
  draft.text='123456{dia}';
  assert.match(cards.captionWarning(draft),/14/);
  draft.autoSize=true;
  assert.equal(cards.captionWarning(draft),'');
  draft.autoSize=false;
  draft.anim='scroll_left';
  assert.equal(cards.captionWarning(draft),'');
  draft.text='1\n2\n3\n4\n5';
  assert.match(cards.captionWarning(draft),/4/);
});

test('reusing a postcard keeps its drawing but never shares a text draft or a private photo',()=>{
  const D=app(), cards=D.postcards;
  const entry=cards.groups[0].items[0];
  const a=cards.message(entry);
  a.text='Cambio';
  const b=cards.message(entry);
  assert.notEqual(b.text,a.text);
  assert.deepEqual(neededImages([a,b]),[b.image]);
  assert.equal(cards.lookup('foto-mia'),undefined);
  assert.equal(cards.lookup('constructor'),undefined);
  assert.equal(D.photos.size,0);
  assert.equal(D.images().length,0);
});

test('the same encoder produces landscape RGB565 for both photos and postcards',()=>{
  const D=app();
  const data=new Uint8ClampedArray(240*135*4);
  data.set([255,0,0,255,0,255,0,255,0,0,255,255]);
  const buffer=D.draw.encode({getImageData:()=>({data})});
  assert.equal(buffer.byteLength,64804);
  assert.deepEqual([...new Uint8Array(buffer,0,10)],[240,0,135,0,248,0,7,224,0,31]);
});
