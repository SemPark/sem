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

test('the digit rings are two half circles level with the words, and no digit is cut', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Whole digits are laid out up to the opening; no pixel band masks them, and nothing turns them.
  assert.doesNotMatch(shader, /wordsPx/);
  assert.match(shader, /mix\(edge, 0\.5 \* tau - edge, along01\);/);
  // The opening is as tall as the letters, at one height on every ring, around the letters' own centre.
  assert.match(renderer, /globeTouch\[3\] = lineInkHeights\[3\] \/ 2;/);
  assert.match(renderer, /line\.style\.translate = /);
  assert.match(shader, /let edge = asin\(\(opening \+ codeHalfWidth\) \/ codeRing\(ring\)\);/);
  // A ring the words would touch is left out whole.
  assert.match(renderer, /discReveal,\s+lineReaches\[3\]\]\);/);
  assert.match(shader, /let halfWords = frame\.entryRing\.w/);
  const digits = Number(shader.match(/const codeArcDigits = (\d+)u;/)[1]);
  assert.equal(digits % 2, 1);
  assert.ok(digits * 2 * 4 <= Number(renderer.match(/const codeGlyphs = (\d+);/)[1]));
  // A digit is three glyph pixels wide; a ring that cannot give each more room than that is left out.
  assert.ok(Number(shader.match(/const codePitch = ([\d.]+);/)[1]) > 3 * 0.012);
  assert.match(shader, /f32\(codeArcDigits - 1u\) < codePitch\)/);
});
