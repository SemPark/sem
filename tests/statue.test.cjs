const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const sandbox = {};
runInNewContext(readFileSync('renderer/statue.js', 'utf8'), sandbox);
const statue = sandbox.resonanceStatue;

test('the figure on its head takes four forms in turn and comes round again', () => {
  assert.equal(statue.forms.length, 4);
  const seen = [];
  let before = -1;
  for (let t = 0; t < 40; t += 0.05) {
    const { from, to, progress } = statue.formAt(t);
    assert.equal(to, (from + 1) % 4);
    assert.ok(progress >= 0 && progress < 1.0001);
    if (from !== before) { seen.push(from); assert.ok(progress < 0.05, 'each form starts settled'); }
    before = from;
  }
  assert.deepEqual(seen.slice(0, 5), [0, 1, 2, 3, 0]);
});

test('one set of grains holds all four forms, and the glasses keep their shape through them', () => {
  const grains = statue.buildGrains();
  assert.equal(grains.length, statue.grainCount * 16);
  assert.ok(statue.grainCount < 12000, 'light enough for a phone');
  assert.ok(grains.every(Number.isFinite));
  let changed = 0;
  for (let i = 0; i < statue.grainCount; i++) {
    const forms = [0, 1, 2, 3].map((form) => grains.slice((i * 4 + form) * 4, (i * 4 + form) * 4 + 4).join());
    if (new Set(forms).size > 1) changed++;
  }
  assert.equal(changed, 4600, 'only the grains on its head change');
});

test('the figure stays inside the right edge on phones, tablets and wide screens', () => {
  for (const [width, height] of [[320, 568], [390, 664], [667, 375], [820, 1106], [1280, 800], [1920, 1080]]) {
    const { size, x } = statue.placeFigure(width, height, height * 0.6);
    assert.ok(x + size * 0.33 <= width && x > width * 0.6, `${width}x${height}`);
  }
});

test('the touch figure stands within the floor wave in portrait and landscape', () => {
  for (const [width, height, scale] of [[320, 568, 42], [390, 844, 52], [667, 375, 43], [820, 1180, 82], [1180, 820, 78]]) {
    const spot = { compact: true, scale, z: -3.4, waveReach: 5.05 };
    const floorY = height * 0.6;
    const { x, y, size } = statue.placeFigure(width, height, floorY, spot);
    assert.ok(Math.hypot((x - width / 2) / scale, spot.z) <= spot.waveReach + 1e-9);
    assert.ok(x + size * 0.36 <= width);
    assert.ok(Math.abs(y + size * (0.884 - 0.5) - floorY) < 1e-9);
  }
});

test('the picture is traced once, away from the frames that follow, and drawn into the scene behind the icons', () => {
  const source = readFileSync('renderer/statue.js', 'utf8');
  assert.match(source, /if \(!coming && ready\?\.size !== size/);
  assert.doesNotMatch(source, /assets\/|\.png|\.webp|\.glb/);
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const stands = renderer.indexOf('statue?.drawInScene(pass)');
  assert.ok(stands > renderer.indexOf('pass.setPipeline(groups.silkSheet)') && stands < renderer.indexOf('pass.setPipeline(groups.iconDepth)'));
  assert.ok(renderer.indexOf('statue?.drawOpened(pass)') > renderer.indexOf('pass.setPipeline(groups.projectLinks)'));
  assert.match(readFileSync('scripts/build-static.mjs', 'utf8'), /renderer\/statue\.js/);
});

test('About us opens a labelled dialog in both languages', () => {
  const page = readFileSync('index.html', 'utf8');
  assert.match(page, /<button class="stage-about"[^>]*aria-haspopup="dialog"[^>]*hidden><span>About us<\/span>/);
  assert.match(page, /<dialog class="about-panel" aria-labelledby="about-title">/);
  // The bar with the logo, sound and language stays while it is open.
  assert.match(readFileSync('renderer/statue.js', 'utf8'), /bar\.cloneNode\(true\)/);
  assert.equal((page.match(/<dialog class="about-panel"[\s\S]*?<\/dialog>/)[0].match(/data-ko="/g) ?? []).length, 4);
});

test('the figure stands in the scene: planted at home, afloat when opened, with its grains always moving', () => {
  const source = readFileSync('renderer/statue.js', 'utf8');
  assert.match(source, /\* 0\.035 \* float, 1 - ease, awayX \/ awayLength, awayY \/ awayLength/);
  assert.match(source, /const float = still \? 0 : ease;/, 'no hovering at home or without motion');
  // The same flash the disc's icons have.
  const flash = 'pow(max(0.0, sin(t * (1.3 + 2.2 * fract(phase * 17.0)) + phase * 90.0)), 40.0)';
  assert.ok(source.includes(flash) && readFileSync('renderer/resonance.wgsl', 'utf8').includes(flash));
});

test('the scene lights the figure: no lamp of its own, and the same stone, floor light and noise', () => {
  const source = readFileSync('renderer/statue.js', 'utf8');
  const scene = readFileSync('renderer/resonance.wgsl', 'utf8');
  for (const shared of [
    'vec3f(0.102, 0.121, 0.128)', 'vec3f(1.0, 0.66, 0.38)', 'vec3f(0.17, 0.26, 0.28)',
    '1.05 * sin(angle * 3.0 + 0.9 * sin(angle * 2.0 - t * 0.17) + t * 0.16)',
    '0.42 * sin(angle * 7.0 - t * 0.33) + 0.16 * sin(angle * 16.0 + t * 0.4)',
  ]) {
    const plain = (text) => text.replace(/\s+/g, '');
    assert.ok(plain(source).includes(plain(shared)) && plain(scene).includes(plain(shared)), shared);
  }
  const traced = source.slice(source.indexOf('fn traceStone'), source.indexOf('The finished picture'));
  assert.doesNotMatch(traced, /\bcolor\b|\blamp\b|lampColor|discColor/i, 'the kept picture holds no light');
});

test('it stands whole on the floor, covered by the disc in front of it, and its glasses never shine', () => {
  const source = readFileSync('renderer/statue.js', 'utf8');
  assert.match(source, /depthCompare: 'less-equal'/);
  assert.doesNotMatch(source, /depthCompare: [^\n]*'always'/);
  assert.match(source, /shine \* \(0\.75 \* twinkle/);
  const grains = statue.buildGrains();
  for (let i = 4600; i < statue.grainCount; i++) assert.ok(grains[i * 16 + 3] <= 0.8);
});
