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
      glyph.style.setProperty('--dx', `${(Math.cos(angle) * reach).toFixed(2)}em`);
      glyph.style.setProperty('--dy', `${(Math.sin(angle) * reach).toFixed(2)}em`);
      word.append(glyph);
      index++;
    }
  }

  globalThis.document?.querySelectorAll('.stage-story-line').forEach(splitGlyphs);
  globalThis.portfolioStory = { beat, show, splitGlyphs };
})();
