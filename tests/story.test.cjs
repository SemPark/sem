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
  assert.match(styles, /\.stage-story-signature\.is-active \.stage-story-reach \{ transition-delay: 1\.85s; transition-duration: 1\.2s; \}/);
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

test('a Korean browser tells the opening story in Korean, and others keep English', () => {
  const html = readFileSync('index.html', 'utf8');
  const lines = [...html.matchAll(/class="stage-story-line" data-voice="\w+" data-ko="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(lines, ['마음을 울리는 소리도', '사람이 모이는 공간도', '함께 즐기는 놀이도', '꼭 필요한 도구도', '기억에 남을 장면까지']);
  assert.match(html, /class="stage-story-reach" data-ko="함께 만듭니다">made to resonate</);
  const { localize } = (() => { const g = {}; require('node:vm').runInNewContext(readFileSync('story.js', 'utf8'), { globalThis: g }); return g.portfolioStory; })();
  const make = () => {
    const elements = [{ dataset: { ko: '마음을 울리는 소리도' }, textContent: 'Start with a vibration.' }];
    const story = { lang: '', textContent: '', querySelectorAll: () => elements };
    return { story, elements, document: { querySelector: () => story } };
  };
  const korean = make();
  localize(korean.document, 'ko-KR');
  assert.equal(korean.story.lang, 'ko');
  assert.equal(korean.elements[0].textContent, '마음을 울리는 소리도');
  const english = make();
  localize(english.document, 'en-US');
  assert.equal(english.elements[0].textContent, 'Start with a vibration.');  // Back to English: each element returns to the text it was written with.
  localize(korean.document, 'en');
  assert.equal(korean.story.lang, 'en');
  assert.equal(korean.elements[0].textContent, 'Start with a vibration.');
});

test('the globe in the top right corner switches the language and keeps the choice', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /<button class="stage-language" type="button" aria-label="인트로를 한국어로 보기"><svg[^>]*>.*<\/svg><span class="stage-language-code">EN<\/span><\/button>/);
  // One Skip intro, outside the entry.
  assert.equal(html.match(/class="stage-entry-skip/g).length, 1);
  const story = readFileSync('story.js', 'utf8');
  assert.match(story, /localize\(page, storedLanguage\(\) \?\? globalThis\.navigator\?\.language\)/);
  assert.match(story, /localStorage\?\.setItem\(languageKey, next\)/);
  assert.match(story, /code\.textContent = korean \? 'KR' : 'EN'/);
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /\.portfolio-toolbar \{\n  position: absolute;\n  inset: var\(--toolbar-top\) var\(--toolbar-right\) auto var\(--toolbar-left\);/);
  assert.match(html, /class="portfolio-toolbar-actions"[^>]*aria-label="Sound and language"[\s\S]*?class="stage-sound"[\s\S]*?class="stage-language"/);
  assert.match(styles, /\.stage-intro-skip \{\n  position: absolute;\n  inset: auto max\(12px, env\(safe-area-inset-right\)\) max\(12px, env\(safe-area-inset-bottom\)\) auto;/);
  // Switching during the intro samples the lines again for the particles.
  assert.match(readFileSync('renderer/renderer.js', 'utf8'), /const key = \[view\.width, view\.height, story\?\.lang\]\.join\(\);/);
});

test('Korean lines are set a little smaller, so they read the size of the English ones', () => {
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /\.stage-story:lang\(ko\) \.stage-story-line \{ font-size: calc\(clamp\(28px, min\(3\.6vw, 5\.6vh\), 52px\) \* \.94\); \}/);
  assert.match(styles, /\.stage-story:lang\(ko\) \.stage-story-reach \{ font-style: normal; font-weight: 400; \}/);
});

test('the Korean story keeps each ring\'s type: a serif, and dots for the game line', () => {
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /family=Diphylleia&family=Noto\+Serif\+KR:wght@200\.\.900/);
  assert.match(styles, /font-family: 'SEM Play Dots';\n  src: url\('assets\/fonts\/sem-play-dots\.woff'\)/);
  assert.doesNotMatch(styles, /galmuri/i);
  const story = readFileSync('story.js', 'utf8');
  assert.match(story, /document\.fonts\?\.load\('400 40px "Diphylleia"', text\)/);
  assert.match(story, /document\.fonts\?\.load\("400 32px 'SEM Play Dots'", text\)/);
  assert.match(styles, /\.stage-story:lang\(ko\) \.stage-story-line,\n\.stage-story:lang\(ko\) \.stage-story-reach \{ font-family: Newsreader, 'Diphylleia', 'Noto Serif KR'/);
  assert.match(styles, /\.stage-story:lang\(ko\) \.stage-story-line\[data-voice="play"\] \{\n  font-family: 'SEM Play Dots'/);
});

test('the cut-down game font holds every glyph of the Korean game line', () => {
  const html = readFileSync('index.html', 'utf8');
  const line = html.match(/data-voice="play" data-ko="([^"]+)"/)[1];
  const font = readFileSync('assets/fonts/sem-play-dots.woff');
  assert.equal(font.subarray(0, 4).toString('latin1'), 'wOFF');
  assert.ok(font.length < 4096);
  // The glyph list is checked when the font is cut (진행상황.md); here the line must still be the one it was cut for.
  assert.equal(line, '함께 즐기는 놀이도');
  assert.ok(readFileSync('assets/fonts/sem-play-dots-LICENSE.txt', 'utf8').startsWith('The MIT License'));
});

test('Korean lines move as far and last as long as the English ones, and Enter reads 들어가기', () => {
  const styles = readFileSync('styles.css', 'utf8');
  // Leaving is timed in seconds shared with the grains, so only entrances follow the pace.
  assert.doesNotMatch(styles.replace(/animation: ko-dust [^;]*;/, ''), /calc\(var\(--i\) \* \d+ms(?! \* var\(--pace, 1\))/);
  assert.match(styles, /translateY\(calc\(-\.07em \* var\(--fx, 1\)\)\)/);
  assert.match(styles, /translateY\(calc\(-1\.1em \* var\(--fx, 1\)\)\)/);
  assert.match(styles, /translate\(calc\(var\(--dx\) \* var\(--fx, 1\)\), calc\(var\(--dy\) \* var\(--fx, 1\)\)\)/);
  assert.match(styles, /\.stage-story:lang\(ko\) \.stage-story-line \{ --fx: 1\.25; \}/);
  assert.match(readFileSync('story.js', 'utf8'), /element\.style\.setProperty\('--pace', \(letters\(element\.dataset\.en\) \/ letters\(element\.dataset\.ko\)\)\.toFixed\(2\)\)/);
  assert.match(readFileSync('index.html', 'utf8'), /<button class="stage-entry-enter" type="button" aria-live="polite" data-ko="들어가기">Enter<\/button>/);
});

test('the opening words are near white with a warm light, in every voice', () => {
  const css = require('node:fs').readFileSync('styles.css', 'utf8');
  assert.match(css, /\.stage-story-line \{\s+color: #fffaf0;/);
  assert.match(css, /\.stage-story-name \{\s+color: #fffaf0;/);
  // The afterimage animation ends on the same light as the other lines.
  assert.equal(css.replace(/@keyframes ko-string \{[\s\S]*?\n\}/, '').match(/var\(--line-light\)/g).length, 3);
  // The ringing letters keep that light under their blur at every step.
  assert.equal(css.match(/@keyframes ko-string \{[\s\S]*?\n\}/)[0].match(/, var\(--line-light\); \}/g).length, 6);
});

test('Korean lines share one size and one exit, and each arrives the way of its ring', () => {
  const styles = readFileSync('styles.css', 'utf8');
  const korean = styles.slice(styles.indexOf('/* Every Korean line has one size'), styles.indexOf('/* About us: the stone'));
  assert.match(korean, /\.stage-story:lang\(ko\) \.stage-story-line \{\n  font-size: clamp\(29px, min\(3\.75vw, 5\.9vh\), 56px\);/);
  assert.equal(styles.split('font-size: clamp(29px, min(3.75vw, 5.9vh), 56px);').length, 3, 'the game line has the same size');
  for (const [voice, movement] of [['vibration', 'ko-string'], ['place', 'ko-join']]) {
    assert.match(korean, new RegExp(`data-voice="${voice}"\\]\\.is-active \\.stage-story-glyph \\{\\n  animation: ${movement} `));
  }
  assert.match(korean, /data-voice="stays"\]\.is-active \{ animation: ko-screen /);
  assert.doesNotMatch(korean, /voice-bounce/, 'only the game bounces');
});
