// The sentence told across the five opening rings, then the signature.
(() => {
  // A line waits for its ring to settle into the frame and leaves before the next one arrives.
  const settle = 0.6;
  const clear = 0.55;
  // The signature waits until the last line has wholly faded.
  const signatureDelay = 0.9;
  // It leaves 1.4 s before the hold ends, so it has wholly faded before the sand falls.
  const signatureClear = 1.4;

  function beat(time, { lead, pass, count, hold }) {
    for (let ring = 0; ring < count; ring++) {
      const start = lead + ring * pass;
      if (time >= start + settle && time < start + pass - clear) return String(ring);
    }
    const end = lead + count * pass;
    if (time >= end + signatureDelay && time < end + hold - signatureClear) return 'signature';
    return '';
  }

  function show(story, current) {
    if (!story || story.dataset.beat === current) return;
    const previous = story.dataset.beat;
    story.dataset.beat = current;
    const index = current === '' || current === 'signature' ? (current ? Infinity : -1) : Number(current);
    // The line that just cleared leaves at once, growing as it fades, the way its ring passes.
    const leaving = current === '' && /^\d+$/.test(previous ?? '') ? Number(previous) : -1;
    story.querySelectorAll('.stage-story-line').forEach((line, lineIndex) => {
      line.classList.toggle('is-active', lineIndex === index);
      line.classList.toggle('is-past', (index !== -1 && lineIndex < index) || lineIndex <= leaving);
    });
    story.querySelector('.stage-story-signature')?.classList.toggle('is-active', current === 'signature');
  }

  // Each letter of a line gets its own span, so a chapter can move its letters one by one. Letters
  // sit inside an unbreakable word and spaces stay plain text, so a line breaks only between words.
  // Scattered starting places follow the golden angle, spread evenly without looking ordered.
  function splitGlyphs(line) {
    if (line.querySelector('.stage-story-glyph')) return;
    const text = line.textContent;
    line.textContent = '';
    const middle = (text.replaceAll(' ', '').length - 1) / 2;
    let index = 0;
    let word = null;
    for (const character of text) {
      if (character === ' ') {
        line.append(' ');
        word = null;
        continue;
      }
      if (!word) {
        word = document.createElement('span');
        word.className = 'stage-story-word';
        line.append(word);
      }
      const glyph = document.createElement('span');
      glyph.className = 'stage-story-glyph';
      glyph.textContent = character;
      const angle = index * 2.399963;
      const reach = 0.6 + 0.5 * ((index * 7) % 5) / 4;
      glyph.style.setProperty('--i', index);
      glyph.style.setProperty('--c', Math.abs(index - middle));
      glyph.style.setProperty('--dx', `${(Math.cos(angle) * reach).toFixed(2)}em`);
      glyph.style.setProperty('--dy', `${(Math.sin(angle) * reach).toFixed(2)}em`);
      word.append(glyph);
      index++;
    }
  }

  // The story is told in Korean (data-ko) or English, the text each element was written with, which
  // it keeps in data-en. The studio's name stays as it is. A line is split into letters again.
  function localize(document, language) {
    const story = document.querySelector('.stage-story');
    if (!story) return;
    const korean = /^ko\b/i.test(language ?? '');
    story.lang = korean ? 'ko' : 'en';
    story.querySelectorAll('[data-ko]').forEach((element) => {
      element.dataset.en ??= element.textContent;
      element.textContent = korean ? element.dataset.ko : element.dataset.en;
      if (!element.classList?.contains('stage-story-line')) return;
      splitGlyphs(element);
      // Fewer Korean letters take the English line's time: each waits as long as the English letters
      // it stands for, so a wave or a typed line lasts as long in either language.
      const letters = (text) => text.replace(/\s/g, '').length;
      if (korean) element.style.setProperty('--pace', (letters(element.dataset.en) / letters(element.dataset.ko)).toFixed(2));
      else element.style.removeProperty('--pace');
    });
    // The entry's own words follow the story's language.
    document.querySelectorAll?.('.stage-entry [data-ko]').forEach((element) => {
      element.dataset.en ??= element.textContent;
      element.textContent = korean ? element.dataset.ko : element.dataset.en;
      element.lang = korean ? 'ko' : 'en';
    });
    if (!korean) return;
    // Fetch the Korean faces now, during the entry, so the first line is not set in a fallback.
    const text = story.textContent;
    document.fonts?.load('400 40px "Diphylleia"', text).catch(() => {});
    document.fonts?.load("400 32px 'SEM Play Dots'", text).catch(() => {});
  }

  // The globe in the corner switches the language. A choice is kept for the next visit; until one is
  // made, the browser's language decides.
  const languageKey = 'sem-story-language';
  function storedLanguage() {
    try { return globalThis.localStorage?.getItem(languageKey); } catch { return null; }
  }
  function offerLanguage(document) {
    const button = document.querySelector('.stage-language');
    const story = document.querySelector('.stage-story');
    if (!button || !story) return;
    const korean = story.lang === 'ko';
    const code = button.querySelector('.stage-language-code');
    if (code) code.textContent = korean ? 'KR' : 'EN';
    button.setAttribute('aria-label', korean ? 'Tell the intro in English' : '인트로를 한국어로 보기');
  }

  const page = globalThis.document;
  if (page) {
    localize(page, storedLanguage() ?? globalThis.navigator?.language);
    page.querySelectorAll('.stage-story-line').forEach(splitGlyphs);
    offerLanguage(page);
    page.querySelector('.stage-language')?.addEventListener('click', () => {
      const next = page.querySelector('.stage-story')?.lang === 'ko' ? 'en' : 'ko';
      try { globalThis.localStorage?.setItem(languageKey, next); } catch {}
      localize(page, next);
      offerLanguage(page);
    });
  }
  globalThis.portfolioStory = { beat, show, splitGlyphs, localize };
})();
