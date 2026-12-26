const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const gallery = readFileSync(require.resolve('../gallery.js'), 'utf8');
const site = 'file:///portfolio/index.html';
const categories = ['music', 'web', 'metaverse', 'apps', 'video'];
const dispatch = (node, type, data = {}) => node.dispatchEvent(
  Object.assign(new Event(type, { cancelable: true }), data),
);

class Element extends EventTarget {
  attributes = new Map();
  elements = new Map();
  children = [];
  dataset = {};
  animations = [];
  scrollTop = 0;

  querySelector(selector) {
    if (['.project-video-frame', '.music-listen-frame'].includes(selector)) return null;
    if (!this.elements.has(selector)) this.elements.set(selector, Object.assign(new Element(), { parentElement: this }));
    return this.elements.get(selector);
  }

  querySelectorAll() { return []; }
  closest() { return null; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  append(child) { child.parentElement = this; }
  replaceChildren(...children) { this.children = children; }
  close() { this.open = false; }
  focus() { this.focused = true; }
  getClientRects() { return []; }
  getBoundingClientRect() { return { width: 0, height: 0 }; }
  getAnimations() { return this.animations; }
  animate() {
    const animation = { cancel() {} };
    this.animations.push(animation);
    return animation;
  }
}

function makeHistory(url, state) {
  const entries = [{ url: 'about:blank', state: null }, { url, state }];
  const pending = [];
  let position = 1;
  return {
    pending,
    get current() { return entries[position]; },
    get length() { return entries.length; },
    get state() { return this.current.state; },
    pushState(state, _, path = this.current.url) {
      const url = new URL(path, this.current.url).href;
      entries.splice(++position, entries.length, { url, state });
    },
    replaceState(state) { this.current.state = state; },
    back() { pending.push(-1); },
    traverse(delta) { position = Math.min(entries.length - 1, Math.max(0, position + delta)); },
  };
}

function openSite({ url = site, state = null, history = makeHistory(url, state), motion = false,
  renderer = 'webgpu', scriptsReady = true, deckReady = true } = {}) {
  const document = new Element();
  const window = new Element();
  window.scrollTo = () => {};
  const entrance = document.querySelector('#entrance');
  const works = document.querySelector('#works');
  const footer = document.querySelector('#collection-footer');
  const stage = entrance.querySelector('.resonance-stage');
  stage.dataset = { entry: 'waiting', renderer };
  const element = () => Object.assign(new Element(), { focus() { document.activeElement = this; } });
  const links = categories.map(category => Object.assign(element(), { hash: '#' + category }));
  stage.querySelectorAll = selector => selector === '[data-stage-category]' ? links : [];
  const tabs = categories.map(category => Object.assign(new Element(), { id: 'tab-' + category }));
  document.querySelectorAll = selector => selector === '[role="tab"]' ? tabs : [];
  document.getElementById = () => new Element();
  document.createElement = () => new Element();
  const location = {
    get hash() { return new URL(history.current.url).hash; },
    get protocol() { return new URL(history.current.url).protocol; },
  };
  const opens = [];
  const testSetup = `
    // Supply the deck DOM and the dialog's presentation while the real handlers own history.
    showPreview = (index, restoreFocus) => {
      if (restoreFocus) stageLinks[previewIndex]?.focus();
      previewIndex = index;
      focusedDeckCard = -1;
      projectLinks.hidden = index === -1;
      projectLinks.removeAttribute('data-music-deck');
      if (index === 0) projectLinks.setAttribute('data-music-deck', '');
      previewWorks = Array.from({ length: index === 0 ? 1 : 4 }, () => new Element());
      projectList.children = Array.from({ length: 4 }, (_, card) => {
        const item = new Element();
        item.firstElementChild = element();
        item.querySelector('.stage-project-title').textContent = 'Card ' + card;
        return item;
      });
      if (index !== -1 && deckReady) stage.setAttribute('data-deck-ready', '');
      else stage.removeAttribute('data-deck-ready');
    };
    openProjectDetail = (index, chapterIndex = 0, returnFocus) => {
      detail.open = true;
      detailIndex = index;
      detailMusicChapter = chapterIndex;
      detailReturnFocus = returnFocus;
      recordOpen(index, chapterIndex);
    };
    stage.addEventListener('entrance:project-jump', ({ detail: index }) => {
      stage.dispatchEvent(new CustomEvent('entrance:project-focus', { detail: index }));
    });
  `;
  const rendererObservers = [];
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(_, { attributeFilter }) {
      if (attributeFilter.includes('data-deck-ready')) rendererObservers.push(this.callback);
    }
  }
  const context = {
    CustomEvent, Element, Event, document, window, history, location, element, deckReady, queueMicrotask,
    recordOpen: (index, chapter) => opens.push([index, chapter]),
    Image: class {}, MutationObserver,
    cancelAnimationFrame() {}, getComputedStyle: () => ({ opacity: 1 }),
    matchMedia: () => Object.assign(new Element(), { matches: !motion }),
  };
  runInNewContext(gallery.replace(/showFromUrl\(\);\s*$/, testSetup + '\nshowFromUrl();'), context);
  const finishScripts = () => dispatch(window, 'DOMContentLoaded');
  if (scriptsReady) finishScripts();

  const click = (target, detail = 1) => dispatch(target, 'click', { button: 0, detail });
  const select = (category, viaKeyboard = false) => {
    const link = links[categories.indexOf(category)];
    if (viaKeyboard) link.focus();
    click(link, viaKeyboard ? 0 : 1);
  };
  const detail = document.querySelector('.project-detail');
  const projectLinks = document.querySelector('#stage-project-links');
  return {
    document, detail, entrance, works, footer, history, links, opens, select, stage, tabs, window, finishScripts,
    projectList: projectLinks.querySelector('.stage-project-artworks'),
    deckHeading: projectLinks.querySelector('.stage-deck-heading'),
    render(value, ready = false) {
      stage.dataset.renderer = value;
      if (ready) stage.setAttribute('data-deck-ready', '');
      else stage.removeAttribute('data-deck-ready');
      rendererObservers.forEach(callback => callback());
    },
    activate: index => dispatch(stage, 'entrance:project-activate', { detail: { index } }),
    focus: index => dispatch(stage, 'entrance:project-focus', { detail: index }),
    click,
    get view() { return history.state?.semShowcase; },
    traverse(delta = history.pending.shift()) {
      const oldHash = location.hash;
      history.traverse(delta);
      dispatch(window, 'popstate');
      if (oldHash !== location.hash) dispatch(window, 'hashchange');
    },
  };
}

test('same-address Back and Forward traverse the detail, selected card, and disc', () => {
  const page = openSite();
  page.stage.dataset.entry = 'entered';
  page.select('video');
  page.focus(1);
  page.focus(2);
  assert.equal(page.history.length, 3);
  page.activate(2);
  assert.equal(page.history.length, 4);
  assert.equal(page.history.current.url, site);
  assert.deepEqual(page.opens, [[2, 0]]);

  page.traverse(-1);
  assert.equal(page.detail.open, false);
  assert.equal(page.view.card, 2);
  assert.equal(page.view.detail, false);
  page.traverse(-1);
  assert.equal(page.history.current.url, site);
  assert.equal(page.stage.dataset.entry, 'entered');
  assert.equal(page.view, undefined);
  assert.equal(page.entrance.hidden, false);

  page.traverse(1);
  assert.equal(page.view.card, 2);
  page.traverse(1);
  assert.equal(page.detail.open, true);
  assert.deepEqual(page.opens, [[2, 0], [2, 0]]);
});

test('Next replaces the detail entry and the screen Back returns to the last project', () => {
  const page = openSite();
  page.select('video');
  page.activate(0);
  page.click(page.detail.querySelector('.project-detail-next'));
  assert.equal(page.history.length, 4);
  assert.equal(page.view.card, 1);
  const back = page.detail.querySelector('.project-detail-close');
  page.click(back);
  page.click(back);
  assert.deepEqual(page.history.pending, [-1]);
  page.traverse();
  assert.equal(page.view.card, 1);
  assert.equal(page.detail.open, false);
  page.click(page.stage.querySelector('.stage-project-close'));
  page.traverse();
  assert.equal(page.history.current.url, site);
  assert.equal(page.view, undefined);
  page.traverse(1);
  page.traverse(1);
  assert.deepEqual(page.opens, [[0, 0], [1, 0], [1, 0]]);
});

test('Music chapter survives reload and Escape closes one history entry', () => {
  const page = openSite();
  page.select('music');
  page.activate(3);
  const reloaded = openSite({ history: page.history });
  assert.deepEqual(reloaded.opens, [[0, 3]]);
  assert.equal(reloaded.stage.dataset.entry, 'skipped');
  dispatch(reloaded.detail, 'cancel');
  reloaded.traverse();
  assert.equal(reloaded.view.card, 3);
  dispatch(reloaded.document, 'keydown', { key: 'Escape' });
  reloaded.traverse();
  assert.equal(reloaded.view, undefined);
  assert.equal(reloaded.history.current.url, site);
});

test('a reloaded deck keeps its saved card through markup fallback and WebGPU startup', () => {
  for (const [category, card] of [[4, 2], [0, 1]]) {
    const page = openSite({ renderer: 'fallback', scriptsReady: false, deckReady: false,
      state: { semShowcase: { category, card, detail: false } } });
    assert.equal(page.view.card, card);
    assert.equal(page.projectList.children.some(item => item.hidden), false);
    assert.equal(page.deckHeading.children.length, 0);

    page.render('pending');
    page.finishScripts();
    page.focus(0);
    assert.equal(page.view.card, card);
    page.render('webgpu', true);
    assert.equal(page.view.card, card);
    assert.equal(page.deckHeading.children[0], 'Card ' + card);
    assert.equal(page.projectList.children.some(item => item.hidden), false);
  }
});

test('a confirmed fallback restores the saved Music card', () => {
  const page = openSite({ renderer: 'fallback', scriptsReady: false, deckReady: false,
    state: { semShowcase: { category: 0, card: 1, detail: false } } });
  assert.equal(page.projectList.children.some(item => item.hidden), false);
  page.finishScripts();
  assert.equal(page.view.card, 1);
  assert.deepEqual(Array.from(page.projectList.children, item => item.hidden), [true, false, true, true]);
});

test('restoring either the deck or detail hides the flat gallery and its footer', () => {
  for (const detail of [false, true]) {
    const page = openSite({ renderer: 'fallback', scriptsReady: false, deckReady: false,
      state: { semShowcase: { category: 4, card: 2, detail } } });
    assert.equal(page.entrance.hidden, false);
    assert.equal(page.works.hidden, true);
    assert.equal(page.footer.hidden, true);
    assert.equal(Boolean(page.detail.open), detail);
  }
});

test('keyboard entry moves focus into the ready deck and Back returns it to the orbit link', () => {
  const page = openSite({ deckReady: false });
  page.select('video', true);
  const link = page.links[4];
  assert.equal(page.document.activeElement, link);
  page.focus(0);
  page.render('webgpu', true);
  assert.equal(page.document.activeElement, page.projectList.children[0].firstElementChild);
  dispatch(page.document, 'keydown', { key: 'Escape' });
  page.traverse();
  assert.equal(page.document.activeElement, link);
});

test('pointer entry and focus changed during loading are left alone', () => {
  for (const keyboard of [true, false]) {
    const page = openSite({ deckReady: false });
    const focused = keyboard ? page.entrance : page.links[4];
    page.document.activeElement = page.links[4];
    page.select('video', keyboard);
    page.document.activeElement = focused;
    page.focus(0);
    page.render('webgpu', true);
    assert.equal(page.document.activeElement, focused);
  }
});

test('an outside tap and renderer dismiss share a single safe Back', () => {
  const page = openSite();
  page.select('music');
  page.click(page.stage);
  dispatch(page.stage, 'entrance:dismiss');
  assert.deepEqual(page.history.pending, [-1]);
  page.traverse();
  assert.equal(page.history.current.url, site);
  assert.equal(page.view, undefined);
});

test('Forward during a fold restores the detail and stale animation completion does not close it', () => {
  const page = openSite({ motion: true });
  page.select('video');
  page.activate(1);
  page.traverse(-1);
  assert.equal(page.detail.hasAttribute('data-folding'), true);
  const oldFold = page.detail.animations.at(-1);
  page.traverse(1);
  oldFold.onfinish();
  assert.equal(page.detail.hasAttribute('data-folding'), false);
  assert.equal(page.detail.open, true);
  assert.deepEqual(page.opens, [[1, 0], [1, 0]]);
});

test('direct hash tabs stay flat and changing hash closes a detail only once', () => {
  const page = openSite({ url: site + '#video', state: { semShowcase: { category: 0, card: 3, detail: true } } });
  assert.equal(page.entrance.hidden, true);
  assert.equal(page.works.hidden, false);
  assert.equal(page.footer.hidden, false);
  assert.equal(page.tabs[4].getAttribute('aria-selected'), 'true');
  assert.deepEqual(page.opens, []);
  page.click(page.tabs[1]);
  assert.equal(page.history.current.url, site + '#web');
  page.detail.open = true;
  let closes = 0;
  page.detail.close = () => { page.detail.open = false; closes++; };
  page.traverse(-1);
  assert.equal(closes, 1);
  assert.equal(page.tabs[4].getAttribute('aria-selected'), 'true');
});
