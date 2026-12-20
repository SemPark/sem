const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the first ring carries a vibrating plate of sand simulated on the GPU', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // One plane formula drives both the passing rings and the sand riding on the first one.
  assert.match(shader, /fn mediaPlaneDepth\(ring: f32\) -> f32/);
  assert.match(shader, /let planeDepth = select\(mediaPlaneDepth\(ring\),/);
  assert.match(shader, /@compute @workgroup_size\(64\) fn sandStep/);
  assert.match(shader, /@vertex fn sandVertex/);
  assert.match(shader, /fn plateAmplitude\(/);
  // The sand rides the second ring's plane and stays outside that ring until it leaves the frame.
  assert.match(shader, /let depth = mediaPlaneDepth\(1\.0\)/);
  assert.match(shader, /smoothstep\(4\.9, 5\.1, t\)/);
  // Six different kinds of figure follow one another.
  for (const name of ['petals', 'star', 'grid', 'spiral', 'honeycomb', 'cross']) {
    assert.match(shader, new RegExp('let ' + name + ' = '));
  }
  // The figures ride the plate, so the sand spreads out with the ring instead of holding still on screen.
  assert.doesNotMatch(shader, /let hold = /);
  assert.doesNotMatch(shader, /beforeNext/);
  assert.match(shader, /const plateInner = 1\.0;/);
  // It moves exactly with the rings from the start, so it starts right outside that ring, not at the disc.
  assert.doesNotMatch(shader, /plateInnerAt|plateDisc/);
  assert.match(renderer, /sandTime < 2 \* designPassSeconds/);
  assert.match(renderer, /createComputePipelineAsync\(\{[\s\S]*?entryPoint: 'sandStep'/);
  assert.match(renderer, /const sandGrains = \d+;/);
  assert.match(renderer, /pass\.setPipeline\(groups\.sand\)/);
  // The bundled program is rebuilt from the edited shader.
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
