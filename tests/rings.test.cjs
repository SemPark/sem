const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('each ring takes the shape of its chapter', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const main = shader.slice(shader.indexOf('@vertex fn mediaArtVertex'), shader.indexOf('\n}\n', shader.indexOf('@vertex fn mediaArtVertex')));
  // The ring designs live in ringForm, which the vertex calls for the current and the last design.
  const art = shader.slice(shader.indexOf('fn ringForm('), shader.indexOf('\n}\n', shader.indexOf('fn ringForm('))) + main;
  // Games: the ring is an 8-bit circle. Its grains gather into square cells of a grid on the
  // ring's plane, so it reads as pixels, like the pixel letters of its line.
  assert.match(art, /let pixelRing = design == 2\.0;/);
  assert.match(art, /let home = \(floor\(plane \/ pixelCell\) \+ 0\.5\) \* pixelCell;/);
  assert.match(shader, /const pixelCell = 0\.\d+;/);
  // A narrow band, two or three cells deep, so each cell fills into a solid pixel.
  // A chapter's ring design begins as that chapter's background effect begins: the sand, the web's first nodes, the balls, the dust, the film.
  assert.match(shader, /const effectStart = array<f32, 5>\(-0\.25, 3\.6, 7\.9, 11\.8, 16\.0\);/);
  // Every ring on screen, near or far, wears the current chapter's design, and they all change
  // together when the next chapter begins, straight from the old design to the new one without
  // passing through the plain band.
  assert.match(shader, /fn chapterStart\(k: u32\) -> f32/);
  assert.match(main, /if \(time >= chapterStart\(k\)\) \{ design = f32\(k\); \}/);
  assert.match(main, /let shapeStart = chapterStart\(u32\(design\)\);/);
  assert.match(main, /let morph = smoothstep\(shapeStart, shapeStart \+ 0\.8, time\);/);
  assert.match(main, /let prior = ringForm\(design - 1\.0, 1\.0, chapterStart\(u32\(design\) - 1u\)/);
  assert.match(main, /mix\(prior\.plane, fresh\.plane, morph\)/);
  assert.doesNotMatch(shader, /nextStart/);
  assert.doesNotMatch(art, /lineStart/);
  assert.match(art, /let bandScale = mix\(1\.0, select\(select\(select\(1\.0, 0\.45, gridRing\), 0\.3, waveRing\), 0\.4, pixelRing\), shape\);/);
  assert.match(art, /plane = mix\(plane, home \+ inside, shape\);/);
  assert.match(art, /plane = mix\(plane, netPlane, shape\);/);
  assert.match(art, /let pluck = select\(0\.0, shape \* ringDown, waveRing\);/);
  assert.match(art, /let radius = select\(1\.0 \+ band \* bloom \* bandScale \+ shiver, echoRadius, echo\);/);
  // Music: the ring is a plucked string, photographed. It keeps its circle, but between seven
  // still nodes its grains shiver fast across a widening blur, as a vibrating string looks. Each
  // pluck also sends faint echo rings outward, like a ripple. None of it starts before the rings
  // set off, so the ring traced at the entrance stays a clean circle.
  assert.match(art, /let waveRing = design == 0\.0;/);
  assert.match(art, /let pluck = /);
  assert.match(art, /let envelope = pluck \* 0\.\d+ \* abs\(sin\(waveLobes \* theta\)\);/);
  assert.match(art, /let shiver = envelope \* sin\(tau \* \(/);
  assert.doesNotMatch(art, /sin\(waveLobes \* theta\) \* sin\(tau \* 1\.6 \* time\)/);
  // The string's plane stays flat too: spread in depth, the whole ring blurred and hid the nodes.
  assert.match(art, /let depthSpread = mix\(0\.23, select\(select\(select\(0\.23, 0\.03, netRing \|\| gridRing \|\| filmRing\), 0\.03, waveRing\), 0\.02, pixelRing\), shape\);/);
  assert.match(art, /let echo = waveRing && /);
  assert.match(art, /let echoAge = /);
  assert.match(shader, /const waveLobes = \d+\.0;/);
  // Websites: the ring is a net. Most grains gather into bright nodes round the ring and
  // the rest lie on thin links between neighbouring nodes, now and then reaching two or three
  // along. Nodes light one by one as the ring comes in, and a link shows once both ends are lit.
  assert.match(art, /let netRing = design == 1\.0;/);
  assert.match(shader, /const netNodes = \d+\.0;/);
  assert.match(shader, /fn netNode\(k: f32, time: f32\) -> vec2f/);
  assert.match(shader, /fn netLit\(k: f32\) -> f32/);
  assert.match(art, /let netPlane = mix\(head, tail, select\(0\.0, along, onLink\)\) \+ spread \+ across \* crackle;/);
  // The nodes hold still (the turning ring and its sparks are movement enough). Once linked, a few links at a time carry a current: a bright spark
  // darts from end to end, flickering, the line crackling sideways as it passes and glowing
  // behind it, and the node it reaches flashes.
  assert.doesNotMatch(shader, /let drift = 0\.06 \* sin\(/);
  assert.match(art, /let live = onLink && /);
  assert.match(art, /let crackle = /);
  assert.match(art, /let packet = /);
  assert.match(art, /let struck = /);
  assert.doesNotMatch(art, /let runner = fract\(0\.7 \* time/);
  // Apps: the ring is an app icon's design grid, built in depth: circles, a square and two
  // rectangles on layers at different depths, joined by struts, drawn line by line and tilting
  // slowly, so it reads as a structure in space. It is a rest, so the lines stay thin.
  assert.match(art, /let gridRing = design == 3\.0;/);
  assert.match(shader, /fn gridPoint\(part: f32, s: f32\) -> vec3f/);
  assert.match(art, /let tilt = /);
  assert.match(art, /plane = mix\(plane, gridPlane, shape\);/);
  assert.match(art, /let depth = planeDepth \+ form\.spread \* \(r\.w - 0\.5\) \* bloom \+ form\.lift;/);
  assert.doesNotMatch(shader, /loadRing|loadSegments/);
  // Video: the ring is a strip of film. Sprocket rails run along both edges with holes cut
  // out, frames sit between them split by bright frame lines, each frame exposed a little
  // differently, and the strip is pulled round a frame at a time, like film through a gate.
  assert.match(art, /let filmRing = design == 4\.0;/);
  assert.match(shader, /const filmFrames = \d+\.0;/);
  assert.match(art, /let pull = /);
  assert.match(art, /let hole = /);
  assert.match(art, /plane = mix\(plane, filmPlane, shape\);/);
  // The ring keeps moving and keeps its gold.
  assert.match(art, /let theta = orbitAngle \+ 0\.33 \*/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});

test('the shader names nothing with a WGSL reserved word', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  // from, target and patch have each broken the renderer here; the page then falls back.
  const reserved = ['from', 'target', 'patch', 'smooth', 'module'];
  for (const word of reserved) {
    assert.doesNotMatch(shader, new RegExp(`\\b(let|var|const|fn) ${word}\\b`), `"${word}" is reserved in WGSL`);
  }
});

test('two more film rings follow the fifth close behind, each faster than the last', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Drawn as two more rings of grains after the five, without changing the opening's length.
  assert.match(renderer, /const trailRings = 2;/);
  assert.match(renderer, /pass\.draw\(stripVertices, grainsPerRing \* \(ringCount \+ trailRings\)\);/);
  // Each rides a lane a little behind the fifth ring's plane and rushes off harder.
  assert.match(shader, /const trailGap = array<f32, 3>\(0\.0, 0\.35, 0\.7\);/);
  assert.match(shader, /const trailRush = array<f32, 3>\(2\.2, \d\.\d+, \d\.\d+\);/);
  assert.match(shader, /fn mediaRushDepth\(ring: f32, rush: f32\) -> f32/);
  // They are film rings, and their film runs faster too.
  assert.match(shader, /let ring = min\(slot, 4\.0\);/);
  assert.match(shader, /let beat = \(2\.0 \+ 2\.0 \* trail\) \* max\(0\.0, time - shapeStart\);/);
});
