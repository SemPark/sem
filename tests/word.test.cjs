const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the film light gathers into the signature lettering', () => {
  const shader = readFileSync('renderer/resonance.wgsl', 'utf8');
  const renderer = readFileSync('renderer/renderer.js', 'utf8');
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(shader, /@group\(1\) @binding\(5\) var<storage, read> wordView: array<vec4f>;/);
  assert.match(shader, /@vertex fn wordVertex/);
  // Grains leave the film strips and land on the lettering as the signature appears.
  assert.match(shader, /let landed = start \+ /);
  assert.match(shader, /let angle0 = filmAngles\[strip\]/);
  // Targets are sampled from the signature's own text, so the light lands where the words are.
  assert.match(renderer, /function sampleWord\(/);
  assert.match(renderer, /querySelector\('\.stage-story-name'\)/);
  assert.match(renderer, /pass\.setPipeline\(groups\.word\)/);
  // The grains copy the name's own letter spacing, or they land wider than the name and double it.
  assert.match(renderer, /pen\.letterSpacing = style\.letterSpacing;/);
  // The grains hand the name over: they fade while the crisp name comes in, not long after it.
  assert.match(shader, /let fade = 1\.0 - smoothstep\(21\.6, 22\.4, t\);/);
  // The grains set out only once the last line has gone.
  assert.match(shader, /let start = 20\.1 \+ 0\.4 \* roll\.x;/);
  assert.match(styles, /\.stage-story-signature\.is-active \.stage-story-name \{ transition-delay: \.5s; transition-duration: \.8s; \}/);
  // The name keeps to one line in every browser; Safari sets it a little wider and broke it in two.
  assert.match(styles, /\.stage-story-name \{[^}]*white-space: nowrap;/);
  // The grains measure the inked text, not the name's box: in Safari the text runs past the box
  // and the grains lost both ends. They also wait for the page's fonts, or they copy a fallback.
  assert.match(renderer, /textRange\.selectNodeContents\(name\);/);
  assert.match(renderer, /if \(document\.fonts && document\.fonts\.status !== 'loaded'\) return false;/);
  // The signature has no width cap, so a wider face stays centred instead of spilling right.
  assert.match(styles, /\.stage-story-visual > \.stage-story-signature \{ max-width: none; \}/);
  assert.match(renderer, /wordActive = approaching && !reduced && sandTime > 20\.0 && sandTime < 22\.6;/);
  const sandbox = {};
  require('node:vm').runInNewContext(readFileSync('renderer/resonance-data.js', 'utf8'), sandbox);
  assert.equal(sandbox.resonanceProgram.shader, shader);
});
