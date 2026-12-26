(() => {
  const canvas = document.querySelector('#resonance');
  const stage = canvas.parentElement;
  const entrance = document.querySelector('#entrance');
  const categoryCount = 5;
  const musicIndex = 0;
  const gamesIndex = 2;
  const appsIndex = 3;
  const videoIndex = 4;
  const introSkip = stage.querySelector('.stage-intro-skip');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 801px) and (hover: hover) and (pointer: fine)');
  const compactDeck = matchMedia('(max-width: 640px), (orientation: portrait)');
  const narrowMenu = matchMedia('(max-width: 640px)');
  const compactHome = matchMedia('(max-width: 640px) and (orientation: portrait), (pointer: coarse)');
  const program = globalThis.resonanceProgram;
  let started = false;

  const holdingOpening = () => stage.dataset.entry === 'waiting' || stage.dataset.entry === 'entering';

  // The controller model lacks one face, on the front of its right grip, so no grains fall there. A share
  // of the grains from its hidden back moves onto that face, with the finish of the grains beside it.
  function fillController(seeds) {
    const [a, b, c] = [[0.5309, 0.1839, 0.0982], [0.68, 0.1608, 0.0987], [0.6569, 0.4395, 0.1311]];
    const back = [], beside = [];
    let total = 0;
    for (let o = 0; o < seeds.length; o += 4) {
      if (Math.floor(seeds[o + 3]) !== 6) continue;
      total++;
      const x = seeds[o], y = seeds[o + 1], z = seeds[o + 2];
      if (z < -0.13 && Math.abs(x) < 0.45) back.push(o);
      if (z > 0.09 && x > 0.4 && x < 0.6 && y > 0.2 && y < 0.5) beside.push(seeds[o + 3]);
    }
    const moved = Math.min(back.length, Math.round(total * 0.0058));
    if (!beside.length) return;
    for (let i = 0; i < moved; i++) {
      const o = back[Math.floor(i * back.length / moved)];
      // An even scatter over the triangle.
      let u = (i * 0.7548776662 + 0.5) % 1, v = (i * 0.5698402910 + 0.5) % 1;
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      for (let axis = 0; axis < 3; axis++) seeds[o + axis] = a[axis] + u * (b[axis] - a[axis]) + v * (c[axis] - a[axis]);
      seeds[o + 3] = beside[i % beside.length];
    }
  }

  function createFrontCategory(button, links, seeds, firstIcon, grainsPerIcon) {
    const preview = button.querySelector('canvas');
    const label = button.querySelector('span');
    const context = preview.getContext('2d');
    if (!context) return;
    const width = Number(preview.dataset.drawWidth);
    const { height } = preview;
    const images = [];
    let current;
    let chosen = -Infinity; // When the current icon was chosen.
    let pressed;

    // Grains are drawn into a surface: the icon's own canvas, or while the first icon gathers, a
    // canvas twice as wide and tall laid over it, so the swirl has room and fades out in an oval
    // instead of meeting the edge of a box.
    const surface = (element, drawing) => ({
      element, context: drawing, width: element.width, height: element.height,
      image: drawing.createImageData(element.width, element.height),
      glow: new Float32Array(element.width * element.height),
      pale: new Float32Array(element.width * element.height),
    });
    const own = surface(preview, context);
    let wide;
    let target = own;
    let frameRequest = 0;
    // Scrolling the disc sideways drags the icon behind it; when the scroll stops a spring
    // carries it past the middle and back, so it settles with a recoil.
    const sway = { push: 0, offset: 0, speed: 0, angle: undefined, time: 0 };
    // The first icon to appear gathers out of a swirl of grains, once; later choices change at once.
    const arrival = { time: -Infinity, shown: false };
    const gatherSeconds = 0.9;
    const gatherSpread = 0.4;
    const globeLandYaw = -0.35;
    const hash = (x, y) => {
      let a = (x * 0.1031) % 1, b = (y * 0.1031) % 1, c = a;
      const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
      a += d; b += d; c += d;
      return (((a + b) * c) % 1 + 1) % 1;
    };

    // A finger on the globe: where it is on the icon's canvas and how strongly it still shows.
    const touch = { x: 0, y: 0, down: false, strength: 0 };

    // The icon's grains in its own space, the canvas fit, and each grain's tone and phase.
    function prepare(index) {
      const first = (firstIcon + index * grainsPerIcon) * 4;
      const yaw = index === 1 ? 0.75 : 0.12;
      const grains = new Float32Array(grainsPerIcon * 5);
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (let i = 0; i < grainsPerIcon; i++) {
        const offset = first + i * 4;
        const x = seeds[offset] * Math.cos(yaw) - seeds[offset + 2] * Math.sin(yaw);
        const y = -seeds[offset + 1];
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
        const finish = seeds[offset + 3] % 1;
        // The globe stores a direct map value. Meshes store a six-bit surface tone.
        const tone = index === 1 ? finish : (Math.round(finish * 1048576) >>> 14) / 63;
        const grainIndex = firstIcon + index * grainsPerIcon + i;
        const phase = hash(grainIndex % 17081, Math.floor(grainIndex / 17081));
        grains.set([seeds[offset], seeds[offset + 1], seeds[offset + 2], tone, phase], i * 5);
      }
      // The icon keeps its former size in the middle 80% of the canvas, so grains that leap out
      // of it have room instead of being cut at the edge. The long, thin guitar is held back by the
      // width alone, so it takes more of it (and a wider canvas, data-wide in styles.css).
      const across = index === musicIndex ? 0.92 : 0.8;
      const scale = Math.min((width * across - 24) / (right - left), (height * 0.8 - 18) / (bottom - top));
      // Half the guitar's grains are bright (pickguard and pickups) and it is drawn larger, so it is
      // dimmed to sit level with the app icon.
      const gain = index === musicIndex ? 0.6 : 1;
      return { grains, yaw, globe: index === 1, scale, gain, centerX: (right + left) / 2, centerY: (bottom + top) / 2, radius: (bottom - top) / 2,
        index, halfWidth: (right - left) / 2 };
    }

    function dot(x, y, opacity, tone) {
      // Check each axis before flattening the coordinates: crossing the edge
      // of a row must not light a pixel on the opposite side of the canvas.
      if (x < 0 || x >= target.width || y < 0 || y >= target.height) return;
      const pixel = y * target.width + x;
      // Grains add up where they overlap, like the additive grains on the disc.
      target.glow[pixel] += opacity / 255;
      target.pale[pixel] += opacity / 255 * tone;
    }

    // The same two colours as the icons on the disc (gold and paleGold in resonance.wgsl), mixed by
    // each grain's tone as solidMaterial does. Where light piles up past full it pales a little.
    const deep = [0.52, 0.24];
    const light = [0.80, 0.60];
    const full = [0.86, 0.71]; // iconFull in resonance.wgsl.
    function develop() {
      const { glow, pale, image, context } = target;
      const data = image.data;
      for (let pixel = 0; pixel < glow.length; pixel++) {
        const value = glow[pixel];
        const offset = pixel * 4;
        if (value <= 0) { data[offset + 3] = 0; continue; }
        const white = Math.min(1, Math.max(0, value - 1) * 0.6);
        data[offset] = 255;
        const tone = pale[pixel] / value;
        for (let channel = 0; channel < 2; channel++) {
          const tint = deep[channel] + (light[channel] - deep[channel]) * tone;
          data[offset + 1 + channel] = 255 * (tint + (full[channel] - tint) * white);
        }
        data[offset + 3] = Math.min(255, value * 255);
      }
      context.putImageData(image, 0, 0);
    }

    // The same motion as the icons on the disc (resonance.wgsl, the seed.w >= 4 branch and
    // setSculptureRotation): the shape swings 18 degrees every 14 s (the globe turns once in 58 s),
    // and now and then a bright grain leaps out of the surface and falls back.
    function draw(time) {
      const icon = images[current];
      if (!icon) return;
      const gathered = motion.matches ? Infinity : time - arrival.time;
      const gathering = gathered < gatherSeconds + gatherSpread && preview.offsetWidth > 0;
      if (gathering && !wide) {
        const element = document.createElement('canvas');
        element.width = width * 2;
        element.height = height * 2;
        element.setAttribute('aria-hidden', 'true');
        Object.assign(element.style, {
          position: 'absolute',
          left: `${preview.offsetLeft + preview.offsetWidth / 2}px`,
          top: `${preview.offsetTop + preview.offsetHeight / 2}px`,
          width: `${preview.offsetWidth * element.width / preview.width}px`,
          height: `${preview.offsetHeight * 2}px`,
          margin: '0',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
        });
        button.append(element);
        preview.style.visibility = 'hidden';
        wide = surface(element, element.getContext('2d'));
      } else if (!gathering && wide) {
        wide.element.remove();
        wide = undefined;
        preview.style.visibility = '';
      }
      target = wide ?? own;
      target.glow.fill(0);
      target.pale.fill(0);
      paint(icon, time, gathered);
      develop();
    }

    // gathered: seconds since the icon first appeared.
    function paint(icon, time, gathered) {
      const still = motion.matches;
      const { width: across, height: down } = target;
      const turn = (period, seconds = time) => 2 * Math.PI * (seconds % period) / period;
      // The globe first faces its widest spread of land (measured from its map grains, yaw -0.35
      // shows the most), then turns from there, so it never opens on the Pacific.
      const spun = Number.isFinite(arrival.time) ? Math.max(0, time - arrival.time) : 0;
      const yaw = (icon.globe ? globeLandYaw : icon.yaw)
        + (still ? 0 : icon.globe ? -turn(58, spun) : 18 * Math.PI / 180 * Math.sin(turn(14)))
        + 0.55 * sway.offset;
      let shift = 70 * sway.offset;
      // On narrow screens the wide guitar can reach the viewport before it
      // reaches the canvas edge. Soften only the tail of a strong recoil.
      if (icon.index === musicIndex && Math.abs(shift) > 42) {
        shift = Math.sign(shift) * (42 + 12 * (1 - Math.exp(-(Math.abs(shift) - 42) / 12)));
      }
      const clock = time * 0.24;
      const cosine = Math.cos(yaw), sine = Math.sin(yaw);
      const pitchCos = Math.cos(0.15), pitchSin = Math.sin(0.15);
      const { grains, scale, centerX, centerY, globe, gain, radius, halfWidth } = icon;
      const live = !still;
      const touchX = touch.x + (across - preview.width) / 2, touchY = touch.y + (down - height) / 2;
      const reached = live && touch.strength > 0.01 ? touch.strength : 0;
      // The wandering light over the side facing the viewer, as iconSweep in resonance.wgsl.
      const moment = time + 5.3 * (icon.index - 1);
      const sweepX = 0.68 * Math.sin(moment * 0.9), sweepY = 0.55 * Math.sin(moment * 1.27 + 1);
      const sweepZ = Math.sqrt(1 - sweepX * sweepX - sweepY * sweepY);
      const settled = live ? Math.min(1, Math.max(0, (Math.min(gathered, time - chosen) - 0.5) / 1.2)) : 0;
      // A direction on the globe: right, up and toward the viewer. The other icons are nearly flat, so
      // there it is a spot that crosses their face.
      const sweep = (x, y, z) => {
        const near = Math.min(1, Math.max(0, globe ? (x * sweepX + y * sweepY + z * sweepZ - 0.62) / 0.38
          : 1 - Math.hypot((x * radius) / halfWidth - sweepX, y - sweepY) / 0.85));
        return near * near * (3 - 2 * near);
      };
      // How near a canvas point is to the finger, 0 to 1.
      const near = (x, y) => {
        const span = ((x - touchX) ** 2 + (y - touchY) ** 2) / 12100;
        return span >= 1 ? 0 : reached * (1 - span) ** 2;
      };
      for (let i = 0; i < grainsPerIcon; i++) {
        const o = i * 5;
        const phase = grains[o + 4];
        const grain = phase * phase;
        const shimmer = still ? 0.5 : 0.5 + 0.5 * Math.sin(phase * 38 + clock * 3.45);
        const breathing = Math.sin(clock * 2.2 - clock + phase * 7);
        const high = Math.min(1, Math.max(0, (phase - 0.83) / 0.17));
        const fray = still ? 0 : shimmer ** 7 * (0.028 + 0.10 * high * high * (3 - 2 * high));
        const localX = grains[o] - fray;
        const localY = grains[o + 1];
        const localZ = grains[o + 2] + fray * breathing;
        const x = localX * cosine - localZ * sine;
        const depth = localX * sine + localZ * cosine;
        const y = -(localY + fray * 0.68) * pitchCos + depth * pitchSin;
        const px = across / 2 + (x - centerX) * scale + shift * (1 + 0.25 * y);
        const py = down / 2 + (y - centerY) * scale;
        const facing = globe ? Math.max(0, Math.min(1, (depth + 0.025) * 9)) : 1;
        // About 40% brighter than before, so the chosen icon reads first.
        const light = (0.56 + 1.48 * grain + 0.19 * shimmer) * 1.7;
        const tone = grains[o + 3];
        // The globe's land (its bright map values) is lifted so the continents stand out.
        const land = globe ? Math.min(1, Math.max(0, (tone - 0.45) / 0.4)) : 0;
        // Dark parts are lifted too, the sea most, so the whole shape reads, still under its light.
        const sea = globe ? 110 * (1 - land) : 84 * (1 - tone);
        let level = (44 + 203 * tone + sea) * facing * light * gain * (1 + 0.8 * land * land * (3 - 2 * land));
        let drawX = px, drawY = py;
        if (settled > 0) {
          // A few grains at a time flash, each to its own beat, and the wandering light passes over them.
          const twinkle = Math.max(0, Math.sin(time * (1.3 + 2.2 * ((phase * 17) % 1)) + phase * 90)) ** 40;
          level *= 1 + settled * (4.5 * twinkle + 1.1 * sweep((x - centerX) / radius, (centerY - y) / radius, depth / radius));
        }
        if (reached > 0) {
          // Grains under the finger light up; the shape itself never moves.
          const lit = near(px, py);
          level *= 1 + 3 * lit;
        }
        // Each grain is let go at its own moment, swirls in from a wide scattered ring and lights as
        // it lands. On the wide surface grains dim toward an oval, so no box edge ever shows.
        if (gathered < gatherSeconds + gatherSpread) {
          const progress = Math.min(1, Math.max(0, (gathered - gatherSpread * phase) / gatherSeconds));
          const away = (1 - progress) ** 3;
          level *= 1 - away * 0.75;
          const angle = phase * 44 + i * 0.37;
          const reach = (0.16 + 0.3 * ((phase * 7.13) % 1)) * width * away;
          const swirl = angle + away * 1.6;
          drawX += Math.cos(swirl) * reach;
          drawY += Math.sin(swirl) * reach * 0.55;
          const oval = Math.hypot(drawX / across * 2 - 1, drawY / down * 2 - 1);
          if (oval >= 1) continue;
          level *= Math.min(1, (1 - oval) / 0.3);
        }
        // Shared between the four nearest pixels, so a grain glides instead of jumping a pixel at a time.
        const column = Math.floor(drawX), line = Math.floor(drawY);
        const right = drawX - column, below = drawY - line;
        const splat = (x, y, amount) => {
          dot(x, y, amount * (1 - right) * (1 - below), tone);
          dot(x + 1, y, amount * right * (1 - below), tone);
          dot(x, y + 1, amount * (1 - right) * below, tone);
          dot(x + 1, y + 1, amount * right * below, tone);
        };
        splat(column, line, level);
        splat(column + 1, line, level * 0.7);
        splat(column, line + 1, level * 0.7);
        if (land > 0) {
          // Land grains are already at full light, so they read brighter by covering more.
          splat(column - 1, line, level * 0.7 * land);
          splat(column, line - 1, level * 0.7 * land);
          splat(column + 1, line + 1, level * 0.5 * land);
        }
      }
    }

    function settle(now) {
      const delta = Math.min(0.05, Math.max(0, now / 1000 - (settle.time ?? now / 1000)));
      settle.time = now / 1000;
      // The scroll's pull fades quickly once the finger stops; the spring is underdamped.
      sway.push *= Math.exp(-delta * 9);
      const pull = 140 * (sway.push - sway.offset) - 6 * sway.speed;
      sway.speed += pull * delta;
      sway.offset += sway.speed * delta;
      // The finger's light comes up at once and lingers after it lifts.
      touch.strength += ((touch.down ? 1 : 0) - touch.strength) * (1 - Math.exp(-delta * (touch.down ? 14 : 2.6)));
    }

    function follow(event) {
      const box = preview.getBoundingClientRect();
      if (!box.width) return;
      touch.x = (event.clientX - box.left) / box.width * preview.width;
      touch.y = (event.clientY - box.top) / box.height * height;
    }

    function animate(now) {
      frameRequest = 0;
      if (button.hidden) return;
      settle(now);
      if (preview.offsetWidth) draw(now / 1000);
      if (!motion.matches) frameRequest = requestAnimationFrame(animate);
    }

    button.addEventListener('pointerdown', (event) => { pressed = current; touch.down = true; follow(event); });
    button.addEventListener('pointercancel', () => { pressed = undefined; });
    addEventListener('pointermove', (event) => { if (touch.down) follow(event); }, { passive: true });
    for (const ending of ['pointerup', 'pointercancel']) addEventListener(ending, () => { touch.down = false; });
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const index = event.detail > 0 ? pressed ?? current : current;
      pressed = undefined;
      const link = links[index];
      if (event.detail === 0) link?.focus({ preventScroll: true });
      link?.click();
    });

    return (index, angle) => {
      const now = performance.now() / 1000;
      if (!motion.matches && angle !== undefined && sway.angle !== undefined) {
        let turned = angle - sway.angle;
        turned -= 2 * Math.PI * Math.round(turned / (2 * Math.PI));
        const delta = now - sway.time;
        if (delta > 0 && delta < 0.2) {
          sway.push = Math.max(-1, Math.min(1, sway.push + (-0.35 * turned / delta - sway.push) * 0.5));
        }
      }
      sway.angle = angle;
      sway.time = now;
      if (current === index) return;
      const first = !arrival.shown && index !== undefined;
      if (first) { arrival.shown = true; arrival.time = now; }
      current = index;
      chosen = now;
      button.hidden = index === undefined;
      if (button.hidden) return;
      button.toggleAttribute('data-wide', index === musicIndex);
      images[index] ??= prepare(index);
      label.textContent = links[index].textContent.trim();
      // The name surfaces out of a blur once the grains have mostly landed.
      if (first && !motion.matches) {
        label.animate([
          { opacity: 0, filter: 'blur(6px)', transform: 'translateY(6px)' },
          { opacity: 1, filter: 'blur(0)', transform: 'none' },
        ], { duration: 600, delay: 260, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' });
      }
      draw(performance.now() / 1000);
      if (!frameRequest) frameRequest = requestAnimationFrame(animate);
    };
  }

  async function start() {
    if (started || entrance.hidden || !navigator.gpu || !program) return;
    started = true;
    stage.dataset.renderer = 'pending';

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      stage.dataset.renderer = 'fallback';
      return;
    }
    const device = await adapter.requestDevice();
    const context = canvas.getContext('webgpu');
    if (!context) {
      stage.dataset.renderer = 'fallback';
      device.destroy();
      return;
    }
    const format = navigator.gpu.getPreferredCanvasFormat();
    const sampleCount = 4;
    const nav = entrance.querySelector('.stage-navigation:not([hidden])');
    const links = nav ? [...nav.querySelectorAll('[data-stage-category]')] : [];
    const showCategories = Number(links.length > 0);
    const frameUniformBytes = 48; // Wasm's frame fields, followed by the browser's lens fit.
    const maxDeckProjects = 8;
    const mediaOffset = 24 + 8 * maxDeckProjects;
    const browserFrame = new Float32Array(mediaOffset + 16);
    const projection = browserFrame.subarray(0, 4);
    const deck = browserFrame.subarray(4, 8);
    const deckPose = browserFrame.subarray(8, 12);
    const deckTiles = browserFrame.subarray(12, 12 + 4 * maxDeckProjects);
    const tileHover = browserFrame.subarray(12 + 4 * maxDeckProjects, 12 + 8 * maxDeckProjects);
    const pointerFrame = browserFrame.subarray(12 + 8 * maxDeckProjects, 16 + 8 * maxDeckProjects);
    const edgeRelease = browserFrame.subarray(16 + 8 * maxDeckProjects, 20 + 8 * maxDeckProjects);
    const releasePointer = browserFrame.subarray(20 + 8 * maxDeckProjects, 24 + 8 * maxDeckProjects);
    const media = browserFrame.subarray(mediaOffset, mediaOffset + 4);
    const entryRing = browserFrame.subarray(mediaOffset + 4, mediaOffset + 8);
    const discTransform = browserFrame.subarray(mediaOffset + 8, mediaOffset + 12);
    const globeTouch = browserFrame.subarray(mediaOffset + 12); // Clip XY and how strongly the pointer lights the disc's icons.
    let globePointed = false;
    let globeTouchTime;
    const cameraFrame = new Float32Array(12);
    const projectMenu = stage.querySelector('.stage-project-links');
    const projectList = projectMenu?.querySelector('ul');
    const detailDialog = document.querySelector('.project-detail');
    const uniformBuffer = device.createBuffer({
      size: frameUniformBytes + browserFrame.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const focusOffset = categoryCount * 4;
    const labelOffset = focusOffset + Math.ceil(categoryCount / 4) * 4;
    const compactLabelHalfWidths = new Float32Array(categoryCount);
    const rimOffset = labelOffset + categoryCount * 4;
    const metadataOffset = rimOffset + categoryCount * 4;
    const rotationOffset = metadataOffset + 8;
    const orbit = new Float32Array(rotationOffset + categoryCount * 12);
    const orbitBuffer = device.createBuffer({
      size: orbit.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const orbitMetadata = new Uint32Array(orbit.buffer, metadataOffset * 4, 4);
    const seedRanges = new Uint32Array(orbit.buffer, (metadataOffset + 4) * 4, 4);
    const silhouetteStride = 3;
    const globeTriangleLimit = 98;
    const meshes = [];
    let silhouetteVertices;
    let silhouetteBuffer;
    const filledCategories = [musicIndex, 1, gamesIndex, appsIndex, videoIndex];
    let showFrontCategory;
    const pivotHeights = [0.35, 0.49, 0.49, 0.49, 0.46];
    let globeOutline;
    const silhouetteRanges = Array.from({ length: categoryCount }, () => [0, 0]);
    let silhouetteLength = 0;

    // A shallow surface field shared by every existing layer of grains.
    const fieldSize = 33;
    const fieldStep = 1 / 90;
    let displacement = new Float32Array(fieldSize * fieldSize * 4);
    let nextDisplacement = new Float32Array(displacement.length);
    const velocity = new Float32Array(displacement.length);
    const movers = new Float32Array(categoryCount * 7);
    let previousIcons;
    let previousSurfaceTime;
    let remainingTime = 0;
    const surfaceBuffer = device.createBuffer({
      size: displacement.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    let viewWidth = 1;
    let viewHeight = 1;
    let selection = -1;
    let deckItems = [];
    const visibleDeckSlots = [];
    const deckSpacing = 0.94;
    const neighborTilt = 22 * Math.PI / 180;
    let deckHorizontalRadius = 0;
    let deckVerticalRadius = 0;
    let deckPhaseScale = 1;
    let deckAngle = 0;
    let deckFocus = -1;
    let detailSpread = 0;
    let deckPointer;
    let particleDelta = 0;
    let statue; // The stone figure at the right edge (statue.js).
    const statueSpot = { z: -2.3, y: undefined, depth: 1, scale: 1, discX: 0, discY: 0 }; // Where it stands on the floor.
    let lastHoveredCard;
    let flowRelease;
    let releaseEase = 1;
    let deckTarget = 0;
    let requestedProjectStep;
    let lastDeckWheel = -Infinity;
    let discSpin = 0;
    let lastDiscTime = 0;
    const expansion = new Float32Array(categoryCount);
    const pickedYaw = new Float32Array(categoryCount);
    const pickedScale = new Float32Array(categoryCount).fill(1.15);
    const iconDepth = new Float32Array(categoryCount);
    const figureDepth = new Float32Array(categoryCount);
    const iconOrder = links.map((_, index) => index);
    const orbitNames = links.map((link) => link.querySelector('.stage-orbit-name'));
    const hasOrbitNames = orbitNames.length > 0 && orbitNames.every(Boolean);
    const orbitTitles = hasOrbitNames ? orbitNames.map((name) => {
      const title = document.createElement('span');
      title.className = 'stage-orbit-title';
      title.dataset.name = name.textContent.trim();
      title.setAttribute('aria-hidden', 'true');
      name.after(title);
      return title;
    }) : [];
    const wordmarkLayout = new Float32Array(categoryCount * 3);
    const wordmarkEmphasis = new Float32Array(categoryCount);
    let titleWidthRatios;
    let wordmarksVisible = false;
    let colorTexture;
    let colorView;
    let depthTexture;
    let depthView;
    let centerDepth = 0;
    const sculpturePoints = Array.from({ length: categoryCount }, () => []);
    const fits = Array.from({ length: categoryCount }, () => ({ width: 0, height: 0, yaw: 0, scale: 2.05 }));
    const hitFigures = new Float32Array(categoryCount * 4);
    let pass;
    let compiled;
    let iconCount;
    let groups;
    let scheduled = 0;
    let exited = false;
    let visible = true;
    const introDuration = 6.98;
    const rimHeight = 0.64;
    const introSpeed = 0.8;
    const captionTime = 6.82;
    const ringCount = 5;
    const grainsPerRing = 14000;
    // Two more film rings follow the fifth close behind, inside its pass: the opening keeps its length.
    const trailRings = 2;
    const ringLeadSeconds = 0.9;
    // Slower than The Atelier's 2.5 s wheel capture so each ring's line can be read.
    const ringPassSeconds = 4.5;
    // Chapters are timed in design seconds against a four-second ring pass, so they keep their
    // place against the rings when the pass changes.
    const designPassSeconds = 4;
    const artDuration = ringLeadSeconds + ringPassSeconds * ringCount;
    const artBackgroundFade = 0.65;
    // The overhead view holds while the signature settles in the last ring.
    const overheadHoldSeconds = 7.4;
    const story = stage.querySelector('.stage-story');
    const storyTiming = { lead: ringLeadSeconds, pass: ringPassSeconds, count: ringCount, hold: overheadHoldSeconds };
    const approachDuration = artDuration + overheadHoldSeconds;
    // The audio markers use the same design clock as the particle chapters.
    const fromDesignTime = (seconds) => ringLeadSeconds + seconds * ringPassSeconds / designPassSeconds;
    const soundDetailGain = 0.5;
    const openingSoundCues = [
      [0.025, 'open'],
      ...[[-0.25, 'sand'], [3.6, 'network'], [7.9, 'play'], [11.8, 'grooves'], [16, 'film']]
        .map(([at, cue]) => [fromDesignTime(at), cue]),
      ...[0.35, 0.70].map(lag => [ringLeadSeconds + (ringCount - 1 + lag) * ringPassSeconds, 'filmTrail']),
      [artDuration, 'overhead'],
      [approachDuration, 'fall'],
    ];
    // The first four ring planes accelerate as they approach the frame edge (mediaRushDepth).
    const ringRush = [0.7, 0.35, 0.5, 0.25, 2.2];
    const ringApproachSeconds = globalThis.portfolioIntroSound?.ringApproachSeconds ?? 0;
    for (const [index, rush] of ringRush.slice(0, -1).entries()) {
      const pastFrame = 2 / (1 + Math.sqrt(1 + 4 * rush));
      const crossing = ringLeadSeconds + (index + pastFrame) * ringPassSeconds;
      openingSoundCues.push([crossing - ringApproachSeconds, 'ringPass', index]);
    }
    // Middle of each lettering scatter's landing window in lineVertex.
    const lineLandings = [0.485, 0.885, 0.835, 0.835, 0.61];
    for (const [index, offset] of lineLandings.entries()) {
      openingSoundCues.push([ringLeadSeconds + index * ringPassSeconds + 0.6 + offset, 'textForm', index]);
    }
    // Tone onset and the five changes of shape on the vibrating sand plate.
    [0.62, 1.4, 2.3, 3.2, 4.1, 5.0].forEach((at, index) => {
      openingSoundCues.push([fromDesignTime(at), 'sandTone', index, undefined, soundDetailGain]);
    });
    // The digits send an outward pulse as each of the four groove rings finishes.
    openingSoundCues.push([fromDesignTime(12.2), 'codeDigit', undefined, undefined, soundDetailGain]);
    for (let ring = 1; ring <= 4; ring++) {
      openingSoundCues.push([fromDesignTime(12.2 + 0.75 * ring), 'codePulse', ring - 1, undefined, soundDetailGain]);
    }
    // The ring gate advances twice a second until it leaves the view. The wall strips
    // then accelerate: filmScroll(t) crosses film frames 3, 6 and 10 at these design times.
    for (let frameIndex = 1; frameIndex <= 4; frameIndex++) {
      openingSoundCues.push([fromDesignTime(16) + frameIndex * 0.5, 'filmTick', frameIndex - 1, undefined, soundDetailGain]);
    }
    [18.3972, 18.8434, 19.1988].forEach((at, index) => {
      openingSoundCues.push([fromDesignTime(at), 'filmTick', index + 4, undefined, soundDetailGain]);
    });
    openingSoundCues.push([fromDesignTime(19.4), 'filmStretch'],
      [fromDesignTime(20.30), 'logoGrains', undefined, undefined, soundDetailGain]);
    const descentSoundCues = [
      [0.72, 'touch'], [1.44, 'edgeSpill'], [2.46, 'settle'], [3.45, 'ripple'],
      [4.65, 'gather'], [6.35, 'iconResolve', soundDetailGain], [captionTime, 'menu'],
    ];
    const signatureSoundCues = [[0.5, 'logoName'], [0.9, 'logoLine']]; // Matches the two CSS delays.
    let signatureSoundTime;
    let elapsed = stage.dataset.entry === 'skipped' ? introDuration : 0;
    let approachTime = 0;
    // Sand for the first chapter, stepped on the GPU only while it can be seen.
    const sandGrains = 200000;
    const sandClock = new Float32Array(4);
    let sandActive = false;
    // The second chapter's network: nodes, then the grains drawn along each link between near nodes.
    const webNodes = 900;
    const webLinkGrains = 20;
    let webActive = false;
    // The third chapter: two balls of light circle the tunnel wall in opposite directions, swinging
    // toward the camera and away. Each bounce throws a burst of square pixel sparks. In the flat
    // band the shader maps onto the wall, radius 1.08 is far down the tunnel and 1.55 is nearest.
    const playBalls = 2;
    const playTrail = 25;
    const playSparks = 78;
    const playSlots = playBalls * playTrail + playSparks;
    const playCells = new Float32Array(playSlots * 4);
    let playActive = false;
    // The fourth chapter's dust on and around the disc; every grain's path is worked out in the shader.
    const restGrains = 16000;
    // The disc's ones and zeros: enough glyph slots for every groove ring; spare ones stay hidden.
    const codeGlyphs = 340;
    // The star cylinder behind the whole opening: each star is a head and a three-grain tail.
    const starCount = 6000;
    // The fifth chapter's film: four strips, 64 grains across and 240 down the tunnel wall.
    const filmGrains = 4 * 64 * 240;
    let filmActive = false;
    // Each story line is carried in by grains: five line frames, then up to 1200 points per line.
    const storyLineCount = 5;
    const lineSlots = 1200;
    const lineCopies = 5; // Two carry a line in and rest on it; the others join as it turns to dust.
    // Each line's letters enter their own way (styles.css, data-voice). An English line's grains land in step:
    // after a lag from its first frame, sweeping left to right over the time its letters take to enter.
    const lineLag = [0.3, 0.45, 0.35, 0.2, 0.55];
    const lineSweep = [0.25, 0.75, 0.85, 1.15, 0];
    const gameLine = 2;
    // A Korean line's grains, and the game's, belong to one letter each and move with it. When a letter sets
    // out, in seconds, by its place, its distance from the line's middle and the line's pace, as in styles.css.
    const letterWaits = [
      (i, middle) => Math.abs(i - middle) * 0.09,
      (i, middle, pace) => i * 0.034 * pace,
      (i, middle, pace) => i * 0.05 * pace,
      (i, middle, pace) => i * 0.06 * pace + 0.15,
      () => 0,
    ];
    // Two records per line, its live frame and how its letters enter, then the grains' targets.
    const lineHeader = 2 * storyLineCount;
    const linePoints = new Float32Array((lineHeader + storyLineCount * lineSlots) * 4);
    const lineWidths = new Float32Array(storyLineCount);
    const lineHeights = new Float32Array(storyLineCount);
    const lineInkHeights = new Float32Array(storyLineCount); // Height of each line's letters themselves, in CSS pixels.
    const lineReaches = new Float32Array(storyLineCount); // From each line's centre to the farthest corner of its letters.
    let lineActive = false;
    let lineKey = '';

    // Draws each line at its settled spacing, character by character where the page sets it,
    // and keeps an even spread of its inked pixels as offsets from the line's centre.
    function sampleLines() {
      const lines = [...(story?.querySelectorAll('.stage-story-line') ?? [])];
      const view = canvas.getBoundingClientRect();
      const key = [view.width, view.height, story?.lang].join();
      if (lines.length !== storyLineCount || key === lineKey || view.width < 1 || document.fonts.status !== 'loaded') return false;
      lineKey = key;
      linePoints.fill(0);
      const range = document.createRange();
      lines.forEach((line, k) => {
        const carried = story.lang === 'ko' || k === gameLine;
        const pace = Number(line.style.getPropertyValue('--pace')) || 1;
        const middle = (line.textContent.replaceAll(' ', '').length - 1) / 2;
        const letters = [];
        const twin = line.cloneNode(true);
        twin.classList.add('is-active', 'is-measuring');
        twin.classList.remove('is-past');
        Object.assign(twin.style, { transition: 'none', opacity: '0' });
        line.parentElement.append(twin);
        const box = twin.getBoundingClientRect();
        lineWidths[k] = box.width;
        lineHeights[k] = box.height;
        lineReaches[k] = 0;
        const style = getComputedStyle(twin);
        const em = parseFloat(style.fontSize); // Read now: the style empties once the twin is gone.
        const scale = 2;
        const pad = 4;
        const ink = document.createElement('canvas');
        ink.width = Math.ceil((box.width + pad * 2) * scale);
        ink.height = Math.ceil((box.height + pad * 2) * scale);
        const pen = ink.getContext('2d', { willReadFrequently: true });
        pen.scale(scale, scale);
        pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        pen.textBaseline = 'middle';
        pen.fillStyle = '#fff';
        const upper = style.textTransform === 'uppercase';
        const walker = document.createTreeWalker(twin, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (let index = 0; index < node.length; index++) {
            const glyph = upper ? node.data[index].toUpperCase() : node.data[index];
            if (!glyph.trim()) continue;
            range.setStart(node, index);
            range.setEnd(node, index + 1);
            const rect = range.getBoundingClientRect();
            if (!rect.width) continue;
            const across = Math.max(box.left + box.width / 2 - rect.left, rect.right - box.left - box.width / 2);
            // A letter's box is taller than the letter, so only most of its height counts.
            const down = Math.abs((rect.top + rect.bottom) / 2 - box.top - box.height / 2) + rect.height * 0.3;
            lineReaches[k] = Math.max(lineReaches[k], Math.hypot(across, down));
            letters.push(rect);
            pen.fillText(glyph, rect.left - box.left + pad, (rect.top + rect.bottom) / 2 - box.top + pad);
          }
        }
        twin.remove();
        const alpha = pen.getImageData(0, 0, ink.width, ink.height).data;
        const filled = [];
        for (let index = 3; index < alpha.length; index += 4) if (alpha[index] > 110) filled.push((index - 3) / 4);
        const inkTop = Math.floor(filled[0] / ink.width);
        const inkBottom = Math.floor(filled[filled.length - 1] / ink.width) + 1;
        lineInkHeights[k] = filled.length ? (inkBottom - inkTop) / scale : 0;
        if (k === 3 && filled.length) {
          // A line box leaves uneven room around its letters. The digit rings mirror around this line,
          // so its letters, not its box, sit on the disc's centre. The grains follow the moved box.
          let inkLeft = ink.width;
          let inkRight = 0;
          for (const pixel of filled) {
            inkLeft = Math.min(inkLeft, pixel % ink.width);
            inkRight = Math.max(inkRight, pixel % ink.width + 1);
          }
          const shiftX = (ink.width - inkLeft - inkRight) / 2 / scale;
          const shiftY = (ink.height - inkTop - inkBottom) / 2 / scale;
          line.style.translate = `${shiftX.toFixed(2)}px ${shiftY.toFixed(2)}px`;
        }
        linePoints.set([carried ? k + 1 : 0, 2 * em / view.height, 0, 0], (storyLineCount + k) * 4);
        const count = Math.min(lineSlots, filled.length);
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        for (let slot = 0; slot < count; slot++) {
          const pixel = filled[Math.floor(slot * filled.length / count)];
          const x = box.left - pad + ((pixel % ink.width) + 0.5) / scale;
          const y = box.top - pad + (Math.floor(pixel / ink.width) + 0.5) / scale;
          // The last value marks a slot in use and carries when its grain lands, or when its letter sets out.
          const along = Math.min(1, Math.max(0, (x - box.left) / box.width));
          const letter = letters.reduce((best, rect, index) => {
            // A stroke may reach past its letter's box, so take the nearest letter on its own row.
            const away = (r) => Math.max(r.left - x, x - r.right, 0) + 4 * Math.max(r.top - y, y - r.bottom, 0);
            return away(rect) < away(letters[best]) ? index : best;
          }, 0);
          const landing = carried ? letterWaits[k](letter, middle, pace) : lineLag[k] + along * lineSweep[k];
          // The line's number and the letter's share the third value.
          linePoints.set([(x - cx) / view.width * 2, -(y - cy) / view.height * 2, k + 8 * letter, 1 + landing], (lineHeader + k * lineSlots + slot) * 4);
        }
      });
      return true;
    }

    // Each line's live centre and size against its settled size (spacing easing, growth as it leaves), read every frame.
    function frameLines() {
      const view = canvas.getBoundingClientRect();
      story.querySelectorAll('.stage-story-line').forEach((line, k) => {
        const box = line.getBoundingClientRect();
        const x = box.left + box.width / 2 - view.left;
        const y = box.top + box.height / 2 - view.top;
        linePoints.set([x / view.width * 2 - 1, 1 - y / view.height * 2,
          lineWidths[k] ? box.width / lineWidths[k] : 1, lineHeights[k] ? box.height / lineHeights[k] : 1], k * 4);
      });
    }

    // The finale's light lands on points sampled from the signature's lettering, in clip space.
    const wordTargets = 3000;
    const wordCopies = 3;
    const wordPoints = new Float32Array(wordTargets * 4);
    let wordActive = false;
    let wordKey = '';

    // Draws the signature as the page sets it and keeps an even spread of its inked pixels.
    function sampleWord() {
      const name = story?.querySelector('.stage-story-name');
      if (!name) return false;
      // Wait for the page's fonts, or the grains copy a fallback face of another width.
      if (document.fonts && document.fonts.status !== 'loaded') return false;
      // Measure the inked text, not the element: a browser that sets the name wider than its box
      // lets the text run past the box, and drawing into the box alone cut off both ends.
      const textRange = document.createRange();
      textRange.selectNodeContents(name);
      const text = textRange.getBoundingClientRect();
      const view = canvas.getBoundingClientRect();
      const key = [text.left, text.top, text.width, text.height, view.width, view.height].join();
      if (key === wordKey || text.width < 1 || view.width < 1) return false;
      wordKey = key;
      const pad = Math.ceil(text.height * 0.25);
      const box = { left: text.left - pad, top: text.top, width: text.width + 2 * pad, height: text.height };
      const w = Math.ceil(box.width);
      const h = Math.ceil(box.height);
      const ink = document.createElement('canvas');
      ink.width = w;
      ink.height = h;
      const pen = ink.getContext('2d', { willReadFrequently: true });
      const style = getComputedStyle(name);
      const plain = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const italic = `italic ${plain}`;
      pen.textBaseline = 'middle';
      pen.fillStyle = '#fff';
      // The name is set tight; without its letter spacing the grains land wider than the name.
      pen.letterSpacing = style.letterSpacing;
      pen.font = plain;
      const first = pen.measureText('SEM ').width;
      pen.font = italic;
      const second = pen.measureText('studio').width;
      const left = (w - first - second) / 2;
      pen.font = plain;
      pen.fillText('SEM ', left, h / 2);
      pen.font = italic;
      pen.fillText('studio', left + first, h / 2);
      const alpha = pen.getImageData(0, 0, w, h).data;
      const filled = [];
      for (let index = 3; index < alpha.length; index += 4) if (alpha[index] > 128) filled.push((index - 3) / 4);
      wordPoints.fill(0);
      const count = Math.min(wordTargets, filled.length);
      for (let slot = 0; slot < count; slot++) {
        const pixel = filled[Math.floor(slot * filled.length / count)];
        const x = box.left - view.left + (pixel % w) + 0.5;
        const y = box.top - view.top + Math.floor(pixel / w) + 0.5;
        wordPoints.set([x / view.width * 2 - 1, 1 - y / view.height * 2, 1, 0], slot * 4);
      }
      return true;
    }
    let starActive = false;
    let restActive = false;
    let playState = null;
    const playImpacts = [];

    function projectPlayImpact(x, y, time, aspect) {
      // These are the same lane depths and screen coordinates used by playWall and playVertex.
      const focal = 1.58;
      const framing = focal / (0.67 * Math.min(1, aspect));
      const exit = focal * 0.94 / Math.hypot(aspect, 1) - 0.04;
      const spacing = framing - exit;
      const progress = (time - ringLeadSeconds) / ringPassSeconds;
      function depthAt(lane) {
        const index = Math.floor(lane);
        const past = Math.max(0, progress - lane);
        const rush = ringRush[index] + (ringRush[index + 1] - ringRush[index]) * (lane - index);
        return framing + spacing * (lane - progress - rush * past * past);
      }
      const distance = Math.hypot(x, y);
      const wall = depthAt(3 - 0.9 * (distance - 1.08) / 0.47);
      const home = depthAt(3);
      if (wall < 0.05 || home < 0.05) return;
      const next = depthAt(2);
      const limit = next > 0.08 ? 0.97 * home / next : 100;
      const strength = (1 - ease(limit - 0.08, limit, 1.1 * home / wall)) * ease(0.05, 0.2, wall);
      const scale = 1.1 * focal / (distance * wall);
      const px = x * scale / aspect;
      const py = y * scale;
      if (strength <= 0.05 || Math.max(Math.abs(px), Math.abs(py)) > 1.025) return;
      const nearWall = distance > 1.24;
      const level = (nearWall ? 0.88 : 0.72) * Math.min(1, strength * 2);
      return { cue: nearWall ? 'pixelSpark' : 'pixelFar', pan: Math.max(-0.86, Math.min(0.86, px)), level };
    }

    function sparkAt(x, y, time) {
      // A burst of pixels flying out from the hit point; the oldest sparks make room.
      for (let k = 0; k < 10; k++) {
        const heading = (k / 10 + 0.37 * Math.sin(time * 7.1 + k)) * Math.PI * 2;
        const speed = 0.16 + 0.12 * ((k * 0.618 + time) % 1);
        playState.sparks.push({ x, y, vx: speed * Math.cos(heading), vy: speed * Math.sin(heading), life: 1 });
      }
      playState.sparks.splice(0, Math.max(0, playState.sparks.length - playSparks));
    }
    function stepPlay(time, step) {
      if (!playState) {
        playState = {
          balls: [
            // Opposite corners of the screen, one far down the tunnel and one nearer the camera.
            { angle: 0.8, radius: 1.15, turn: 0.95, swing: 0.42, born: 7.9, trail: [] },
            { angle: 0.8 + Math.PI, radius: 1.35, turn: 0.95, swing: -0.36, born: 8.1, trail: [] },
          ],
          sparks: [],
        };
      }
      playCells.fill(0);
      playState.balls.forEach((ball, index) => {
        if (time < ball.born) return;
        ball.angle += ball.turn * step;
        ball.radius += ball.swing * step;
        const x = () => ball.radius * Math.cos(ball.angle);
        const y = () => ball.radius * Math.sin(ball.angle);
        // Bounce at the far end of the wall and partway toward the camera, like a ball off a
        // paddle. The near part of the wall rushes past the camera with the rings, so the balls
        // keep to the far part, which stays on screen through the chapter.
        if ((ball.radius < 1.1 && ball.swing < 0) || (ball.radius > 1.38 && ball.swing > 0)) {
          ball.swing = -ball.swing;
          const impactX = x();
          const impactY = y();
          sparkAt(impactX, impactY, time);
          playImpacts.push([impactX, impactY]);
        }
        ball.trail.push([x(), y()]);
        if (ball.trail.length > playTrail - 1) ball.trail.shift();
        const appear = Math.min(1, (time - ball.born) / 0.3);
        const base = index * playTrail;
        ball.trail.forEach(([tx, ty], age) => {
          playCells.set([tx, ty, 0.5 * appear * age / playTrail, 0.012], (base + age) * 4);
        });
        playCells.set([x(), y(), 1.0 * appear, 0.02], (base + playTrail - 1) * 4);
      });
      const pixel = 0.03;
      playState.sparks.forEach((spark, index) => {
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        spark.life -= 1.4 * step;
        if (spark.life <= 0) return;
        const x = Math.round(spark.x / pixel) * pixel;
        const y = Math.round(spark.y / pixel) * pixel;
        playCells.set([x, y, spark.life, 0.035], (playBalls * playTrail + index) * 4);
      });
    }
    function buildWeb() {
      let seed = 0x5e3d;
      const random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
      };
      // Even density in the band between the third ring (radius 1) and the second, where it can be seen.
      const nodes = [];
      for (let index = 0; index < webNodes; index++) {
        const radius = Math.sqrt(1.08 ** 2 + random() * (2.6 ** 2 - 1.08 ** 2));
        const angle = random() * Math.PI * 2;
        nodes.push([radius * Math.cos(angle), radius * Math.sin(angle), 0, random()]);
      }
      // Prim's spanning tree: every node joins one network by the shortest links, grown from the
      // innermost node so the links can be lit in the order they reach out.
      const distance = (a, b) => Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      const root = nodes.reduce((best, node, index) => (Math.hypot(node[0], node[1]) < Math.hypot(nodes[best][0], nodes[best][1]) ? index : best), 0);
      const best = new Float64Array(webNodes).fill(Infinity);
      const parent = new Int32Array(webNodes).fill(-1);
      const inTree = new Uint8Array(webNodes);
      const hops = new Int32Array(webNodes);
      best[root] = 0;
      const tree = [];
      for (let step = 0; step < webNodes; step++) {
        let next = -1;
        for (let index = 0; index < webNodes; index++) {
          if (!inTree[index] && (next === -1 || best[index] < best[next])) next = index;
        }
        inTree[next] = 1;
        if (parent[next] !== -1) {
          hops[next] = hops[parent[next]] + 1;
          tree.push([parent[next], next]);
        }
        for (let index = 0; index < webNodes; index++) {
          const reach = distance(next, index);
          if (!inTree[index] && reach < best[index]) {
            best[index] = reach;
            parent[index] = next;
          }
        }
      }
      // Nodes light up as the network reaches them; each link is drawn from the node it grows from.
      const deepest = Math.max(...hops);
      const reached = (index) => 3.6 + 2.6 * hops[index] / deepest;
      nodes.forEach((node, index) => { node[2] = reached(index); });
      const links = tree.map(([from, to]) => [from, to, reached(from), 0]);
      // A few extra links close loops between near nodes, so it reads as a mesh rather than a tree.
      const joined = new Set(tree.map(([a, b]) => Math.min(a, b) + ':' + Math.max(a, b)));
      nodes.forEach((node, index) => {
        if (random() > 0.45) return;
        let closest = -1;
        for (let other = 0; other < webNodes; other++) {
          const key = Math.min(index, other) + ':' + Math.max(index, other);
          if (other === index || joined.has(key)) continue;
          if (closest === -1 || distance(index, other) < distance(index, closest)) closest = other;
        }
        if (closest === -1 || distance(index, closest) > 0.24) return;
        joined.add(Math.min(index, closest) + ':' + Math.max(index, closest));
        links.push([index, closest, Math.max(reached(index), reached(closest)) + 0.2, 0]);
      });
      // Follow three actual stages of the spanning tree rather than sonifying every grain.
      [0.22, 0.53, 0.82].forEach((share, index) => {
        const atHop = Math.max(1, Math.round(deepest * share));
        const node = hops.findIndex((hop) => hop === atHop);
        if (node === -1 || parent[node] === -1) return;
        const source = parent[node];
        const pan = (point) => 0.55 * point[0] / Math.hypot(point[0], point[1]);
        openingSoundCues.push(
          [fromDesignTime(reached(source) + 0.32), 'webLink', index, pan(nodes[source]), soundDetailGain],
          [fromDesignTime(reached(node) + 0.25), 'webNode', index, pan(nodes[node]), soundDetailGain],
        );
      });
      return { data: new Float32Array([...nodes, ...links].flat()), links: links.length };
    }
    let entryRingTime = 0;
    let entryFadeTime = 0;
    let approaching = stage.dataset.entry === 'entered' && !location.hash;
    let lastTimestamp;
    let lastOrbitTime = captionTime;
    // The menu opens with Websites (index 1) nearest the camera, at phase π/2 (+Z, see placeCategories).
    let orbitAngle = Math.PI / 2 - 2 * Math.PI / categoryCount;
    let drag;
    // Radians per second the home disc keeps turning after a flick, slowed by friction.
    let orbitSpin = 0;
    let suppressDragClick = false;
    let openingScale = 1;
    let slowFrames = 0;
    function ease(low, high, value) {
      const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
      return t * t * (3 - 2 * t);
    }

    function turnHome(angle) {
      const circle = 2 * Math.PI;
      orbitAngle = (orbitAngle + angle) % circle;
      discSpin = (discSpin + angle) % circle;
    }

    function resetSurface() {
      previousIcons = undefined;
      previousSurfaceTime = undefined;
      remainingTime = 0;
      displacement.fill(0);
      nextDisplacement.fill(0);
      velocity.fill(0);
    }

    function integrateSurface(radius, fraction) {
      const spacing = 2 * radius / (fieldSize - 1);
      const stride = fieldSize * 4;
      const stiffness = 1.65 ** 2 / (spacing * spacing);
      for (let row = 1; row < fieldSize - 1; row++) {
        const z = row * spacing - radius;
        for (let col = 1; col < fieldSize - 1; col++) {
          const x = col * spacing - radius;
          const cell = row * stride + col * 4;
          const distance = Math.hypot(x, z);
          if (distance >= radius) continue;
          const edge = 1 - ease(radius - 0.38, radius, distance);
          let forceX = 0;
          let forceY = 0;
          let forceZ = 0;
          let opposing = 0;

          for (let i = 0; i < movers.length; i += 7) {
            const strength = movers[i + 6];
            if (strength <= 0) continue;
            const vx = movers[i + 2];
            const vz = movers[i + 3];
            const dx = movers[i] + movers[i + 4] * fraction - x;
            const dz = movers[i + 1] + movers[i + 5] * fraction - z;
            const d2 = dx * dx + dz * dz;
            const weight = strength * (1 - ease(0.24, 2.55 ** 2, d2));
            if (weight <= 0) continue;

            const speed = Math.hypot(vx, vz);
            const fast = ease(0.08, 4.2, speed);
            const pull = 14 + 32 * fast;
            forceX += weight * (pull * dx + 1.35 * vx);
            forceZ += weight * (pull * dz + 1.35 * vz);
            const direction = -(dx * vx + dz * vz) / Math.max(0.25, Math.sqrt(d2) * speed);
            forceY += weight * 8.5 * fast * (0.18 + 0.82 * direction);
            opposing += weight;
          }

          const transportX = 0.17 * x - 0.12 * z;
          const transportZ = 0.17 * z + 0.12 * x;
          const upstreamX = cell + (transportX >= 0 ? -4 : 4);
          const upstreamZ = cell + (transportZ >= 0 ? -stride : stride);
          const invForces = edge / Math.max(1, opposing);
          const damping = 4.4 + (1 - edge) * 11;
          for (let axis = 0; axis < 3; axis++) {
            const offset = cell + axis;
            const height = displacement[offset];
            const laplacian = displacement[offset - 4] + displacement[offset + 4]
              + displacement[offset - stride] + displacement[offset + stride] - 4 * height;
            const force = axis === 0 ? forceX : axis === 1 ? forceY : forceZ;
            const spring = axis === 1 ? 16 : 24;
            const acceleration = force * invForces + stiffness * laplacian - spring * height - damping * velocity[offset];
            velocity[offset] += acceleration * fieldStep;
            const transport = (Math.abs(transportX) * (displacement[upstreamX + axis] - height)
              + Math.abs(transportZ) * (displacement[upstreamZ + axis] - height)) / spacing;
            const limit = axis === 1 ? 0.28 : 0.78;
            const next = height + (velocity[offset] + transport) * fieldStep;
            nextDisplacement[offset] = Math.max(-limit, Math.min(limit, next));
            if (Math.abs(next) > limit) velocity[offset] *= 0.45;
          }
        }
      }
      [displacement, nextDisplacement] = [nextDisplacement, displacement];
    }

    function advanceSurface(time, radius, leadFocus) {
      const delta = Math.min(0.10, Math.max(0, time - (previousSurfaceTime ?? time)));
      previousSurfaceTime = time;
      if (motion.matches || time < captionTime - 1.30) return;

      if (!previousIcons) previousIcons = orbit.slice(0, focusOffset);
      for (let index = 0; index < categoryCount; index++) {
        const pose = index * 4;
        const mover = index * 7;
        const dx = orbit[pose] - previousIcons[pose];
        const dz = orbit[pose + 1] - previousIcons[pose + 1];
        const velocityScale = Math.min(1 / Math.max(0.012, delta), 7 / Math.max(0.001, Math.hypot(dx, dz)));
        const focus = expansion[index];
        const visibility = orbit[rimOffset + pose + 3] * (1 - ease(0, 0.26, leadFocus - focus));
        const movingOnPlate = focus < 0.025;
        movers.set([previousIcons[pose], previousIcons[pose + 1],
          movingOnPlate ? dx * velocityScale : 0, movingOnPlate ? dz * velocityScale : 0,
          dx, dz, visibility], mover);
      }

      remainingTime += delta;
      const steps = Math.min(9, Math.floor(remainingTime / fieldStep));
      for (let step = 0; step < steps; step++) {
        integrateSurface(radius, (step + 1) / steps);
      }
      remainingTime -= steps * fieldStep;
      previousIcons.set(orbit.subarray(0, focusOffset));
    }

    // Keep the support points of each seed cloud for the opaque silhouette.
    function sampleOutline(points, count) {
      const indices = new Set();
      for (let x = -2; x <= 2; x++) {
        for (let y = -2; y <= 2; y++) {
          for (let z = -2; z <= 2; z++) {
            if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== 2) continue;
            let best = 0;
            let extent = -Infinity;
            for (let n = 0; n < count * 3; n += 3) {
              const projected = points[n] * x + points[n + 1] * y + points[n + 2] * z;
              if (projected > extent) {
                best = n;
                extent = projected;
              }
            }
            indices.add(best);
          }
        }
      }
      return Array.from(indices, (n) => points.slice(n, n + 3));
    }

    function appendSilhouetteVertex(point) {
      const x = point[0];
      const y = point[1];
      const depth = point[2];
      silhouetteVertices[silhouetteLength++] = x * 2 / viewWidth - 1;
      silhouetteVertices[silhouetteLength++] = 1 - y * 2 / viewHeight;
      silhouetteVertices[silhouetteLength++] = depth / (depth + 1);
    }

    function appendSilhouetteTriangle(a, b, c) {
      appendSilhouetteVertex(a);
      appendSilhouetteVertex(b);
      appendSilhouetteVertex(c);
    }

    function appendGlobeSilhouette(points, frontCenter) {
      if (points.length < 3) return;
      points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      function halfHull(points) {
        const result = [];
        for (const point of points) {
          while (result.length >= 2) {
            const a = result.at(-2);
            const b = result.at(-1);
            if ((b[0] - a[0]) * (point[1] - a[1]) > (b[1] - a[1]) * (point[0] - a[0])) break;
            result.pop();
          }
          result.push(point);
        }
        result.pop();
        return result;
      }
      const hull = halfHull(points).concat(halfHull(points.reverse()));
      for (let n = 0; n < hull.length; n++) {
        appendSilhouetteTriangle(frontCenter, hull[n], hull[(n + 1) % hull.length]);
      }
    }

    function setSculptureRotation(index, time, upright) {
      const age = motion.matches ? 0 : Math.max(0, time - 4.65);
      const turn = period => 2 * Math.PI * (age % period) / period;
      const swing = 18 * Math.PI / 180;
      // The globe shows the camera the side at angle (0.75 standing yaw - this yaw); its land spans
      // about -2.1 to 0 there (measured from its map grains). When the menu's names appear it stands
      // at -1.4, well into the land, and its turn carries it across the rest for about 13 s.
      const globeTurn = motion.matches ? 0 : 2 * Math.PI * (time - captionTime) / 58;
      const yaw = index === 1 ? 0.75 + 1.4 - globeTurn : swing * Math.sin(turn(14));
      const cosine = Math.cos(yaw);
      const sine = Math.sin(yaw);
      const uprightCos = Math.cos(upright);
      const uprightSin = Math.sin(upright);
      // Stand the guitar up before spinning. Particles, normals and the depth mesh share these rows.
      orbit.set([
        cosine * uprightCos, -cosine * uprightSin, sine, pivotHeights[index],
        uprightSin, uprightCos, 0, 0,
        -sine * uprightCos, sine * uprightSin, cosine, 0,
      ], rotationOffset + index * 12);
    }

    function appendMeshSilhouette(mesh, projectLocal) {
      const { positions, indices } = mesh;
      let projected = [];
      if (desktop.matches) {
        mesh.projected ??= Array.from({ length: positions.length / 3 }, () => [0, 0, 0]);
        projected = mesh.projected;
      }
      let crown;
      for (let vertex = 0, offset = 0; offset < positions.length; vertex++, offset += 3) {
        const point = projectLocal(positions[offset], positions[offset + 1], positions[offset + 2],
          projected[vertex]);
        // Bias the mesh behind its surface grains while still masking the scene.
        point[2] += 0.010;
        projected[vertex] = point;
        if (!crown || point[1] < crown[1]) crown = point;
      }
      for (let offset = 0; offset < indices.length; offset += 3) {
        appendSilhouetteTriangle(projected[indices[offset]], projected[indices[offset + 1]],
          projected[indices[offset + 2]]);
      }
      return crown;
    }

    function setDeckItems() {
      deckItems = projectList ? [...projectList.children].slice(0, maxDeckProjects) : [];
      deckFocus = -1;
      detailSpread = 0;
      lastDeckWheel = -Infinity;
      deckAngle = 0;
      deckTarget = 0;
      requestedProjectStep = undefined;
    }

    function nearestDeckStep(angle = deckAngle) {
      return Math.round(-angle / deckSpacing);
    }

    function projectAt(step) {
      const count = deckItems.length;
      return ((step % count) + count) % count;
    }

    function turnToProject(index, open = false) {
      const step = nearestDeckStep(deckTarget);
      const count = deckItems.length;
      const forward = (index - projectAt(step) + count) % count;
      const offset = forward > count / 2 ? forward - count : forward;
      requestedProjectStep = open ? step + offset : undefined;
      deckTarget = -(step + offset) * deckSpacing;
      schedule();
    }

    function frameDeck(frame) {
      const focus = Math.max(...expansion);
      const blend = deckItems.length ? ease(0.27, 0.98, focus) : 0;
      const show = deckItems.length ? ease(0.64, 0.96, focus) : 0;
      deckPose[0] = blend;
      deckPose[1] = 0;
      deckPose[3] = 0;
      discTransform.set([0, 1, 1, 0]);
      deck[0] = show;
      projection[2] = 0;
      projection[3] = discSpin - frame[0] * 0.12 + deckAngle * blend;
      const onDeck = deckItems.length > 0 && (blend > 0 || selection !== -1);
      const mobile = compactDeck.matches;
      stage.toggleAttribute('data-deck', onDeck);
      stage.toggleAttribute('data-deck-ready', show > 0.70 && selection !== -1);
      stage.toggleAttribute('data-deck-moving', mobile && onDeck
        && Math.abs(deckAngle + nearestDeckStep() * deckSpacing) > 0.14);
      if (!onDeck) {
        if (projectMenu && selection === -1) projectMenu.hidden = true;
        return;
      }
      if (blend <= 0) return;

      const radiusPixels = mobile ? Math.min(viewWidth * 1.6, viewHeight * 0.78) : Math.min(viewHeight * 1.08, viewWidth * 0.54);
      const halfWidth = Math.min(viewWidth * (mobile ? 0.40 : 0.1325), viewHeight * (mobile ? 0.25 : 0.40));
      const halfHeight = halfWidth * (2 / 3);
      const neighborWidth = halfWidth * Math.cos(neighborTilt) + halfHeight * Math.sin(neighborTilt);
      const trackPixels = mobile
        ? Math.max(0, neighborWidth - viewWidth * 0.12) / (1 - Math.cos(deckSpacing))
        : radiusPixels * 0.74;
      stage.style.setProperty('--deck-card-half-height', halfHeight.toFixed(2) + 'px');
      stage.style.setProperty('--deck-card-half-width', halfWidth.toFixed(2) + 'px');
      const centerX = viewWidth * 0.5 - trackPixels;
      const unitsPerPixel = frame[7] / radiusPixels;
      deck[1] = halfWidth * unitsPerPixel;
      deck[2] = halfHeight * unitsPerPixel;
      deckPose[2] = trackPixels * unitsPerPixel;
      // Stretch the same left-curving orbit vertically so both neighboring
      // cards peek in from the edges without occupying the caption area.
      const neighborReach = halfWidth * Math.sin(neighborTilt) + halfHeight * Math.cos(neighborTilt);
      const titleRoom = mobile ? 105 : viewHeight * 0.05 + Math.min(viewWidth * 0.075, viewHeight * 0.12) + 16;
      const edgeBand = Math.min(mobile ? viewWidth * 0.31 : Infinity, viewHeight * (mobile ? 0.22 : 0.25),
        Math.max(viewHeight * 0.055, viewHeight * 0.5 - halfHeight - titleRoom));
      // Move the common center offscreen, retaining the previous neighbor positions.
      const previousRadius = trackPixels * (mobile ? 1 : 0.55);
      const orbitRadius = Math.max(previousRadius, viewWidth * 0.62);
      const slotPhase = Math.acos(1 - previousRadius / orbitRadius * (1 - Math.cos(deckSpacing)));
      deckHorizontalRadius = orbitRadius * unitsPerPixel;
      deckVerticalRadius = (viewHeight * 0.5 - edgeBand + neighborReach) / Math.sin(slotPhase) * unitsPerPixel;
      deckPhaseScale = slotPhase / deckSpacing;
      const discCenter = deckPose[2] - deckHorizontalRadius;
      const rimScale = (orbitRadius + halfWidth * 0.75) / orbitRadius;
      discTransform.set([
        discCenter * blend,
        1 + (deckHorizontalRadius * rimScale / frame[7] - 1) * blend,
        1 + (deckVerticalRadius * rimScale / frame[7] - 1) * blend,
        0,
      ]);
      deckPose[3] = mobile ? -show : 0;
      projection[1] *= 1 - blend;
      const radiusNdc = 2 * radiusPixels / viewHeight;
      const topHeight = 0.55 + 3.70 * projection[0] * frame[7] / radiusNdc;
      frame[8] += (topHeight - frame[8]) * blend;
      frame[9] *= 1 - blend;
      frame[10] += (0.55 - frame[10]) * blend;
      frame[11] += (3.70 - frame[11]) * blend;
      deckPose[1] = (2 * centerX / viewWidth - 1) * blend;
    }

    function projectBounds(project, x, z, angle, y, halfWidth, halfHeight) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      const corners = [];
      for (const u of [-halfWidth, halfWidth]) {
        for (const v of [-halfHeight, halfHeight]) {
          const [px, py] = project(x + u * cos - v * sin, y, z + u * sin + v * cos);
          corners.push([px, py]);
          left = Math.min(left, px);
          right = Math.max(right, px);
          top = Math.min(top, py);
          bottom = Math.max(bottom, py);
        }
      }
      return { left, right, top, bottom, corners };
    }

    function hitsDeckCard(bounds, x, y) {
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return false;
      const [a, b, c, d] = bounds.corners;
      const sides = [[a, b], [b, d], [d, c], [c, a]];
      const crosses = sides.map(([[x0, y0], [x1, y1]]) => (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0));
      return crosses.every(value => value >= 0) || crosses.every(value => value <= 0);
    }

    function nearestCardEdge(bounds, x, y) {
      const corners = bounds.corners;
      const local = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      let nearest = Infinity;
      let angle = 0;
      let contactX, contactY;
      for (const [start, end] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
        const [ax, ay] = corners[start];
        const [bx, by] = corners[end];
        const dx = bx - ax;
        const dy = by - ay;
        const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / Math.max(1, dx * dx + dy * dy)));
        const distance = Math.hypot(x - ax - dx * along, y - ay - dy * along);
        if (distance < nearest) {
          nearest = distance;
          contactX = ax + dx * along;
          contactY = ay + dy * along;
          const [u0, v0] = local[start];
          const [u1, v1] = local[end];
          angle = Math.atan2(v0 + (v1 - v0) * along, u0 + (u1 - u0) * along);
        }
      }
      return { angle, distance: nearest, contactX, contactY };
    }

    // A mouse lights the icons on the disc as it passes; a finger does while it is down.
    function pointAtGlobe(event) {
      globePointed = event.type !== 'pointerleave' && event.type !== 'pointercancel'
        && (event.pointerType === 'mouse' || (event.type !== 'pointerup' && event.buttons > 0));
      if (!globePointed) return;
      const box = canvas.getBoundingClientRect();
      globeTouch[0] = 2 * (event.clientX - box.left) / box.width - 1;
      globeTouch[1] = 1 - 2 * (event.clientY - box.top) / box.height;
    }
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave']) {
      stage.addEventListener(type, pointAtGlobe, { passive: true });
    }

    // The light comes up at once and lingers after the pointer leaves.
    function settleGlobeTouch(now) {
      const delta = Math.min(0.05, Math.max(0, (now - (globeTouchTime ?? now)) / 1000));
      globeTouchTime = now;
      const target = Number(globePointed && !motion.matches);
      globeTouch[2] += (target - globeTouch[2]) * (1 - Math.exp(-delta * (target ? 14 : 2.6)));
    }

    function updatePointerFrame(pointer) {
      pointerFrame.set(pointer ? [
        2 * pointer.x / viewWidth - 1,
        1 - 2 * pointer.y / viewHeight,
        1,
        0,
      ] : [0, 0, 0, 0]);
    }

    function placeDeckProjects(project) {
      const count = deckItems.length;
      const windowRadius = Number(count > 1);
      deck[3] = count ? 1 + 2 * windowRadius : 0;
      if (!count || deck[0] <= 0) return;
      const step = nearestDeckStep();
      const current = projectAt(step);
      if (current !== deckFocus) {
        deckFocus = current;
        stage.dispatchEvent(new CustomEvent('entrance:project-focus', { detail: current }));
      }
      const radius = deckPose[2];
      const detailShowing = detailDialog?.open && !detailDialog.hasAttribute('data-folding');
      const direction = detailShowing ? 1 : -1;
      detailSpread = motion.matches ? Number(detailShowing)
        : Math.max(0, Math.min(1, detailSpread + direction * particleDelta / (detailShowing ? 0.42 : 0.60)));
      const exitDistance = deck[2] * 3.8 * ease(0, 1, detailSpread);
      const pointer = deckPointer;
      const pointerEnabled = Boolean(pointer && !motion.matches && selection !== -1
        && !detailDialog?.open && stage.hasAttribute('data-deck-ready'));
      const enabled = pointerEnabled && !drag?.active;
      updatePointerFrame(pointerEnabled ? pointer : null);
      const visibleTiles = new Map();
      visibleDeckSlots.length = 0;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const key = step + offset;
        const index = projectAt(key);
        const angle = key * deckSpacing + deckAngle;
        const phase = angle * deckPhaseScale;
        const x = radius + deckHorizontalRadius * (Math.cos(phase) - 1);
        const z = deckVerticalRadius * Math.sin(phase) + offset * exitDistance;
        const tilt = angle * neighborTilt / deckSpacing;
        const idle = projectBounds(project, x, z, tilt, 0.55, deck[1], deck[2]);
        visibleDeckSlots.push({ index, offset, angle, tilt, x, z, key, idle, bounds: idle, focused: offset === 0 });
      }
      let hoveredCard;
      let nearestGap;
      const gapPull = new Float32Array(visibleDeckSlots.length);
      const gapDistance = new Array(visibleDeckSlots.length - 1).fill(Infinity);
      if (enabled) {
        for (let gap = 0; gap < visibleDeckSlots.length - 1; gap++) {
          const from = visibleDeckSlots[gap];
          const to = visibleDeckSlots[gap + 1];
          const startX = from.x - Math.sin(from.tilt) * deck[2];
          const startZ = from.z + Math.cos(from.tilt) * deck[2];
          const endX = to.x + Math.sin(to.tilt) * deck[2];
          const endZ = to.z - Math.cos(to.tilt) * deck[2];
          let nearest = Infinity;
          // Test the projected segments, not just their endpoints. The outer
          // artwork and the center one can be several hundred pixels apart.
          let previous;
          const samples = 16;
          for (let sample = 0; sample <= samples; sample++) {
            const progress = sample / samples;
            const curve = progress * progress * (3 - 2 * progress);
            const height = 0.572 + Math.sin(progress * Math.PI) * 0.0615;
            const [x, y] = project(startX + (endX - startX) * curve, height,
              startZ + (endZ - startZ) * progress);
            if (previous) {
              const dx = x - previous.x;
              const dy = y - previous.y;
              const px = pointer.x - previous.x;
              const py = pointer.y - previous.y;
              const t = Math.max(0, Math.min(1, (dx * px + dy * py) / Math.max(1, dx * dx + dy * dy)));
              const distance = Math.hypot(px - dx * t, py - dy * t);
              nearest = Math.min(nearest, distance);
              if (distance < 28 && (!nearestGap || distance < nearestGap.distance)) {
                nearestGap = { key: from.key, distance, position: (sample - 1 + t) / samples,
                  contactX: previous.x + dx * t, contactY: previous.y + dy * t };
              }
            }
            previous = { x, y };
          }
          gapDistance[gap] = nearest;
          const strength = (1 - ease(24, 180, nearest)) * 0.72;
          gapPull[gap] = Math.max(gapPull[gap], strength);
          gapPull[gap + 1] = Math.max(gapPull[gap + 1], strength);
        }
      }
      visibleDeckSlots.forEach((slot, at) => {
        const { angle, tilt, index, x, z, idle, focused } = slot;
        const { left, right, top, bottom } = idle;
        const interactive = enabled && Math.abs(angle) < 1.43;
        const dx = interactive ? Math.max(left - pointer.x, pointer.x - right, 0) : Infinity;
        const dy = interactive ? Math.max(top - pointer.y, pointer.y - bottom, 0) : Infinity;
        const amount = Math.max(1 - ease(0, 116, Math.hypot(dx, dy)), gapPull[at]);
        const nx = interactive ? Math.max(-1, Math.min(1, (2 * pointer.x - left - right) / (right - left))) : 0;
        const ny = interactive ? Math.max(-1, Math.min(1, (2 * pointer.y - top - bottom) / (bottom - top))) : 0;
        const scale = 1 + (focused ? 0.09 : 0.12) * amount;
        const cardX = x + 0.12 * deck[1] * nx * amount;
        const cardZ = z + 0.12 * deck[2] * ny * amount;
        deckTiles.set([cardX, cardZ, tilt, Number(deckItems[index].dataset.projectArt)], at * 4);
        tileHover.set([amount, scale, angle, 0], at * 4);
        slot.bounds = amount > 0
          ? projectBounds(project, cardX, cardZ, tilt, 0.55 + 0.075 * amount, deck[1] * scale, deck[2] * scale)
          : idle;
        const onCard = interactive && (hitsDeckCard(idle, pointer.x, pointer.y)
          || hitsDeckCard(slot.bounds, pointer.x, pointer.y));
        if (onCard && (!hoveredCard || Math.abs(angle) < Math.abs(hoveredCard.angle))) hoveredCard = slot;
        const previous = visibleTiles.get(index);
        if (!previous || Math.abs(angle) < Math.abs(previous.angle)) visibleTiles.set(index, slot);
      });
      if (!enabled || (hoveredCard && !flowRelease?.burst)) flowRelease = undefined;
      if (enabled && !hoveredCard && lastHoveredCard) {
        const contact = nearestCardEdge(lastHoveredCard.bounds, pointer.x, pointer.y);
        flowRelease = {
          position: contact.angle,
          contactX: contact.contactX, contactY: contact.contactY,
          key: lastHoveredCard.key,
          started: elapsed,
          progress: 0,
        };
      } else if (!hoveredCard && !flowRelease && nearestGap) {
        flowRelease = { ...nearestGap, gap: true, started: elapsed, progress: 0 };
      }
      edgeRelease[0] = 0;
      if (flowRelease) {
        const release = flowRelease;
        const slot = visibleDeckSlots.findIndex(item => item.key === release.key);
        if (slot < 0 || (release.gap && slot >= gapDistance.length)) {
          flowRelease = undefined;
        } else {
          const { distance } = nearestCardEdge(visibleDeckSlots[slot].bounds, pointer.x, pointer.y);
          const nearFlow = release.gap ? gapDistance[slot] < 152
            : Math.min(distance, gapDistance[slot - 1] ?? Infinity, gapDistance[slot] ?? Infinity) < 152;
          // Freeze the tip at the break point even if the pointer skips past it in one frame.
          const dx = pointer.x - release.contactX;
          const dy = pointer.y - release.contactY;
          const span = Math.hypot(dx, dy);
          const breakLength = 220;
          if (!release.burst && span >= breakLength) {
            const fraction = breakLength / span;
            release.burst = [
              2 * (release.contactX + dx * fraction) / viewWidth - 1,
              1 - 2 * (release.contactY + dy * fraction) / viewHeight,
            ];
            release.progress = 0.67;
          } else if (nearFlow && !release.burst) {
            release.progress = release.progress > 0.32
              ? release.progress + (0.32 - release.progress) * releaseEase
              : Math.min(0.32, release.progress + particleDelta / 0.87);
          } else {
            release.progress += particleDelta / 1.45;
            if (release.progress >= 0.67 && !release.burst) {
              release.burst = [pointerFrame[0], pointerFrame[1]];
            }
          }
          if (release.progress >= 1) flowRelease = undefined;
          else {
            edgeRelease.set([(slot + 1) * (release.gap ? -1 : 1), release.position, release.progress, release.started]);
            releasePointer.set(release.burst ?? pointerFrame.subarray(0, 2), 2);
          }
        }
      }
      lastHoveredCard = hoveredCard;

      deckItems.forEach((item, index) => {
        const tile = visibleTiles.get(index);
        const musicTile = item.classList.contains('music-deck-tile');
        if (musicTile) item.toggleAttribute('data-music-visible', Boolean(tile));
        item.inert = !tile;
        if (!tile) return;
        const { angle, bounds: { left, right, top, bottom, corners } } = tile;
        const width = Math.max(44, right - left);
        const height = Math.max(44, bottom - top);
        if (musicTile) {
          // Use the same projected corners as the GPU tile so artwork stays
          // inside the angled particle edge while the carousel turns.
          const outline = [0, 1, 3, 2].map(index => {
            const [x, y] = corners[index];
            return `${(100 * (x - left) / width).toFixed(2)}% ${(100 * (y - top) / height).toFixed(2)}%`;
          });
          item.style.setProperty('--music-card-outline', `polygon(${outline.join(', ')})`);
        }
        item.style.setProperty('--disc-project-left', left.toFixed(2) + 'px');
        item.style.setProperty('--disc-project-top', top.toFixed(2) + 'px');
        item.style.setProperty('--disc-project-width', width.toFixed(2) + 'px');
        item.style.setProperty('--disc-project-height', height.toFixed(2) + 'px');
        item.style.setProperty('--disc-project-focus', (1 - ease(0.13, 0.82, Math.abs(angle))).toFixed(3));
        item.inert = right <= 0 || left >= viewWidth || bottom <= 0 || top >= viewHeight || Math.abs(angle) >= 1.55;
      });
    }

    function prepareOrbitTitleWidths() {
      const context = document.createElement('canvas').getContext('2d');
      const measure = () => {
        if (context) context.font = 'italic 420 80px Newsreader, Georgia, serif';
        titleWidthRatios = orbitTitles.map(({ dataset: { name } }) => context
          ? context.measureText(name).width / 80 - 0.045 * (name.length - 1)
          : name.length * 0.48);
      };
      measure();
      document.fonts?.load('italic 420 80px Newsreader', orbitTitles.map((title) => title.dataset.name).join(' '))
        .then(() => {
          measure();
          schedule();
        }, () => {});
    }

    function placeCategories(frame) {
      const [cameraY, cameraZ, aimY, focalLength] = frame.subarray(8, 12);
      const aspect = viewWidth / viewHeight;
      const focal = focalLength * projection[0] * viewHeight / 2;
      const length = Math.hypot(aimY - cameraY, cameraZ);
      const forwardY = (aimY - cameraY) / length;
      const forwardZ = -cameraZ / length;
      const climb = Math.max(0, Math.min(1, (cameraY - 1.69) / 11.51));
      const shift = 0.026 * projection[1] * (1 - climb * climb * (3 - 2 * climb)) + projection[2];
      const fit = Math.max(0, Math.min(1, (aspect - 0.55) / 0.67));
      const compact = fit * fit * (3 - 2 * fit);

      function project(x, y, z, point = [0, 0, 0]) {
        const depth = (y - cameraY) * forwardY + (z - cameraZ) * forwardZ;
        const vertical = -(y - cameraY) * forwardZ + (z - cameraZ) * forwardY;
        point[0] = (1 + deckPose[1]) * viewWidth / 2 + focal * x / depth;
        point[1] = (1 - shift) * viewHeight / 2 - focal * vertical / depth;
        point[2] = depth;
        return point;
      }

      placeDeckProjects(project);
      statueSpot.compact = compactHome.matches;
      statueSpot.z = statueSpot.compact ? -3.4 : -2.3;
      const [, floorY, floorDepth] = project(0, 0, statueSpot.z);
      const [discX, discY] = project(0, 0, 0);
      Object.assign(statueSpot, { y: floorY, depth: floorDepth, scale: focal / floorDepth, discX, discY,
        waveReach: frame[7] + 2.6 });
      const discBase = 0.57;
      centerDepth = project(0, discBase, 0)[2];

      const musicDeckPose = desktop.matches ? deckPose[0] * ease(0.03, 0.45, expansion[musicIndex]) : 0;
      let musicDeckScaleLimit = Infinity;
      if (musicDeckPose > 0) {
        const cardLeft = project(deckPose[2] - deck[1], 0.55, 0)[0];
        const inset = Math.max(24, viewWidth * 0.022);
        // Preserve the scale from the horizontal deck pose.
        musicDeckScaleLimit = Math.max(0.24, (cardLeft * 0.5 - inset) * centerDepth / (focal * 1.20));
      }

      function centeredScale(index, yaw) {
        const fit = fits[index];
        if (fit.width === viewWidth && fit.height === viewHeight && fit.yaw === yaw) return fit.scale;
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        const depth = (discBase - cameraY) * forwardY - cameraZ * forwardZ;
        const vertical = -(discBase - cameraY) * forwardZ - cameraZ * forwardY;
        const sideSpace = viewWidth * 0.45 - 6;
        const topSpace = (1 - shift) * viewHeight / 2 - viewHeight * 0.08 - 9;
        const points = sculpturePoints[index];
        let limit = (0.76 + compact * 0.24) * 0.80 * pickedScale[index];
        for (let offset = 0; offset < points.length; offset += 3) {
          const x = points[offset];
          const y = points[offset + 1];
          const z = points[offset + 2];
          const right = x * cos - z * sin;
          const back = x * sin + z * cos;
          const depthStep = y * forwardY + back * forwardZ;
          const verticalStep = -y * forwardZ + back * forwardY;
          const sideStep = focal * Math.abs(right) - sideSpace * depthStep;
          const topStep = focal * verticalStep - topSpace * depthStep;
          if (sideStep > 0) limit = Math.min(limit, sideSpace * depth / sideStep);
          if (topStep > 0) limit = Math.min(limit, (topSpace * depth - focal * vertical) / topStep);
        }
        Object.assign(fit, { width: viewWidth, height: viewHeight, yaw, scale: limit });
        return limit;
      }

      const heights = [0.67, 0.98, 0.89, 0.70, 0.92];
      const desktopDeckScales = [0.80, 0.80, 0.65, 0.80, 0.80];
      const showLabels = frame[0] >= captionTime;
      orbitMetadata[2] = viewWidth;
      orbitMetadata[3] = viewHeight;
      silhouetteLength = 0;
      for (const range of silhouetteRanges) range[1] = 0;
      const leadFocus = Math.max(...expansion);
      const showDesktopHomeLabels = desktop.matches && selection === -1 && leadFocus < 0.01;
      const showCompactHomeLabels = compactHome.matches && selection === -1 && leadFocus < 0.01;
      const compactStatue = showCompactHomeLabels && statue
        ? globalThis.resonanceStatue.placeFigure(viewWidth, viewHeight, floorY, statueSpot) : undefined;
      const showOrbitNames = showDesktopHomeLabels && showLabels && !compactHome.matches && hasOrbitNames;
      const showDeckWordmark = selection !== -1 && !compactDeck.matches && showLabels && hasOrbitNames;
      if ((showOrbitNames || showDeckWordmark) && !titleWidthRatios) prepareOrbitTitleWidths();
      const wordmarkRight = showDeckWordmark ? project(deckPose[2] - deck[1], 0.55, 0)[0] - 24 : 0;
      const smallFontSize = Math.max(11, Math.min(13, viewWidth * 0.01));
      const heroFontSize = Math.max(38, Math.min(108, viewWidth * 0.065, viewHeight * 0.104));
      links.forEach((link, index) => {
        const focus = expansion[index];
        const phase = orbitAngle + index * 2 * Math.PI / categoryCount;
        const normalX = Math.cos(phase) * 1.88;
        const normalZ = Math.sin(phase) * 1.87;
        const position = ease(0, 0.46, focus);
        const resolve = 1;
        const x = normalX * (1 - position);
        const z = normalZ * (1 - position);
        const facing = Math.atan2(normalX, cameraZ - normalZ);
        // The four solid models are baked facing +Z. Face that plane toward
        // the camera before applying the separate, symmetric local swing.
        const orbitYaw = index === 1 ? facing + 0.75
          : meshes[index] ? facing
            : -facing + Math.sin(phase) * 0.11 + 0.04;
        const deckBlend = deckPose[0] * ease(0.03, 0.45, focus);
        const upright = index === musicIndex ? musicDeckPose : 0;
        const entranceYaw = orbitYaw * (1 - position) + pickedYaw[index] * position;
        const yaw = entranceYaw * (1 - upright) + 0.20 * upright;
        iconDepth[index] = project(normalX, rimHeight, normalZ)[2];
        const hover = motion.matches ? 0
          : 0.03 * ease(0.73, 1, focus) * (0.5 + 0.5 * Math.sin(frame[0] * (2 * Math.PI / 11)));
        let base = rimHeight * (1 - position) + discBase * position + hover;
        const normalScale = (0.76 + compact * 0.24) * 0.80;
        const targetScale = position > 0 ? centeredScale(index, pickedYaw[index]) : normalScale;
        const deckScale = normalScale * (desktop.matches ? desktopDeckScales[index] : 0.42);
        const fittedDeckScale = index === musicIndex ? Math.min(deckScale, musicDeckScaleLimit) : deckScale;
        const selectedScale = targetScale + (fittedDeckScale - targetScale) * deckPose[0];
        const homeScale = index === musicIndex ? normalScale * 1.42 : normalScale;
        const scale = homeScale + (selectedScale - homeScale) * position;

        setSculptureRotation(index, frame[0], upright * Math.PI / 2);
        const row = rotationOffset + index * 12;
        const tilt = index === 1 ? 0 : deckBlend;
        const tiltCos = Math.cos(-1.36 * tilt);
        const tiltSin = Math.sin(-1.36 * tilt);
        if (index === musicIndex && upright > 0 && upright < 1) {
          // The wide body swings down as the guitar stands up. Keep its
          // lowest vertex clear of the disc without moving the settled poses.
          const pivot = orbit[row + 3];
          const verticalX = orbit[row + 4] * tiltCos - orbit[row + 8] * tiltSin;
          const verticalY = orbit[row + 5] * tiltCos - orbit[row + 9] * tiltSin;
          const verticalZ = orbit[row + 6] * tiltCos - orbit[row + 10] * tiltSin;
          const positions = meshes[musicIndex].positions;
          let lowest = Infinity;
          for (let offset = 0; offset < positions.length; offset += 3) {
            const y = verticalX * positions[offset] + verticalY * (positions[offset + 1] - pivot)
              + verticalZ * positions[offset + 2];
            lowest = Math.min(lowest, y);
          }
          const floor = lowest + (pivot - 0.43) * tiltCos + 0.43 + 0.20 * tilt;
          base = Math.max(base, discBase - floor * scale);
        }
        orbit.set([x, z, yaw, base], index * 4);
        orbit[focusOffset + index] = focus;
        orbit.set([normalX, normalZ, scale, resolve], rimOffset + index * 4);

        const deckWordmark = showDeckWordmark && index === selection;
        let meshCrown;
        let iconLeft = Infinity, iconRight = -Infinity, iconBottom = -Infinity;
        if (filledCategories.includes(index) && frame[0] >= captionTime
            && resolve * (1 - ease(0, 0.26, leadFocus - focus)) >= 0.75) {
          const cosine = Math.cos(yaw);
          const sine = Math.sin(yaw);
          const projectLocal = (u, v, w, point) => {
            const pivot = orbit[row + 3];
            const y = v - pivot;
            const spunX = orbit[row] * u + orbit[row + 1] * y + orbit[row + 2] * w;
            const spunY = orbit[row + 4] * u + orbit[row + 5] * y + orbit[row + 6] * w + pivot;
            const spunZ = orbit[row + 8] * u + orbit[row + 9] * y + orbit[row + 10] * w;
            const rotatedY = (spunY - 0.43) * tiltCos - spunZ * tiltSin + 0.43 + 0.20 * tilt;
            const rotatedZ = (spunY - 0.43) * tiltSin + spunZ * tiltCos;
            const projected = project(x + (spunX * cosine - rotatedZ * sine) * scale,
              base + rotatedY * scale, z + (spunX * sine + rotatedZ * cosine) * scale, point);
            if (deckWordmark) {
              iconLeft = Math.min(iconLeft, projected[0]);
              iconRight = Math.max(iconRight, projected[0]);
              iconBottom = Math.max(iconBottom, projected[1]);
            }
            return projected;
          };
          const first = silhouetteLength / silhouetteStride;
          if (index === 1) {
            const y = base + 0.49 * scale;
            const nearSurface = 0.49 * scale / Math.hypot(x, cameraY - y, cameraZ - z);
            const frontCenter = project(x * (1 - nearSurface), y + (cameraY - y) * nearSurface,
              z + (cameraZ - z) * nearSurface);
            appendGlobeSilhouette(globeOutline.map(([u, v, w]) => projectLocal(u, v, w)), frontCenter);
          } else {
            meshCrown = appendMeshSilhouette(meshes[index], projectLocal);
          }
          silhouetteRanges[index] = [first, silhouetteLength / silhouetteStride - first];
        }

        const [centerX, footY, depth] = project(x, base - 0.10, z + 0.14);
        const crown = project(x, base + heights[index] * scale, z);
        const [crownX, crownY, crownDepth] = meshCrown ? [crown[0], meshCrown[1], meshCrown[2]] : crown;
        const [, deckLabelY, deckLabelDepth] = project(x, base + 0.25 * scale, z - 0.66 * scale);
        const labelBlend = deckPose[0] * focus;
        const deckCaptionY = crownY - 17 + (deckLabelY + 5 - crownY) * labelBlend;
        const labelY = Math.max(17, deckCaptionY - Math.max(0, deckCaptionY - crownY + 17) * upright);
        const width = Math.max(58, Math.min(viewWidth - 12, 1.63 * focal * scale / depth));
        if (index === selection) {
          stage.style.setProperty('--project-side', Math.ceil(width / 2 + 22) + 'px');
        }
        const left = Math.min(viewWidth - width - 5, Math.max(5, crownX - width / 2));
        const top = labelY - 14;
        const height = Math.max(44, footY - top + 8);
        const figureCenter = (footY + crownY) / 2;
        hitFigures.set([centerX, figureCenter, width / 2, Math.max(20, (footY - crownY) / 2)], index * 4);
        const labelCenter = left + width / 2 + (crownX - left - width / 2) * labelBlend;
        figureDepth[index] = depth;
        if (showOrbitNames) {
          const ratio = titleWidthRatios[index];
          const size = Math.min(heroFontSize, viewWidth * 0.36 / ratio);
          const nameWidth = ratio * size;
          const edge = nameWidth / 2 + 20;
          // The guitar's visual weight is in the body, left of its projected center.
          const attachmentX = index === musicIndex ? centerX - width * 0.12 - size * 0.48 : centerX;
          const isMusic = index === musicIndex;
          const attachmentY = crownY + (footY - crownY) * (isMusic ? 0.81 : 0.79) - (isMusic ? size * 0.12 : 0);
          const titleX = Math.min(viewWidth - edge, Math.max(edge, attachmentX + nameWidth * 0.245));
          const titleY = Math.min(viewHeight - size * 0.55 - 14, attachmentY);
          wordmarkLayout[index * 3] = titleX - labelCenter;
          wordmarkLayout[index * 3 + 1] = titleY - labelY;
          wordmarkLayout[index * 3 + 2] = size;
        }
        if (deckWordmark) {
          const ratio = titleWidthRatios[index];
          const inset = 16;
          const size = Math.min(heroFontSize, Math.max(0, wordmarkRight - inset) / ratio);
          const halfWord = size * ratio / 2;
          if (!Number.isFinite(iconBottom)) {
            iconLeft = centerX - width / 2;
            iconRight = centerX + width / 2;
            iconBottom = footY;
          }
          const wordStart = iconLeft + (iconRight - iconLeft) * (index === musicIndex ? 0.43 : 0.70);
          const titleX = Math.max(inset + halfWord, Math.min(wordmarkRight - halfWord, wordStart + halfWord));
          const titleY = Math.min(viewHeight - size * 0.55 - 14, iconBottom - size * 0.08);
          const title = orbitTitles[index];
          title.style.fontSize = `${size.toFixed(2)}px`;
          title.style.opacity = ease(0.15, 0.70, labelBlend).toFixed(3);
          title.style.transform = `translate3d(${(titleX - left - width / 2).toFixed(2)}px,${(titleY - labelY).toFixed(2)}px,0) translate(-50%,-50%)`;
        }
        const labelHalfWidth = compactLabelHalfWidths[index];
        const captionY = showCompactHomeLabels ? Math.max(10, crownY - 13) : labelY;
        const faceOverlap = compactStatue
          ? 1 - ease(0.22, 0.43, Math.abs(captionY - compactStatue.y) / compactStatue.size) : 0;
        const rightEdge = viewWidth - 6;
        const captionLimit = compactStatue
          ? rightEdge + (compactStatue.x - compactStatue.size * 0.30 - 4 - rightEdge) * faceOverlap : rightEdge;
        const captionX = showCompactHomeLabels
          ? Math.max(labelHalfWidth + 6, Math.min(captionLimit - labelHalfWidth, labelCenter))
          : labelCenter;
        orbit.set([
          captionX * 2 / viewWidth - 1,
          1 - captionY * 2 / viewHeight,
          crownDepth + (deckLabelDepth - crownDepth) * labelBlend,
          showLabels && !link.inert && !deckWordmark
            ? resolve * (showCompactHomeLabels || (showDesktopHomeLabels && !showOrbitNames) ? 1 : labelBlend) : 0,
        ], labelOffset + index * 4);
        link.style.setProperty('--orbit-x', left.toFixed(2) + 'px');
        link.style.setProperty('--orbit-y', top.toFixed(2) + 'px');
        link.style.setProperty('--orbit-width', width.toFixed(2) + 'px');
        link.style.setProperty('--orbit-height', height.toFixed(2) + 'px');
        link.style.zIndex = String(Math.round((16 - crownDepth) * 100));
      });
      iconOrder.sort((a, b) => figureDepth[a] - figureDepth[b]);
      if (showCompactHomeLabels && showLabels) {
        for (let position = 1; position < iconOrder.length; position++) {
          const index = iconOrder[position];
          const offset = labelOffset + index * 4;
          for (let nearer = 0; nearer < position; nearer++) {
            const front = iconOrder[nearer];
            const frontOffset = labelOffset + front * 4;
            const gap = compactLabelHalfWidths[index] + compactLabelHalfWidths[front] + 4;
            const distance = Math.abs(orbit[offset] - orbit[frontOffset]) * viewWidth / 2;
            const overlap = 1 - ease(gap, gap + 8, distance);
            const lift = Math.max(0, orbit[frontOffset + 1] + 32 / viewHeight - orbit[offset + 1]);
            orbit[offset + 1] = Math.min(1 - 20 / viewHeight, orbit[offset + 1] + lift * overlap);
          }
        }
      }
      if (showOrbitNames) {
        const front = iconOrder[0];
        const step = Math.min(1, particleDelta / 0.34);
        orbitTitles.forEach((title, index) => {
          const featured = index === front;
          const target = Number(featured);
          const current = wordmarkEmphasis[index];
          wordmarkEmphasis[index] = motion.matches || !wordmarksVisible
            ? target : Math.min(1, Math.max(0, current + (featured ? step : -step)));
          const emphasis = ease(0, 1, wordmarkEmphasis[index]);
          const offsetX = wordmarkLayout[index * 3] * emphasis;
          const offsetY = wordmarkLayout[index * 3 + 1] * emphasis;
          const heroSize = wordmarkLayout[index * 3 + 2];
          const size = smallFontSize + (heroSize - smallFontSize) * emphasis;
          const titleOpacity = ease(0.16, 0.42, emphasis);
          const translation = `translate3d(${offsetX.toFixed(2)}px,${offsetY.toFixed(2)}px,0)`;
          const name = orbitNames[index];
          name.style.setProperty('--orbit-name-opacity', (1 - titleOpacity).toFixed(3));
          name.style.setProperty('--orbit-name-transform', `${translation} scale(${(size / smallFontSize).toFixed(3)})`);
          title.style.fontSize = `${heroSize.toFixed(2)}px`;
          title.style.opacity = titleOpacity.toFixed(3);
          title.style.transform = `${translation} translate(-50%,-50%) scale(${(size / heroSize).toFixed(3)})`;
          title.toggleAttribute('data-featured', featured);
        });
      }
      if (wordmarksVisible !== showOrbitNames) {
        wordmarksVisible = showOrbitNames;
        nav.toggleAttribute('data-orbit-wordmarks', wordmarksVisible);
      }
      nav.toggleAttribute('data-deck-wordmark', showDeckWordmark);
      showFrontCategory?.(compactHome.matches && showLabels && selection === -1 && leadFocus < 0.01
        ? iconOrder[0] : undefined, orbitAngle);
      advanceSurface(frame[0], frame[7], leadFocus);
      device.queue.writeBuffer(orbitBuffer, 0, orbit);
      device.queue.writeBuffer(surfaceBuffer, 0, displacement);
      if (silhouetteLength) {
        device.queue.writeBuffer(silhouetteBuffer, 0, silhouetteVertices.subarray(0, silhouetteLength));
      }
    }

    function useFallback() {
      exited = true;
      cancelAnimationFrame(scheduled);
      colorTexture?.destroy();
      depthTexture?.destroy();
      colorTexture = undefined;
      depthTexture = undefined;
      colorView = undefined;
      depthView = undefined;
      setSelection(-1);
      stage.removeAttribute('data-deck');
      stage.removeAttribute('data-deck-ready');
      stage.dataset.renderer = 'fallback';
    }

    try {
      const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(program.wasm), (letter) => letter.charCodeAt(0)), {
        gpu: {
          upload_frame(address, length) {
            cameraFrame.set(new Float32Array(compiled.memory.buffer, address, length / 4));
            frameDeck(cameraFrame);
            const openingHeld = holdingOpening();
            const opening = approaching || openingHeld;
            const descentBlend = approachTime >= approachDuration ? 1 - ease(0, 2.46, elapsed) : 0;
            if (opening || descentBlend > 0) {
              const openingHeight = Math.min(innerHeight, viewHeight);
              const diameter = Math.min(173, viewWidth * 0.58, openingHeight * 0.45);
              const discTop = 0.55;
              const framing = cameraFrame[7] * 3.40 * projection[0] * viewHeight;
              const targetDistance = Math.min(13.2 - discTop, framing / (0.64 * Math.min(viewWidth, openingHeight)));
              if (opening) {
                const progress = Math.min(1, approachTime / artDuration);
                const growth = 0.24 * ease(0, 1, progress) + 0.76 * ease(0, 1, progress * progress);
                cameraFrame[8] = discTop + framing / (diameter + growth * (framing / targetDistance - diameter));
                const lift = Math.max(10.5, Math.min(52, 254.9 - openingHeight * 0.52));
                projection[2] = 2 * lift * (1 - ease(0, ringLeadSeconds, approachTime)) / viewHeight;
                deckPose[3] = 1 - ease(artDuration - artBackgroundFade, artDuration, approachTime);
              } else {
                // Fade a tighter overhead crop on narrow screens into the existing crane move.
                cameraFrame[8] -= (13.2 - discTop - targetDistance) * descentBlend;
              }
            }
            if (!opening) {
              // The menu sits the disc lower: a little on a wide screen, and on a phone with its centre
              // a third of the way up from the bottom. It eases in as the disc lies down and gives way
              // when a category opens.
              const menuDrop = narrowMenu.matches ? 0.35 : 0.12;
              projection[2] -= menuDrop * (1 - descentBlend) * (1 - deckPose[0]);
            }
            device.queue.writeBuffer(uniformBuffer, 0, cameraFrame);
            // The desktop approach renders the artwork with the category layer hidden.
            if (showCategories && !openingHeld && !(desktop.matches && approaching)) {
              placeCategories(cameraFrame);
            }
            settleGlobeTouch(performance.now());
            device.queue.writeBuffer(uniformBuffer, frameUniformBytes, browserFrame);
          },
          draw_scene(layer, vertices, count, firstInstance) {
            pass.setBindGroup(0, groups.bindGroup);
            const stripVertices = 4;
            if (layer === 0) {
              if (stage.dataset.entry === 'waiting') {
                if (!motion.matches) {
                  pass.setPipeline(groups.mediaArt);
                  pass.draw(stripVertices, grainsPerRing);
                }
                return;
              }
              pass.setPipeline(groups.scene);
              pass.draw(vertices, count, 0, firstInstance);
              pass.setPipeline(groups.sceneEdge);
              pass.draw((2 * 256 + 2) * 6); // Two rims of edgeSegments, and two upright sides.
              if (media[1] > 0 && media[0] < artDuration) {
                if (starActive) {
                  pass.setPipeline(groups.stars);
                  pass.draw(stripVertices, starCount * 4);
                }
                pass.setPipeline(groups.mediaArt);
                pass.draw(stripVertices, grainsPerRing * (ringCount + trailRings));
                if (sandActive) {
                  pass.setPipeline(groups.sand);
                  pass.setBindGroup(1, groups.sandRender);
                  pass.draw(stripVertices, sandGrains);
                }
                if (webActive) {
                  pass.setPipeline(groups.web);
                  pass.setBindGroup(1, groups.webRender);
                  pass.draw(stripVertices, webNodes + groups.webLinks * webLinkGrains);
                }
                if (playActive) {
                  pass.setPipeline(groups.play);
                  pass.setBindGroup(1, groups.playRender);
                  pass.draw(stripVertices, playSlots * 16);
                }
                if (restActive) {
                  pass.setPipeline(groups.rest);
                  pass.draw(stripVertices, restGrains);
                  pass.setPipeline(groups.code);
                  pass.draw(stripVertices, codeGlyphs * 15);
                }
                if (filmActive) {
                  pass.setPipeline(groups.film);
                  pass.draw(stripVertices, filmGrains);
                }
              }
              // The last line's grains and the signature's afterglow outlast the artwork.
              if (lineActive) {
                pass.setPipeline(groups.lines);
                pass.setBindGroup(1, groups.lineRender);
                pass.draw(stripVertices, storyLineCount * lineSlots * lineCopies);
              }
              // The signature's afterglow outlasts the artwork, so it lingers under the words.
              if (wordActive) {
                pass.setPipeline(groups.word);
                pass.setBindGroup(1, groups.wordRender);
                pass.draw(stripVertices, wordTargets * wordCopies);
              }
              return;
            }
            if (holdingOpening() || approaching) return;

            // Reflections already apply the disc's occlusion in world space.
            pass.setPipeline(groups.reflections);
            pass.draw(stripVertices, Math.floor(count / 4), 0, firstInstance / 4);

            if (iconCount) {
              pass.setPipeline(groups.silkSheet);
              pass.draw(420 * 56 * 6); // silkAround by silkOut quads.
              statue?.drawInScene(pass);
              pass.setBindGroup(0, groups.bindGroup);
              pass.setPipeline(groups.silk);
              pass.draw(stripVertices, desktop.matches ? 9000 : 5000);
            }

            const flowCount = count - iconCount;
            if (iconCount) {
              pass.setPipeline(groups.iconDepth);
              pass.draw(stripVertices, iconCount, 0, firstInstance + flowCount);
              if (silhouetteLength) pass.setVertexBuffer(0, silhouetteBuffer);
              const transitioning = expansion.some((value) => value > 0.025);
              const perIcon = orbitMetadata[1];
              const drawVeil = (index) => {
                const [start, length] = silhouetteRanges[index];
                if (!length) return;
                pass.setPipeline(groups.iconVeil);
                pass.draw(length, 1, start);
              };
              if (transitioning) {
                iconOrder.forEach(drawVeil);
                // Selected icons can borrow detail grains from all four seed ranges.
                pass.setPipeline(groups.icons);
                pass.draw(stripVertices, iconCount, 0, firstInstance + flowCount);
              }
              for (const index of iconOrder) {
                if (!transitioning) {
                  drawVeil(index);
                  pass.setPipeline(groups.icons);
                  pass.draw(stripVertices, perIcon, 0, firstInstance + flowCount + index * perIcon);
                }
                pass.setPipeline(groups.labels);
                pass.draw(6, 1, 0, index);
                const [start, length] = silhouetteRanges[index];
                if (length) {
                  pass.setPipeline(groups.iconOcclusion);
                  pass.draw(length, 1, start);
                }
              }
              // Once every unselected sculpture resolves, its carrier grains are fully transparent.
              // The shader also fades every carrier out at the fully open deck pose.
              const carriersHidden = desktop.matches && (deckPose[0] === 1
                || (cameraFrame[0] >= captionTime && expansion.every(value => value === 0)));
              if (!carriersHidden) {
                pass.setPipeline(groups.carriers);
                pass.draw(stripVertices, iconCount, 0, firstInstance + flowCount);
              }
            }
            pass.setPipeline(iconCount ? groups.flow : groups.icons);
            pass.draw(stripVertices, flowCount, 0, firstInstance);
            if (deck[0] > 0) {
              pass.setPipeline(groups.projectLinks);
              pass.draw(6, Math.max(0, 3 * deck[3] - 1) * 2400);
            }
            statue?.drawOpened(pass);
          },
        },
      });
      compiled = instance.exports;
      const count = compiled.particle_count(showCategories);
      const payloadCount = compiled.particle_data_count(showCategories);
      const seeds = new Float32Array(compiled.memory.buffer, compiled.particles(showCategories), payloadCount * 4);
      fillController(seeds);
      orbitMetadata[0] = count;
      orbitMetadata[1] = (payloadCount - count) / (3 * categoryCount);
      seedRanges[0] = compiled.particle_count(0);
      iconCount = count - seedRanges[0];
      const frontCategory = stage.querySelector('.stage-front-category');
      if (frontCategory && showCategories) {
        showFrontCategory = createFrontCategory(frontCategory, links, seeds, seedRanges[0], orbitMetadata[1]);
      }
      const particleBuffer = device.createBuffer({
        size: seeds.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      device.queue.writeBuffer(particleBuffer, 0, seeds);
      for (let offset = 0; offset < seeds.length; offset += 4) {
        const category = Math.floor(seeds[offset + 3]) - 4;
        if (category >= 0) sculpturePoints[category].push(seeds[offset], seeds[offset + 1], seeds[offset + 2]);
      }

      if (showCategories) {
        globeOutline = sampleOutline(sculpturePoints[1], orbitMetadata[1]);
      }

      let silhouetteTriangles = globeTriangleLimit;
      if (showCategories) {
        for (const [index, name] of [
          [musicIndex, 'music'], [gamesIndex, 'games'], [appsIndex, 'apps'], [videoIndex, 'video'],
        ]) {
          const triangleCount = compiled[name + '_triangle_count']();
          meshes[index] = {
            positions: new Float32Array(compiled.memory.buffer,
              compiled[name + '_positions'](), compiled[name + '_vertex_count']() * 3),
            indices: new Uint32Array(compiled.memory.buffer, compiled[name + '_indices'](), triangleCount * 3),
          };
          silhouetteTriangles += triangleCount;
        }
      }
      silhouetteVertices = new Float32Array(silhouetteTriangles * 3 * silhouetteStride);
      silhouetteBuffer = device.createBuffer({
        size: silhouetteVertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });

      const shader = device.createShaderModule({ code: program.shader });
      const projectImage = new Image();
      projectImage.src = globalThis.resonanceProjectArt;
      const [compilation] = await Promise.all([shader.getCompilationInfo(), projectImage.decode()]);
      const errors = compilation.messages.filter((item) => item.type === 'error');
      if (errors.length) throw new Error(errors.map((error) => error.message).join('\n'));

      const atlas = document.createElement('canvas');
      atlas.width = 256;
      atlas.height = 64 * categoryCount;
      const labelContext = atlas.getContext('2d');
      labelContext.font = '450 30px system-ui, sans-serif';
      labelContext.fillStyle = '#fff';
      labelContext.textAlign = 'center';
      labelContext.textBaseline = 'middle';
      links.forEach((link, index) => {
        const title = link.textContent.trim();
        labelContext.fillText(title, 128, index * 64 + 32);
        compactLabelHalfWidths[index] = labelContext.measureText(title).width * 0.2;
      });
      const labelTexture = device.createTexture({
        size: [atlas.width, atlas.height],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: atlas }, { texture: labelTexture }, [atlas.width, atlas.height]);
      const labelSampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
      const projectAtlas = device.createTexture({
        size: [projectImage.width, projectImage.height], format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: projectImage }, { texture: projectAtlas },
        [projectImage.width, projectImage.height]);

      const layout = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
          { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
          { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
          { binding: 5, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 6, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        ],
      });
      const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
      const additive = { operation: 'add', srcFactor: 'one', dstFactor: 'one' };
      const over = { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
      const additiveTarget = { format, blend: { color: additive, alpha: additive } };
      const overTarget = { format, blend: { color: over, alpha: over } };
      // The icons keep each pixel's brightest grain, so packed grains never pile up to white.
      const brightest = { operation: 'max', srcFactor: 'one', dstFactor: 'one' };
      const brightestTarget = { format, blend: { color: brightest, alpha: brightest } };
      const pipeline = (vertex, fragment, target, depthWriteEnabled = false, depthCompare = 'less-equal',
        buffers = [], constants = {}, topology = 'triangle-list') =>
        device.createRenderPipelineAsync({
          layout: pipelineLayout,
          vertex: { module: shader, entryPoint: vertex, buffers, constants },
          fragment: { module: shader, entryPoint: fragment, targets: [target] },
          primitive: { topology },
          multisample: { count: sampleCount },
          depthStencil: { format: 'depth32float', depthWriteEnabled, depthCompare },
        });
      const particlePipeline = (vertex, fragment, target, depthWriteEnabled = false, depthCompare = 'less-equal') =>
        pipeline(vertex, fragment, target, depthWriteEnabled, depthCompare, [], {}, 'triangle-strip');
      const sandState = device.createBuffer({ size: sandGrains * 16, usage: GPUBufferUsage.STORAGE });
      const sandParams = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const sandRenderLayout = device.createBindGroupLayout({
        entries: [{ binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
      });
      const web = buildWeb();
      openingSoundCues.sort(([a], [b]) => a - b);
      const webBuffer = device.createBuffer({ size: web.data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(webBuffer, 0, web.data);
      const webLayout = device.createBindGroupLayout({
        entries: [{ binding: 3, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
      });
      const playBuffer = device.createBuffer({ size: playCells.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const playLayout = device.createBindGroupLayout({
        entries: [{ binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
      });
      const lineBuffer = device.createBuffer({ size: linePoints.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const lineLayout = device.createBindGroupLayout({
        entries: [{ binding: 6, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
      });
      const wordBuffer = device.createBuffer({ size: wordPoints.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const wordLayout = device.createBindGroupLayout({
        entries: [{ binding: 5, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
      });
      // Every opening chapter draws additive grains over the scene, untouched by depth.
      const grainPipeline = (entryPoint, constants, ...layouts) => device.createRenderPipelineAsync({
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, ...layouts] }),
        vertex: { module: shader, entryPoint, constants },
        fragment: { module: shader, entryPoint: 'openingFragment', targets: [additiveTarget] },
        primitive: { topology: 'triangle-strip' },
        multisample: { count: sampleCount },
        depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'always' },
      });
      const [
        scene, reflections, iconDepth, icons, labels, iconOcclusion, iconVeil, carriers, flow, projectLinks, mediaArt,
        sandStep, sand, webPipeline, playPipeline, restPipeline, codePipeline, starPipeline, filmPipeline, wordPipeline, linePipeline, silk, silkSheet, sceneEdge,
      ] = await Promise.all([
        pipeline('sceneVertex', 'sceneFragment', { format }, true),
        particlePipeline('reflectedParticleVertex', 'particleFragment', additiveTarget, false, 'always'),
        particlePipeline('iconDepthVertex', 'particleDepth', { format, writeMask: 0 }, true),
        particlePipeline('particleVertex', showCategories ? 'iconColorFragment' : 'particleFragment', showCategories ? brightestTarget : additiveTarget),
        pipeline('labelVertex', 'labelFragment', overTarget, true),
        pipeline('iconOcclusionVertex', 'iconOcclusionFragment', { format, writeMask: 0 }, true, 'less-equal',
          [{ arrayStride: silhouetteStride * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }]),
        pipeline('iconOcclusionVertex', 'iconVeilFragment', overTarget, false, 'less-equal',
          [{ arrayStride: silhouetteStride * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }]),
        particlePipeline('carrierVertex', 'particleFragment', additiveTarget),
        particlePipeline('particleVertex', 'flowFragment', overTarget),
        pipeline('projectConnectionVertex', 'particleFragment', additiveTarget),
        grainPipeline('mediaArtVertex', { ringLeadSeconds, ringPassSeconds, grainsPerRing, ringCount }),
        device.createComputePipelineAsync({
          layout: 'auto', compute: { module: shader, entryPoint: 'sandStep' },
        }),
        grainPipeline('sandVertex', { ringLeadSeconds, ringPassSeconds, ringCount }, sandRenderLayout),
        grainPipeline('webVertex', { ringLeadSeconds, ringPassSeconds, ringCount, webNodes, webLinkGrains }, webLayout),
        grainPipeline('playVertex', { ringLeadSeconds, ringPassSeconds, ringCount }, playLayout),
        grainPipeline('restVertex', { ringLeadSeconds, ringPassSeconds, ringCount }),
        grainPipeline('codeVertex', { ringLeadSeconds, ringPassSeconds }),
        grainPipeline('starVertex', { ringLeadSeconds, ringPassSeconds, ringCount }),
        grainPipeline('filmVertex', { ringLeadSeconds, ringPassSeconds, ringCount }),
        grainPipeline('wordVertex', { ringLeadSeconds, ringPassSeconds, ringCount, wordCopies }, wordLayout),
        grainPipeline('lineVertex', { ringLeadSeconds, ringPassSeconds, ringCount, lineCopies }, lineLayout),
        particlePipeline('silkVertex', 'particleFragment', additiveTarget),
        pipeline('silkSheetVertex', 'silkSheetFragment', additiveTarget),
        pipeline('sceneEdgeVertex', 'sceneEdgeFragment', { format }, true, 'always'),
      ]);
      groups = {
        scene, reflections, iconDepth, icons, labels, iconOcclusion, iconVeil, carriers, flow, projectLinks, mediaArt,
        sandStep, sand, sandParams, web: webPipeline, webLinks: web.links, play: playPipeline, playBuffer, rest: restPipeline, code: codePipeline, stars: starPipeline, film: filmPipeline, word: wordPipeline, wordBuffer, lines: linePipeline, lineBuffer, silk, silkSheet, sceneEdge,
        lineRender: device.createBindGroup({ layout: lineLayout, entries: [{ binding: 6, resource: { buffer: lineBuffer } }] }),
        wordRender: device.createBindGroup({ layout: wordLayout, entries: [{ binding: 5, resource: { buffer: wordBuffer } }] }),
        playRender: device.createBindGroup({ layout: playLayout, entries: [{ binding: 4, resource: { buffer: playBuffer } }] }),
        webRender: device.createBindGroup({ layout: webLayout, entries: [{ binding: 3, resource: { buffer: webBuffer } }] }),
        sandCompute: device.createBindGroup({
          layout: sandStep.getBindGroupLayout(1),
          entries: [
            { binding: 0, resource: { buffer: sandState } },
            { binding: 1, resource: { buffer: sandParams } },
          ],
        }),
        sandRender: device.createBindGroup({
          layout: sandRenderLayout, entries: [{ binding: 2, resource: { buffer: sandState } }],
        }),
        bindGroup: device.createBindGroup({
          layout,
          entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: { buffer: particleBuffer } },
            { binding: 2, resource: { buffer: orbitBuffer } },
            { binding: 3, resource: labelTexture.createView() },
            { binding: 4, resource: labelSampler },
            { binding: 5, resource: { buffer: surfaceBuffer } },
            { binding: 6, resource: projectAtlas.createView() },
          ],
        }),
      };
      context.configure({ device, format, alphaMode: 'premultiplied' });
    } catch (error) {
      useFallback();
      device.destroy();
      throw error;
    }

    device.lost.then(useFallback);
    globalThis.resonanceStatue?.create({ device, format, sampleCount, stage, motion, redraw: schedule })
      .then((figure) => { statue = figure; schedule(); })
      .catch((error) => console.warn('SEM GPU renderer:', error.message));
    device.addEventListener('uncapturederror', (event) => {
      console.warn('SEM GPU renderer:', event.error.message);
      useFallback();
    });

    let detailParked = false;

    function schedule() {
      if (!scheduled && !exited && visible && !document.hidden && !entrance.hidden) {
        scheduled = requestAnimationFrame(draw);
      }
    }

    function draw(now) {
      scheduled = 0;
      if (exited || !visible || document.hidden || entrance.hidden) {
        lastTimestamp = undefined;
        return;
      }

      const reduced = motion.matches;
      const waitingForEntry = holdingOpening();
      if (lastTimestamp === undefined || reduced) resetSurface();
      const frameTime = lastTimestamp === undefined || detailParked ? 0 : now - lastTimestamp;
      detailParked = false;
      if (!reduced && (waitingForEntry || elapsed >= introDuration) && frameTime > 0 && frameTime < 30) {
        schedule();
        return;
      }
      lastTimestamp = now;
      const delta = Math.min(frameTime / 1000, 0.10);
      if (reduced || location.hash) approaching = false;
      const previousApproachTime = approachTime;
      const previousIntroTime = elapsed;
      const approachStep = approaching ? Math.min(delta, approachDuration - approachTime) : 0;
      approachTime += approachStep;
      if (approachTime >= approachDuration) approaching = false;
      const introDelta = delta - approachStep;
      particleDelta = delta;
      releaseEase = reduced ? 1 : 1 - Math.exp(-delta / 0.18);
      if (!waitingForEntry) {
        if (reduced) {
          elapsed = Math.max(elapsed, introDuration);
        } else {
          const introStep = Math.min(introDelta, Math.max(0, introDuration - elapsed) / introSpeed);
          elapsed += introDelta - introStep * (1 - introSpeed);
        }
      }
      const time = elapsed;
      const orbitTime = Math.max(captionTime, time);
      if (!reduced) {
        const openingSpin = approachStep + Math.max(0, Math.min(captionTime, time) - Math.min(captionTime, lastDiscTime));
        discSpin = (discSpin + openingSpin * 0.12) % (2 * Math.PI);
        if (!drag?.active && selection === -1 && deckPose[0] <= 0) {
          turnHome(Math.max(0, orbitTime - lastOrbitTime) * 0.035);
          if (orbitSpin) {
            // A flicked disc coasts on and slows, like a turntable let go.
            turnHome(orbitSpin * delta);
            orbitSpin *= Math.exp(-delta * 3);
            if (Math.abs(orbitSpin) < 0.03) orbitSpin = 0;
          }
        } else if (selection !== -1) {
          orbitSpin = 0;
        }
      }
      lastDiscTime = time;
      lastOrbitTime = orbitTime;
      if (time >= introDuration && !stage.hasAttribute('data-intro-complete')) {
        if (document.activeElement === introSkip) entrance.focus({ preventScroll: true });
        stage.setAttribute('data-intro-complete', '');
      }
      if (time >= captionTime && !stage.hasAttribute('data-captions')) {
        stage.setAttribute('data-captions', '');
      }
      if (!waitingForEntry && !approaching && elapsed < introDuration) {
        slowFrames = frameTime > 23 ? slowFrames + 1 : 0;
        if (slowFrames === 8) openingScale = 0.72;
      }

      const maxPixels = 8300000;
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      const entering = stage.dataset.entry === 'entering';
      const showingArt = !reduced && (approaching || entering);
      if (!reduced && waitingForEntry) entryRingTime += delta;
      if (entering) entryFadeTime += delta;
      const discReveal = showingArt ? ease(0, 0.72, entryFadeTime + approachTime) : 1;
      entryRing.set([entryRingTime, Math.min(1, (entryRingTime + approachTime) / 1.6), discReveal,
        lineReaches[3]]); // How far the line inside the digit rings reaches, in CSS pixels.
      globeTouch[3] = lineInkHeights[3] / 2; // The rings open exactly as tall as that line's letters.
      media.set([approachTime, showingArt ? 1 - ease(artDuration, artDuration + artBackgroundFade, approachTime) : 0, width, height]);
      stage.toggleAttribute('data-media-art', media[1] > 0);
      const previousBeat = story?.dataset.beat;
      globalThis.portfolioStory?.show(story, approaching ? globalThis.portfolioStory.beat(approachTime, storyTiming) : '');
      if (width !== viewWidth || height !== viewHeight) {
        viewWidth = width;
        viewHeight = height;
      }
      const scale = time < introDuration ? openingScale : 1;
      const limit = device.limits.maxTextureDimension2D;
      const ratio = scale * Math.min(devicePixelRatio || 1, 2,
        Math.sqrt(maxPixels / (width * height)), limit / width, limit / height);
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(height * ratio));
      // Fit the reference framing inside the full viewport and render the
      // extra world around it. CSS never crops or surrounds the canvas.
      const referenceAspect = desktop.matches ? 16 / 9 : 1.48;
      projection[0] = Math.min(1, w / h / referenceAspect);
      projection[1] = desktop.matches ? projection[0] : 1;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      if (drag?.mode !== 'deck' || !drag.active) {
        if (reduced || Math.abs(deckTarget - deckAngle) < 0.001) deckAngle = deckTarget;
        else deckAngle += (deckTarget - deckAngle) * (1 - Math.exp(-delta * 13));
      }
      for (let index = 0; index < expansion.length; index++) {
        const chosen = selection === index;
        if (reduced) expansion[index] = Number(chosen);
        else if (chosen) expansion[index] = Math.min(1, expansion[index] + delta / 1.30);
        else expansion[index] = Math.max(0, expansion[index] - delta / 0.92);
      }

      try {
        if (!depthTexture || depthTexture.width !== w || depthTexture.height !== h) {
          colorTexture?.destroy();
          depthTexture?.destroy();
          colorTexture = device.createTexture({
            size: [w, h], format, sampleCount, usage: GPUTextureUsage.RENDER_ATTACHMENT,
          });
          colorView = colorTexture.createView();
          depthTexture = device.createTexture({
            size: [w, h], format: 'depth32float', sampleCount, usage: GPUTextureUsage.RENDER_ATTACHMENT,
          });
          depthView = depthTexture.createView();
        }
        const encoder = device.createCommandEncoder();
        const openingSeconds = approachTime - ringLeadSeconds;
        const sandTime = openingSeconds * designPassSeconds / ringPassSeconds;
        const designDelta = delta * designPassSeconds / ringPassSeconds;
        const sandWasActive = sandActive;
        // The sand lives outside the second ring and leaves the frame with it, two passes after the first ring framed.
        sandActive = approaching && !reduced && sandTime > -0.35 && sandTime < 2 * designPassSeconds + 0.3;
        // The network opens with the second chapter and leaves with the third ring.
        webActive = approaching && !reduced && sandTime > 3.4 && sandTime < 3 * designPassSeconds + 0.3;
        // The pixel balls open with the third chapter and leave with the fourth ring.
        playActive = approaching && !reduced && sandTime > 7.6 && sandTime < 4 * designPassSeconds + 0.3;
        // The dust rests on the disc through the fourth chapter and is gone before the fifth.
        restActive = approaching && !reduced && sandTime > 11.6 && sandTime < 16.9;
        starActive = approaching && !reduced;
        // The film runs through the fifth chapter and is gone as the signature arrives.
        filmActive = approaching && !reduced && sandTime > 15.8 && sandTime < 20.1;
        // The film's light gathers into the signature and lingers under it.
        wordActive = approaching && !reduced && sandTime > 20.0 && sandTime < 22.6;
        if (wordActive && sampleWord()) device.queue.writeBuffer(groups.wordBuffer, 0, wordPoints);
        if (!wordActive) wordKey = '';
        // Each line's grains come in with its ring; the last ones leave just after the artwork.
        lineActive = approaching && !reduced && openingSeconds > -0.2 && openingSeconds < ringCount * ringPassSeconds + 1.5;
        if (lineActive) {
          const sampled = sampleLines();
          frameLines();
          if (sampled) device.queue.writeBuffer(groups.lineBuffer, 0, linePoints);
          else device.queue.writeBuffer(groups.lineBuffer, 0, linePoints, 0, storyLineCount * 4);
        } else {
          lineKey = '';
        }
        playImpacts.length = 0;
        if (playActive) {
          stepPlay(sandTime, Math.min(designDelta, 1 / 30));
          device.queue.writeBuffer(groups.playBuffer, 0, playCells);
        } else {
          playState = null;
        }
        if (sandActive) {
          // Pour fresh sand until just before the tone starts, then let it move.
          sandClock.set([sandTime, Math.min(designDelta, 1 / 30), Number(!sandWasActive || sandTime < -0.2), sandClock[3] + 1]);
          device.queue.writeBuffer(groups.sandParams, 0, sandClock);
          const sandPass = encoder.beginComputePass();
          sandPass.setPipeline(groups.sandStep);
          sandPass.setBindGroup(1, groups.sandCompute);
          sandPass.dispatchWorkgroups(Math.ceil(sandGrains / 64));
          sandPass.end();
        }
        const previousStatueFloor = statueSpot.y;
        if (previousStatueFloor !== undefined) statue?.prepare(encoder, {
          width, height, ratio: w / width, delta, spot: statueSpot, time, disc: cameraFrame[7], lampHeight: 4.2,
          home: 1 - ease(0, 0.22, Math.max(...expansion)),
          visible: showCategories && time >= captionTime && !waitingForEntry && !approaching,
        });
        pass = encoder.beginRenderPass({
          depthStencilAttachment: {
            view: depthView, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'discard',
          },
          colorAttachments: [{
            view: colorView,
            resolveTarget: context.getCurrentTexture().createView(),
            loadOp: 'clear', clearValue: { r: 0, g: 0, b: 0, a: stage.dataset.entry === 'waiting' ? 0 : 1 }, storeOp: 'discard',
          }],
        });
        compiled.render_frame(time, w, h, 0, selection + 1, 0, 0, showCategories);
        pass.end();
        pass = null;
        device.queue.submit([encoder.finish()]);
        // The scene projects the floor inside render_frame. A still frame needs one follow-up
        // after the floor first appears or moves, since the statue prepares before it renders.
        if (reduced && statue && previousStatueFloor !== statueSpot.y) schedule();
        if (stage.dataset.renderer !== 'webgpu') stage.dataset.renderer = 'webgpu';
        const sound = globalThis.portfolioIntroSound;
        if (sound && !reduced && !location.hash && stage.dataset.entry === 'entered') {
          if (approachStep > 0) {
            for (const [at, cue, variant, pan, level] of openingSoundCues) {
              if (previousApproachTime < at && approachTime >= at) sound.play(cue, variant, pan, level);
            }
            if (playImpacts.length) {
              const onscreen = playImpacts.map(([x, y]) => projectPlayImpact(x, y, approachTime, w / h)).filter(Boolean);
              const overlap = onscreen.length > 1 ? Math.SQRT1_2 : 1;
              for (const impact of onscreen) sound.play(impact.cue, undefined, impact.pan, impact.level * overlap);
            }
            const beat = story?.dataset.beat;
            if (beat !== previousBeat) {
              if (/^[0-4]$/.test(previousBeat)) sound.play('textOut', Number(previousBeat));
              if (/^[0-4]$/.test(beat)) sound.play('textIn', Number(beat));
              if (beat === 'signature') {
                signatureSoundTime = approachTime;
                sound.play('signature');
              } else if (previousBeat === 'signature') {
                sound.play('logoOut');
              }
            }
            if (signatureSoundTime !== undefined && beat === 'signature') {
              for (const [delay, cue] of signatureSoundCues) {
                const at = signatureSoundTime + delay;
                if (previousApproachTime < at && approachTime >= at) sound.play(cue);
              }
            }
          }
          if (approachTime >= approachDuration && previousIntroTime < captionTime) {
            for (const [at, cue, level] of descentSoundCues) {
              if (previousIntroTime < at && time >= at) sound.play(cue, undefined, undefined, level);
            }
          }
        }
      } catch (error) {
        useFallback();
        console.warn('SEM GPU renderer:', error.message);
        return;
      }
      if (requestedProjectStep !== undefined && deckAngle === deckTarget
          && stage.hasAttribute('data-deck-ready') && !detailDialog?.open) {
        const index = projectAt(requestedProjectStep);
        requestedProjectStep = undefined;
        stage.dispatchEvent(new CustomEvent('entrance:project-activate', { detail: { index } }));
      }
      if (!reduced) {
        // A fully opaque detail covers the whole desktop scene. Still finish moving
        // the carousel when the detail opens or the reader changes projects.
        detailParked = desktop.matches && detailDialog?.open
          && detailDialog.hasAttribute('data-stage-covered') && detailSpread === 1
          && deckAngle === deckTarget
          && expansion.every((value, index) => value === Number(index === selection));
        if (!detailParked) schedule();
      } else {
        lastTimestamp = undefined;
      }
    }

    function setSelection(index) {
      if (index !== -1 && index !== selection) {
        pickedYaw[index] = orbit[index * 4 + 2];
        pickedScale[index] = iconDepth[index] > 0 ? 1.15 * centerDepth / iconDepth[index] : 1.15;
        fits[index].width = 0;
      }
      if (selection !== index) {
        requestedProjectStep = undefined;
        resetSurface();
        lastHoveredCard = undefined;
        flowRelease = undefined;
        if (drag) {
          const pointerId = drag.id;
          drag = undefined;
          stage.removeAttribute('data-orbit-dragging');
          if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
        }
        if (index !== -1) setDeckItems();
      }
      selection = index;
      links.forEach((link, position) => {
        link.inert = selection !== -1 && position !== selection;
      });
      schedule();
    }

    stage.addEventListener('entrance:selection', (event) => {
      if (!exited) setSelection(event.detail);
    });
    const initiallySelected = links.findIndex((link) => link.hasAttribute('aria-current'));
    if (initiallySelected !== -1) setSelection(initiallySelected);
    stage.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const bounds = stage.getBoundingClientRect();
      deckPointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      schedule();
    });
    stage.addEventListener('pointerleave', () => {
      deckPointer = undefined;
      schedule();
    });
    window.addEventListener('blur', () => {
      deckPointer = undefined;
      schedule();
    });
    stage.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse') deckPointer = undefined;
      if (!event.isPrimary || event.button !== 0) return;
      suppressDragClick = false;
      requestedProjectStep = undefined;
      if (stage.dataset.renderer !== 'webgpu' || !stage.hasAttribute('data-captions')
          || event.target.closest('.portfolio-toolbar, .stage-front-category, .stage-deck-sidebar, .music-deck-controls, .project-detail')) return;
      const mode = selection === -1 ? 'orbit' : 'deck';
      if (mode === 'deck' && (!stage.hasAttribute('data-deck-ready') || deckItems.length < 2)) return;
      drag = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        active: false, mode, sampledAt: event.timeStamp, velocity: 0,
      };
      // Touching the disc catches it.
      if (mode === 'orbit') orbitSpin = 0;
    });
    window.addEventListener('pointermove', (event) => {
      if (event.pointerId !== drag?.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        if (drag.mode !== 'deck' && Math.abs(dy) >= 7 && Math.abs(dy) > Math.abs(dx)) {
          drag = undefined;
          return;
        }
        const travel = drag.mode === 'deck' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.abs(dx);
        if (travel < 7) return;
        drag.active = true;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        suppressDragClick = true;
        stage.setAttribute('data-orbit-dragging', '');
        stage.setPointerCapture(event.pointerId);
      }
      if (drag.mode === 'deck') {
        const turn = drag.axis === 'x' ? dx : dy;
        const shift = turn * Math.PI / Math.max(240, viewHeight) * 1.12;
        const interval = Math.max(12, event.timeStamp - drag.sampledAt);
        const speed = shift / interval;
        drag.velocity = interval > 90 ? speed : drag.velocity * 0.36 + speed * 0.64;
        drag.sampledAt = event.timeStamp;
        deckAngle += shift;
        deckTarget = deckAngle;
      } else {
        const shift = -dx * Math.PI / Math.max(240, viewWidth) * 1.6;
        const interval = Math.max(12, event.timeStamp - drag.sampledAt);
        const speed = shift / interval;
        drag.velocity = interval > 90 ? speed : drag.velocity * 0.36 + speed * 0.64;
        drag.sampledAt = event.timeStamp;
        turnHome(shift);
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      schedule();
    });
    function endDrag(event) {
      if (event.pointerId !== drag?.id) return;
      if (drag.mode === 'deck' && drag.active && deckItems.length) {
        const pause = Math.max(0, event.timeStamp - drag.sampledAt);
        const carry = event.type === 'pointerup' && pause < 90 && !motion.matches
          ? drag.velocity * (90 - pause) : 0;
        const limit = deckSpacing * (deckItems.length === 2 ? 0.36 : 1);
        const coast = Math.max(-limit, Math.min(limit, carry));
        deckTarget = -nearestDeckStep(deckAngle + coast) * deckSpacing;
      }
      if (drag.mode === 'orbit' && drag.active && event.type === 'pointerup' && !motion.matches) {
        // Released while still moving: the disc carries that speed on (radians per second).
        const pause = Math.max(0, event.timeStamp - drag.sampledAt);
        const spin = pause < 90 ? drag.velocity * 1000 * (1 - pause / 90) : 0;
        orbitSpin = Math.max(-5, Math.min(5, spin));
      }
      drag = undefined;
      stage.removeAttribute('data-orbit-dragging');
      schedule();
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    stage.addEventListener('lostpointercapture', (event) => {
      if (event.target === stage) endDrag(event);
    });
    stage.addEventListener('dragstart', (event) => {
      if (event.target.closest('[data-stage-category], .stage-project-links li')) event.preventDefault();
    });

    function pickOrbitIcon(stageX, stageY) {
      if (selection !== -1 || holdingOpening() || detailDialog?.open || stage.hasAttribute('data-about')) return -1;
      const x = 2 * stageX / viewWidth - 1;
      const y = 1 - 2 * stageY / viewHeight;
      let picked = -1;
      let nearestDepth = Infinity;
      for (let index = 0; index < links.length; index++) {
        if (links[index].inert) continue;
        const [first, length] = silhouetteRanges[index];
        const end = (first + length) * silhouetteStride;
        for (let a = first * silhouetteStride; a < end; a += 3 * silhouetteStride) {
          const b = a + silhouetteStride;
          const c = b + silhouetteStride;
          const ax = silhouetteVertices[a], ay = silhouetteVertices[a + 1];
          const bx = silhouetteVertices[b], by = silhouetteVertices[b + 1];
          const cx = silhouetteVertices[c], cy = silhouetteVertices[c + 1];
          if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx)
              || y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue;
          const abX = bx - ax, abY = by - ay;
          const acX = cx - ax, acY = cy - ay;
          const area = abX * acY - abY * acX;
          if (area === 0) continue;
          const u = ((x - ax) * acY - (y - ay) * acX) / area;
          const v = (abX * (y - ay) - abY * (x - ax)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const depth = (1 - u - v) * silhouetteVertices[a + 2]
            + u * silhouetteVertices[b + 2] + v * silhouetteVertices[c + 2];
          if (depth < nearestDepth) {
            nearestDepth = depth;
            picked = index;
          }
        }
      }
      return picked;
    }

    stage.addEventListener('click', (event) => {
      if (suppressDragClick && event.detail > 0) {
        suppressDragClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (detailDialog?.open || event.detail === 0
          || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.button === 0 && stage.dataset.renderer === 'webgpu' && stage.hasAttribute('data-captions')
          && !stage.hasAttribute('data-deck') && event.target.closest('.stage-about')) {
        // About's button can overlap the orbit. Check the triangles from the last drawn frame
        // before the event reaches the button, which stops it from bubbling back to the stage.
        const bounds = stage.getBoundingClientRect();
        const index = pickOrbitIcon(event.clientX - bounds.left, event.clientY - bounds.top);
        if (index !== -1) {
          event.preventDefault();
          event.stopImmediatePropagation();
          links[index].click();
          return;
        }
      }
      if (!deckItems.length || !stage.hasAttribute('data-deck-ready')) return;
      const item = event.target.closest('.stage-project-artworks > li');
      if (!item && event.target.closest('a, button')) return;
      const index = deckItems.indexOf(item);
      const currentStep = nearestDeckStep();
      if (index === projectAt(currentStep)) {
        if (Math.abs(deckAngle + currentStep * deckSpacing) <= 0.06) return;
        event.preventDefault();
        requestedProjectStep = currentStep;
        deckTarget = -currentStep * deckSpacing;
        schedule();
        return;
      }
      const bounds = stage.getBoundingClientRect();
      const slot = visibleDeckSlots.find(({ offset, bounds: card }) => offset
        && hitsDeckCard(card, event.clientX - bounds.left, event.clientY - bounds.top));
      if (slot) {
        event.preventDefault();
        requestedProjectStep = currentStep + slot.offset;
        deckTarget = -requestedProjectStep * deckSpacing;
        schedule();
      } else if (index >= 0) {
        event.preventDefault();
        turnToProject(index, true);
      }
    }, true);
    stage.addEventListener('click', (event) => {
      if (event.target.closest('a, .stage-project-links') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
          || stage.dataset.renderer !== 'webgpu' || !stage.hasAttribute('data-captions')) return;
      if (stage.hasAttribute('data-deck')) return;
      const bounds = stage.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      if (event.detail > 0 && event.button === 0 && !event.target.closest('button')) {
        const index = pickOrbitIcon(x, y);
        if (index !== -1) {
          links[index].click();
          return;
        }
      }
      let nearest = -1;
      let depth = Infinity;
      links.forEach((link, index) => {
        if (link.inert) return;
        const offset = index * 4;
        const dx = (x - hitFigures[offset]) / hitFigures[offset + 2];
        const dy = (y - hitFigures[offset + 1]) / hitFigures[offset + 3];
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && figureDepth[index] < depth) {
          nearest = index;
          depth = figureDepth[index];
        }
      });
      if (nearest !== -1) links[nearest].click();
      else if (selection !== -1) stage.dispatchEvent(new Event('entrance:dismiss'));
    });
    function stepDeck(direction, focusProject = false) {
      requestedProjectStep = undefined;
      const step = nearestDeckStep(deckTarget) + direction;
      deckTarget = -step * deckSpacing;
      if (focusProject) deckItems[projectAt(step)].firstElementChild?.focus({ preventScroll: true });
      schedule();
    }

    stage.addEventListener('entrance:project-jump', ({ detail: index }) => {
      if (!stage.hasAttribute('data-deck-ready') || !deckItems[index]) return;
      turnToProject(index);
    });

    stage.addEventListener('wheel', (event) => {
      if (detailDialog?.open || !stage.hasAttribute('data-deck-ready') || deckItems.length < 2 || event.ctrlKey) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      if (event.timeStamp - lastDeckWheel < 240) return;
      lastDeckWheel = event.timeStamp;
      stepDeck(Math.sign(delta));
    }, { passive: false });
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || detailDialog?.open || entrance.hidden || selection === -1 || !stage.hasAttribute('data-deck-ready') || deckItems.length < 2) return;
      const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      stepDeck(direction, true);
    });
    nav?.addEventListener('focusin', () => {
      approaching = false;
      if (elapsed < captionTime) {
        elapsed = introDuration;
        lastTimestamp = undefined;
      }
      schedule();
    });
    function startEnteredScene() {
      lastTimestamp = undefined;
      approaching = stage.dataset.entry === 'entered' && !motion.matches;
      if (stage.dataset.entry === 'skipped') {
        elapsed = introDuration;
      }
      schedule();
    }
    stage.addEventListener('entrance:enter', startEnteredScene);
    stage.addEventListener('entrance:leaving', schedule);

    new ResizeObserver(schedule).observe(stage);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) lastTimestamp = undefined;
      schedule();
    }).observe(stage);
    new MutationObserver(schedule).observe(entrance, { attributes: true, attributeFilter: ['hidden'] });
    if (detailDialog) {
      new MutationObserver(schedule).observe(detailDialog, {
        attributes: true, attributeFilter: ['open', 'data-stage-covered'],
      });
    }
    window.addEventListener('hashchange', () => {
      if (location.hash) approaching = false;
    });
    motion.addEventListener('change', () => { lastTimestamp = undefined; schedule(); });
    desktop.addEventListener('change', schedule);
    compactHome.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', () => { lastTimestamp = undefined; schedule(); });
    // A slow device can finish preparing the pipeline after Enter was pressed.
    startEnteredScene();
  }

  function initialize() {
    start().catch((error) => {
      stage.dataset.renderer = 'fallback';
      console.warn('SEM GPU renderer:', error.message);
    });
  }

  new MutationObserver(initialize).observe(entrance, { attributes: true, attributeFilter: ['hidden'] });
  initialize();
})();
