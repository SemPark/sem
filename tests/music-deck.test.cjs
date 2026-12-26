const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

test('Music keeps the rotating card navigation and opens a separate track detail', () => {
  const html = readFileSync('index.html', 'utf8');
  const gallery = readFileSync('gallery.js', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.match(html, /class="music-deck-next"/);
  assert.match(html, /class="music-deck-full" href="assets\/sem-music-portfolio\.pdf" data-portfolio-pdf target="_blank"/);
  assert.match(gallery, /function openMusicTile\(index\)/);
  assert.match(gallery, /musicChapter\.cloneNode\(true\)/);
  assert.match(renderer, /item\.style\.setProperty\('--music-card-outline',/);
});

test('narrow and portrait decks keep the renderer, labels and Music PDF placement in sync', () => {
  const css = readFileSync('styles.css', 'utf8');
  const gallery = readFileSync('gallery.js', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const compactDeck = /const compactDeck = matchMedia\('\(max-width: 640px\), \(orientation: portrait\)'\)/;
  assert.match(gallery, compactDeck);
  assert.match(renderer, compactDeck);
  assert.match(css, /@media \(max-width: 640px\), \(orientation: portrait\) \{\s*\.resonance-stage\[data-deck-ready\] \.stage-deck-heading/);
  assert.match(css, /@media \(max-width: 640px\), \(orientation: portrait\) \{\s*\.resonance-stage\[data-deck-ready\] \.music-deck-controls/);
  assert.match(gallery, /function placeMusicPortfolio\(\) \{\s*const parent = !compactDeck\.matches[^\n]*\n\s*\? projectSidebar : musicControls/);
});

test('Music uses existing release artwork and one image for the game soundtrack', () => {
  const html = readFileSync('index.html', 'utf8');
  const artwork = [...html.matchAll(/src="(assets\/music-covers\/[^"]+)"/g)].map(match => match[1]);
  assert.equal(artwork.length, 7);
  assert.equal(new Set(artwork).size, 7);
  for (const file of artwork) assert.ok(readFileSync(file).length > 1000);
  assert.match(html, /data-title="Game Music" data-cover="assets\/music-covers\/rhythm-star-portfolio\.png"/);
  assert.match(html, /src="assets\/music-covers\/rhythm-star-portfolio\.png"[^>]*width="550" height="343"/);
  assert.match(html, /class="music-track-list music-rhythm-list" lang="en"/);
});
