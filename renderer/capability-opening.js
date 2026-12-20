(() => {
  const duration = 2.85;
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const smooth = (n) => { const t = clamp(n); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const colors = ['#9b6535', '#cd9856', '#f1c88a', '#ffebba'];
  const scenes = [
    { start: 0, end: 0.84, x: -1, y: 1, name: 'Music' },
    { start: 0.65, end: 1.53, x: 1, y: -1, name: 'Websites' },
    { start: 1.34, end: 2.23, x: -1, y: -1, name: 'Apps & automation' },
    { start: 2.04, end: duration, x: 1, y: 1, name: 'Games' },
  ];

  function geometry() {
    let seed = 10471;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function model(build) {
      const points = [];
      function line(x1, y1, x2, y2, signal = 0, weight = 1) {
        const count = Math.max(7, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 310 * weight));
        for (let i = 0; i < count; i++) {
          const t = (i + random()) / count;
          const spread = random() < .16 ? .032 : .008;
          points.push([mix(x1, x2, t) + (random() - .5) * spread,
            mix(y1, y2, t) + (random() - .5) * spread,
            signal, random(), random(), Math.floor(random() * 4)]);
        }
      }
      function box(x, y, w, h, signal = 0, weight = 1) {
        line(x, y, x + w, y, signal, weight);
        line(x + w, y, x + w, y + h, signal, weight);
        line(x + w, y + h, x, y + h, signal, weight);
        line(x, y + h, x, y, signal, weight);
      }
      build(line, box);
      return points;
    }
    return [
      model((line, box) => {
        for (let i = 0; i < 13; i++) {
          const key = -.52 + i * .08;
          box(key, -.13, .077, .33, i + 1);
          if ([0, 1, 3, 4, 5, 7, 8, 10, 11].includes(i)) box(key + .054, -.18, .046, .19, i + 1, 1.2);
        }
        for (let i = 0; i < 7; i++) {
          box(-.43 + i * .128, -.35 + (i % 3) * .044, .088, .012, 20 + i);
        }
      }),
      model((line, box) => {
        box(-.53, -.32, 1.06, .64, 0, 1.25);
        line(-.53, -.24, .53, -.24);
        for (let i = 0; i < 3; i++) box(-.48 + i * .045, -.29, .018, .014);
        box(-.45, -.17, .90, .19, 1);
        line(-.42, -.13, -.20, -.13, 1, 1.5);
        line(-.42, -.09, -.29, -.09, 1);
        for (let i = 0; i < 3; i++) {
          const x = -.45 + i * .30;
          box(x, .09, .27, .13, i + 2);
          line(x + .03, .16, x + .15, .16, i + 2);
        }
      }),
      model((line, box) => {
        box(-.50, -.32, 1, .64, 0, 1.25);
        line(-.5, -.20, .50, -.20);
        for (let i = 1; i < 5; i++) {
          const x = -.5 + i * .2;
          line(x, -.20, x, .32, 0, .62);
        }
        for (let i = 0; i < 5; i++) {
          box(-.475 + i * .2, -.285, .085, .025);
          box(-.47 + i * .20, -.10 + (i % 3) * .11, .14, .06, i + 1, 1.55);
        }
      }),
      model((line, box) => {
        for (const road of [-.50, -.25, 0, .25, .50]) {
          line(road, -.37, road, .37, 0, .48);
          line(-.5, road * .69, .5, road * .69, 0, .48);
        }
        for (let col = 0; col < 4; col++) {
          for (let row = 0; row < 4; row++) {
            const x = -.47 + col * .25;
            const y = -.318 + row * .172;
            const height = .03 + ((col * 7 + row * 9) % 8) * .014;
            const width = .09 + ((col * 11 + row * 7) % 4) * .018;
            const tower = (col === 1 && row === 2) || (col === 2 && row === 1);
            const shift = tower ? .142 : height * .45;
            box(x, y, width, height, 0, .65);
            box(x + shift, y - shift, width, height, 1, 1.22);
            line(x, y, x + shift, y - shift);
            if (tower) {
              line(x + width, y, x + width + shift, y - shift, 1);
              for (let floor = 1; floor < 5; floor++) {
                const wall = shift * floor / 5;
                line(x + wall, y - wall, x + width + wall, y - wall, 1, .55);
              }
            }
            line(x + width, y + height, x + width + shift, y + height - shift);
          }
        }
        line(-.48, .173, .24, .173, 2, 2);
        line(.25, .17, .25, -.33, 3, 2);
      }),
    ];
  }

  globalThis.createCapabilityOpening = (stage, skip) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const models = geometry();
    const label = document.createElement('span');
    const button = document.createElement('button');
    canvas.className = 'capability-opening';
    canvas.setAttribute('aria-hidden', 'true');
    label.className = 'capability-caption';
    label.setAttribute('aria-hidden', 'true');
    button.className = 'capability-skip';
    button.type = 'button';
    button.textContent = 'Skip intro';
    button.addEventListener('click', skip);
    stage.append(canvas, label, button);
    stage.setAttribute('data-capability-opening', '');

    function draw(time, width, height) {
      const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4500000 / (width * height)));
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const compact = width < height * .85;
      const unit = Math.min(width, height);
      let strongest = 0;
      let caption = '';
      let captionX = 0;
      let captionY = 0;
      for (const [index, scene] of scenes.entries()) {
        if (time < scene.start || time >= scene.end) continue;
        const phase = (time - scene.start) / (scene.end - scene.start);
        const exit = smooth((phase - .67) / .33);
        const enter = index === 0 ? 1 : smooth(phase / .22);
        const opacity = enter * (1 - exit);
        const scale = unit * (compact ? .55 : .45) * mix(.74, 1.17, phase);
        const centerX = width / 2 + scene.x * (width * (compact ? .15 : .235) + exit * unit * .22);
        const centerY = height / 2 + scene.y * (height * (compact ? .24 : .165) + exit * unit * .08);
        if (opacity > strongest) {
          strongest = opacity;
          caption = scene.name;
          captionX = centerX;
          captionY = centerY + scale * .42;
        }
        const rotation = scene.x * (.19 - phase * .29);
        const cosine = Math.cos(rotation);
        const sine = Math.sin(rotation);
        const action = smooth((phase - .18) / .48);

        for (const [px, py, signal, grain, flicker, tone] of models[index]) {
          let x = px;
          let y = py;
          let brightness = .48 + grain * .50;
          if (index === 0) {
            if (signal >= 20) {
              y += action * .19;
              brightness *= 1.2;
            } else {
              const hit = Math.max(0, 1 - Math.abs(phase - .27 - signal * .028) * 13);
              y += hit * .036;
              brightness *= 1 + hit * .85;
            }
          } else if (index === 1) {
            x *= mix(1, .55, action);
            if (signal >= 2) {
              x -= (signal - 3) * .165 * action;
              y = mix(y, .025 + (signal - 2) * .082 + (y - .09) * .45, action);
            }
          } else if (index === 2 && signal) {
            const settle = smooth((phase - .15 - signal * .036) / .40);
            x += (1 - settle) * (.24 - signal * .066);
            y += (1 - settle) * (.20 - signal * .067);
            brightness *= 1 + Math.sin(settle * Math.PI) * .55;
          } else if (index === 3 && signal >= 2) {
            const along = signal === 2 ? (x + .48) / 1.2 : (.90 - y) / 1.2;
            const light = Math.max(0, 1 - Math.abs(along - phase * 1.1) * 14);
            brightness *= .11 + light * 1.7;
          }
          const drift = (1 - enter + exit) * .16;
          x += (flicker - .5) * drift;
          y += (grain - .5) * drift;
          const sx = centerX + (x * cosine - y * sine) * scale;
          const sy = centerY + (x * sine + y * cosine) * scale;
          const size = .45 + grain * grain * .86;
          ctx.fillStyle = colors[tone];
          ctx.globalAlpha = clamp(opacity * brightness * (.87 + .13 * Math.sin(time * 24 + flicker * 23)));
          ctx.fillRect(sx, sy, size, size);
        }
      }
      ctx.globalAlpha = 1;
      if (label.textContent !== caption) label.textContent = caption;
      label.style.left = `${captionX}px`;
      label.style.top = `${captionY}px`;
      label.style.opacity = String(strongest);
    }

    return {
      duration, draw,
      dispose() {
        if (button === document.activeElement) stage.querySelector('.mark-link')?.focus();
        canvas.remove();
        label.remove();
        button.remove();
        stage.removeAttribute('data-capability-opening');
      },
    };
  };
})();
