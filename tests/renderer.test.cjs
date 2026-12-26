const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('C++ WebAssembly provides the stable GPU scene and bounded live uniforms', async () => {
  const source = readFileSync('renderer/resonance.wasm');
  const sandbox = {};
  runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.deepEqual(Buffer.from(sandbox.resonanceProgram.wasm, 'base64'), source);
  assert.equal(sandbox.resonanceProgram.shader, readFileSync('renderer/resonance.wgsl', 'utf8'));
  const passes = [];
  const uploads = [];
  const { instance } = await WebAssembly.instantiate(source, {
    gpu: {
      upload_frame(address, length) { uploads.push([address, length]); },
      draw_scene(...args) { passes.push(args); },
    },
  });
  const scene = instance.exports;
  const count = scene.particle_count(1);
  assert.equal(count, 358000);
  const storedCount = scene.particle_data_count(1);
  assert.equal(storedCount, 568000);
  assert.equal(scene.particle_data_count(0), 288000);
  const seeds = new Float32Array(scene.memory.buffer, scene.particles(1), count * 4);
  assert.ok(seeds.every(Number.isFinite));
  const layers = new Map();
  for (let index = 0; index < seeds.length; index += 4) {
    const kind = Math.floor(seeds[index + 3]);
    layers.set(kind, (layers.get(kind) ?? 0) + 1);
    if (kind >= 4) {
      assert.ok(Math.abs(seeds[index]) < 1 && seeds[index + 1] > -0.1
        && seeds[index + 1] < 1.2 && Math.abs(seeds[index + 2]) < 1);
    }
  }
  assert.deepEqual([...layers.values()], [112000, 108000, 68000, 14000, 14000, 14000, 14000, 14000]);
  assert.equal(scene.video_vertex_count(), 517);
  assert.equal(scene.video_triangle_count(), 1002);
  const meshIndices = new Uint32Array(scene.memory.buffer, scene.video_indices(), scene.video_triangle_count() * 3);
  assert.ok(meshIndices.every((index) => index < scene.video_vertex_count()));
  const meshPositions = new Float32Array(scene.memory.buffer, scene.video_positions(), scene.video_vertex_count() * 3);
  const meshX = meshPositions.filter((_, index) => index % 3 === 0);
  assert.ok(Math.abs(Math.max(...meshX) - Math.min(...meshX) - 1.36) < 0.001);
  const videoFrontTiles = new Uint16Array(16);
  let videoBack = 0;
  let videoSides = 0;
  let playGrains = 0;
  let brightSideGrains = 0;
  for (let index = (count - 14000) * 4; index < seeds.length; index += 4) {
    const [x, y, depth, layer] = seeds.subarray(index, index + 4);
    const tone = ((layer - 8) * 1048576) >>> 14;
    if (tone >= 48) {
      if (depth > 0.07 && Math.abs(x) < 0.21) playGrains++;
      else if (Math.abs(depth) < 0.065) brightSideGrains++;
    } else if (depth > 0.06 && Math.abs(x) < 0.45 && y > 0.16 && y < 0.76) {
      const column = Math.floor((x + 0.45) * 4 / 0.9);
      const row = Math.floor((y - 0.16) * 4 / 0.6);
      videoFrontTiles[4 * row + column]++;
    }
    if (depth < -0.06) videoBack++;
    if (Math.abs(depth) < 0.06) videoSides++;
  }
  const meanTileGrains = videoFrontTiles.reduce((sum, count) => sum + count, 0) / videoFrontTiles.length;
  assert.ok(meanTileGrains > 135 && videoFrontTiles.every((count) => Math.abs(count - meanTileGrains) < meanTileGrains * 0.30),
    'The darker body grains cover the whole front face');
  assert.ok(videoBack > 4000 && videoSides > 1750 && playGrains > 850,
    'The real body depth and the brighter play triangle have full coverage');
  assert.ok(brightSideGrains > 400, 'The real side surfaces also carry bright grains');
  const targets = new Float32Array(scene.memory.buffer, seeds.byteOffset + seeds.byteLength,
    (storedCount - count) * 4);
  const positions = new Set();
  for (let index = 0; index < targets.length; index += 4) {
    const category = Math.floor(index / (42000 * 4));
    assert.equal(Math.floor(targets[index + 3]), 4 + category);
    assert.ok(Number.isFinite(targets[index] + targets[index + 1] + targets[index + 2]));
    positions.add(targets[index]);
  }
  assert.ok(positions.size > 100000, 'The added density samples new locations on the same geometry');
  assert.equal(sandbox.resonanceProgram.portraits, undefined);
  const expected = seeds.slice(0, 20);
  assert.equal(scene.particles(1), seeds.byteOffset);
  assert.deepEqual(seeds.slice(0, 20), expected);
  scene.render_frame(2, 1440, 900, 0.7, 5, -0.25, 0.125, 1);
  assert.deepEqual(uploads, [[scene.frame_uniforms(), 48]]);
  assert.deepEqual(passes, [[0, 3, 1, 0], [1, 6, 358000, 0]]);
  const uniforms = new Float32Array(scene.memory.buffer, scene.frame_uniforms(), 12);
  assert.deepEqual([...uniforms.slice(0, 3)], [2, 1440, 900]);
  assert.ok(Math.abs(uniforms[3] - 0.7) < 0.00001);
  assert.deepEqual([...uniforms.slice(4, 7)], [5, -0.25, 0.125]);
  passes.length = 0;
  scene.render_frame(0.2, 1440, 900, 0, 0, 0, 0);
  assert.deepEqual(passes, [[0, 3, 1, 0], [1, 6, 288000, 0]]);
  passes.length = 0;
  scene.render_frame(4, 1440, 900, 0, 0, 0, 0, 1);
  assert.deepEqual(passes, [[0, 3, 1, 0], [1, 6, 358000, 0]]);
  passes.length = 0;
  assert.equal(scene.particle_count(0), 288000);
  scene.render_frame(4, 1440, 900, 0, 0, 0, 0, 0);
  assert.equal(uniforms[4], -1);
  assert.deepEqual(passes, [[0, 3, 1, 0], [1, 6, 288000, 0]]);
  scene.update_frame(-1, 0, 0, 12, -1, -2, 2);
  assert.deepEqual([...uniforms.slice(0, 7)], [0, 1, 1, 1, 0, -1, 1]);
});

test('the same particle IDs are drawn throughout the continuous scene', async () => {
  const draws = [];
  const { instance } = await WebAssembly.instantiate(readFileSync('renderer/resonance.wasm'), {
    gpu: { upload_frame() {}, draw_scene(...draw) { draws.push(draw); } },
  });
  const scene = instance.exports;
  for (const time of [0, 0.6, 1.2, 2, 2.46, 4, 8, 12, 16, 24]) {
    scene.render_frame(time, 1440, 900, 0, 0, 0, 0, 1);
    const frame = new Float32Array(scene.memory.buffer, scene.frame_uniforms(), 12);
    assert.equal(frame[0], Math.fround(time));
    assert.deepEqual(draws.splice(0), [[0, 3, 1, 0], [1, 6, 358000, 0]]);
  }
});

test('the entrance exposes five project links without thumbnail images', () => {
  const page = readFileSync('index.html', 'utf8');
  const entrance = page.match(/<main id="entrance"[\s\S]*?<\/main>/)?.[0];
  assert.ok(entrance);
  assert.match(entrance, /<nav class="stage-navigation" aria-label="Projects">/);
  assert.doesNotMatch(entrance, /<img\b/);
  assert.doesNotMatch(entrance, />SEM Park</);
  for (const [id, label] of Object.entries({ music: 'Music', web: 'Websites', metaverse: 'Games', apps: 'Apps', video: 'Video' })) {
    assert.match(entrance, new RegExp(`href="#${id}"[^>]*>[\\s\\S]*?${label}`));
  }
  assert.doesNotMatch(entrance, /\bListen\b/);
  assert.match(page, /href="assets\/sem-music-portfolio\.pdf" data-portfolio-pdf target="_blank"/);
  assert.doesNotMatch(entrance, /AI Artist|소리를 빛과 공간으로/);
});

test('the overhead camera moves through an isometric angle to the original low view', async () => {
  const { instance } = await WebAssembly.instantiate(readFileSync('renderer/resonance.wasm'), {
    gpu: { upload_frame() {}, draw_scene() {} },
  });
  const scene = instance.exports;
  const cameraAt = (time) => {
    scene.update_frame(time, 1440, 900, 0, 0, 0, 0);
    return [...new Float32Array(scene.memory.buffer, scene.frame_uniforms() + 32, 4)];
  };
  let [height, depth] = cameraAt(0);
  assert.equal(depth, 0);
  assert.ok(height > 0.55 + 2.45 * 3.4);
  const [earlyHeight, earlyDepth] = cameraAt(0.65);
  assert.ok(earlyHeight < height && earlyDepth > depth);
  for (let step = 1; step <= 260; step++) {
    const [y, z, target, focal] = cameraAt(step / 100);
    assert.ok(y <= height && z >= depth && height - y < 1 && z - depth < 1);
    assert.equal(target, Math.fround(0.75));
    assert.ok(focal >= Math.fround(3.4) && focal <= Math.fround(3.7));
    height = y;
    depth = z;
  }
  assert.deepEqual(cameraAt(2.46), [1.69, 7.4, 0.75, 3.7].map(Math.fround));
  assert.deepEqual(cameraAt(2.46), cameraAt(60));
});

test('the menu sets the disc lower, a third of the way up on a phone', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /const narrowMenu = matchMedia\('\(max-width: 640px\)'\);/);
  assert.match(renderer, /const menuDrop = narrowMenu\.matches \? 0\.35 : 0\.12;/);
  assert.match(renderer, /projection\[2\] -= menuDrop \* \(1 - descentBlend\) \* \(1 - deckPose\[0\]\);/);
});

test('desktop home wordmarks follow the orbit and retain accessible category links', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /const showDesktopHomeLabels = desktop\.matches && selection === -1 && leadFocus < 0\.01;/);
  assert.match(renderer, /const showOrbitNames = showDesktopHomeLabels && showLabels && !compactHome\.matches/);
  assert.match(renderer, /const front = iconOrder\[0\];/);
  assert.match(renderer, /const showCompactHomeLabels = compactHome\.matches && selection === -1 && leadFocus < 0\.01;/);
  assert.match(renderer, /showLabels && !link\.inert && !deckWordmark\s+\? resolve \* \(showCompactHomeLabels \|\| \(showDesktopHomeLabels && !showOrbitNames\) \? 1 : labelBlend\) : 0,/);
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /<a href="#music" data-stage-category="1"><span><span class="stage-orbit-name">Music<\/span><\/span><\/a>/);
});

test('on a phone the chosen category sits a third of the way down, above the lowered disc', () => {
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /top: var\(--front-category-top, 35svh\);/);
  assert.match(styles, /transform: translate\(-50%, var\(--front-category-shift, -50%\)\);/);
  assert.match(styles, /--front-category-shift: 0;/);
});



test('the phone category icon is drawn flat, moving and bright like the icons on the disc', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // A 2D canvas, not a GPU pass.
  assert.match(renderer, /const context = preview\.getContext\('2d'\);/);
  assert.doesNotMatch(renderer, /function drawFrontCategory/);
  // Grains add up like the disc's additive grains, and the icon is drawn brighter.
  assert.match(renderer, /glow\[pixel\] \+= opacity \/ 255;/);
  assert.match(renderer, /0\.19 \* shimmer\) \* 1\.7;/);
  // The same swing and leaping grains as the disc icons.
  assert.match(renderer, /const fray = still \? 0 : shimmer \*\* 7 \* \(0\.028 \+ 0\.10 \* high \* high \* \(3 - 2 \* high\)\);/);
  // Scrolling makes it lag and recoil.
  assert.match(renderer, /const pull = 140 \* \(sway\.push - sway\.offset\) - 6 \* sway\.speed;/);
  assert.match(renderer, /\? iconOrder\[0\] : undefined, orbitAngle\);/);
});

test('the phone guitar icon is drawn larger, across most of the width', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(renderer, /const across = index === musicIndex \? 0\.92 : 0\.8;/);
  assert.match(renderer, /button\.toggleAttribute\('data-wide', index === musicIndex\);/);
  assert.match(styles, /\.stage-front-category\[data-wide\] \{ --front-category-width: min\(300px, 74vw\); \}/);
});

test('the phone guitar icon is dimmed to sit level with the others', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /const gain = index === musicIndex \? 0\.6 : 1;/);
  assert.match(renderer, /\* facing \* light \* gain \*/);
});

test('the phone globe icon lifts its bright land', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /const land = globe \? Math\.min\(1, Math\.max\(0, \(tone - 0\.45\) \/ 0\.4\)\) : 0;/);
  assert.match(renderer, /\* gain \* \(1 \+ 0\.8 \* land \* land \* \(3 - 2 \* land\)\);/);
  assert.match(renderer, /splat\(column, line - 1, level \* 0\.7 \* land\);/);
});

test('moving front icon grains cannot wrap around the edges of the transparent canvas', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const dot = renderer.match(/    function dot\(x, y, opacity, tone\) \{[\s\S]*?\n    \}/)?.[0];
  assert.ok(dot);
  const target = { width: 4, height: 3, glow: new Float32Array(12), pale: new Float32Array(12) };
  const paintPoint = runInNewContext(dot + '\n dot;', { target });
  for (const [x, y] of [[4, 0], [-1, 1], [4, 1], [0, -1], [0, 3]]) paintPoint(x, y, 255, 0.5);
  assert.ok(target.glow.every(value => value === 0));
  paintPoint(0, 1, 255, 0.5);
  paintPoint(3, 1, 255, 0.5);
  assert.deepEqual([...target.glow], [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]);
});

test('the home menu opens with Websites in front', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /let orbitAngle = Math\.PI \/ 2 - 2 \* Math\.PI \/ categoryCount;/);
});

test('a flicked home disc coasts on and slows to a stop', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(renderer, /orbitSpin = Math\.max\(-5, Math\.min\(5, spin\)\);/);
  assert.match(renderer, /turnHome\(orbitSpin \* delta\);\n\s+orbitSpin \*= Math\.exp\(-delta \* 3\);/);
  assert.match(renderer, /if \(mode === 'orbit'\) orbitSpin = 0;/);
  // Friction: the fastest flick (5 rad/s) coasts about 5 / 3 rad, some 1.3 icons, before it stops.
  let spin = 5, turned = 0;
  for (let i = 0; i < 600 && spin; i++) { turned += spin / 30; spin *= Math.exp(-3 / 30); if (Math.abs(spin) < 0.03) spin = 0; }
  assert.ok(turned > 1.5 && turned < 1.75, String(turned));
});

test('the big front icon gathers out of a swirl of grains once, inside its canvas', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(source, /const arrival = \{ time: -Infinity, shown: false \};/);
  assert.match(source, /const first = !arrival\.shown && index !== undefined;\n      if \(first\) \{ arrival\.shown = true; arrival\.time = now; \}/);
  assert.match(source, /away = \(1 - progress\) \*\* 3;/);
  assert.match(source, /if \(first && !motion\.matches\) \{\n        label\.animate/);
  assert.doesNotMatch(source, /scatterSeconds/);
});

test('the globe opens on its land, not the Pacific, on the disc and as the big icon', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(source, /const globeLandYaw = -0\.35;/);
  assert.match(source, /const yaw = \(icon\.globe \? globeLandYaw : icon\.yaw\)/);
  assert.match(source, /-turn\(58, spun\)/);
  assert.match(source, /const globeTurn = motion\.matches \? 0 : 2 \* Math\.PI \* \(time - captionTime\) \/ 58;/);
  assert.match(source, /const yaw = index === 1 \? 0\.75 \+ 1\.4 - globeTurn/);
});

test('the first icon gathers on a surface twice as wide, fading in an oval, never a box', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(source, /element\.width = width \* 2;\n        element\.height = height \* 2;/);
  assert.match(source, /pointerEvents: 'none',/);
  assert.match(source, /const oval = Math\.hypot\(drawX \/ across \* 2 - 1, drawY \/ down \* 2 - 1\);/);
  assert.match(source, /wide\.element\.remove\(\);/);
  assert.doesNotMatch(source, /edge \/ 48/);
});

test('every big icon keeps its shape and lights up under a finger', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(source, /const live = !still;/);
  assert.match(source, /const reached = live && touch\.strength > 0\.01 \? touch\.strength : 0;/);
});

test('the icons on the disc carry no lines or round stars, and answer the pointer with light alone', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  // Icons never swell or bulge.
  assert.doesNotMatch(shader, /globeSwell/);
  assert.doesNotMatch(source, /breathe\(/);
  assert.doesNotMatch(source, /iconNet|netEdges|globeNet|iconStar/);
  assert.doesNotMatch(shader, /netEdges|iconNetVertex|iconStar/);
  assert.match(source, /new Float32Array\(mediaOffset \+ 16\)/);
  assert.match(shader, /globeTouch: vec4f,[^\n]*\n\}/);
});

test('light wanders over the icons in both places', () => {
  const source = readFileSync('renderer/renderer.js', 'utf8');
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  // Both places share one path for the wandering light.
  assert.match(source, /0\.68 \* Math\.sin\(moment \* 0\.9\), sweepY = 0\.55 \* Math\.sin\(moment \* 1\.27 \+ 1\)/);
  assert.match(shader, /0\.68 \* sin\(t \* 0\.9\);\n  let up = 0\.55 \* sin\(t \* 1\.27 \+ 1\.0\)/);
});

test('falling grains land in a bed of silk that keeps flowing in an open category', () => {
  assert.match(readFileSync('renderer/renderer.js', 'utf8'), /pass\.draw\(420 \* 56 \* 6\);/);
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  assert.match(shader, /const silkAround = 420u;\nconst silkOut = 56u;/);
  assert.match(shader, /return smoothstep\(5\.2, 7\.6, t\) \* mix\(1\.0, 0\.8, frame\.deckPose\.x\);/);
  assert.match(shader, /if \(p\.y <= 0\.04 \|\| onFloor \|\| intensity <= 0\.0\) \{ return hidden; \}/);
});

test('the outline of the disc is shaded per sample so it does not step', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(shader, /@location\(0\) @interpolate\(linear, sample\) plane: vec2f/);
  assert.match(shader, /const edgeSegments = 256u;/);
  assert.match(source, /pass\.setPipeline\(groups\.sceneEdge\);\n\s+pass\.draw\(\(2 \* 256 \+ 2\) \* 6\);/);
});

test('the opening draws its grains brighter than the disc scene does', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const source = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(shader, /fn openingFragment[^}]+let light = 2\.1 \* glow \/ \(1\.0 \+ 0\.35 \* glow\);/);
  const pipeline = source.slice(source.indexOf('const grainPipeline ='), source.indexOf("'always'", source.indexOf('const grainPipeline =')));
  assert.match(pipeline, /entryPoint: 'openingFragment'/);
});

test('the missing face on the controller gets grains and the count stays the same', async () => {
  const { instance } = await WebAssembly.instantiate(readFileSync('renderer/resonance.wasm'), {
    gpu: { upload_frame() {}, draw_scene() {} },
  });
  const scene = instance.exports;
  const seeds = new Float32Array(scene.memory.buffer, scene.particles(1), scene.particle_data_count(1) * 4);
  const inFace = () => {
    let found = 0, controller = 0;
    for (let o = 0; o < seeds.length; o += 4) {
      if (Math.floor(seeds[o + 3]) !== 6) continue;
      controller++;
      const [x, y, z] = seeds.subarray(o, o + 3);
      if (z > 0.09 && x > 0.6 && x < 0.65 && y > 0.18 && y < 0.3) found++;
    }
    return [found, controller];
  };
  const source = readFileSync('renderer/renderer.js', 'utf8');
  const start = source.indexOf('  function fillController(');
  const fill = require('node:vm').runInThisContext(`(${source.slice(start, source.indexOf('  function createFrontCategory(')).trim()})`);
  const [before, grains] = inFace();
  fill(seeds);
  const [after, same] = inFace();
  assert.equal(same, grains);
  assert.ok(before < 5 && after > 60, `${before} -> ${after}`);
});

test('the large front icon uses the same two golds as the icons on the disc', () => {
  const read = (file) => require('node:fs').readFileSync(file, 'utf8');
  const shader = read('renderer/resonance.wgsl');
  const renderer = read('renderer/renderer.js');
  for (const [name, copy] of [['gold', 'deep'], ['paleGold', 'light']]) {
    const [, red, ...rest] = shader.match(new RegExp(`const ${name} = vec3f\\(([\\d.]+), ([\\d.]+), ([\\d.]+)\\);`));
    const copied = renderer.match(new RegExp(`const ${copy} = \\[([\\d.]+), ([\\d.]+)\\];`)).slice(1);
    assert.equal(Number(red), 1);
    assert.deepEqual(copied.map(Number), rest.map(Number));
  }
});

test('icon grains neither blink behind their neighbours nor jump between pixels', () => {
  const read = (file) => require('node:fs').readFileSync(file, 'utf8');
  const shader = read('renderer/resonance.wgsl');
  // The depth pass stands behind the face, so grains of one face never hide each other.
  assert.match(shader, /if \(depthOnly\) \{[^}]*?depth = renderDepth\(project\(p \+ away \* iconHideDepth \* iconScale\)\.z\);/);
  assert.ok(Number(shader.match(/const iconHideDepth = ([\d.]+);/)[1]) >= 0.04);
  assert.match(shader, /let share = clamp\(iconSpread \* square\(half \/ pixels\), iconLeast, 1\.0\);/);
  // Packed grains are thinned to a fixed subset, so the GPU does not paint every layer.
  assert.match(shader, /let kept = mix\(1\.0, min\(1\.0, iconKeep \* share\), solid\);/);
  // The phone's large icon spreads each grain over the pixels it touches.
  assert.doesNotMatch(read('renderer/renderer.js'), /Math\.round\(drawX\)/);
});

test('the icons on the disc are developed like the large front icon', () => {
  const read = (file) => require('node:fs').readFileSync(file, 'utf8');
  const shader = read('renderer/resonance.wgsl');
  const renderer = read('renderer/renderer.js');
  // Each pixel keeps its brightest grain, so the dense pickguard of the guitar never piles up to white.
  assert.match(renderer, /showCategories \? brightestTarget : additiveTarget/);
  assert.match(renderer, /const brightest = \{ operation: 'max'/);
  // Light past full pales toward the same warm white as the front icon, not to pure white.
  const front = renderer.match(/const full = \[([\d.]+), ([\d.]+)\];/).slice(1).map(Number);
  const disc = shader.match(/const iconFull = vec3f\(1\.0, ([\d.]+), ([\d.]+)\);/).slice(1).map(Number);
  assert.deepEqual(disc, front);
  assert.match(shader, /let past = clamp\(\(light - 1\.0\) \* 0\.6, 0\.0, 1\.0\);/);
  // Flat icons are not shaded by facing, as on the front icon; the globe still is.
  assert.match(shader, /let front = select\(1\.0, smoothstep\(-0\.10, 0\.14, facing\), category == 1u\);/);
});

test('a dark veil keeps the disc from showing grey through the icons', () => {
  const read = (file) => require('node:fs').readFileSync(file, 'utf8');
  assert.match(read('renderer/resonance.wgsl'), /@fragment fn iconVeilFragment\(\)/);
  // Under the grains when icons are drawn one by one, and under all of them while one opens.
  assert.match(read('renderer/renderer.js'), /drawVeil\(index\);\s+pass\.setPipeline\(groups\.icons\);/);
  assert.match(read('renderer/renderer.js'), /iconOrder\.forEach\(drawVeil\);/);
});
