const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const renderer = readFileSync('renderer/renderer.js', 'utf8');
const clickHandling = renderer.slice(renderer.indexOf("    stage.addEventListener('dragstart',"),
  renderer.indexOf('    function stepDeck('));

function scene() {
  const width = 1440, height = 900;
  const bounds = { left: 36, top: 18 };
  const handlers = [];
  const activations = [];
  const attributes = new Set(['data-captions']);
  const about = { closest: (selector) => selector === '.stage-about' ? about : null };
  const stage = {
    dataset: { renderer: 'webgpu', entry: 'skipped' },
    closest: () => null,
    hasAttribute: (name) => attributes.has(name),
    getBoundingClientRect: () => bounds,
    addEventListener: (type, handle, capture) => {
      if (type === 'click') handlers.push({ handle, capture });
    },
  };
  const links = ['Music', 'Websites', 'Video'].map((name) => ({ click: () => activations.push(name) }));
  const state = {
    stage, links, selection: -1, suppressDragClick: false, detailDialog: { open: false },
    holdingOpening: () => ['waiting', 'entering'].includes(stage.dataset.entry),
    viewWidth: width, viewHeight: height, silhouetteStride: 3,
    silhouetteRanges: [], silhouetteVertices: new Float32Array(),
    deckItems: [], hitFigures: [978, 447, 80, 30, 800, 460, 100, 120], figureDepth: [0.7, 0.65, 0.8],
  };

  function show(...meshes) {
    const vertices = [];
    state.silhouetteRanges = links.map((_, index) => {
      const triangles = meshes[index] ?? [];
      const start = vertices.length / 3;
      for (const [x, y, depth] of triangles) vertices.push(2 * x / width - 1, 1 - 2 * y / height, depth);
      return [start, triangles.length];
    });
    state.silhouetteVertices = Float32Array.from(vertices);
  }

  function click(x, y, overrides = {}) {
    const event = {
      target: about, detail: 1, button: 0, clientX: x + bounds.left, clientY: y + bounds.top,
      preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() { this.stopped = true; },
      ...overrides,
    };
    for (const { handle, capture } of handlers) {
      if (capture) handle(event);
      if (event.stopped) return { activations: activations.splice(0), prevented: event.defaultPrevented };
    }
    // The About button's own listener stops bubbling and opens the dialog.
    if (event.target === about) activations.push('About us');
    else for (const { handle, capture } of handlers) if (!capture) handle(event);
    return { activations: activations.splice(0), prevented: event.defaultPrevented };
  }

  runInNewContext(clickHandling, state);
  return { attributes, click, show, state };
}

const neck = [[1200, 440, 0.7], [1305, 446, 0.7], [1210, 470, 0.7]];
const head = [[1305, 439, 0.72], [1350, 458, 0.72], [1319, 485, 0.72]];

test('the visible neck and head take priority over About from the same point', () => {
  const { click, show, state } = scene();
  show([...neck, ...head], []);
  assert.deepEqual(click(978, 447, { target: state.stage }).activations, ['Music']);
  assert.deepEqual(click(1242, 450), { activations: ['Music'], prevented: true });
  assert.deepEqual(click(1331, 461), { activations: ['Music'], prevented: true });
  assert.deepEqual(click(1242, 479).activations, ['About us']);
  assert.deepEqual(click(1331, 406).activations, ['About us']);
});

test('the foreground triangle in the current pose wins when two icons cross the button', () => {
  const { click, show, state } = scene();
  const crossing = [[1210, 470, 0.82], [1305, 446, 0.57], [1200, 440, 0.82]];
  show(neck, crossing);
  assert.deepEqual(click(1242, 450).activations, ['Music']);
  assert.deepEqual(click(1290, 449).activations, ['Websites']);
  state.links[1].inert = true;
  assert.deepEqual(click(1290, 449).activations, ['Music']);
  show([], crossing);
  assert.deepEqual(click(1242, 450).activations, ['About us']);
});

test('the visible surface also wins on the stage and the wider click area still works', () => {
  const { click, show, state } = scene();
  const globe = [[685, 435, 0.65], [800, 440, 0.65], [707, 489, 0.65]];
  const video = [[802, 387, 0.8], [870, 395, 0.8], [837, 449, 0.8]];
  show([], globe, video);
  const target = state.stage;
  assert.deepEqual(click(849, 404, { target }).activations, ['Video']);
  assert.deepEqual(click(710, 460, { target }).activations, ['Websites']);
  assert.deepEqual(click(897, 568, { target }).activations, ['Websites']);
});

test('a drag stays suppressed while keyboard and non-home clicks keep their existing targets', () => {
  const { attributes, click, show, state } = scene();
  show(neck, []);
  state.suppressDragClick = true;
  assert.deepEqual(click(1242, 450), { activations: [], prevented: true });
  assert.deepEqual(click(1242, 450, { detail: 0 }).activations, ['About us']);
  assert.deepEqual(click(1242, 450, { metaKey: true }).activations, ['About us']);
  attributes.add('data-deck');
  assert.deepEqual(click(1242, 450).activations, ['About us']);
  attributes.delete('data-deck');
  state.stage.dataset.entry = 'entering';
  assert.deepEqual(click(1242, 450).activations, ['About us']);
});
