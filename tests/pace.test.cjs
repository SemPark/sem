const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the chapters keep their timing when the rings pass faster or slower', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Chapter schedules are written in design seconds against a four-second ring pass.
  assert.match(shader, /const designPassSeconds = 4\.0;/);
  assert.match(shader, /return \(frame\.media\.x - ringLeadSeconds\) \* designPassSeconds \/ ringPassSeconds;/);
  assert.match(renderer, /const designPassSeconds = 4;/);
  assert.match(renderer, /const sandTime = openingSeconds \* designPassSeconds \/ ringPassSeconds;/);
  // Motion stepped on the CPU runs on the same clock.
  assert.match(renderer, /stepPlay\(sandTime, Math\.min\(designDelta, 1 \/ 30\)\)/);
  // The story lines follow the page's words, which run in real seconds.
  assert.match(shader, /fn openingTime\(\) -> f32/);
  // Every chapter pipeline runs on that clock, so each must be given the ring pass.
  for (const call of renderer.match(/grainPipeline\('\w+', \{[^}]*\}/g)) {
    assert.match(call, /ringPassSeconds/, call);
  }
  // No chapter window is written against the live ring pass.
  assert.doesNotMatch(renderer, /sandTime < \d \* ringPassSeconds/);
});

test('each ring rushes away once it has framed the view, by its chapter\'s strength', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const plane = shader.slice(shader.indexOf('fn mediaRushDepth'), shader.indexOf('// The third ring (games) is drawn'));
  // Strong, weak, medium, rest, strongest: how hard each ring speeds off after framing.
  assert.match(shader, /const passRush = array<f32, 5>\(0\.\d+, 0\.\d+, 0\.\d+, 0\.\d+, \d\.\d+\);/);
  // Planes move steadily until they frame the view, then gather speed. The chapters' effects use
  // the same planes, so they rush off with their ring and nothing comes apart.
  assert.match(plane, /let past = max\(0\.0, \(framingDepth - base\) \/ spacing\);/);
  assert.match(plane, /return base - spacing \* rush \* square\(past\);/);
});
