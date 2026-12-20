const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the fifth chapter runs film strips of the earlier chapters down the tunnel wall', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(shader, /@vertex fn filmVertex/);
  // Frames replay the four earlier chapters in turn: sand, web, balls, digits.
  assert.match(shader, /fn filmImage\(p: vec2f, frameIndex: f32\) -> f32/);
  // Four strips at uneven angles, all off the horizontal so the centred words stay clear,
  // each with its own start and pace so the frames never march in step.
  assert.match(shader, /const filmStrips = 4u;/);
  assert.match(shader, /const filmAngles = array<f32, 4>\(/);
  assert.match(shader, /let stripAngle = filmAngles\[strip\];/);
  assert.match(shader, /const filmPace = array<f32, 4>\(/);
  // The disc stays clear: nothing is projected on it.
  assert.doesNotMatch(shader, /fn screenVertex/);
  assert.doesNotMatch(renderer, /groups\.screen/);
  // The film speeds up into streaks before the signature.
  assert.match(shader, /fn filmScroll\(t: f32\) -> f32/);
  assert.match(renderer, /const filmGrains = /);
  assert.match(renderer, /pass\.setPipeline\(groups\.film\)/);
  assert.match(renderer, /filmActive = approaching && !reduced && sandTime > 15\.8 && sandTime < 20\.1;/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
