const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const voices = ['vibration', 'place', 'play', 'helps', 'stays'];

test('each story line speaks in the voice of its chapter', () => {
  const page = readFileSync('index.html', 'utf8');
  const styles = readFileSync('styles.css', 'utf8');
  const story = readFileSync('story.js', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const marked = [...page.matchAll(/<p class="stage-story-line" data-voice="(\w+)"[^>]*>/g)].map((match) => match[1]);
  assert.deepEqual(marked, voices);
  // Letters are split at run time, so the page keeps plain sentences.
  assert.match(story, /function splitGlyphs\(/);
  assert.match(story, /stage-story-glyph/);
  // Letters sit inside unbreakable words, so a narrow line breaks between words, never inside one.
  assert.match(story, /stage-story-word/);
  assert.match(styles, /\.stage-story-word \{[^}]*white-space: nowrap;/);
  const rule = (voice) => [...styles.matchAll(new RegExp(`\\.stage-story-line\\[data-voice="${voice}"\\][^{]*\\{[^}]*\\}`, 'g'))].map((m) => m[0]).join('\n');
  // Sand: the weight rings like a struck plate before it settles.
  assert.match(rule('vibration'), /animation: [^;]*voice-resonate/);
  // Web: letters drift in from scattered places and join up, light and quiet.
  assert.match(rule('place'), /var\(--dx\)/);
  // Games: pixel letters drop and bounce into place, like a game screen.
  assert.match(rule('play'), /font-family: 'Pixelify Sans'/);
  assert.match(styles, /family=Pixelify\+Sans:wght@400\.\.700/);
  assert.match(rule('play'), /animation: [^;]*voice-bounce/);
  // Apps: typed a letter at a time behind a caret.
  assert.match(rule('helps'), /animation: [^;]*voice-type/);
  assert.match(rule('helps'), /voice-caret/);
  // Only the line's final letter keeps the blinking caret, not the end of every word.
  assert.match(styles, /\.stage-story-word:last-child \.stage-story-glyph:last-child::after/);
  // Video: the largest line flickers in like film and leaves an afterimage.
  assert.match(rule('stays'), /animation: [^;]*voice-flicker/);
  // The last line clears quickly and the name waits, so the two never sit on top of each other.
  assert.match(styles, /\.stage-story-line\[data-voice="stays"\]\.is-past \{[^}]*transition: opacity \.6s/);
  assert.match(styles, /\.stage-story-signature\.is-active \.stage-story-name \{ transition-delay: \.5s;/);
  // Measuring the settled lettering ignores the entrances.
  assert.match(renderer, /twin\.classList\.add\('is-active', 'is-measuring'\)/);
  assert.match(styles, /\.is-measuring,\s*\.is-measuring \* \{[^}]*animation: none !important;/);
});
