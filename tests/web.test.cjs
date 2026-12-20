const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the second chapter is a faint network riding the third ring', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Nodes and the grains along their links are drawn by one vertex stage on the third ring's plane.
  assert.match(shader, /@group\(1\) @binding\(3\) var<storage, read> webView: array<vec4f>;/);
  assert.match(shader, /@vertex fn webVertex/);
  // The web lies on a tunnel wall just outside the third ring: outer nodes sit nearer the camera.
  assert.match(shader, /fn webWall\(point: vec2f\) -> vec3f/);
  assert.match(shader, /let lane = 2\.0 - webDepthSpan \* \(length\(point\) - 1\.08\) \/ 1\.52;/);
  // It stays outside the third ring and inside the second, so it never meets the first chapter's sand.
  assert.match(shader, /let insideNext = 1\.0 - smoothstep\(limit - 0\.12, limit, reach\);/);
  assert.doesNotMatch(shader, /let depth = mediaPlaneDepth\(2\.0\);/);
  // The network is laid out once, the same every visit, and drawn while its ring is in view.
  assert.match(renderer, /function buildWeb\(/);
  // Every node joins one network (a spanning tree plus a few loops), and the links spread out from one node.
  assert.match(renderer, /\/\/ Prim's spanning tree:/);
  assert.match(renderer, /const hops = /);
  assert.match(renderer, /const webNodes = \d+;/);
  assert.match(renderer, /pass\.setPipeline\(groups\.web\)/);
  assert.match(renderer, /webActive = approaching && !reduced && sandTime > 3\.4 && sandTime < 3 \* designPassSeconds \+ 0\.3;/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});

test('a few links of the background web carry a current, like the ring', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const web = shader.slice(shader.indexOf('@vertex fn webVertex'), shader.indexOf('// The third chapter: two balls of light'));
  // Once a link is drawn, it draws lots every 1.1 s; about one in seven carries a spark that darts
  // out along it, from the node it grew from, flickering and crackling, glowing behind it.
  assert.match(web, /let runner = /);
  assert.match(web, /let spark = /);
  assert.match(web, /let crackle = /);
  assert.match(web, /point = mix\(head, tail, along\) \+ across \* crackle;/);
});
