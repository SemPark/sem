const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the fourth chapter is quiet dust settling into rings along the tunnel wall', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // The dust follows the disc as the camera brings it closer, measured from the disc's own rim.
  assert.match(shader, /@vertex fn restVertex/);
  assert.match(shader, /let center = project\(vec3f\(frame\.discTransform\.x, topY, 0\.0\)\);/);
  assert.match(shader, /let rim = project\(vec3f\(frame\.discTransform\.x \+ frame\.sculpture\.w \* frame\.discTransform\.y, topY, 0\.0\)\);/);
  // Each grain drifts down onto the nearest groove ring, keeping the words and the fifth ring clear.
  assert.match(shader, /let groove = round\(start \/ restSpacing\) \* restSpacing;/);
  // Each finished line of digits sends a pulse out from the rim; dust settles only once a pulse has passed it.
  assert.match(shader, /fn codeRingDone\(k: u32\) -> f32/);
  assert.match(shader, /let reached = codeRingDone\(0u\) \+ \(start - 1\.0\) \/ pulseSpeed;/);
  assert.match(shader, /let settle = smoothstep\(reached, reached \+ 1\.2, t\);/);
  // Like the web and the games, the dust lies on the tunnel wall, from the fourth ring toward the
  // camera: its rings become hoops around the tunnel and each pulse runs along the wall.
  assert.match(shader, /fn restWall\(direction: vec2f, radius: f32\) -> vec3f/);
  assert.match(shader, /let lane = 4\.0 - restDepthSpan \* \(radius - 1\.08\) \/ 0\.72;/);
  assert.match(shader, /let wall = restWall\(direction, radius\);/);
  // Seen straight down the tunnel, hoops alone look like flat rings. Some dust settles instead onto
  // rails running along the wall, so hoops and rails draw the cylinder as a grid in perspective.
  assert.match(shader, /const restRails = \d+\.0;/);
  assert.match(shader, /let onRail = roll\.z < 0\.4;/);
  assert.match(shader, /const restDepthSpan = 1\.6;/);
  const rest = shader.slice(shader.indexOf('@vertex fn restVertex'), shader.indexOf('\n}\n', shader.indexOf('@vertex fn restVertex')));
  assert.doesNotMatch(rest, /let clearRing = /);
  assert.match(renderer, /const restGrains = \d+;/);
  assert.match(renderer, /pass\.setPipeline\(groups\.rest\)/);
  assert.match(renderer, /restActive = approaching && !reduced && sandTime > 11\.6 && sandTime < 16\.9;/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
