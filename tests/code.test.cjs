const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the fourth chapter writes ones and zeros along the disc grooves', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Three-by-five pixel glyphs for a one and a zero, written ring by ring from the outside in.
  assert.match(shader, /@vertex fn codeVertex/);
  assert.match(shader, /let mask = select\(31599u, 29850u, isOne\);/);
  assert.match(shader, /let written = 12\.2 \+ codeWriteSeconds \* f32\(glyph\) \/ f32\(total\);/);
  // The dust now lies only around the disc, leaving the disc to the digits.
  // The rest stays near the disc, so it reads quieter than the third chapter.
  assert.match(shader, /let start = mix\(1\.08, 1\.8, sqrt\(roll\.x\)\);/);
  assert.match(renderer, /const codeGlyphs = \d+;/);
  assert.match(renderer, /pass\.setPipeline\(groups\.code\)/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
