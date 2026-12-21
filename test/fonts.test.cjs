const test = require('node:test');
const { execFileSync } = require('node:child_process');

test('Latin-1 font generation keeps Spanish glyphs and terminates Unicode lookup', () => {
  execFileSync('python3', ['-B', '-m', 'unittest', 'discover', '-s', 'test', '-p', 'test_latin_fonts.py']);
});
