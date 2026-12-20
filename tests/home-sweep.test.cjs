const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const renderer = readFileSync('renderer/renderer.js', 'utf8');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8,
  `${actual} ≠ ${expected}`);

test('the home orbit advances beyond a partial arc and the disc follows through a full turn', () => {
  const section = renderer.slice(renderer.indexOf('    let orbitAngle ='),
    renderer.indexOf('    function resetSurface()'));
  const start = Math.PI / 2 - 2 * Math.PI / 5;
  const motion = runInNewContext(`const categoryCount = 5; let discSpin = 0; ${section}
    ({ step: turnHome, pose: () => [orbitAngle, discSpin] });`);
  for (let i = 1; i <= 4; i++) {
    motion.step(Math.PI / 2);
    const [orbit, disc] = motion.pose();
    close(orbit, (start + i * Math.PI / 2) % (2 * Math.PI));
    close(disc, (i * Math.PI / 2) % (2 * Math.PI));
  }
  motion.step(-1.9);
  close(motion.pose()[0], start - 1.9);
  close(motion.pose()[1], -1.9);
});

const section = renderer.slice(renderer.indexOf('    function setSculptureRotation('),
  renderer.indexOf('    function appendMeshSilhouette('));
const angles = runInNewContext(`
  const captionTime = 6.82, motion = {matches: false}, pivotHeights = [0.35,0.49,0.49,0.49,0.46], rotationOffset = 0;
  const orbit = new Float64Array(5 * 12);
  ${section}
  (index, age, reduced = false) => {
    motion.matches = reduced;
    setSculptureRotation(index, 4.65 + age, 0);
    return Math.atan2(orbit[index * 12 + 2], orbit[index * 12]);
  };
`);

test('four model fronts have the same left and right local yaw, with the original 14-second rhythm', () => {
  const maxYaw = 18 * Math.PI / 180;
  for (const index of [0, 2, 3, 4]) {
    const actual = [0, 3.5, 7, 10.5, 14].map(age => angles(index, age));
    [0, maxYaw, 0, -maxYaw, 0].forEach((target, i) => close(actual[i], target));
    close(angles(index, 3.5, true), 0);
  }
  // Placement must face the camera without adding a second, one-sided yaw on top.
  assert.match(renderer, /: meshes\[index\] \? facing\s*\n/);
  assert.match(renderer, /turnHome\(Math\.max\(0, orbitTime - lastOrbitTime\) \* 0\.035\)/);
});

test('the website globe keeps its distinct reverse spin, from its land when the names appear', () => {
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const names = captionAge => angles(1, 6.82 - 4.65 + captionAge);
  close(wrap(names(0) - 2.15), 0);
  close(wrap(names(14.5) - 2.15 + Math.PI / 2), 0);
  close(wrap(names(29) - 2.15 + Math.PI), 0);
  close(wrap(names(58) - 2.15), 0);
  close(wrap(angles(1, 14.5, true) - 2.15), 0);
});
