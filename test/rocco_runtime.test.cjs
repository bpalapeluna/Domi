const { test, before, after } = require('node:test');
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const dir = mkdtempSync(join(tmpdir(), 'rocco-runtime-'));
const app = join(dir, 'runtime');

before(() => {
  mkdirSync(join(dir, 'driver'));
  for (const header of ['Arduino.h', 'ArduinoJson.h', 'nvs.h', 'esp_attr.h', 'esp_system.h',
    'esp_rom_crc.h', 'driver/rtc_io.h', 'esp_sleep.h', 'esp_bt.h', 'LovyanGFX.hpp']) {
    writeFileSync(join(dir, header), '// Declarations in rocco_device.h\n');
  }
  const flags = [
    '-std=c++17', '-Wall', '-Wextra', '-Werror', '-Isrc', '-Itest', '-I' + dir,
    '-include', 'test/rocco_device.h',
  ];
  execFileSync(process.env.CXX || 'c++', [
    ...flags, 'test/rocco_runtime.cpp', 'src/rocco_runtime.cpp',
    'src/rocco_storage.cpp', 'src/pet_model.cpp', '-o', app,
  ]);
  execFileSync(process.env.CXX || 'c++', [
    ...flags, 'test/rocco_wake.cpp', 'src/pet_model.cpp', '-o', join(dir, 'wake'),
  ]);
});
after(() => rmSync(dir, { recursive: true, force: true }));

for (const [scenario, title] of Object.entries({
  care: 'care and nap progress survive immediate power loss without saving cosmetic changes',
  checkpoints: 'minute checkpoints, forced saves and millis wrap preserve exact progress',
  failures: 'failed writes retry and unreadable or unknown saves stay protected',
  sleep: 'a night asleep restores energy with slower hunger and no health loss',
  messages: 'Messages and sleep share partial intervals and never redraw the pet in Messages',
  clocks: 'cold starts, clock failures, backwards time and long absences are safe',
  recovery: 'a retained sleep snapshot recovers a failed final write exactly once',
})) test('Rocco — ' + title, () => execFileSync(app, [scenario]));

test('Rocco — button wake, accidental taps, corrupt RTC data and the real playlist loop', () => {
  execFileSync(join(dir, 'wake'));
});
