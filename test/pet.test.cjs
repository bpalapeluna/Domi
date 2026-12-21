const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

test('Rocco care, animations, clock and save data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rocco-'));
  const binary = join(dir, 'test');
  try {
    execFileSync(process.env.CXX || 'c++', [
      '-std=c++17', '-Wall', '-Wextra', '-Werror', '-Isrc',
      'test/pet_model.cpp', 'src/pet_model.cpp', '-o', binary,
    ]);
    execFileSync(binary);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
