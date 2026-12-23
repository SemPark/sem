const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');

const source = readFileSync('intro-sound.js', 'utf8');
const ranges = Object.fromEntries([...source.matchAll(/^    (\w+): \[([\d.]+), ([\d.]+)\],$/gm)].map(([, name, start, length]) => [name, [Number(start), Number(length)]]));

test('every intro sound has its own stretch of the ambience file', () => {
  assert.deepEqual(Object.keys(ranges), ['open', 'ring0', 'ring1', 'ring2', 'ring3', 'drop0', 'drop1', 'drop2', 'drop3', 'drop4', 'fall', 'touch', 'bed', 'net', 'film', 'rest']);
  let end = 0;
  for (const [start, length] of Object.values(ranges)) {
    assert.ok(start >= end + 0.1, 'a little silence between two');
    end = start + length;
  }
  assert.ok(statSync('assets/intro-ambient-sfx.mp3').size < 1_500_000);
});

test('the sounds are played on moments the scene still announces', () => {
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  for (const cue of ['open', 'ringPass', 'pixelSpark', 'pixelFar', 'signature', 'fall', 'touch', 'webNode', 'film', 'filmStretch']) assert.ok(renderer.includes(`'${cue}'`), cue);
});

test('the intro has no music: it is held at Enter and let in when the home scene arrives or the intro is skipped', () => {
  const gallery = readFileSync('gallery.js', 'utf8');
  assert.match(gallery, /musicHeld = effectsAllowed && !reduceMotion\.matches/);
  assert.match(gallery, /introMusic\.addEventListener\('playing', \(\) => \{\n  if \(musicHeld\) return;/);
  assert.match(gallery, /hasAttribute\('data-captions'\)[^\n]*releaseMusic\(\)/);
  assert.match(gallery, /finishEntry\('skipped'\);\n    if \(!soundStarted\) playBackgroundSound\(\);\n    else releaseMusic\(1\.8\);/);
  assert.match(readFileSync('index.html', 'utf8'), /data-src="assets\/sem-studio-home\.mp3"/);
});

test('the film carries its own cut and reverb, and only the low breath follows it', () => {
  // The recording holds the breath, the drops, the dead stop at the name and the reverb that rings on.
  assert.match(source, /if \(name === 'film'\) endIntro\(0\.4\);/);
  assert.doesNotMatch(source, /name === 'filmStretch'/);
  assert.ok(Math.abs(ranges.film[1] - 12.7) < 0.05, 'it thins away under the sand and the music');
  assert.match(source, /if \(name === 'signature'\) range = ranges\.rest;/);
  assert.match(source, /currentTime \+ \(name === 'signature' \? restDelay : 0\)/, 'it waits until the stop has been heard');
  assert.ok(statSync('assets/film-climb-reverb.mp3').size > 0);
});

test('the home music grows out of the landing sand', () => {
  assert.match(readFileSync('gallery.js', 'utf8'), /introEffects\?\.on\('touch', \(\) => releaseMusic\(landingFadeSeconds\)\);/);
  assert.match(source, /function play\(name, variant, pan, level = 1\) \{\n    listeners\[name\]\?\.\(\);/);
});
