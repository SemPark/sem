const entrance = document.querySelector('#entrance');
const works = document.querySelector('#works');
const footer = document.querySelector('#collection-footer');
const title = document.querySelector('#collection-title');
const tabs = [...document.querySelectorAll('[role="tab"]')];
const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
const stage = entrance.querySelector('.resonance-stage');
const opening = stage.querySelector('.stage-entry');
const stageNavigation = stage.querySelector('.stage-navigation');
const stageLinks = [...stage.querySelectorAll('[data-stage-category]')];
const projectLinks = document.querySelector('#stage-project-links');
const categoryBack = stage.querySelector('.stage-project-close');
const projectList = projectLinks.querySelector('.stage-project-artworks');
const projectEmpty = projectLinks.querySelector('.stage-project-empty');
const projectIndex = projectLinks.querySelector('.stage-deck-index');
const projectSidebar = projectIndex.parentElement;
const deckHeading = projectLinks.querySelector('.stage-deck-heading');
const deckCount = projectLinks.querySelector('.stage-deck-count');
const deckCategory = projectLinks.querySelector('.stage-deck-category');
const musicControls = projectLinks.querySelector('.music-deck-controls');
const musicFull = musicControls.querySelector('.music-deck-full');
const compactDeck = matchMedia('(max-width: 640px), (orientation: portrait)');
let musicDeckPosition = 0;
let portfolioPdfRequest;

function preparePortfolioPdf() {
  if (portfolioPdfRequest || location.protocol === 'file:') return;
  // Loading the PDF as a page resource avoids a second network request made
  // by the native download handler, which can fail on the local HTTPS server.
  portfolioPdfRequest = fetch(musicFull.href).then(async response => {
    if (!response.ok) throw new Error('Portfolio PDF is unavailable');
    const blob = await response.blob();
    if (await blob.slice(0, 5).text() !== '%PDF-') throw new Error('Invalid portfolio PDF');
    const url = URL.createObjectURL(blob);
    document.querySelectorAll('a[data-portfolio-pdf]').forEach(link => {
      link.href = url;
      link.download = 'sem-music-portfolio.pdf';
      link.removeAttribute('target');
    });
  }).catch(() => {
    // Keep the original link available if the attachment could not be prepared.
    portfolioPdfRequest = undefined;
  });
}

const detail = document.querySelector('.project-detail');
const detailTitle = detail.querySelector('h2');
const coverSurface = detail.querySelector('.project-cover-surface');
const goldCover = coverSurface.querySelector('.project-cover-gold');
const detailCoverImage = detail.querySelector('img.project-detail-cover');
const detailCoverVideo = detail.querySelector('video.project-detail-cover');
const detailVideoPlay = detail.querySelector('.project-video-play');
const detailDate = detail.querySelector('.project-detail-date');
const detailVideoDescription = detail.querySelector('.project-video-description');
let detailCover = detailCoverImage;
const detailSummary = detail.querySelector('.project-detail-summary');
const detailClose = detail.querySelector('.project-detail-close');
const detailDescription = detail.querySelector('.project-detail-description');
const detailLink = detail.querySelector('.project-detail-link');
const detailCase = detail.querySelector('.project-detail-case');
const detailNext = detail.querySelector('.project-detail-next');
const nextCover = detailNext.querySelector('.project-next-cover');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const formatProjectNumber = (number) => String(number).padStart(2, '0');
let previewWorks = [];
let detailIndex = -1;
let detailMusicChapter = 0;
let detailReturnFocus;
let folding = false;
let resumeMusicAfterVideo = false;

const portfolioContent = '#entrance, #works, .project-detail, #collection-footer';
document.addEventListener('copy', event => {
  if (event.target.closest?.(portfolioContent)
      || getSelection()?.anchorNode?.parentElement?.closest(portfolioContent)) event.preventDefault();
});
document.addEventListener('contextmenu', event => {
  if (event.target instanceof HTMLImageElement && event.target.closest(portfolioContent)) event.preventDefault();
});
document.addEventListener('pointerdown', () => stage.setAttribute('data-pointer-focus', ''), true);
document.addEventListener('keydown', event => {
  if (['Tab', 'Enter', ' ', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
    stage.removeAttribute('data-pointer-focus');
  }
}, true);

document.addEventListener('click', event => {
  if (!event.isTrusted || !event.detail || event.button !== 0 || reduceMotion.matches) return;
  const burst = document.createElement('div');
  burst.className = 'click-particles';
  burst.setAttribute('aria-hidden', 'true');
  burst.style.left = event.clientX + 'px';
  burst.style.top = event.clientY + 'px';
  const layer = detail.open ? detail : document.body;
  layer.append(burst);
  const grainCount = 36;
  const grains = Array.from({ length: grainCount }, (_, index) => {
    const grain = document.createElement('span');
    grain.style.setProperty('--grain-size', (index % 4 ? 2 : 3) + 'px');
    const angle = (index + Math.random() * 0.55) * Math.PI * 2 / grainCount;
    const distance = 22 + Math.random() * 50;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    burst.append(grain);
    return grain.animate([
      { transform: 'translate(-50%, -50%)', opacity: 1 },
      { transform: `translate(${x}px, ${y}px) scale(.35)`, opacity: 0 },
    ], { duration: 400, easing: 'cubic-bezier(.16,.75,.35,1)' }).finished;
  });
  Promise.allSettled(grains).then(() => burst.remove());
});

// Use the projected WebGPU geometry, or the existing artwork in a direct gallery view.
function cardBounds(index) {
  if (entrance.hidden) {
    return previewWorks[index]?.querySelector(':is(.app-list-cover, .game-list-cover, .video-list-cover)')?.getBoundingClientRect();
  }
  return projectList.children[index]?.getBoundingClientRect();
}

function coverFrame(source, target) {
  if (!source?.width || !target.width || !target.height) return { transform: 'none' };
  const dx = source.left + source.width / 2 - target.left - target.width / 2;
  const dy = source.top + source.height / 2 - target.top - target.height / 2;
  const scale = Math.max(source.width / target.width, source.height / target.height);
  const inset = Math.max(0, 50 * (1 - source.width / (target.width * scale)));
  return {
    transform: `translate(${dx}px,${dy}px) scale(${scale})`,
    clipPath: `inset(0 ${inset}% round 5% / 7.5%)`,
  };
}

function textBounds(element) {
  if (!element?.getClientRects().length) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  const bounds = range.getBoundingClientRect();
  return bounds.width && bounds.height ? bounds : undefined;
}

function titleFrame(source, target) {
  if (!source || !target) return { opacity: 0 };
  const scale = source.width / target.width;
  return {
    opacity: 1,
    transformOrigin: 'top left',
    transform: `translate(${source.left - target.left}px,${source.top - target.top}px) scale(${scale})`,
  };
}

const detailEase = 'cubic-bezier(.22,.72,.12,1)';
const detailExpandEase = 'cubic-bezier(.42,.04,.46,1)';
const clearBackground = 'rgb(16 14 11 / 0)';
let revealAfter = 0;
const naturalTone = 'grayscale(0) sepia(0) saturate(1) brightness(1)';
const goldTone = 'grayscale(1) sepia(1) saturate(1.22) brightness(.96)';
const goldAtlas = new Image();
let coverTransition = 0;
window.addEventListener('DOMContentLoaded', () => {
  if (globalThis.resonanceProjectArt) goldAtlas.src = globalThis.resonanceProjectArt;
}, { once: true });

function resetCoverTransition() {
  coverTransition++;
  goldCover.hidden = true;
  goldCover.removeAttribute('data-painted');
}

function paintGoldCover(work) {
  const i = Number(work.dataset.projectArt);
  if (!goldAtlas.complete || !goldAtlas.naturalWidth || !Number.isInteger(i) || i < 0 || i >= 12) return;
  const cellWidth = goldAtlas.naturalWidth / 4;
  const cellHeight = goldAtlas.naturalHeight / 3;
  // Preserve the cell's full bleed. The shared rectangle supplies the changing crop.
  const x = (i % 4 + .005) * cellWidth;
  const y = (Math.floor(i / 4) + .005) * cellHeight;
  goldCover.width = cellWidth;
  goldCover.height = cellHeight;
  const drawing = goldCover.getContext('2d');
  if (!drawing) return;
  drawing.drawImage(goldAtlas, x, y, cellWidth * .99, cellHeight * .99, 0, 0, cellWidth, cellHeight);
  goldCover.dataset.painted = '';
}

function revealCoverColor(delay, duration) {
  const transition = coverTransition;
  const started = performance.now();
  goldCover.hidden = !goldCover.hasAttribute('data-painted');
  const reveal = () => {
    if (transition !== coverTransition || !detail.open || folding || reduceMotion.matches) return;
    const elapsed = performance.now() - started;
    const timing = { delay: Math.max(0, delay - elapsed),
      duration: Math.max(220, duration - Math.max(0, elapsed - delay)),
      easing: 'linear', fill: 'backwards' };
    detailCover.animate([{ filter: goldTone }, { filter: naturalTone }], timing);
    if (!goldCover.hidden) {
      const fading = goldCover.animate([
        { opacity: 1 },
        { opacity: .72, offset: .24 },
        { opacity: .16, offset: .65 },
        { opacity: 0 },
      ], { ...timing, fill: 'both' });
      fading.onfinish = () => {
        if (transition === coverTransition) goldCover.hidden = true;
        fading.cancel();
      };
    }
  };
  // Hold the exact gold artwork instead of revealing an undecoded detail image.
  if (detailCover === detailCoverImage && !detailCoverImage.complete && !goldCover.hidden) {
    detailCoverImage.decode().then(reveal, reveal);
  } else {
    reveal();
  }
}


function revealDetailContent(element) {
  if (!detail.open || folding || reduceMotion.matches || !element.isConnected || element.matches(':focus-within')) return;
  const media = element.matches('img, video');
  const frames = media ? [
    { opacity: 0.65, scale: 0.965, clipPath: 'inset(6% 3% round .6rem)' },
    { opacity: 1, scale: 1, clipPath: 'inset(0% round .6rem)' },
  ] : [
    { opacity: 0.12, translate: '0 9px' },
    { opacity: 1, translate: '0 0' },
  ];
  element.animate(frames, {
    duration: media ? 510 : 360,
    delay: Math.max(0, revealAfter - performance.now()),
    easing: detailEase,
    fill: 'backwards',
  });
}

const detailReveals = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    detailReveals.unobserve(target);
    if (target instanceof HTMLImageElement && !target.complete) {
      target.addEventListener('load', () => revealDetailContent(target), { once: true });
    } else {
      revealDetailContent(target);
    }
  }
}, { root: detail, rootMargin: '0px 0px 24px', threshold: 0.08 }) : null;

// Game cases can contain many clips; their poster requests follow the detail scroll.
const episodePosters = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting || !target.isConnected || !detail.open) continue;
    target.poster = target.dataset.episodePoster;
    episodePosters.unobserve(target);
  }
}, { root: detail, rootMargin: '420px 0px' }) : null;

function observeEpisodePosters() {
  if (!episodePosters || !detail.open || !detailCoverImage.complete) return;
  for (const video of detailCase.querySelectorAll('video[data-episode-poster]:not([poster])')) episodePosters.observe(video);
}

for (const eventName of ['load', 'error']) detailCoverImage.addEventListener(eventName, () => {
  if (!detail.hasAttribute('data-game-episodes')) return;
  observeEpisodePosters();
  scheduleDetailPlayback();
});

let playbackFrame = 0;
let playingDetailVideos = new Set();

function scheduleDetailPlayback() {
  if (playbackFrame || !detail.open || folding || reduceMotion.matches
      || !detail.hasAttribute('data-case-playback')) return;
  playbackFrame = requestAnimationFrame(() => {
    playbackFrame = 0;
    // Reserve playback for the real settled geometry, not a briefly collapsed still cover.
    if (detail.hasAttribute('data-game-episodes') && !detailCoverImage.complete) return;
    const viewport = detail.getBoundingClientRect();
    const center = (viewport.top + viewport.bottom) / 2;
    let closest;
    let nearest = Infinity;
    let left;
    let right;
    const episodeRows = new Map();
    for (const video of detail.querySelectorAll('video:not([hidden])')) {
      const rect = video.getBoundingClientRect();
      const visible = Math.min(viewport.bottom, rect.bottom) - Math.max(viewport.top, rect.top);
      if (rect.height <= 0 || visible < rect.height * 0.35) continue;
      const distance = Math.abs((rect.top + rect.bottom) / 2 - center);
      if (distance < nearest) {
        closest = video;
        nearest = distance;
      }
      const figure = video.closest('figure[data-case-slot]');
      const slot = figure?.dataset.caseSlot;
      if (figure?.hasAttribute('data-case-pair')) {
        if (!episodeRows.has(figure.parentElement)) episodeRows.set(figure.parentElement, new Map());
        const rows = episodeRows.get(figure.parentElement);
        const pair = figure.dataset.casePair;
        if (!rows.has(pair)) rows.set(pair, {});
        rows.get(pair)[slot] = { video, rect };
      } else {
        if (slot === 'pair-left') left = { video, rect };
        if (slot === 'pair-right') right = { video, rect };
      }
    }
    const currentEpisode = closest?.closest('[data-case-pair]');
    if (currentEpisode) {
      // Two eligible rows can share one viewport. Play the pair nearest its center.
      const row = episodeRows.get(currentEpisode.parentElement)?.get(currentEpisode.dataset.casePair);
      left = row?.['pair-left'];
      right = row?.['pair-right'];
    }
    // Stacked mobile clips never qualify as a pair, even if both are visible.
    const sameRow = left && right
      && left.rect.right <= right.rect.left
      && left.rect.top < right.rect.bottom && right.rect.top < left.rect.bottom;
    const next = new Set(sameRow ? [left.video, right.video] : closest ? [closest] : []);
    const previous = playingDetailVideos;
    playingDetailVideos = next;
    for (const video of previous) {
      if (!next.has(video)) video.pause();
    }
    for (const video of next) {
      if (previous.has(video)) continue;
      if (!video.hasAttribute('src') && video.dataset.episodeSrc) video.src = video.dataset.episodeSrc;
      video.play().catch(() => {});
    }
  });
}

const detailPlayback = typeof IntersectionObserver === 'function' ? new IntersectionObserver(
  scheduleDetailPlayback, { root: detail, threshold: 0.35 }
) : null;
detail.addEventListener('scroll', scheduleDetailPlayback, { passive: true });
window.addEventListener('resize', scheduleDetailPlayback, { passive: true });
detail.addEventListener('play', event => {
  if (event.target instanceof HTMLVideoElement && !playingDetailVideos.has(event.target)) event.target.pause();
}, true);

function stopDetailPlayback() {
  if (playbackFrame) cancelAnimationFrame(playbackFrame);
  playbackFrame = 0;
  detailPlayback?.disconnect();
  playingDetailVideos.clear();
  detail.querySelectorAll('video').forEach(video => video.pause());
}

function startDetailPlayback() {
  if (!detail.open || folding || reduceMotion.matches || !detail.hasAttribute('data-case-playback')) return;
  for (const video of detail.querySelectorAll('video:not([hidden])')) detailPlayback?.observe(video);
  scheduleDetailPlayback();
}

reduceMotion.addEventListener('change', () => {
  if (reduceMotion.matches) {
    stopDetailPlayback();
    resetCoverTransition();
    if (folding && detail.open) finishDetailClose();
    else {
      detail.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
      if (detail.open) detail.setAttribute('data-stage-covered', '');
    }
  } else {
    startDetailPlayback();
  }
});

function enterDetail(source, sourceTitle, fromNext, showGold) {
  if (reduceMotion.matches || fromNext) detail.setAttribute('data-stage-covered', '');
  if (reduceMotion.matches) return;
  const hasSource = Boolean(source?.width && !detailCover.hidden);
  // Start with a gentle acceleration instead of holding, then rushing to the final size.
  const duration = hasSource ? (fromNext ? 840 : 930) : 430;
  const easing = hasSource ? detailExpandEase : detailEase;
  revealAfter = performance.now() + duration * .91;
  if (!fromNext) {
    const background = hasSource ? [
      { backgroundColor: clearBackground },
      { backgroundColor: '#100e0b', offset: .72 },
      { backgroundColor: '#100e0b' },
    ] : [{ backgroundColor: clearBackground }, { backgroundColor: '#100e0b' }];
    const backdrop = detail.animate(background, {
      duration, easing: hasSource ? 'cubic-bezier(.36,.07,.40,1)' : 'linear',
    });
    backdrop.onfinish = () => {
      if (detail.open && !folding) detail.setAttribute('data-stage-covered', '');
    };
  }
  if (!detailCover.hidden) {
    const initial = coverFrame(source, coverSurface.getBoundingClientRect());
    coverSurface.animate([
      { ...initial, opacity: hasSource && detailCover === detailCoverImage ? 1 : 0 },
      { transform: 'none', opacity: 1, clipPath: 'inset(0 round 0% / 0%)' },
    ], { duration, easing, fill: 'backwards' });
    if (showGold) revealCoverColor(0, duration);
  }
  detailTitle.animate([
    titleFrame(sourceTitle, textBounds(detailTitle)),
    { opacity: 1, transform: 'none', transformOrigin: 'top left' },
  ], { duration: hasSource ? duration : 360, easing, fill: 'backwards' });
  if (!fromNext) {
    detailClose.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: 245, delay: duration * .76, easing: detailEase, fill: 'backwards' });
  }
  for (const element of [detailSummary, ...detailCase.querySelectorAll('img, video'), detailNext]) {
    if (!element.hidden) detailReveals?.observe(element);
  }
}

async function foldDetail() {
  if (folding || !detail.open) return;
  closeProjectVideo();
  const musicFrame = detailCase.querySelector('.music-listen-frame');
  if (musicFrame) musicFrame.removeAttribute('src');
  stopDetailPlayback();
  if (reduceMotion.matches) {
    finishDetailClose();
    return;
  }
  const fold = {};
  folding = fold;
  detail.removeAttribute('data-stage-covered');
  detailReveals?.disconnect();
  detail.setAttribute('data-folding', '');
  // Bring the same cover back into view when the close action starts below it.
  const scroll = detail.scrollTop;
  if (scroll > 1) {
    const start = performance.now();
    while (folding === fold && detail.scrollTop > 0) {
      const now = await new Promise(requestAnimationFrame);
      if (folding !== fold) return;
      const progress = Math.min(1, Math.max(0, (now - start) / 245));
      detail.scrollTop = scroll * (1 - progress) ** 3;
      if (progress >= 1) break;
    }
  }
  if (folding !== fold) return;
  const current = coverSurface.getBoundingClientRect();
  const currentClip = getComputedStyle(coverSurface).clipPath;
  const currentOpacity = Number(getComputedStyle(coverSurface).opacity);
  const currentTone = getComputedStyle(detailCover).filter;
  const currentGold = goldCover.hidden ? 0 : Number(getComputedStyle(goldCover).opacity);
  coverTransition++;
  const currentTitle = textBounds(detailTitle);
  const targetTitle = textBounds(deckHeading);
  const backgroundColor = getComputedStyle(detail).backgroundColor;
  const controls = [detailClose, detailSummary, detailCase, detailNext];
  const opacity = controls.map(element => getComputedStyle(element).opacity);
  detail.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  const destination = cardBounds(detailMusicChapter || detailIndex);
  const sharedCover = Boolean(destination?.width && !detailCover.hidden);
  const options = { duration: sharedCover ? 620 : 315, delay: sharedCover ? 185 : 0,
    easing: 'cubic-bezier(.36,.04,.21,1)', fill: 'both' };
  controls.forEach((element, index) => {
    element.animate([{ opacity: opacity[index] }, { opacity: 0 }], { duration: 275, fill: 'both' });
  });
  const title = textBounds(detailTitle);
  detailTitle.animate([titleFrame(currentTitle, title), titleFrame(targetTitle, title)], options);
  if (!detailCover.hidden) {
    const bounds = coverSurface.getBoundingClientRect();
    const end = coverFrame(destination, bounds);
    coverSurface.animate([
      { ...coverFrame(current, bounds), clipPath: currentClip === 'none' ? 'inset(0 round 0% / 0%)' : currentClip, opacity: currentOpacity },
      { ...end, opacity: Math.min(currentOpacity, .96), offset: .9 },
      { ...end, opacity: 0 },
    ], options);
    if (sharedCover || currentGold > 0) {
      const tone = currentTone === 'none' ? naturalTone : currentTone;
      detailCover.animate([{ filter: tone }, { filter: goldTone }], options);
      if (goldCover.hasAttribute('data-painted')) {
        goldCover.hidden = false;
        goldCover.animate([
          { opacity: currentGold },
          { opacity: Math.max(currentGold, .28), offset: .35 },
          { opacity: 1 },
        ], options);
      }
    }
  }
  const closing = detail.animate([{ backgroundColor }, { backgroundColor: clearBackground }], options);
  closing.onfinish = () => {
    if (folding === fold) finishDetailClose();
  };
}

function openProjectDetail(index, chapterIndex = 0, returnFocus) {
  const work = previewWorks[index];
  if (!work || folding) return;
  const study = work.querySelector('.project-case-study');
  const musicChapter = chapterIndex > 0
    ? study?.content.querySelectorAll('.music-case-section[data-cover]')[chapterIndex - 1]
    : undefined;
  const isMusic = work.closest('#panel-music') !== null;
  const fromNext = detail.open;
  closeProjectVideo();
  const source = fromNext ? nextCover.getBoundingClientRect() : cardBounds(chapterIndex || index);
  const nextListCover = work.querySelector('.app-list-cover')?.getAttribute('src');
  const showGold = !isMusic && (!fromNext || Boolean(nextListCover && nextCover.getAttribute('src') === nextListCover));
  const sourceTitle = textBounds(fromNext ? detailNext.querySelector('.project-next-title') : deckHeading);
  detailReveals?.disconnect();
  stopDetailPlayback();
  detail.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  resetCoverTransition();
  if (!isMusic && !reduceMotion.matches) paintGoldCover(work);
  detailIndex = index;
  detailMusicChapter = musicChapter ? chapterIndex : 0;
  detailReturnFocus = returnFocus;
  detail.toggleAttribute('data-music-chapter-detail', Boolean(musicChapter));
  const heading = musicChapter ? musicChapter.querySelector('h3') : work.querySelector('h2');
  const name = musicChapter?.dataset.title ?? heading.textContent;
  detailTitle.textContent = name;
  detailTitle.lang = heading.lang || (musicChapter ? study.lang : '');
  const published = work.querySelector('.video-work-meta time');
  detailDate.hidden = !published;
  if (published) {
    const time = detailDate.querySelector('time');
    time.dateTime = published.dateTime;
    time.textContent = published.textContent;
  }
  detailVideoPlay.dataset.youtube = study?.dataset.youtube ?? '';
  const isVideo = Boolean(detailVideoPlay.dataset.youtube);
  detailVideoPlay.hidden = !isVideo;
  detail.toggleAttribute('data-case-video', isVideo);
  const feature = study?.dataset.featureVideo;
  // Body videos do not determine the geometry of the cover or the title.
  detail.toggleAttribute('data-feature-video', Boolean(feature));
  detail.toggleAttribute('data-case-playback', Boolean(feature || study?.content.querySelector('video')));
  const caseLayout = study?.dataset.layout;
  detail.toggleAttribute('data-case-standard', caseLayout === 'standard' || caseLayout === 'editorial');
  detail.toggleAttribute('data-case-editorial', caseLayout === 'editorial');
  detail.toggleAttribute('data-native-cover', study?.dataset.coverFit === 'original');
  const cover = musicChapter ? musicChapter.dataset.cover : study?.dataset.coverSrc ?? work.dataset.projectCover;
  detailCover = feature ? detailCoverVideo : detailCoverImage;
  detailCoverImage.hidden = Boolean(feature) || !cover;
  detailCoverVideo.hidden = !feature;
  if (feature) {
    detailCoverVideo.src = feature;
    detailCoverVideo.poster = study.dataset.featurePoster;
    detailCoverVideo.setAttribute('aria-label', study.dataset.featureLabel);
  } else if (detailCoverVideo.hasAttribute('src')) {
    detailCoverVideo.removeAttribute('src');
    detailCoverVideo.removeAttribute('poster');
    detailCoverVideo.removeAttribute('aria-label');
    detailCoverVideo.load();
  }
  if (study?.dataset.coverWidth && study.dataset.coverHeight) {
    detailCoverImage.style.aspectRatio = `auto ${study.dataset.coverWidth} / ${study.dataset.coverHeight}`;
  } else {
    detailCoverImage.style.removeProperty('aspect-ratio');
  }
  if (!detailCoverImage.hidden) {
    detailCoverImage.src = cover;
    detailCoverImage.alt = musicChapter ? '' : study?.dataset.coverAlt ?? name;
  } else {
    detailCoverImage.removeAttribute('src');
    detailCoverImage.alt = '';
  }
  const panel = work.closest('[role="tabpanel"]');
  detail.querySelector('.project-detail-category').textContent =
    document.getElementById(panel.getAttribute('aria-labelledby')).textContent;
  detail.querySelector('.project-detail-count').textContent = projectLinks.hasAttribute('data-music-deck')
    ? formatProjectNumber(chapterIndex + 1) + ' / ' + formatProjectNumber(projectList.children.length)
    : formatProjectNumber(index + 1) + ' / ' + formatProjectNumber(previewWorks.length);
  detailDescription.textContent = musicChapter ? ''
    : study?.dataset.description ?? work.querySelector('.caption p').textContent;
  if (study) detailDescription.lang = study.lang;
  else detailDescription.removeAttribute('lang');
  episodePosters?.disconnect();
  let caseContent = study?.content.cloneNode(true);
  if (isMusic && !musicChapter) {
    for (const chapter of caseContent.querySelectorAll('.music-case-section[data-cover]')) chapter.remove();
  }
  if (musicChapter) {
    caseContent = document.createElement('div');
    caseContent.className = 'case-study music-case-study';
    caseContent.lang = 'ko';
    caseContent.append(musicChapter.cloneNode(true));
    const listening = study.content.querySelector('.music-case-listen');
    if (listening) caseContent.append(listening.cloneNode(true));
  }
  const episodeVideos = [...(caseContent?.querySelectorAll('.case-study-episodes video') ?? [])];
  detail.toggleAttribute('data-game-episodes', episodeVideos.length > 0);
  for (const video of episodeVideos) {
    // Leave the MP4 URL inert until this clip is eligible to play.
    video.dataset.episodeSrc = video.getAttribute('src');
    video.removeAttribute('src');
    if (episodePosters && video.hasAttribute('poster')) {
      video.dataset.episodePoster = video.getAttribute('poster');
      video.removeAttribute('poster');
    }
  }
  detailCase.replaceChildren(...(caseContent && !isVideo ? [caseContent] : []));
  detailCase.hidden = !study || isVideo;
  detailVideoDescription.replaceChildren(...(caseContent && isVideo ? [caseContent] : []));
  detailVideoDescription.hidden = !isVideo;
  const link = work.querySelector('.work-link[href]');
  detailLink.replaceChildren(...(link ? [link.cloneNode(true)] : []));
  const nextIndex = (index + 1) % previewWorks.length;
  const next = previewWorks[nextIndex];
  detailNext.hidden = previewWorks.length < 2;
  detailNext.querySelector('.project-next-number').textContent =
    'Next project — ' + formatProjectNumber(nextIndex + 1) + ' / ' + formatProjectNumber(previewWorks.length);
  const nextTitle = detailNext.querySelector('.project-next-title');
  const nextHeading = next.querySelector('h2');
  nextTitle.textContent = nextHeading.textContent;
  nextTitle.lang = nextHeading.lang;
  nextCover.hidden = !next.dataset.projectCover || detailNext.hidden;
  if (nextCover.hidden) nextCover.removeAttribute('src');
  else nextCover.src = next.dataset.projectCover;
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
  observeEpisodePosters();
  enterDetail(source, sourceTitle, fromNext, showGold);
  startDetailPlayback();
}

function closeProjectVideo() {
  const frame = coverSurface.querySelector('.project-video-frame');
  if (!frame) return;
  frame.remove();
  detailVideoPlay.hidden = false;
  const resume = resumeMusicAfterVideo;
  resumeMusicAfterVideo = false;
  if (resume && backgroundEnabled) playBackgroundSound();
}

detailVideoPlay.addEventListener('click', () => {
  const player = document.createElement('iframe');
  player.className = 'project-video-frame';
  player.title = detailTitle.textContent;
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.allow = 'autoplay; encrypted-media; picture-in-picture';
  player.allowFullscreen = true;
  player.src = 'https://www.youtube-nocookie.com/embed/' + detailVideoPlay.dataset.youtube + '?autoplay=1&playsinline=1';
  resumeMusicAfterVideo = backgroundEnabled && !introMusic.paused;
  introMusic.pause();
  coverSurface.append(player);
  detailVideoPlay.hidden = true;
  player.focus();
});

detailCase.addEventListener('click', event => {
  const button = event.target.closest('.music-listen-toggle');
  if (!button) return;
  const holder = button.closest('.music-case-body').querySelector('.music-player');
  if (!holder) return;
  if (!holder.hidden) {
    holder.replaceChildren();
    holder.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.textContent = '플레이어 열기';
    return;
  }
  // The source is the official SoundCloud embed for the profile linked in the original Canva.
  const player = document.createElement('iframe');
  player.className = 'music-listen-frame';
  player.title = 'SEM on SoundCloud';
  player.referrerPolicy = 'no-referrer';
  player.src = button.dataset.playerSrc;
  holder.replaceChildren(player);
  holder.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  button.textContent = '플레이어 닫기';
});

function dismissDetail() {
  if (showcase?.detail) dismissShowcase();
  else foldDetail();
}

detailClose.addEventListener('click', dismissDetail);
detail.addEventListener('cancel', event => {
  event.preventDefault();
  dismissDetail();
});
detailNext.addEventListener('click', () => {
  if (folding || waitingForShowcaseBack) return;
  const next = (detailIndex + 1) % previewWorks.length;
  if (showcase?.detail) writeShowcase({ ...showcase, card: next });
  stage.dispatchEvent(new CustomEvent('entrance:project-jump', { detail: next }));
  openProjectDetail(next);
  detailClose.focus({ preventScroll: true });
});
function finishDetailClose(restoreFocus = true) {
  detail.close();
  closeProjectVideo();
  detailCase.querySelector('.music-listen-frame')?.remove();
  resetCoverTransition();
  detailReveals?.disconnect();
  episodePosters?.disconnect();
  stopDetailPlayback();
  folding = false;
  detail.removeAttribute('data-stage-covered');
  detail.removeAttribute('data-folding');
  detail.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  if (!restoreFocus) return;
  if (projectLinks.hasAttribute('data-music-deck')) {
    (detailReturnFocus?.isConnected ? detailReturnFocus : musicFull).focus({ preventScroll: true });
  }
  else if (previewIndex !== -1) projectList.children[detailIndex]?.firstElementChild?.focus({ preventScroll: true });
}

function openShowcaseDetail(card) {
  const music = projectLinks.hasAttribute('data-music-deck');
  const index = music ? 0 : card;
  if (!previewWorks[index] || !projectList.children[card]) return;
  openProjectDetail(index, music ? card : 0,
    music ? projectList.children[card].querySelector('button') : undefined);
}

function activateShowcaseCard(card) {
  if (!showcase || showcase.detail || waitingForShowcaseBack || !projectList.children[card]) return;
  savedDeckCard = undefined;
  if (showcase.card !== card) writeShowcase({ ...showcase, card });
  writeShowcase({ ...showcase, detail: true }, 'pushState');
  openShowcaseDetail(card);
}

function openMusicTile(index) {
  if (index < 0 || detail.open || projectLinks.hidden) return;
  activateShowcaseCard(index);
}
stage.addEventListener('entrance:project-activate', ({ detail: { index } }) => {
  if (projectLinks.hasAttribute('data-music-deck')) {
    openMusicTile(index);
    return;
  }
  if (!detail.open && !entrance.hidden && previewIndex !== -1 &&
      stage.hasAttribute('data-deck-ready')) activateShowcaseCard(index);
});
projectList.addEventListener('click', (event) => {
  if (projectLinks.hasAttribute('data-music-deck')) {
    const tile = event.target.closest('.music-deck-trigger');
    if (tile && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      openMusicTile([...projectList.children].indexOf(tile.parentElement));
    }
    return;
  }
  if (detail.open || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const item = event.target.closest('.stage-project-artworks li');
  const index = [...projectList.children].indexOf(item);
  if (index === -1) return;
  const canOpen = stage.dataset.renderer === 'webgpu'
    ? stage.hasAttribute('data-deck-ready')
    : previewWorks[index].querySelector('.project-case-study');
  if (!canOpen) return;
  event.preventDefault();
  activateShowcaseCard(index);
});

works.addEventListener('click', (event) => {
  const button = event.target.closest('.work-detail-button');
  if (!button) return;
  const work = button.closest('.work');
  previewWorks = [...work.closest('[role="tabpanel"]').querySelectorAll('.work')];
  openProjectDetail(previewWorks.indexOf(work));
});

function setDeckLabel(element, label) {
  element.replaceChildren(...label.split(/(\p{Script=Hangul}+)/u).map((part, index) => {
    if (index % 2 === 0) return part;
    const letters = document.createElement('span');
    letters.className = 'deck-hangul';
    letters.textContent = part;
    return letters;
  }));
}

stage.addEventListener('entrance:project-focus', ({ detail: index }) => {
  const title = projectList.children[index]?.querySelector('.stage-project-title');
  const name = title?.textContent;
  if (!name) return;
  if (projectLinks.hasAttribute('data-music-deck')) {
    placeMusicPortfolio();
    musicDeckPosition = index;
    if (stage.dataset.renderer === 'fallback') {
      [...projectList.children].forEach((item, position) => {
        item.hidden = position !== index;
      });
    }
  }
  setDeckLabel(deckHeading, name);
  deckHeading.lang = title.lang;
  deckCount.textContent = formatProjectNumber(index + 1) + ' / ' + formatProjectNumber(projectList.children.length);
  if (!compactDeck.matches && !reduceMotion.matches) {
    deckHeading.animate([{ opacity: 0.2, scale: '1 .94' }, { opacity: 1, scale: '1 1' }], { duration: 220, easing: 'ease-out' });
  }
  [...projectIndex.children].forEach((button, position) => {
    if (position === index) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
});
function placeMusicPortfolio() {
  const parent = !compactDeck.matches && stage.dataset.renderer === 'webgpu' && projectLinks.hasAttribute('data-music-deck')
    ? projectSidebar : musicControls;
  if (musicFull.parentElement === parent) return;
  const restoreFocus = document.activeElement === musicFull;
  parent.append(musicFull);
  if (restoreFocus) musicFull.focus({ preventScroll: true });
}
compactDeck.addEventListener('change', placeMusicPortfolio);

function goToDeckIndex(index) {
  if (stage.dataset.renderer === 'fallback') {
    if (rendererScriptsReady) stage.dispatchEvent(new CustomEvent('entrance:project-focus', { detail: index }));
  } else {
    stage.dispatchEvent(new CustomEvent('entrance:project-jump', { detail: index }));
  }
}
projectIndex.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-project-index]');
  if (!button) return;
  releaseSavedDeckCard();
  goToDeckIndex(Number(button.dataset.projectIndex));
});
function stepMusicDeck(direction) {
  const count = projectList.children.length;
  if (!count) return;
  releaseSavedDeckCard();
  goToDeckIndex((musicDeckPosition + direction + count) % count);
}
musicControls.querySelector('.music-deck-prev').addEventListener('click', () => stepMusicDeck(-1));
musicControls.querySelector('.music-deck-next').addEventListener('click', () => stepMusicDeck(1));
function createMusicDeck(work) {
  const template = work.querySelector('.project-case-study');
  if (!template) return;
  for (const chapter of template.content.querySelectorAll('.music-case-section[data-cover]')) {
    const item = document.createElement('li');
    item.dataset.projectArt = '-1';
    item.className = 'music-deck-tile';
    const name = chapter.dataset.title ?? chapter.querySelector('h3').textContent;
    const thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'stage-project-trigger music-deck-trigger';
    thumb.setAttribute('aria-label', 'View ' + name);
    const art = new Image();
    art.src = chapter.dataset.cover;
    art.alt = '';
    art.draggable = false;
    const hiddenTitle = document.createElement('span');
    hiddenTitle.className = 'stage-project-title';
    hiddenTitle.setAttribute('aria-hidden', 'true');
    hiddenTitle.textContent = name;
    const badge = document.createElement('span');
    badge.className = 'music-thumb-action';
    badge.textContent = 'View tracks ↗';
    badge.setAttribute('aria-hidden', 'true');
    thumb.append(art, hiddenTitle, badge);
    item.append(thumb);
    projectList.append(item);
  }
  [...projectList.children].forEach((item, index) => {
    let chooser = projectIndex.children[index];
    if (!chooser) {
      chooser = document.createElement('button');
      chooser.type = 'button';
      chooser.dataset.projectIndex = index;
      projectIndex.append(chooser);
    }
    setDeckLabel(chooser, item.querySelector('.stage-project-title').textContent);
  });
}
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || detail.open || entrance.hidden || projectLinks.hidden
      || stage.dataset.renderer !== 'fallback' || !projectLinks.hasAttribute('data-music-deck')) return;
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  stepMusicDeck(direction);
});
let lastEntranceLink;
let previewIndex = -1;
let showcase = null;
let lastRouteHash;
let waitingForShowcaseBack = false;
let focusedDeckCard = -1;
let savedDeckCard;
let rendererScriptsReady = false;
let deckFocusOrigin;

function finishEntry(destination) {
  if (destination !== 'entered') cancelIntroEffects();
  stage.dataset.entry = destination;
  opening.inert = true;
  stageNavigation.inert = false;
  stage.dispatchEvent(new Event('entrance:enter'));
}

const enterButton = opening.querySelector('.stage-entry-enter');
const introMusic = stage.querySelector('.stage-intro-music');
const soundButtons = document.querySelectorAll('.stage-sound');
const introEffects = globalThis.portfolioIntroSound;
let backgroundEnabled = true;
let soundStarted = false;
let effectsAllowed = false;
let entryQueued = false;
let musicGain;
let musicHasPlayed = false;
let pendingMusicFade = 0;
let musicFadeFrame = 0;
// The intro has only its own ambience. The music waits, already unlocked by the Enter press, and comes in
// from its beginning once the home scene has arrived.
let musicHeld = false;
const homeFadeSeconds = 2.8;
const landingFadeSeconds = 6;
const musicFadeCurve = Float32Array.from({ length: 33 }, (_, index) =>
  0.5 * (1 - Math.cos(Math.PI * index / 32)));

introMusic.addEventListener('playing', () => {
  if (musicHeld) return;
  if (!pendingMusicFade) return;
  const seconds = pendingMusicFade;
  pendingMusicFade = 0;
  musicHasPlayed = true;
  if (musicGain) {
    musicGain.gain.setValueCurveAtTime(musicFadeCurve, musicGain.context.currentTime, seconds);
    return;
  }
  const start = performance.now();
  function fade(now) {
    const progress = Math.max(0, Math.min(1, (now - start) / (seconds * 1000)));
    introMusic.volume = 0.5 * (1 - Math.cos(Math.PI * progress));
    musicFadeFrame = progress < 1 ? requestAnimationFrame(fade) : 0;
  }
  musicFadeFrame = requestAnimationFrame(fade);
});

function syncSoundButtons() {
  const waiting = stage.dataset.entry === 'waiting' && !entrance.hidden;
  const enabled = backgroundEnabled && (soundStarted || waiting);
  for (const button of soundButtons) {
    button.setAttribute('aria-pressed', String(enabled));
  }
}

function playBackgroundSound() {
  soundStarted = true;
  syncSoundButtons();
  if (!backgroundEnabled) return;
  if (coverSurface.querySelector('.project-video-frame')) {
    resumeMusicAfterVideo = true;
    return;
  }
  if (effectsAllowed && !reduceMotion.matches) introEffects?.arm();
  if (!introMusic.hasAttribute('src')) introMusic.src = introMusic.dataset.src;
  else if (introMusic.error) introMusic.load();
  if (introMusic.paused) {
    musicGain ??= introEffects?.connectMusic(introMusic) ?? null;
    if (musicGain) {
      const now = musicGain.context.currentTime;
      musicGain.context.resume().catch(() => {});
      musicGain.gain.cancelScheduledValues(0);
      musicGain.gain.setValueAtTime(0, now);
    } else {
      introMusic.volume = 0;
    }
    pendingMusicFade = musicHeld ? 0 : musicHasPlayed ? 0.22 : 2.5;
    introMusic.play().catch((error) => {
      if (error.name !== 'AbortError' && !effectsAllowed) silenceBackgroundSound();
    });
  }
}

function releaseMusic(seconds = homeFadeSeconds) {
  if (!musicHeld) return;
  musicHeld = false;
  introEffects?.endIntro(4);
  if (!backgroundEnabled || !soundStarted) return;
  if (introMusic.paused) {
    playBackgroundSound();
    return;
  }
  introMusic.currentTime = 0;
  musicHasPlayed = true;
  if (musicGain) {
    const now = musicGain.context.currentTime;
    musicGain.gain.cancelScheduledValues(0);
    musicGain.gain.setValueCurveAtTime(musicFadeCurve, now, seconds);
  } else {
    // Volume cannot be curved here, so a fresh start runs the same fade as a first play.
    introMusic.pause();
    playBackgroundSound();
  }
}
// The sand touching the disc is where home begins: the music's first chord grows out of that landing, slowly
// enough to have no start of its own. The captions are only a fallback for paths that skip the fall.
introEffects?.on('touch', () => releaseMusic(landingFadeSeconds));
new MutationObserver(() => {
  if (stage.hasAttribute('data-captions') || stage.dataset.renderer === 'fallback') releaseMusic();
}).observe(stage, { attributes: true, attributeFilter: ['data-captions', 'data-renderer'] });

function silenceBackgroundSound() {
  backgroundEnabled = false;
  introMusic.pause();
  pendingMusicFade = 0;
  cancelAnimationFrame(musicFadeFrame);
  musicFadeFrame = 0;
  if (musicGain) {
    const now = musicGain.context.currentTime;
    musicGain.gain.cancelScheduledValues(0);
    musicGain.gain.setValueAtTime(0, now);
  }
  introEffects?.stop();
  syncSoundButtons();
}

function cancelIntroEffects() {
  effectsAllowed = false;
  introEffects?.stop();
}

for (const button of soundButtons) {
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (stage.dataset.entry === 'waiting' && !entrance.hidden && !soundStarted) {
      backgroundEnabled = !backgroundEnabled;
      syncSoundButtons();
    } else if (backgroundEnabled && soundStarted) {
      silenceBackgroundSound();
    } else {
      backgroundEnabled = true;
      playBackgroundSound();
    }
  });
}
window.addEventListener('pagehide', () => {
  if (soundStarted) silenceBackgroundSound();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) introEffects?.stop();
  else if (backgroundEnabled && effectsAllowed && !reduceMotion.matches) introEffects?.arm();
});
reduceMotion.addEventListener('change', () => {
  if (reduceMotion.matches) cancelIntroEffects();
});

function waitForRenderer() {
  if (stage.dataset.renderer !== 'pending') return;
  return new Promise((resolve) => {
    const ready = new MutationObserver(() => {
      if (stage.dataset.renderer === 'pending' && stage.dataset.entry === 'waiting') return;
      ready.disconnect();
      resolve();
    });
    ready.observe(stage, { attributes: true, attributeFilter: ['data-renderer', 'data-entry'] });
  });
}

async function enterPortfolio() {
  if (stage.dataset.entry !== 'waiting' || entryQueued) return;
  // Unlock the background track and visual cues in the Enter gesture.
  effectsAllowed = stage.dataset.renderer !== 'fallback';
  musicHeld = effectsAllowed && !reduceMotion.matches && !stage.hasAttribute('data-captions');
  playBackgroundSound();
  if (stage.dataset.renderer === 'pending') {
    entryQueued = true;
    enterButton.disabled = true;
    const notice = setTimeout(() => { enterButton.textContent = 'Loading…'; }, 320);
    await waitForRenderer();
    clearTimeout(notice);
    enterButton.textContent = 'Enter';
    enterButton.disabled = false;
    entryQueued = false;
    if (stage.dataset.entry !== 'waiting') return;
  }
  opening.inert = true;
  entrance.focus({ preventScroll: true });
  stage.dataset.entry = 'entering';
  stage.dispatchEvent(new Event('entrance:leaving'));
  await Promise.allSettled(opening.getAnimations().map(animation => animation.finished));
  if (stage.dataset.entry === 'entering') finishEntry('entered');
}

stageNavigation.inert = true;
enterButton.addEventListener('click', enterPortfolio);
stage.querySelectorAll('.stage-entry-skip').forEach((button) => {
  button.addEventListener('click', () => {
    entrance.focus({ preventScroll: true });
    finishEntry('skipped');
    if (!soundStarted) playBackgroundSound();
    else releaseMusic(1.8);
  });
});

function showPreview(index, restoreFocus = false) {
  if (index !== -1) cancelIntroEffects();
  const previous = previewIndex;
  previewIndex = index;
  focusedDeckCard = -1;
  const music = stageLinks[index]?.hash === '#music';
  if (music) preparePortfolioPdf();
  projectLinks.toggleAttribute('data-music-deck', music);
  stage.toggleAttribute('data-music-preview', music);
  musicControls.hidden = !music;
  placeMusicPortfolio();
  musicDeckPosition = 0;
  stage.toggleAttribute('data-preview', index !== -1);
  categoryBack.hidden = index === -1;
  stageLinks.forEach((link, position) => {
    link.setAttribute('aria-expanded', String(position === index));
    if (position === index) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  if (index !== -1 || !stage.hasAttribute('data-deck')) projectLinks.hidden = index === -1;
  if (index !== -1) {
    projectList.replaceChildren();
    projectIndex.replaceChildren();
    const category = stageLinks[index];
    deckCategory.textContent = category.textContent.trim();
    projectLinks.setAttribute('aria-label', category.textContent.trim() + ' projects');
    const panel = panels.find((item) => item.id === 'panel-' + category.hash.slice(1));
    previewWorks = [...panel.querySelectorAll('.work')];
    projectEmpty.hidden = previewWorks.length !== 0;
    for (const work of previewWorks) {
      // Decode only this category's local covers before the transition begins.
      const listingCover = work.dataset.listCover ?? work.dataset.projectCover;
      if (listingCover) {
        const cover = new Image();
        cover.src = listingCover;
        cover.decode().catch(() => {});
      }
      const heading = work.querySelector('h2');
      const name = heading.textContent;
      const original = work.querySelector('.work-link[href]');
      const item = document.createElement('li');
      item.dataset.projectArt = work.dataset.projectArt ?? '-1';
      const target = work.querySelector('.project-case-study') ? document.createElement('button')
        : original ? original.cloneNode(false)
        : document.createElement(stage.dataset.renderer === 'webgpu' ? 'button' : 'span');
      if (target instanceof HTMLButtonElement) target.type = 'button';
      target.classList.add('stage-project-trigger');
      target.setAttribute('aria-label', heading.lang === 'ko' ? name + ' 보기' : 'View ' + name);
      target.lang = heading.lang;
      const label = document.createElement('span');
      label.className = 'stage-project-title';
      label.textContent = name;
      label.lang = heading.lang;
      target.append(label);
      const action = document.createElement('span');
      action.className = 'stage-deck-action';
      action.textContent = 'View project';
      action.setAttribute('aria-hidden', 'true');
      target.append(action);
      const chooser = document.createElement('button');
      chooser.type = 'button';
      chooser.dataset.projectIndex = projectIndex.children.length;
      setDeckLabel(chooser, name);
      chooser.lang = heading.lang;
      projectIndex.append(chooser);
      item.append(target);
      projectList.append(item);
    }
    if (music && previewWorks.length) {
      const coverTile = projectList.firstElementChild;
      coverTile.classList.add('music-deck-tile');
      coverTile.dataset.projectArt = '-1';
      const trigger = coverTile.firstElementChild;
      trigger.classList.add('music-deck-trigger');
      const cover = new Image();
      cover.src = previewWorks[0].dataset.projectCover;
      cover.alt = '';
      cover.draggable = false;
      const badge = document.createElement('span');
      badge.className = 'music-thumb-action';
      badge.textContent = 'View tracks ↗';
      badge.setAttribute('aria-hidden', 'true');
      trigger.append(cover, badge);
      createMusicDeck(previewWorks[0]);
    }
  }
  stage.dispatchEvent(new CustomEvent('entrance:selection', { detail: index }));
  if (restoreFocus && previous !== -1) stageLinks[previous].focus();
}

function showCategory(index, focus = false) {
  if (tabs[index]?.id === 'tab-music') preparePortfolioPdf();
  entrance.hidden = index !== -1;
  works.hidden = index === -1;
  footer.hidden = index === -1;
  if (index !== -1) {
    if (stage.dataset.entry === 'waiting' || stage.dataset.entry === 'entering') finishEntry('bypassed');
    else cancelIntroEffects();
  }
  syncSoundButtons();
  if (index === -1) {
    if (focus) lastEntranceLink?.focus();
    return;
  }

  tabs.forEach((tab, position) => {
    const active = index === position;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panels[position].hidden = !active;
  });
  title.textContent = tabs[index].textContent;
  if (focus) tabs[index].focus();
}

function writeShowcase(view, method = 'replaceState') {
  history[method]({ ...history.state, semShowcase: view }, '');
  showcase = view;
}

function readShowcase() {
  const view = history.state?.semShowcase;
  return Number.isInteger(view?.category) && stageLinks[view.category] &&
    Number.isInteger(view.card) && view.card >= 0 && typeof view.detail === 'boolean' ? view : null;
}

function recordDeckFocus(index) {
  if (showcase?.category === previewIndex && !showcase.detail && !waitingForShowcaseBack &&
      index >= 0 && showcase.card !== index) writeShowcase({ ...showcase, card: index });
}

stage.addEventListener('entrance:project-focus', ({ detail: index }) => {
  if (previewIndex === -1 || !projectList.children[index]) return;
  focusedDeckCard = index;
  if (savedDeckCard !== undefined && savedDeckCard !== index) return;
  savedDeckCard = undefined;
  recordDeckFocus(index);
  if (deckFocusOrigin) queueMicrotask(moveFocusToDeck);
});

function deckIsReady() {
  return rendererScriptsReady && (stage.dataset.renderer === 'fallback' ||
    (stage.dataset.renderer === 'webgpu' && stage.hasAttribute('data-deck-ready')));
}

function moveFocusToDeck() {
  if (!deckFocusOrigin) return;
  if (document.activeElement !== deckFocusOrigin || stage.hasAttribute('data-pointer-focus')) {
    deckFocusOrigin = undefined;
    return;
  }
  if (!deckIsReady() || focusedDeckCard === -1) return;
  deckFocusOrigin = undefined;
  projectList.children[focusedDeckCard]?.firstElementChild?.focus({ preventScroll: true });
}

function updateShowcaseDeck() {
  if (previewIndex === -1 || !deckIsReady()) return;
  if (savedDeckCard !== undefined) {
    const card = savedDeckCard;
    if (focusedDeckCard === card) savedDeckCard = undefined;
    goToDeckIndex(card);
  } else if (stage.dataset.renderer === 'fallback' && focusedDeckCard === -1 && projectList.children.length) {
    goToDeckIndex(0);
  }
  moveFocusToDeck();
}

function releaseSavedDeckCard() {
  if (savedDeckCard === undefined) return;
  savedDeckCard = undefined;
  recordDeckFocus(focusedDeckCard);
}

new MutationObserver(() => {
  if (stage.hasAttribute('data-orbit-dragging')) releaseSavedDeckCard();
  else updateShowcaseDeck();
}).observe(stage, { attributes: true, attributeFilter: ['data-deck-ready', 'data-renderer', 'data-orbit-dragging'] });
window.addEventListener('DOMContentLoaded', () => {
  // The markup is a fallback while the deferred renderer script is still waiting to run.
  rendererScriptsReady = true;
  updateShowcaseDeck();
}, { once: true });
stage.addEventListener('wheel', (event) => {
  if (!detail.open && stage.hasAttribute('data-deck-ready') && !event.ctrlKey) releaseSavedDeckCard();
});
document.addEventListener('keydown', (event) => {
  if (!detail.open && stage.hasAttribute('data-deck-ready') && event.key.startsWith('Arrow')) releaseSavedDeckCard();
});

function dismissShowcase() {
  if (!showcase || waitingForShowcaseBack) return;
  waitingForShowcaseBack = true;
  history.back();
}

function showFromUrl({ focus = false } = {}) {
  const hash = location.hash;
  const active = tabs.findIndex((tab) => `#${tab.id.slice(4)}` === hash);
  const view = active === -1 ? readShowcase() : null;
  const previous = showcase;
  if (lastRouteHash === hash && view?.category === previous?.category &&
      view?.card === previous?.card && view?.detail === previous?.detail) {
    if (focus && active !== -1) tabs[active].focus();
    return;
  }
  lastRouteHash = hash;
  showcase = view;
  savedDeckCard = undefined;
  deckFocusOrigin = undefined;

  if (!view) {
    if (detail.open) finishDetailClose(false);
    if (previewIndex !== -1) showPreview(-1, active === -1);
    showCategory(active, focus);
    return;
  }

  showCategory(-1);
  if (stage.dataset.entry === 'waiting' || stage.dataset.entry === 'entering') finishEntry('skipped');
  const sameCategory = previewIndex === view.category;
  if (detail.open && (!sameCategory || view.detail)) finishDetailClose(false);
  if (!sameCategory) showPreview(view.category);

  // The deck entry is the current one again, so it can carry the last project seen in detail.
  const returningFromDetail = previous?.detail && previous.category === view.category && !view.detail;
  const card = (returningFromDetail ? previous.card : view.card) % Math.max(1, projectList.children.length);
  if (card !== view.card) writeShowcase({ ...view, card });
  savedDeckCard = card;
  updateShowcaseDeck();
  if (view.detail) openShowcaseDetail(card);
  else if (detail.open) foldDetail();
}

function navigate(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash || location.pathname + location.search);
  showFromUrl({ focus: true });
  window.scrollTo(0, 0);
}

stageLinks.forEach((link, index) => {
  link.setAttribute('aria-controls', projectLinks.id);
  link.setAttribute('aria-expanded', 'false');
  link.addEventListener('click', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (waitingForShowcaseBack || detail.open) return;
    if (previewIndex === index) {
      dismissShowcase();
      return;
    }
    lastEntranceLink = link;
    deckFocusOrigin = event.detail === 0 && document.activeElement === link &&
      !stage.hasAttribute('data-pointer-focus') ? link : undefined;
    savedDeckCard = undefined;
    writeShowcase({ category: index, card: 0, detail: false }, showcase ? 'replaceState' : 'pushState');
    showPreview(index);
    updateShowcaseDeck();
  });
});

stage.querySelector('.mark-link').addEventListener('click', (event) => {
  if (showcase && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    writeShowcase(null);
  }
});
stage.addEventListener('entrance:dismiss', dismissShowcase);
stage.addEventListener('click', (event) => {
  if (previewIndex !== -1 && !detail.open && !event.defaultPrevented &&
      !event.target.closest('a, button, .portfolio-toolbar, .stage-project-links')) dismissShowcase();
});
categoryBack.addEventListener('click', dismissShowcase);
document.addEventListener('keydown', (event) => {
  if (!detail.open && !entrance.hidden && event.key === 'Escape' && previewIndex !== -1) {
    event.preventDefault();
    dismissShowcase();
  }
});

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => navigate(`#${tab.id.slice(4)}`));
  tab.addEventListener('keydown', (event) => {
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    navigate(`#${tabs[next].id.slice(4)}`);
  });
});

window.addEventListener('popstate', () => {
  waitingForShowcaseBack = false;
  showFromUrl();
});
window.addEventListener('hashchange', () => showFromUrl());
showFromUrl();
