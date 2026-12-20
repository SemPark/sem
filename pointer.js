(() => {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const dialog = document.querySelector('.project-detail');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const trailLimit = 120;
  const turn = 2.399963;
  const spriteSize = 32;
  let pointer;
  let frame = 0;
  let grainIndex = 0;
  let trail = [];
  let paintedArea;

  canvas.className = 'site-pointer';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);

  function makeCore(radius, count) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = spriteSize * 2;
    const pen = sprite.getContext('2d');
    pen.scale(2, 2);
    const center = spriteSize / 2;
    const light = pen.createRadialGradient(center, center, 0, center, center, radius);
    light.addColorStop(0, 'rgba(255,220,166,.95)');
    light.addColorStop(0.55, 'rgba(255,179,89,.50)');
    light.addColorStop(1, 'rgba(255,179,89,0)');
    pen.fillStyle = light;
    pen.fillRect(0, 0, spriteSize, spriteSize);
    pen.fillStyle = '#ffd49a';
    pen.globalCompositeOperation = 'lighter';
    for (let index = 0; index < count; index++) {
      const spread = Math.sqrt((index + 0.5) / count);
      const distance = radius * spread;
      pen.globalAlpha = 0.17 * (1 - 0.75 * spread);
      pen.beginPath();
      pen.arc(center + Math.cos(index * turn) * distance,
        center + Math.sin(index * turn) * distance, 0.42, 0, Math.PI * 2);
      pen.fill();
    }
    return sprite;
  }

  const normalCore = makeCore(7.4, 384);
  const activeCore = makeCore(13, 576);

  function paint(now) {
    frame = 0;
    if (!pointer) return;
    const layer = dialog?.open ? dialog : document.body;
    if (canvas.parentElement !== layer) layer.append(canvas);
    if (canvas.hidden) canvas.hidden = false;

    const scale = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(innerWidth * scale);
    const height = Math.round(innerHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      paintedArea = undefined;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    if (paintedArea) context.clearRect(...paintedArea);

    trail = trail.filter(grain => now - grain.created < grain.life);
    let left = pointer.x - spriteSize / 2;
    let top = pointer.y - spriteSize / 2;
    let right = pointer.x + spriteSize / 2;
    let bottom = pointer.y + spriteSize / 2;
    context.fillStyle = '#ffd49a';
    for (const grain of trail) {
      const age = Math.max(0, now - grain.created);
      const x = grain.x + grain.vx * age;
      const y = grain.y + grain.vy * age;
      context.globalAlpha = (1 - age / grain.life) ** 2;
      context.beginPath();
      context.arc(x, y, grain.radius, 0, Math.PI * 2);
      context.fill();
      left = Math.min(left, x - 2);
      right = Math.max(right, x + 2);
      top = Math.min(top, y - 2);
      bottom = Math.max(bottom, y + 2);
    }
    paintedArea = [Math.floor(left), Math.floor(top),
      Math.ceil(right) - Math.floor(left), Math.ceil(bottom) - Math.floor(top)];
    context.globalAlpha = 1;
    const action = document.elementFromPoint(pointer.x, pointer.y)
      ?.closest('a[href], button, [role="button"], [role="tab"]');
    const enlarged = Boolean(action && !action.matches(':disabled, [aria-disabled="true"]'));
    canvas.toggleAttribute('data-enlarged', enlarged);
    context.drawImage(enlarged ? activeCore : normalCore,
      pointer.x - spriteSize / 2, pointer.y - spriteSize / 2, spriteSize, spriteSize);
    document.documentElement.setAttribute('data-custom-pointer', '');
    if (trail.length) schedule();
  }

  function schedule() {
    if (pointer && !frame) frame = requestAnimationFrame(paint);
  }

  function clear() {
    pointer = undefined;
    trail.length = 0;
    canvas.hidden = true;
    document.documentElement.removeAttribute('data-custom-pointer');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const x = event.clientX;
    const y = event.clientY;
    if (pointer) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const distance = Math.hypot(dx, dy);
      const count = Math.min(19, Math.floor(distance / 2.4));
      const length = Math.min(1, 172 / Math.max(1, distance));
      const now = performance.now();
      for (let i = 0; i < count; i++) {
        const progress = 1 - length * (i + 1) / count;
        const angle = grainIndex++ * turn;
        trail.push({
          x: pointer.x + dx * progress + 2.5 * Math.cos(angle),
          y: pointer.y + dy * progress + 2.5 * Math.sin(angle),
          vx: 0.019 * Math.cos(angle),
          vy: 0.019 * Math.sin(angle),
          radius: 0.64 + 0.4 * Math.abs(Math.sin(angle)),
          created: now,
          life: 580 + 140 * (1 + Math.cos(angle * 2)),
        });
      }
      if (trail.length > trailLimit) trail.splice(0, trail.length - trailLimit);
    }
    pointer = { x, y };
    schedule();
  }, { passive: true, capture: true });
  document.addEventListener('pointerout', event => { if (!event.relatedTarget) clear(); });
  document.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse') clear(); }, true);
  document.addEventListener('scroll', schedule, { passive: true, capture: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('blur', clear);
  reducedMotion.addEventListener('change', clear);
  if (dialog) new MutationObserver(schedule).observe(dialog, { attributes: true, attributeFilter: ['open'] });
})();
