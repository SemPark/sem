const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const styles0 = () => readFileSync('styles.css', 'utf8');

const lines = [
  'Start with a vibration.',
  'Give it an address.',
  'Make it playable.',
  'Put it in every hand.',
  'Keep it in every frame.',
];

test('the ring story tells one sentence across five rings, then signs', () => {
  const page = readFileSync('index.html', 'utf8');
  const story = page.match(/<div class="stage-story"[\s\S]*?<!-- \/stage-story -->/)?.[0];
  assert.ok(story, 'The stage holds the ring story');
  const shown = [...story.matchAll(/<p class="stage-story-line"[^>]*>([^<]+)<\/p>/g)].map((match) => match[1]);
  assert.deepEqual(shown, lines);
  assert.match(story, /class="stage-story-signature"/);
  assert.match(story, /SEM <em>studio<\/em>/);
  assert.doesNotMatch(story, /Park/, 'The signature names the studio, not the person');
  assert.match(story, /made to resonate/);
  // Screen readers hear the whole sentence once instead of five fragments.
  assert.match(story, /class="stage-story-spoken"/);
  assert.match(story, /<div class="stage-story-visual" aria-hidden="true">/);
  assert.ok(page.indexOf('src="story.js"') > -1 && page.indexOf('src="story.js"') < page.indexOf('src="renderer/renderer.js"'));
});

test('each ring line waits for its ring to settle and leaves before the next', () => {
  const sandbox = {};
  runInNewContext(readFileSync('story.js', 'utf8'), sandbox);
  const { beat } = sandbox.portfolioStory;
  const timing = { lead: 0.9, pass: 4, count: 5, hold: 4 };
  assert.equal(beat(0, timing), '');
  assert.equal(beat(0.9 + 0.3, timing), '', 'The first ring settles before its line');
  for (let ring = 0; ring < 5; ring++) {
    const start = 0.9 + ring * 4;
    assert.equal(beat(start + 1, timing), String(ring));
    assert.equal(beat(start + 3.2, timing), String(ring));
    assert.equal(beat(start + 3.8, timing), '', 'A line clears before the next ring arrives');
  }
  // The last line is wholly gone before the signature begins.
  assert.equal(beat(0.9 + 20 + 0.2, timing), '');
  assert.equal(beat(0.9 + 20 + 0.6, timing), '');
  assert.equal(beat(0.9 + 20 + 1.0, timing), 'signature');
  assert.equal(beat(0.9 + 20 + 2.5, timing), 'signature');
  assert.equal(beat(0.9 + 20 + 2.7, timing), '', 'The signature leaves 1.4 s before the hold ends');
});

test('the rings pass slowly enough to read each line', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  // Slowed from four seconds so each line has time for its own typographic entrance.
  assert.match(renderer, /const ringPassSeconds = 4\.5;/);
  // The signature holds long enough for the name and the line under it to be read in full.
  assert.match(renderer, /const overheadHoldSeconds = 7\.4;/);
  // The signature is wholly gone (1.2 s fade) before the hold ends and the sand falls.
  assert.match(styles0(), /transition: opacity 1\.2s ease, filter 1\.2s ease;/);
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /\.stage-story-signature\.is-active \.stage-story-reach \{ transition-delay: \.9s; transition-duration: 1\.2s; \}/);
  const sandbox = {};
  runInNewContext(readFileSync('story.js', 'utf8'), sandbox);
  const timing = { lead: 0.9, pass: 4.5, count: 5, hold: 7.4 };
  const end = 0.9 + 4.5 * 5;
  // Shown from 0.9 s after the last ring; the line under the name is in full by 0.9 + 2.1 s and
  // stays 3 s more; it leaves with time to fade before the hold ends.
  assert.equal(sandbox.portfolioStory.beat(end + 0.9 + 2.1 + 2.9, timing), 'signature');
  assert.equal(sandbox.portfolioStory.beat(end + 7.4 - 1.3, timing), '');
  assert.match(renderer, /portfolioStory/);
});

test('a story line keeps its line breaks while its letter spacing eases', () => {
  const styles = require('node:fs').readFileSync('styles.css', 'utf8');
  // The longer lines wrapped at the wide starting spacing and jumped to one line as it narrowed.
  const line = styles.match(/\.stage-story-line \{[^}]*\}/)?.[0] ?? '';
  assert.match(line, /white-space: nowrap;/);
  assert.match(line, /max-width: none;/);
  // On a narrow screen the line breaks on purpose, so its spacing holds still there.
  const narrow = styles.match(/@media \(max-width: 600px\) \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.match(narrow, /\.stage-story-line,\s*\.stage-story-line\.is-active \{[^}]*letter-spacing: -\.01em;/);
});

test('a story line stays readable over the particles', () => {
  const styles = require('node:fs').readFileSync('styles.css', 'utf8');
  const line = styles.match(/\.stage-story-line \{[^}]*\}/)?.[0] ?? '';
  // Set in the signature's serif, large enough to read at a glance, and lifted off the grains
  // behind it by a dark halo.
  const size = line.match(/font: (\d+) clamp\((\d+)px, min\([^)]*\), (\d+)px\)\/[\d.]+ Newsreader/);
  assert.ok(size, 'the line sets the serif with a size clamped to the viewport');
  assert.ok(Number(size[1]) >= 400, 'the line is not hairline thin');
  assert.ok(Number(size[2]) >= 28, 'the smallest size is at least 28px');
  assert.doesNotMatch(line, /text-transform: uppercase/);
  assert.match(line, /text-shadow: /);
});

test('a line grows as it fades, the moment it clears', () => {
  const sandbox = {};
  runInNewContext(readFileSync('story.js', 'utf8'), sandbox);
  const { show } = sandbox.portfolioStory;
  const classes = () => {
    const set = new Set();
    return { set, toggle: (name, on) => (on ? set.add(name) : set.delete(name)) };
  };
  const lines = Array.from({ length: 5 }, () => ({ classList: classes() }));
  const story = { dataset: {}, querySelectorAll: () => lines, querySelector: () => null };
  show(story, '1');
  assert.ok(lines[1].classList.set.has('is-active'));
  // Between lines the line that just cleared is already leaving, not waiting for the next one.
  show(story, '');
  assert.ok(!lines[1].classList.set.has('is-active'));
  assert.ok(lines[1].classList.set.has('is-past'));
  assert.ok(!lines[2].classList.set.has('is-past'));
  show(story, '2');
  assert.ok(lines[1].classList.set.has('is-past') && lines[2].classList.set.has('is-active'));
  const styles = readFileSync('styles.css', 'utf8');
  const past = styles.match(/\.stage-story-line\.is-past \{[^}]*\}/)?.[0] ?? '';
  const grow = Number(past.match(/transform: scale\(([\d.]+)\)/)?.[1]);
  assert.ok(grow >= 1.5, 'the leaving line grows clearly toward the viewer');
});
