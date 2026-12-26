const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('the portfolio has five categorized panels with the requested works', () => {
  const page = readFileSync('index.html', 'utf8');
  const expected = {
    music: ['Personal Albums', 'assets/sem-music-portfolio.pdf'],
    web: ['The In Partners', 'Modupixie', 'https://theinpartners.com/', 'https://sempark.github.io/modupixie/'],
    metaverse: ['Cat Shrine', 'PLEEE', 'https://cat-shrine.pleee.workers.dev/', 'https://pleee.pleee.workers.dev/'],
    apps: ['맥덱', 'SEM AI Office'],
    video: ['z7eHu1qT14k', 'zF4IeKVeAi4', 'RZEA-drG640', 'VFxk5fc5mcA'],
  };

  for (const [category, works] of Object.entries(expected)) {
    assert.match(page, new RegExp(`role="tab"[^>]+aria-controls="panel-${category}"`));
    const panel = page.match(new RegExp(`<section[^>]*id="panel-${category}"[^>]*>([\\s\\S]*?)\n    </section>`));
    assert.ok(panel, `Missing panel for ${category}`);
    for (const work of works) assert.ok(panel[1].includes(work), `Missing ${work} from ${category}`);
  }

  assert.equal((page.match(/<article /g) || []).length, 11);
  assert.equal((page.match(/role="tabpanel"[^>]+ hidden/g) || []).length, 4);
});

test('The In Partners starts with its original homepage capture and follows the source site', () => {
  const page = readFileSync('index.html', 'utf8');
  const project = page.match(/<article[^>]*data-project-art="1"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(project);
  assert.match(project, /data-project-cover="assets\/inpartners-hero\.webp"/);
  assert.match(project, /data-layout="editorial"/);
  assert.doesNotMatch(project, /data-feature-video=/);
  assert.deepEqual([...project.matchAll(/data-case-slot="([^"]+)"/g)].map(match => match[1]), ["lead", "offset", "pair-left", "pair-right"]);
  const sections = [...project.matchAll(/<video src="(assets\/inpartners-selected-[^"]+)" poster="([^"]+)"/g)];
  assert.deepEqual(sections.map(match => match[1]), [
    'assets/inpartners-selected-success.mp4',
    'assets/inpartners-selected-sales.mp4',
    'assets/inpartners-selected-team.mp4',
    'assets/inpartners-selected-map.mp4',
  ]);
  for (const [, video, poster] of sections) {
    assert.ok(readFileSync(video).length);
    assert.ok(readFileSync(poster).length);
  }
  assert.ok(readFileSync('assets/inpartners-hero.webp').length);
});

test('Modupixie retains its original cover and shows three real scenes in portfolio detail', () => {
  const page = readFileSync('index.html', 'utf8');
  const project = page.match(/<article[^>]*data-project-art="2"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(project);
  assert.match(project, /data-project-cover="assets\/modupixie-hero\.webp"/);
  assert.match(project, /aria-label="View Modupixie case study"/);
  assert.match(project, /data-layout="editorial"/);
  assert.match(project, /href="https:\/\/sempark\.github\.io\/modupixie\//);
  assert.doesNotMatch(project, /data-feature-video=/);
  assert.deepEqual([...project.matchAll(/data-case-slot="([^"]+)"/g)].map(match => match[1]), ["lead", "offset", "finish"]);
  const media = [...project.matchAll(/<video src="(assets\/modupixie-case-[^"]+)" poster="([^"]+)"/g)];
  assert.deepEqual(media.map(match => match[1]), [
    'assets/modupixie-case-features.mp4',
    'assets/modupixie-case-product.mp4',
    'assets/modupixie-case-customizer.mp4',
  ]);
  for (const [, video, poster] of media) {
    assert.ok(readFileSync(video).length);
    assert.ok(readFileSync(poster).length);
  }
});

test('Apps and Games open editorial case studies using their own launch and gameplay media', () => {
  const page = readFileSync('index.html', 'utf8');
  const projects = [
    [3, 'Cat Shrine', 'game-cat-shrine-link-thumbnail.jpg',
      ['game-cat-shrine-fortune', 'game-cat-shrine-prayer', 'game-cat-shrine-wish-plaque', 'game-cat-shrine-festival'], 'video'],
    [4, 'PLEEE', 'game-pleee-cover.webp',
      ['game-pleee-hall-reveal', 'game-pleee-starlight-tarot', 'game-pleee-dinner'], 'video'],
    [5, '맥덱', 'app-mac-deck-launch.webp', ['app-mac-deck-ipad', 'app-mac-deck-phone'], 'img'],
    [6, 'SEM AI Office', 'app-office-room-populated.webp', ['app-office-alerts', 'app-office-journal', 'app-office-host'], 'img'],
  ];
  const selector = index => new RegExp('<article[^>]*data-project-art="' + index + '"[^>]*>[\\s\\S]*?<\\/article>');
  for (const [index, name, cover, scenes, type] of projects) {
    const project = page.match(selector(index))?.[0];
    assert.ok(project, name);
    assert.ok(project.includes('aria-label="View ' + name + ' case study"'), name);
    assert.ok(project.includes('data-layout="editorial"'), name);
    assert.ok(project.includes('assets/' + cover), name);
    assert.ok(readFileSync('assets/' + cover).length, cover);
    const caseBody = project.split('</template>')[0].split('<template')[1];
    const entries = [...caseBody.matchAll(new RegExp('<' + type + ' src="assets/([^"]+?)\\.(mp4|webp)"', 'g'))];
    if (type === 'video') for (const scene of scenes) assert.ok(entries.some(match => match[1] === scene), scene);
    else assert.deepEqual(entries.map(match => match[1]), scenes, name);
    for (const [, path, extension] of entries) {
      assert.ok(readFileSync('assets/' + path + '.' + extension).length, path);
      if (type === 'video') assert.ok(readFileSync('assets/' + path + '.webp').length, path);
    }
  }
  for (const index of [3, 4]) assert.match(page.match(selector(index))[0], /Enter world/);
});

test('Apps category artwork uses its own toned covers without filtering the detail hero', () => {
  const page = readFileSync('index.html', 'utf8');
  const [apps] = page.match(/<section id="panel-apps"[^>]*>[\s\S]*?<\/section>/);
  const covers = [
    ['app-mac-deck-grid-cover.webp', 'app-mac-deck-launch.webp'],
    ['app-office-room-cover.webp', 'app-office-room-populated.webp'],
  ];
  for (const [card, hero] of covers) {
    assert.ok(apps.includes('data-project-cover="assets/' + card + '"'));
    assert.ok(apps.includes('class="app-list-cover" src="assets/' + card + '"'));
    assert.ok(apps.includes('data-cover-src="assets/' + hero + '"'));
    assert.ok(readFileSync('assets/' + card).length);
    assert.ok(readFileSync('assets/' + hero).length);
  }
  assert.doesNotMatch(apps, /mac-deck-icon/);
});

test('playable Games details arrange real clips in named chapters without eager video loading', () => {
  const page = readFileSync('index.html', 'utf8');
  const select = number => page.match(new RegExp('<article[^>]*data-project-art="' + number + '"[^>]*>[\\s\\S]*?<\/article>'))[0];
  for (const [id, clips] of [[3, 36], [4, 27]]) {
    const project = select(id);
    const chapters = [...project.matchAll(/<section class="case-game-chapter"[^>]*>([\s\S]*?)<\/section>/g)];
    assert.ok(chapters.length >= 4, 'Missing named chapters in Game ' + id);
    let number = 0;
    const seenVideos = new Set(), seenTitles = new Set();
    for (const [, block] of chapters) {
      assert.match(block, /<h3>[^<]+<\/h3>/);
      const videos = [...block.matchAll(/<video src="([^"]+)" poster="([^"]+)"([\s\S]*?)<\/video>/g)];
      const captions = [...block.matchAll(/<figcaption>([^<]+)<\/figcaption>/g)];
      assert.equal(videos.length, captions.length);
      assert.ok(videos.length >= 2);
      for (const [, file, poster, attrs] of videos) {
        assert.match(attrs, /preload="none"/);
        assert.match(attrs, /muted loop playsinline/);
        assert.match(attrs, /width="\d+" height="\d+"/);
        assert.ok(!seenVideos.has(file), file);
        seenVideos.add(file);
        assert.ok(readFileSync(file).length > 1000, file);
        assert.ok(readFileSync(poster).length > 1000, poster);
      }
      for (const [, caption] of captions) {
        assert.ok(!seenTitles.has(caption), caption);
        seenTitles.add(caption);
      }
      number += videos.length;
    }
    assert.equal(number, clips);
  }
  assert.match(select(3), /data-project-cover="assets\/game-cat-shrine-link-thumbnail\.jpg"/);
  assert.match(select(3), /data-cover-src="assets\/game-cat-shrine-link-thumbnail\.jpg"/);
  assert.match(select(3), /data-list-cover="assets\/game-cat-shrine-cover-gold\.webp"/);
  assert.match(select(4), /data-list-cover="assets\/game-pleee-cover-gold\.webp"/);
});

test('project cover shares a surface with a non-interactive gold transition layer', () => {
  const page = readFileSync('index.html', 'utf8');
  const script = readFileSync('gallery.js', 'utf8');
  assert.match(page, /class="project-cover-surface"[\s\S]*?class="project-detail-cover"[\s\S]*?class="project-cover-gold" aria-hidden="true" hidden/);
  assert.match(script, /coverSurface\.animate\(/);
  assert.match(script, /goldCover\.animate\(/);
  assert.match(script, /goldAtlas\.naturalWidth \/ 4/);
  assert.match(script, /reduceMotion\.addEventListener\('change',[\s\S]*?resetCoverTransition/);
});

test('shared cover expansion eases in and starts immediately', () => {
  const script = readFileSync('gallery.js', 'utf8');
  const open = script.slice(script.indexOf('function enterDetail('), script.indexOf('async function foldDetail('));
  const curve = script.match(/const detailExpandEase = 'cubic-bezier\(([^)]+)\)'/);
  assert.ok(curve, 'Expected a distinct easing for expanding covers');
  const [x1, y1, x2, y2] = curve[1].split(',').map(Number);
  const cubic = (u, a, b) => 3 * (1-u)**2 * u * a + 3 * (1-u) * u**2 * b + u**3;
  const progress = fraction => {
    let start = 0, end = 1;
    for (let i = 0; i < 25; i++) {
      const middle = (start + end) / 2;
      if (cubic(middle, x1, x2) < fraction) start = middle;
      else end = middle;
    }
    return cubic((start + end) / 2, y1, y2);
  };
  assert.ok(y1 > 0 && y1 / x1 < .2, 'Entry should move immediately, at low speed');
  assert.ok(progress(.25) < .25 && progress(.5) > .5 && progress(.5) < .75);
  assert.match(open, /revealCoverColor\(0, duration\)/);
  assert.doesNotMatch(open, /delay:\s*lead|const lead/);
});

test('Music card lists tracks and links to a downloadable portfolio', () => {
  const page = readFileSync('index.html', 'utf8');
  const music = page.match(/<article[^>]*data-project-art="0"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(music);
  assert.match(music, /data-project-cover="assets\/music-covers\/sem-personal-albums\.svg"/);
  assert.match(music, /<button[^>]+aria-label="View personal albums"/);
  assert.match(music, /href="assets\/sem-music-portfolio\.pdf" data-portfolio-pdf target="_blank"/);
  assert.equal(readFileSync('assets/sem-music-portfolio.pdf').subarray(0, 4).toString(), '%PDF');
  assert.match(music, /data-layout="editorial"/);
  const order = ['Personal Music', 'Soundtracks', 'Commercial Music', 'Rhythm Star'];
  const sections = [...music.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map(m => m[1]);
  assert.deepEqual(sections, order);
  const personal = [...music.matchAll(/<li>([^<]+)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(personal, ['Life', 'Nebula (EAST LEE:K &amp; SEM Original Mix)', 'Justin Bieber - Sorry (SEM Remix)', 'Salieri', 'Salieri Boss']);
  const releases = [...music.matchAll(/<li class="music-release">[^\n]*<span>([^<]+)<\/span><\/li>/g)].map(m => m[1]);
  assert.deepEqual(releases, ['같은 하루','궁금해','떠나','머물러줘','피워','우리의 온도','이 겨울 그대와','SHINING DAY']);
  const tracks = [...music.matchAll(/<li class="music-credit-track">([^<]+)<\/li>/g)].map(m=>m[1]);
  assert.equal(tracks.length,19);
  assert.equal(tracks[0],'Requiem For Vampire');
  assert.equal(tracks.at(-1),'J.S. Bach Invention No.13');
  assert.match(music,/https:\/\/soundcloud\.com\/sempark/);
  assert.doesNotMatch(music, /<iframe|mailto:|<audio/);
});

test('the Music PDF link clears the fixed close button at all viewport widths', () => {
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /^\.project-detail-content \{\s*width: min\(89%, var\(--project-detail-max-width\)\);/m);
  assert.match(css, /^\.project-detail\[data-case-editorial\] \.project-detail-link:has\(\[data-portfolio-pdf\]\) \{\s*--detail-inline-gutter: max\(5\.5vw, \(100vw - var\(--project-detail-max-width\)\) \/ 2\);\s*margin-inline-start: max\(0px, var\(--toolbar-left\) \+ var\(--toolbar-button-size\) \+ 12px - var\(--detail-inline-gutter\)\);/m);
});

test('the video play button is centered on its cover', () => {
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /\.project-video-play:not\(\[hidden\]\) \{\s*position: absolute;\s*inset: 50% auto auto 50%;\s*transform: translate\(-50%, -50%\);/);
});
