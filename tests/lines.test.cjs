const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('each story line gathers from its ring as grains and scatters as the ring passes', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(shader, /@group\(1\) @binding\(6\) var<storage, read> lineView: array<vec4f>;/);
  assert.match(shader, /@vertex fn lineVertex/);
  // Grains leave their own ring, land on the lettering as the words clear, and leave with the ring.
  assert.match(shader, /let ringReach = 1\.58 \/ max\(0\.06, mediaPlaneDepth\(f32\(line\)\)\);/);
  assert.match(shader, /let leave = f32\(line\) \* ringPassSeconds \+ ringPassSeconds - 0\.55;/);
  // Grains land left to right in step with the letters, so no letter shows before its turn.
  assert.match(renderer, /const along = Math\.min\(1, Math\.max\(0, \(x - box\.left\) \/ box\.width\)\);/);
  assert.match(shader, /const lineSweep = array<f32, 5>\(/);
  assert.match(shader, /let landed = f32\(line\) \* ringPassSeconds \+ 0\.6 \+ lineLag\[line\] \+ \(goal\.w - 1\.0\) \* lineSweep\[line\]/);
  // Targets come from the words as the page sets them, character by character, at their settled spacing.
  assert.match(renderer, /function sampleLines\(/);
  assert.match(renderer, /twin\.classList\.add\('is-active', 'is-measuring'\)/);
  assert.match(renderer, /range\.setStart\(node, index\)/);
  // Letters are drawn in the case the page shows them.
  assert.match(renderer, /style\.textTransform === 'uppercase'/);
  // The live line frame follows the spacing as it eases.
  assert.match(renderer, /function frameLines\(/);
  assert.match(renderer, /pass\.setPipeline\(groups\.lines\)/);
  // The words themselves stay in the page for screen readers and as the crisp layer.
  const page = readFileSync('index.html', 'utf8');
  assert.match(page, /class="stage-story-line"/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
