const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the third chapter is pixel balls bouncing between the fourth and third rings', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Each cell is a square pixel made of a four-by-four patch of grains on the fourth ring's plane.
  assert.match(shader, /@group\(1\) @binding\(4\) var<storage, read> playView: array<vec4f>;/);
  assert.match(shader, /@vertex fn playVertex/);
  // The band lies on a tunnel wall: its inner edge far down the tunnel, its outer edge near the camera.
  assert.match(shader, /fn playWall\(point: vec2f\) -> vec3f/);
  assert.match(shader, /let lane = 3\.0 - playDepthSpan \* \(length\(point\) - 1\.08\) \/ 0\.47;/);
  assert.match(shader, /let homeDepth = mediaPlaneDepth\(3\.0\);/);
  assert.match(shader, /let insideNext = 1\.0 - smoothstep\(limit - 0\.08, limit, reach\);/);
  // The balls move on the page, snapping to cells and leaving a short pixel trail.
  assert.match(renderer, /function stepPlay\(/);
  // Two balls of light with soft trails; every bounce throws a burst of square pixel sparks.
  assert.match(renderer, /const playBalls = 2;/);
  assert.doesNotMatch(renderer, /playBlocks|strikeBlock|playFrame/);
  // The balls bounce only on the far part of the wall, which stays on screen through the chapter:
  // the near part rushes past the camera with the rings.
  assert.match(renderer, /ball\.radius > 1\.38 && ball\.swing > 0/);
  // The balls glow gold like everything else rather than burning white.
  const head = Number(renderer.match(/playCells\.set\(\[x\(\), y\(\), ([\d.]+) \* appear/)?.[1]);
  const gain = Number(shader.match(/let strength = ([\d.]+) \* cell\.z/)?.[1]);
  assert.ok(head * gain <= 2.4, 'the ball head stays below white');
  assert.match(renderer, /const playSparks = \d+;/);
  assert.match(renderer, /function sparkAt\(/);
  assert.doesNotMatch(renderer, /const playCell = /);
  assert.match(renderer, /pass\.setPipeline\(groups\.play\)/);
  assert.match(renderer, /playActive = approaching && !reduced && sandTime > 7\.6 && sandTime < 4 \* designPassSeconds \+ 0\.3;/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
