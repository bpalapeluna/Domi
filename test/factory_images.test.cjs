const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');
const {tmpdir} = require('node:os');

test('factory images survive a failed second upload and match the web RGB565 pixels', t => {
  const {header, pixels} = require('../tools/factory-art.cjs');
  assert.equal(fs.readFileSync('src/factory_art.h','utf8'), header(), 'Run pnpm exec node tools/factory-art.cjs');
  const dir = fs.mkdtempSync(join(tmpdir(),'domi-factory-images-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for (const name of ['Arduino.h','ArduinoJson.h','LovyanGFX.hpp']) fs.writeFileSync(join(dir,name),'');
  const exe = join(dir,'images');
  execFileSync(process.env.CXX || 'c++', [
    '-std=c++17','-Wall','-Wextra','-Werror','-Isrc','-I'+dir,'-include','test/rocco_device.h',
    'src/config_defaults.cpp','src/factory_images.cpp','test/factory_images.cpp','-o',exe,
  ]);
  const expected = Buffer.concat([pixels('battery'),pixels('reading')]);
  assert.equal(expected.length, 2*64800);
  assert.deepEqual(execFileSync(exe), expected);
});
