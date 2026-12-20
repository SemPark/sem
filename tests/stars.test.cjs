const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('a faint cylinder of stars streams past through the whole opening at ring speed', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Stars sit on a tunnel wall outside the rings and ride the same plane clock as the rings.
  assert.match(shader, /@vertex fn starVertex/);
  assert.match(shader, /let depth = mediaPlaneDepth\(lane\);/);
  assert.match(shader, /const starTint = vec3f\(/);
  // Dimmer through the fourth chapter's rest, with streaks at the entry and the finale.
  assert.match(shader, /let rest = smoothstep\(11\.6, 12\.4, t\) \* \(1\.0 - smoothstep\(16\.0, 16\.8, t\)\);/);
  assert.match(renderer, /const starCount = \d+;/);
  // Stars never streak: the film rings carry the speed at the end. They dim through the web too.
  assert.doesNotMatch(shader, /let burst = /);
  assert.match(shader, /let trail = select\(0\.0, 1\.0, tail == 0\.0\);/);
  assert.match(shader, /\(1\.0 - 0\.3 \* max\(rest, web\)\)/);
  // Most stars are faint specks and a few are clear, as in a quiet night sky.
  assert.match(shader, /let glow = 0\.15 \+ 0\.85 \* roll\.w \* roll\.w \* roll\.w;/);
  assert.match(renderer, /pass\.setPipeline\(groups\.stars\)/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
