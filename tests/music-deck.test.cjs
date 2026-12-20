const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const assert = require('node:assert/strict');
test('Music exposes each existing Canva chapter to the rotating deck while keeping gesture navigation', () => {
  const html = readFileSync('index.html', 'utf8');
  const gallery = readFileSync('gallery.js', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  assert.equal((html.match(/class="music-case-section"/g) || []).length + 1, 8);
  assert.match(gallery, /template\.content\.querySelectorAll\('\.music-case-section'\)/);
  assert.match(gallery, /musicChapter\.cloneNode\(true\)/);
  assert.match(renderer, /deckItems = projectList \? \[\.\.\.projectList\.children\]/);
  assert.match(html, /class="music-deck-next"/);
});

test('Music chapter thumbnails open only the corresponding existing section', () => {
  const gallery = readFileSync('gallery.js', 'utf8');
  assert.ok(gallery.includes('function openMusicTile('));
  assert.ok(gallery.includes('if (musicChapter)'));
  assert.ok(gallery.includes("study?.content.querySelectorAll('.music-case-section')[chapterIndex - 1]"));
  for(let n=2;n<=8;n++) assert.ok(readFileSync('assets/music-chapter-0'+n+'.svg','utf8').startsWith('<svg'));
});
