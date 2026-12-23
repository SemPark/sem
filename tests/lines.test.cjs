const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('each story line gathers from its ring as grains and scatters as the ring passes', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(shader, /@group\(1\) @binding\(6\) var<storage, read> lineView: array<vec4f>;/);
  assert.match(shader, /@vertex fn lineVertex/);
  // Grains leave their own ring, land on the lettering as the words clear, and leave with the ring.
  assert.match(shader, /let ringReach = 1\.58 \/ max\(0\.06, mediaPlaneDepth\(f32\(line\)\)\);/);
  assert.match(shader, /let leave = f32\(line\) \* ringPassSeconds \+ ringPassSeconds - 0\.55;/);
  // Grains land left to right in step with the letters, so no letter shows before its turn.
  assert.match(renderer, /const along = Math\.min\(1, Math\.max\(0, \(x - box\.left\) \/ box\.width\)\);/);
  assert.match(renderer, /const lineSweep = \[/);
  assert.match(renderer, /carried \? letterWaits\[k\]\(letter, middle, pace\) : lineLag\[k\] \+ along \* lineSweep\[k\]/);
  assert.match(shader, /let letterStart = f32\(line\) \* ringPassSeconds \+ 0\.6 \+ \(goal\.w - 1\.0\);/);
  // Targets come from the words as the page sets them, character by character, at their settled spacing.
  assert.match(renderer, /function sampleLines\(/);
  assert.match(renderer, /twin\.classList\.add\('is-active', 'is-measuring'\)/);
  assert.match(renderer, /range\.setStart\(node, index\)/);
  // Letters are drawn in the case the page shows them.
  assert.match(renderer, /style\.textTransform === 'uppercase'/);
  // The live line frame follows the spacing as it eases.
  assert.match(renderer, /function frameLines\(/);
  assert.match(renderer, /pass\.setPipeline\(groups\.lines\)/);
  // The words themselves stay in the page for screen readers and as the crisp layer.
  const page = readFileSync('index.html', 'utf8');
  assert.match(page, /class="stage-story-line"/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});

test('the grains of a letter make the very movement the letter makes, one for each ring', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const styles = readFileSync('styles.css', 'utf8');
  const list = (name) => shader.match(new RegExp(`const ${name} = array<f32, 8>\\(([^)]+)\\)`))[1].split(',').map(Number);
  const frames = (name) => [...styles.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))[1].matchAll(/^\s+(\d+)% \{(.*)\}/gm)]
    .map(([, at, body]) => ({ at: at / 100, height: -Number(body.match(/translateY\((?:calc\()?(-?[\d.]+)em/)?.[1] ?? 0), light: body.match(/opacity: ([\d.]+)/)?.[1] }));
  const same = (name, css) => {
    const steps = frames(css);
    const at = list(`${name}At`), height = list(`${name}Height`);
    steps.forEach((step, k) => { assert.equal(at[k], step.at, css); assert.ok(Math.abs(height[k] - step.height) < 1e-6, `${css} ${k}`); });
  };
  same('bounce', 'voice-bounce');
  // A ringing letter is a blur as wide as its swing: the outermost ghosts reach as far as the grains do.
  const string = [...styles.match(/@keyframes ko-string \{([\s\S]*?)\n\}/)[1].matchAll(/^\s+(\d+)% \{ .*text-shadow: 0 (-?[\d.]+)em/gm)];
  assert.equal(string.length, 6);
  string.forEach(([, at, reach], k) => {
    assert.equal(list('stringAt')[k], at / 100);
    assert.ok(Math.abs(list('stringSwing')[k] + Number(reach)) < 1e-6);
  });
  // The last line grows as a whole from the middle, and its grains follow the line's own box.
  assert.match(styles, /@keyframes ko-screen \{\s+0% \{ opacity: 1; transform: scale\(\.35\);/);
  // Meanwhile the projector's lamp catches: the words, their grains and the film flicker by the same light.
  const lamp = [...styles.match(/@keyframes ko-lamp \{([\s\S]*?)\n\}/)[1].matchAll(/(\d+)% \{ opacity: ([\d.]+)/g)];
  const table = (name) => shader.match(new RegExp(`const ${name} = array<f32, 11>\\(([^)]+)\\)`))[1].split(',').map(Number);
  assert.deepEqual(table('lampAt'), lamp.map(([, at]) => at / 100));
  assert.deepEqual(table('lampLight'), lamp.map(([, , light]) => Number(light)));
  assert.match(styles, /animation: ko-lamp 2\.7s linear both/);
  assert.equal(shader.match(/projector\(\)/g).length, 4, 'the film ring, its strips and the grains of the words');
  for (const [css, seconds] of [['ko-string', '2.4'], ['ko-join', '1.25'], ['voice-bounce', '0.8']]) {
    assert.match(styles, new RegExp(`animation: ${css} ${seconds.replace(/^0/, '')}s cubic-bezier\\(\\.3, 0, \\.4, 1\\) both`));
    assert.ok(shader.includes(`since / ${seconds}`), css);
  }
  // Scattered starts: the same golden-angle places as story.js gives the letters, 1.9 times as far out.
  assert.match(readFileSync('story.js', 'utf8'), /const reach = 0\.6 \+ 0\.5 \* \(\(index \* 7\) % 5\) \/ 4;/);
  assert.match(styles, /translate\(calc\(var\(--dx\) \* 1\.9\), calc\(var\(--dy\) \* 1\.9\)\)/);
  assert.match(shader, /let reach = 0\.6 \+ 0\.5 \* \(\(letter \* 7\.0\) % 5\.0\) \/ 4\.0;/);
  // A removed element's computed style is empty, so the size is read before the twin goes.
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.ok(renderer.indexOf('const em = parseFloat(style.fontSize)') < renderer.indexOf('twin.remove()'));
});

test('a leaving letter turns to dust as it fades, and never goes out at once', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const styles = readFileSync('styles.css', 'utf8');
  // WebKit skips a transition that starts as an entrance animation on the same element ends.
  assert.match(styles, /:lang\(ko\) \.stage-story-line\.is-past \{ transition: none; animation: ko-leave /);
  assert.match(styles, /animation: ko-dust [^;]*calc\(var\(--i\) \* 55ms\) both;/);
  assert.match(shader, /letter \* 0\.055, carried\)/);
  // The last line reaches its full size and rests before it leaves: shown 0.6 s in, gone 0.55 s before the pass ends.
  const grows = Number(styles.match(/animation: ko-screen ([\d.]+)s/)[1]);
  assert.ok(grows <= 4.5 - 0.6 - 0.55 - 0.5);
  // The grains stay on the page until the last of them has gone out.
  assert.match(readFileSync('renderer/renderer.js', 'utf8'), /openingSeconds < ringCount \* ringPassSeconds \+ 1\.5;/);
});
