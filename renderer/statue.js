// The stone figure at the right edge of the home scene, and the way into About us. The stone never moves, so
// it is traced once into a texture, a band per frame, and that picture is reused. Its glasses and whatever
// is on its head are grains like the icons', and one set of grains takes four forms in turn.
(() => {
  const headGrains = 4600;
  const veilGrains = 260; // The first grains of the glasses: large, dark ones that keep the stone out of the lenses.
  const lensGrains = 3000;
  const frameGrains = 3000;
  const grainCount = headGrains + veilGrains + lensGrains + frameGrains;
  const forms = ['rings', 'mohawk', 'sand', 'headphones'];
  const holdSeconds = 6.5;
  const changeSeconds = 1.9;
  const span = 3.7; // How much of the figure's own space the picture shows, across and up.
  const textureZoom = 1.5; // It is traced a little larger than it stands, because it comes closer when opened.
  const bandCount = 18;
  const base = -0.72; // The height of its flat underside, in its own space,
  const floorLine = 0.884; // and where the middle of that comes in the picture.

  // The form shown at a time, the next one, and how far the grains have moved between them.
  function formAt(seconds) {
    const period = holdSeconds + changeSeconds;
    const turn = Math.floor(Math.max(0, seconds) / period);
    const within = Math.max(0, seconds) - turn * period;
    return { from: turn % forms.length, to: (turn + 1) % forms.length, progress: Math.max(0, (within - holdSeconds) / changeSeconds) };
  }

  // Where the figure stands, in CSS pixels: on the floor behind the disc, at the right edge.
  function placeFigure(width, height, floorY, spot) {
    const compact = spot?.compact;
    const size = compact ? Math.max(82, Math.min(spot.scale * 2.35, width * 0.26, height * 0.30, 245))
      : Math.max(138, Math.min(width * 0.26, height * 0.40, 460));
    const rightMargin = compact ? Math.max(34, size * 0.37)
      : Math.max(2, Math.min(width * 0.018, 34)) + size * 0.30;
    let x = width - rightMargin;
    if (compact) {
      // Keep the foot inside the moving floor light, including on a wide tablet.
      const maxFloorX = Math.sqrt(Math.max(0, spot.waveReach ** 2 - spot.z ** 2));
      x = Math.min(x, width / 2 + maxFloorX * spot.scale);
    }
    return { size, x, y: floorY - size * (floorLine - 0.5) };
  }

  // The aviator lens outline, as in the stone's own picture: a wide drop leaning outward.
  function lensField(u, v) {
    const a = Math.hypot(u / 1.12, v - 0.03) - 0.265, b = Math.hypot(u - 0.06, v + 0.15) - 0.20;
    const m = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / 0.12));
    return b + (a - b) * m - 0.12 * m * (1 - m);
  }
  function lensEdge(angle) {
    let near = 0, far = 0.6;
    for (let i = 0; i < 24; i++) {
      const r = (near + far) / 2;
      if (lensField(0.03 + r * Math.cos(angle), -0.04 + r * Math.sin(angle)) < 0) near = r; else far = r;
    }
    return near;
  }

  // Every grain holds four points and tones, one per form. The glasses stay the same in all four.
  function buildGrains() {
    let state = 20261222;
    const random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const spread = (s) => (random() + random() + random() - 1.5) * s * 2;
    const tau = Math.PI * 2;
    const crown = (y) => (y < -0.42 ? 1.86 + (y + 0.42) * 0.62 : 1.86 - Math.max(0, y) * 0.08);
    const data = new Float32Array(grainCount * 16);
    const put = (grain, form, x, y, z, tone) => data.set([x, y, z, tone], (grain * 4 + form) * 4);

    for (let i = 0; i < headGrains; i++) {
      const share = i / headGrains;
      { // Three rings, as the opening's: bright and small to wide and faint.
        const ring = share < 0.20 ? 0 : share < 0.55 ? 1 : 2;
        const angle = random() * tau, r = [0.25, 0.51, 0.78][ring] + spread(0.013);
        put(i, 0, r * Math.cos(angle), r * Math.sin(angle), 2.05 + ring * 0.045 + spread(0.011), [1, 0.82, 0.60][ring] * (0.55 + 0.45 * random()));
      }
      { // Sand standing up as a crest, gathered into locks.
        const t = random(), h = random() ** 0.8, lock = Math.round(t * 12) / 12;
        const along = lock + (t - lock) * (1 - 0.72 * h), y = -0.52 + 1.02 * along;
        const tall = 0.20 + 0.34 * Math.sin(Math.PI * Math.min(1, along * 0.92 + 0.06)) ** 0.7;
        put(i, 1, spread(0.062) * (1 - 0.7 * h), y + 0.18 * h * h, crown(y) - 0.02 + tall * h, 0.22 + 0.78 * h * random() ** 0.5);
      }
      if (share < 0.12) { // Sand falling on the head; the shader keeps this part falling.
        put(i, 2, spread(0.035), 0.10 + spread(0.035), random(), 2 + 0.4 + 0.6 * random());
      } else { // And the heap it makes.
        const r = 0.46 * Math.sqrt(random()), angle = random() * tau;
        const x = r * Math.cos(angle), y = 0.10 + 0.82 * r * Math.sin(angle);
        put(i, 2, x, y, crown(y) + 0.015 + 0.30 * Math.exp(-((r / 0.23) ** 2)) * (0.9 + 0.1 * random()), 0.28 + 0.72 * random() ** 1.6);
      }
      if (share < 0.46) { // The headphones' band,
        const t = random() * Math.PI, e = random() * tau;
        put(i, 3, Math.cos(t) * (1.10 + 0.055 * Math.cos(e)), 0.06 + 0.10 * Math.sin(e),
          0.82 + Math.sin(t) ** 0.62 * (1.20 + 0.055 * Math.cos(e)), 0.35 + 0.65 * random());
      } else { // and its two cups: a bright rim, a dark face and a bright middle.
        const side = i % 2 ? 1 : -1, angle = random() * tau, rim = random() < 0.42;
        const r = rim ? 0.32 + spread(0.012) : 0.32 * Math.sqrt(random());
        put(i, 3, side * (1.14 + 0.10 * (rim ? random() * 1.4 - 0.7 : 1)), 0.06 + r * Math.cos(angle), 0.74 + 1.15 * r * Math.sin(angle),
          rim ? 0.55 + 0.45 * random() : r < 0.13 ? 1 : 0.12 + 0.25 * random());
      }
    }

    const glasses = (grain, x, y, z, tone) => { for (let form = 0; form < 4; form++) put(grain, form, x, y, z, tone); };
    const middle = 1.02;
    const edges = Array.from({ length: 361 }, (_, i) => lensEdge(i / 360 * tau));
    const edge = (angle) => { const at = ((angle / tau) % 1 + 1) % 1 * 360, i = Math.floor(at); return edges[i] + (edges[Math.min(360, i + 1)] - edges[i]) * (at - i); };
    const onLens = (side, angle, r, lift = 0) => {
      const x = side * (0.43 + r * Math.cos(angle));
      return [x, -1.03 + 0.34 * x * x - lift, middle - 0.04 + r * Math.sin(angle)];
    };
    let grain = headGrains;
    for (let i = 0; i < veilGrains; i++) {
      const angle = random() * tau;
      glasses(grain++, ...onLens(i % 2 ? 1 : -1, angle, Math.max(0, edge(angle) - 0.045) * Math.sqrt(random()), -0.02), -1);
    }
    for (let i = 0; i < lensGrains; i++) {
      const side = i % 2 ? 1 : -1, angle = random() * tau, point = onLens(side, angle, edge(angle) * 0.97 * Math.sqrt(random()));
      glasses(grain++, ...point, 0.14 + 0.34 * random() ** 1.5);
    }
    for (let i = 0; i < frameGrains; i++) {
      const part = i / frameGrains, side = i % 2 ? 1 : -1, tone = 0.46 + 0.34 * random(), around = random() * tau;
      const a = Math.cos(around) * 0.036, b = Math.sin(around) * 0.036;
      if (part < 0.76) {
        const angle = random() * tau;
        glasses(grain++, ...onLens(side, angle, edge(angle) + a, 0.012 + b), tone);
      } else if (part < 0.86) {
        const upper = random() < 0.55, x = (random() * 2 - 1) * (upper ? 0.17 : 0.14);
        glasses(grain++, x, (upper ? -1.045 : -1.065) + a * 0.8, middle + (upper ? 0.20 : 0.06) + b * 0.8, tone);
      } else {
        const t = random();
        glasses(grain++, side * (0.72 + 0.21 * t) + a, -0.86 + 0.96 * t, middle + 0.10 + 0.02 * t + b, tone);
      }
    }
    return data;
  }

  const code = /* wgsl */`
struct Figure {
  view: vec4f,   // CSS size of the canvas, seconds, and device pixels per CSS pixel.
  place: vec4f,  // Centre and size of the picture in CSS pixels, and how visible it is.
  change: vec4f, // Form left, form reached, progress, and how far the glasses have slid down.
  extra: vec4f,  // Darkness laid over the scene, whether the picture is ready, motion, and lean in radians.
  ground: vec4f, // Floor contact, shadow direction (yz), and the touch layout's softer shadow (w).
  world: vec4f,  // Where it stands in the scene (x and z), the scene's size of one unit of the figure, and the depth there.
  scene: vec4f,  // The scene's own clock, the disc's radius, and the lamp's height.
}
const floorLine = ${floorLine.toFixed(3)};
@group(0) @binding(0) var<uniform> figure: Figure;

const span = ${span.toFixed(2)};
const facing = vec2f(${Math.cos(-0.52).toFixed(6)}, ${Math.sin(-0.52).toFixed(6)}); // It looks across at the disc.
const eyePoint = vec3f(0.0, -9.0, 2.2);
const ahead = vec3f(0.0, ${(9 / Math.hypot(9, 1.48)).toFixed(6)}, ${(-1.48 / Math.hypot(9, 1.48)).toFixed(6)});
const above = vec3f(0.0, ${(1.48 / Math.hypot(9, 1.48)).toFixed(6)}, ${(9 / Math.hypot(9, 1.48)).toFixed(6)});

fn turned(p: vec3f) -> vec3f { return vec3f(facing.x * p.x - facing.y * p.y, facing.y * p.x + facing.x * p.y, p.z); }
fn unturned(p: vec3f) -> vec3f { return vec3f(facing.x * p.x + facing.y * p.y, -facing.y * p.x + facing.x * p.y, p.z); }

// ---- The stone, as distances ----
fn blend(a: f32, b: f32, k: f32) -> f32 {
  let m = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return b + (a - b) * m - k * m * (1.0 - m);
}
fn egg(p: vec3f, r: vec3f) -> f32 {
  let a = length(p / r);
  return a * (a - 1.0) / (length(p / (r * r)) + 1e-5);
}
fn bar(p: vec3f, a: vec3f, b: vec3f, ra: f32, rb: f32) -> f32 {
  let d = b - a;
  let t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  return length(p - a - d * t) - mix(ra, rb, t);
}
fn slab(p: vec3f, half: vec3f, round: f32, tilt: f32, taper: f32) -> f32 {
  let c = cos(tilt); let s = sin(tilt);
  var q = vec3f(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  q.x /= 1.0 + taper * q.z / half.z;
  let e = abs(q) - half + round;
  return length(max(e, vec3f(0.0))) + min(max(e.x, max(e.y, e.z)), 0.0) - round;
}
const eyeHeight = 1.15;
fn stone(p: vec3f) -> f32 {
  let m = vec3f(abs(p.x), p.yz);
  var d = slab(p - vec3f(0.0, 0.0, 0.55), vec3f(0.86, 0.74, 1.30), 0.40, 0.05, -0.20);
  d = blend(d, egg(p - vec3f(0.0, -0.12, -0.18), vec3f(1.02, 0.86, 0.62)), 0.30);
  d = blend(d, slab(p - vec3f(0.0, -0.62, 1.36), vec3f(0.66, 0.20, 0.13), 0.12, 0.10, 0.0), 0.14);
  d = blend(d, egg(p - vec3f(0.0, -0.98, 0.62), vec3f(0.235, 0.25, 0.25)), 0.07);
  d = blend(d, bar(p, vec3f(0.0, -0.72, 1.15), vec3f(0.0, -0.92, 0.70), 0.10, 0.15), 0.10);
  // No upper lip: only the lower one stands out, a heavy ledge turned up a little at the ends.
  let lip = vec3f(m.x, p.y - 0.30 * p.x * p.x, p.z - 0.06 - 0.22 * p.x * p.x);
  d = blend(d, bar(lip, vec3f(0.0, -0.96, 0.0), vec3f(0.42, -0.87, 0.0), 0.140, 0.090), 0.040);
  d = blend(d, bar(lip, vec3f(0.0, -0.80, -0.13), vec3f(0.36, -0.78, -0.13), 0.13, 0.11), 0.10); // It runs down into the chin.
  d = blend(d, slab(m - vec3f(0.90, 0.10, 0.72), vec3f(0.12, 0.19, 0.50), 0.11, 0.0, 0.0), 0.05);
  // Behind the glasses: round eyes under heavy lids.
  let ball = length(m - vec3f(0.36, -0.69, eyeHeight)) - 0.165;
  let lid = max(length(m - vec3f(0.36, -0.69, eyeHeight)) - 0.192, eyeHeight + 0.035 - p.z);
  d = min(d, min(ball, lid));
  return -blend(-d, p.z - ${base.toFixed(2)}, 0.07); // Cut flat underneath, so it stands.
}
fn hash(p: vec3f) -> f32 {
  let q = fract(p * 0.1031 + vec3f(0.11, 0.17, 0.13));
  let r = q + dot(q, q.zyx + 31.32);
  return fract((r.x + r.y) * r.z);
}
fn noise(p: vec3f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3f(1, 0, 0)), u.x), mix(hash(i + vec3f(0, 1, 0)), hash(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3f(0, 0, 1)), hash(i + vec3f(1, 0, 1)), u.x), mix(hash(i + vec3f(0, 1, 1)), hash(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
fn grit(p: vec3f) -> f32 {
  return 0.030 * noise(p * 5.0) + 0.012 * noise(p * 13.0 + 7.0) + 0.0085 * noise(p * 31.0) + 0.0040 * noise(p * 64.0);
}
// Light from a direction, with the stone's own soft shadow. wrap lets a broad source reach round it.
fn fromAfar(p: vec3f, n: vec3f, way: vec3f, wrap: f32, soft: f32) -> f32 {
  let turn = (dot(n, way) + wrap) / (1.0 + wrap);
  if (turn <= 0.0) { return 0.0; }
  var shade = 1.0;
  var t = 0.05;
  for (var i = 0; i < 26; i++) {
    let d = stone(unturned(p + n * 0.02 + way * t));
    shade = min(shade, 0.5 + 0.5 * soft * d / t);
    t += clamp(d, 0.03, 0.25);
    if (shade < 0.01 || t > 3.0) { break; }
  }
  return turn * smoothstep(0.0, 1.0, max(0.0, shade));
}

struct Corner { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex fn wholePicture(@builtin(vertex_index) i: u32) -> Corner {
  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Corner(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}
// Only the stone itself is kept: how light it is, how hollow, what the disc's light can reach, and which way
// it faces. No light is added here; the scene's light falls on it in pictureFragment, frame by frame.
struct Traced { @location(0) stone: vec4f, @location(1) facing: vec4f }
@fragment fn traceStone(in: Corner) -> Traced {
  let start = eyePoint + vec3f((in.uv.x - 0.5) * span, 0.0, 0.0) + above * (0.5 - in.uv.y) * span;
  let pixel = fwidth(in.uv.x) * span;
  var t = 6.9;
  var nearest = 1e3;
  var closest = t;
  for (var i = 0; i < 110; i++) {
    let d = stone(unturned(start + ahead * t));
    if (d < nearest) { nearest = d; closest = t; }
    if (d < 0.0008 || t > 11.0) { break; }
    t += d * 0.8;
  }
  let cover = 1.0 - smoothstep(0.0, pixel, nearest);
  if (cover <= 0.0) { return Traced(vec4f(0.0), vec4f(0.0, 0.0, 0.0, 1e3)); }

  let p = start + ahead * closest;
  let local = unturned(p);
  let e = vec2f(0.004, 0.0);
  let slope = vec3f(stone(local + e.xyy) - stone(local - e.xyy), stone(local + e.yxy) - stone(local - e.yxy), stone(local + e.yyx) - stone(local - e.yyx));
  let g = vec2f(max(0.006, pixel * 0.7), 0.0);
  let rough = (vec3f(grit(local + g.xyy), grit(local + g.yxy), grit(local + g.yyx)) - grit(local)) / g.x;
  let n = turned(normalize(normalize(slope) - rough * 0.95));

  var tone = 0.62 + 0.75 * (0.65 * noise(local * 3.1) + 0.35 * noise(local * 9.0 + 3.0)) + 9.0 * (grit(local) - 0.028);
  // Dark pupils, turned up at whoever is looking.
  let gaze = vec3f(abs(local.x) - 0.36, local.y + 0.69, local.z - eyeHeight);
  if (length(gaze) < 0.178 && local.y < -0.72) {
    let look = normalize(vec3f(local.x - sign(local.x) * 0.36, gaze.yz));
    let toward = normalize(unturned(-ahead) + vec3f(0.0, 0.0, -0.10));
    tone = mix(1.70, 0.03, smoothstep(0.84, 0.88, dot(look, toward)));
  }

  let hollow = clamp(stone(local + unturned(n) * 0.16) / 0.16, 0.0, 1.0);
  let reached = fromAfar(p, n, normalize(vec3f(-0.62, -0.60, 0.50)), 0.25, 5.0) / max(0.05, (dot(n, normalize(vec3f(-0.62, -0.60, 0.50))) + 0.25) / 1.25);
  return Traced(vec4f(tone * 0.5, hollow, clamp(reached, 0.0, 1.0), 1.0) * cover, vec4f(n * cover, select(1e3, closest, cover > 0.5)));
}

// ---- The finished picture in the scene ----
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var pictureSampler: sampler;
@group(0) @binding(3) var pictureFacing: texture_2d<f32>; // Which way the stone faces, and how far it is.
@group(0) @binding(4) var<storage, read> grains: array<vec4f>;

fn onScreen(uv: vec2f) -> vec4f {
  let c = cos(figure.extra.w); let s = sin(figure.extra.w);
  let offset = (uv - 0.5) * figure.place.z;
  let at = (figure.place.xy + vec2f(c * offset.x - s * offset.y, s * offset.x + c * offset.y)) / figure.view.xy;
  // In the scene it keeps its depth, so the disc and whatever turns past in front really cover it.
  return vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, select(0.0, figure.world.w / (figure.world.w + 1.0), figure.ground.x == 1.0), 1.0);
}
// ---- The scene's light (the same sources and colours as sceneShade and silkSheetFragment in resonance.wgsl) ----
fn sceneHash(p: vec2f) -> f32 {
  var mixed = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}
fn silkNoise(angle: f32, along: f32, cells: f32) -> f32 {
  let at = vec2f(fract(angle / 6.2831853) * cells, along);
  let base = floor(at);
  let part = at - base;
  let blend = part * part * (3.0 - 2.0 * part);
  let next = (base.x + 1.0) % cells;
  return mix(mix(sceneHash(vec2f(base.x + cells, base.y + 71.5)), sceneHash(vec2f(next + cells, base.y + 71.5)), blend.x),
      mix(sceneHash(vec2f(base.x + cells, base.y + 72.5)), sceneHash(vec2f(next + cells, base.y + 72.5)), blend.x), blend.y);
}
// How brightly the floor shines at a point, as the sheet of light flows outward over it.
fn floorLight(point: vec2f) -> f32 {
  let t = figure.scene.x;
  let angle = atan2(point.y, point.x);
  let radius = length(point);
  let reachOut = radius - figure.scene.y;
  let threads = smoothstep(0.24, 0.80, 0.50 * silkNoise(angle, radius * 0.45 - t * 0.16, 38.0) + 0.36 * silkNoise(angle, radius * 0.60 - t * 0.24, 120.0) + 0.07);
  let bend = 1.05 * sin(angle * 3.0 + 0.9 * sin(angle * 2.0 - t * 0.17) + t * 0.16)
      + 0.42 * sin(angle * 7.0 - t * 0.33) + 0.16 * sin(angle * 16.0 + t * 0.4);
  let wave = fract(reachOut * 0.62 - t * 0.15 + 0.05 * bend);
  let front = smoothstep(0.40, 0.88, wave) * (1.0 - smoothstep(0.91, 1.0, wave));
  let out = smoothstep(0.02, 0.45, reachOut) * (1.0 - smoothstep(1.9, 4.5, reachOut));
  let spread = smoothstep(0.0, 0.18, reachOut) * (1.0 - smoothstep(2.6, 4.4, reachOut));
  return out * (0.022 + 0.24 * threads * threads) + spread * front * (0.035 + 0.19 * threads);
}

struct Lit {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) nearFloor: vec4f, // The floor's light to the left, front, right and back of it,
  @location(2) @interpolate(flat) farFloor: vec4f,  // close by and further off.
}
const floorSides = array<vec2f, 4>(vec2f(-1.0, 0.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0));
@vertex fn pictureVertex(@builtin(vertex_index) i: u32) -> Lit {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u));
  var near = vec4f(0.0);
  var far = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let side = floorSides[k];
    let across = vec2f(-side.y, side.x) * 0.22;
    near[k] = 0.5 * (floorLight(figure.world.xy + side * 0.55 + across) + floorLight(figure.world.xy + side * 0.62 - across));
    far[k] = 0.5 * (floorLight(figure.world.xy + side * 1.15 + across * 2.0) + floorLight(figure.world.xy + side * 1.30 - across * 2.0));
  }
  return Lit(onScreen(uv), uv, near, far);
}

fn litStone(in: Lit) -> vec4f {
  let kept = textureSampleLevel(picture, pictureSampler, in.uv, 0.0);
  let cover = kept.a;
  if (cover < 0.004) { return vec4f(0.0); }
  let facing = textureSampleLevel(pictureFacing, pictureSampler, in.uv, 0.0);
  let n = normalize(facing.xyz + vec3f(0.0, -0.0001, 0.0));
  let tone = 2.0 * kept.r / cover;
  let open = 0.35 + 0.65 * kept.g / cover;
  let reached = kept.b / cover;
  let texel = vec2i(in.uv * vec2f(textureDimensions(pictureFacing)));
  let p = eyePoint + vec3f((in.uv.x - 0.5) * span, 0.0, 0.0) + above * (0.5 - in.uv.y) * span + ahead * min(textureLoad(pictureFacing, texel, 0).w, 10.0);
  let normal = vec3f(n.x, n.z, -n.y); // In the scene's axes: across, up, and toward the camera.
  let height = max(0.02, (p.z - ${base.toFixed(2)}) * figure.world.z);
  let here = vec3f(figure.world.x + p.x * figure.world.z, height, figure.world.y - p.y * figure.world.z);

  // The disc's own stone, in the room's own faint light.
  var color = mix(vec3f(0.038, 0.051, 0.056), vec3f(0.102, 0.121, 0.128), max(0.0, normal.y)) * tone * open;
  // The lamp over the disc, and the disc and its icons lit by it.
  let toLamp = vec3f(0.0, figure.scene.z, -0.20) - here;
  let toDisc = vec3f(0.0, 0.85, 0.0) - here;
  let lamp = max(0.0, dot(normal, normalize(toLamp)));
  let disc = pow(max(0.0, dot(normal, normalize(toDisc))), 1.6);
  color += (vec3f(1.0, 0.66, 0.38) * 0.15 * lamp * lamp + vec3f(1.0, 0.56, 0.28) * 0.17 * disc) * reached * tone * open;
  // The light running over the floor, from each side of it.
  var glow = 0.0;
  for (var k = 0u; k < 4u; k++) {
    for (var ring = 0u; ring < 2u; ring++) {
      let away = select(0.58, 1.22, ring == 1u);
      let spot = vec3f(figure.world.x + floorSides[k].x * away, 0.0, figure.world.y + floorSides[k].y * away) - here;
      let apart = dot(spot, spot);
      let way = spot / sqrt(apart);
      let bright = select(in.nearFloor[k], in.farFloor[k], ring == 1u);
      glow += bright * max(0.0, dot(normal, way) + 0.10) * max(0.0, -way.y) * select(0.5, 1.5, ring == 1u) / (apart + 0.10);
    }
  }
  color += vec3f(1.0, 0.48, 0.17) * 0.85 * glow * tone * open * mix(0.25, 1.0, figure.ground.x);
  // The cool thread along the disc's right rim runs along this one's too.
  color += vec3f(0.17, 0.26, 0.28) * 0.42 * smoothstep(-0.15, 0.87, normal.x) * pow(1.0 - max(0.0, normal.z), 3.0) * open;
  // Opened, it has left the floor for the dark in front of it, nearer the eye.
  color *= mix(1.50, 1.0, figure.ground.x);
  // Where stone meets floor little light gets in.
  let shade = 1.0 - 0.55 * figure.ground.x * smoothstep(0.16, 0.0, height);
  let stays = cover * figure.place.w;
  let grain = (sceneHash(in.position.xy) - 0.5) * 0.009;
  return vec4f(max(vec3f(0.0), color * shade + grain) * stays, stays);
}
// The near edge of its underside, an oval on the floor.
fn brinkAt(x: f32) -> f32 {
  let across = (x - 0.5) / 0.335;
  return floorLine + 0.036 * sqrt(max(0.0, 1.0 - across * across));
}
struct Solid { @location(0) color: vec4f, @builtin(frag_depth) depth: f32 }
// At home it takes its place in the scene's depth, so icons and drifting grains pass before and behind it.
@fragment fn pictureFragment(in: Lit) -> Solid {
  let color = litStone(in);
  if (color.a < 0.02) { discard; }
  return Solid(color, figure.world.w / (figure.world.w + 1.0));
}
@fragment fn openedFragment(in: Lit) -> @location(0) vec4f { return litStone(in); }
// The floor it stands on: its shadow, cast away from the disc's light, and its faint image in the polish.
@vertex fn floorVertex(@builtin(vertex_index) i: u32) -> Corner {
  let uv = vec2f(mix(-0.5, 1.9, f32(i & 1u)), mix(floorLine - 0.14, floorLine + 0.95, f32(i >> 1u)));
  return Corner(onScreen(uv), uv);
}
@fragment fn floorFragment(in: Corner) -> @location(0) vec4f {
  let foot = in.uv - vec2f(0.5, floorLine + 0.004);
  let away = figure.ground.yz;
  let along = dot(foot, away);
  let beside = abs(dot(foot, vec2f(-away.y, away.x)));
  // Widest at the foot and softer with distance.
  let breadth = mix(0.27, 0.36, clamp(along / 0.8, 0.0, 1.0)) * mix(1.0, 0.36, abs(away.x));
  let blur = 0.05 + 0.16 * clamp(along, 0.0, 1.0);
  let thrown = (1.0 - smoothstep(breadth - blur, breadth + blur, beside)) * smoothstep(-0.10, 0.05, along) * exp(-2.1 * max(0.0, along));
  let contact = exp(-1.5 * dot(foot / vec2f(0.37, 0.058), foot / vec2f(0.37, 0.058)));
  let shade = max(mix(0.90, 0.44, figure.ground.w) * thrown, 0.92 * contact);
  let brink = brinkAt(in.uv.x);
  let depth = in.uv.y - brink;
  var image = vec4f(0.0);
  for (var k = -2; k <= 2; k++) {
    let at = vec2f(in.uv.x + f32(k) * (0.003 + 0.020 * max(0.0, depth)), brink - depth * 1.02);
    if (all(at > vec2f(0.0)) && all(at < vec2f(1.0))) {
      let kept = textureSampleLevel(picture, pictureSampler, at, 0.0);
      let facing = textureSampleLevel(pictureFacing, pictureSampler, at, 0.0).xyz;
      image += 0.2 * vec4f((vec3f(0.07, 0.08, 0.085) + vec3f(0.30, 0.165, 0.075) * max(0.0, dot(facing, vec3f(-0.62, -0.60, 0.50)))) * kept.r * 2.0, kept.a);
    }
  }
  image *= step(0.0, depth) * mix(0.85, 0.38, figure.ground.w) * exp(-2.6 * max(0.0, depth));
  let edge = smoothstep(-0.5, -0.25, in.uv.x) * (1.0 - smoothstep(1.65, 1.9, in.uv.x))
      * smoothstep(floorLine - 0.14, floorLine - 0.07, in.uv.y)
      * (1.0 - smoothstep(floorLine + 0.75, floorLine + 0.95, in.uv.y));
  return vec4f(image.rgb, image.a + shade * (1.0 - image.a)) * figure.place.w * figure.ground.x * mix(1.0, edge, figure.ground.w);
}
@vertex fn darkVertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, 1.0 - f32(i & 2u) * 2.0, 0.0, 1.0);
}
// The lamp's beam and the sand falling through it stay in sight at the top.
@fragment fn darkFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let place = at.xy / (figure.view.xy * figure.view.w);
  let aside = (place.x - 0.5) * figure.view.x / (0.15 * figure.view.y);
  let beam = exp(-aside * aside) * (1.0 - smoothstep(0.10, 0.62, place.y));
  return vec4f(0.0, 0.0, 0.0, figure.extra.x * (1.0 - 0.80 * beam));
}

struct Grain {
  @builtin(position) position: vec4f,
  @location(0) sprite: vec2f,
  @location(1) @interpolate(flat) tint: vec4f,
  @location(2) @interpolate(flat) edge: f32,
}
const headGrains = ${headGrains}u;
fn chance(i: u32, k: f32) -> f32 { return fract(sin(f32(i) * 12.9898 + k * 78.233) * 43758.547); }

// One form's grain, with that form's own motion.
fn formPoint(i: u32, form: u32) -> vec4f {
  var g = grains[i * 4u + form];
  let t = figure.view.z * figure.extra.z;
  if (form == 0u) {
    // Rings widen a little and ripple, as from one touch after another.
    let r = length(g.xy);
    let wave = sin(r * 9.0 - t * 2.1);
    g = vec4f(g.xy * (1.0 + 0.035 * wave), g.z + 0.022 * wave + 0.012 * sin(t * 0.9), g.w * (0.84 + 0.22 * wave));
  } else if (form == 1u) {
    let up = max(0.0, g.z - 1.80);
    g.x += up * up * 0.30 * sin(t * 1.3 + g.y * 3.0);
    g.y += up * up * 0.16 * sin(t * 0.9 + 1.0);
  } else if (form == 2u) {
    if (g.w >= 2.0) {
      let fall = fract(g.z + t * 0.62);
      g = vec4f(g.xy * (0.7 + 0.5 * fall), 2.55 - 0.42 * fall * (0.6 + 0.4 * fall), (g.w - 2.0) * smoothstep(0.0, 0.25, fall));
    } else {
      g.w *= 0.82 + 0.30 * sin(t * 2.0 + chance(i, 1.0) * 6.283);
    }
  } else {
    // The middles of the cups keep time.
    if (abs(g.x) > 1.2 && length((g.yz - vec2f(0.06, 0.74)) * vec2f(1.0, 0.87)) < 0.24) {
      g.w *= 0.62 + 0.50 * pow(0.5 + 0.5 * sin(t * 3.6), 3.0);
    }
  }
  return g;
}

@vertex fn grainVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) copy: u32) -> Grain {
  let i = copy % ${grainCount}u;
  let mirrored = copy >= ${grainCount}u;
  var g: vec4f;
  if (i < headGrains) {
    let own = chance(i, 2.0) * 0.35;
    let along = smoothstep(0.0, 1.0, clamp((figure.change.z - own) / 0.65, 0.0, 1.0));
    let leaving = formPoint(i, u32(figure.change.x));
    g = leaving;
    if (along > 0.0) {
      let arriving = formPoint(i, u32(figure.change.y));
      g = mix(leaving, arriving, along);
      // Between two forms the grains rise off the head in a slow turn and come down as the next.
      let loose = sin(along * 3.14159);
      let angle = loose * (1.1 + chance(i, 3.0) * 1.4);
      let c = cos(angle); let s = sin(angle);
      let far = 1.0 + loose * 0.25 * chance(i, 4.0);
      g = vec4f((c * g.x - s * g.y) * far, (s * g.x + c * g.y) * far, max(g.z, mix(g.z, 1.95, loose)) + loose * 0.16 * chance(i, 5.0), g.w * (1.0 - 0.25 * loose));
    }
  } else {
    g = grains[i * 4u];
    let slide = figure.change.w;
    g = vec4f(g.x, g.y - 0.13 * slide * smoothstep(0.1, -0.8, g.y), g.z - 0.30 * slide * smoothstep(0.25, -0.75, g.y), g.w);
  }
  // The same life the icons' grains have (drawParticle in resonance.wgsl): some keep fraying off the shape
  // and coming back, a few at a time flash, and a wandering light passes over them.
  let t = figure.view.z;
  let phase = chance(i, 7.0);
  if (g.w > 0.0 && figure.extra.z > 0.0) {
    let shimmer = 0.5 + 0.5 * sin(phase * 38.0 + t * 3.45);
    let breathing = sin(g.x * 4.0 + g.z * 5.0 - t + phase * 7.0);
    let fray = pow(shimmer, 7.0) * (0.040 + 0.15 * smoothstep(0.78, 1.0, phase));
    let sway = 0.012 * vec2f(sin(t * 1.7 + g.z * 6.0 + phase * 2.0), cos(t * 1.4 + g.x * 5.0 + phase * 2.0));
    g.x += sway.x - fray * (0.75 + 0.5 * breathing);
    g.y -= abs(fray * breathing);
    g.z += sway.y + fray * 0.72;
    let twinkle = pow(max(0.0, sin(t * (1.3 + 2.2 * fract(phase * 17.0)) + phase * 90.0)), 40.0);
    let wander = g.x * 0.8 + g.z * 0.6 - 3.4 * sin(t * 0.55);
    // The glasses keep moving but never shine: no flash and no passing light on them.
    let shine = select(0.0, 1.0, i < headGrains);
    g.w = min(1.0, g.w * (0.80 + 0.20 * shimmer) + shine * (0.75 * twinkle + 0.26 * exp(-wander * wander * 7.0)));
  }
  if (i >= headGrains) { g.z += 0.022 * (1.0 - figure.ground.x) * sin(t * 1.25 - 0.8); } // Afloat, the glasses follow a beat late.
  let world = turned(g.xyz) - eyePoint;
  let uv = vec2f(world.x / span + 0.5, 0.5 - dot(world, above) / span);
  let texel = vec2i(uv * vec2f(textureDimensions(pictureFacing)));
  let behind = all(uv > vec2f(0.0)) && all(uv < vec2f(1.0)) && textureLoad(pictureFacing, texel, 0).w < dot(world, ahead) - 0.06;
  if (behind || g.w == 0.0 || figure.place.w <= 0.0) { return Grain(vec4f(2.0, 2.0, 2.0, 1.0), vec2f(0.0), vec4f(0.0), 1.0); }

  var placeAt = uv;
  let light = clamp(g.w, 0.0, 1.0);
  let unit = figure.place.z / 232.0;
  var radius = mix(0.46, 0.86, chance(i, 6.0)) * pow(unit, 0.72);
  var tint = select(mix(vec3f(0.925, 0.549, 0.290), vec3f(1.0, 0.886, 0.745), light * 2.0 - 1.0),
      mix(vec3f(0.588, 0.282, 0.118), vec3f(0.925, 0.549, 0.290), light * 2.0), light < 0.5) * (0.55 + 0.45 * light);
  var opacity = 1.0;
  if (g.w < 0.0) { radius = 0.052 * figure.place.z / span; tint = vec3f(0.018, 0.010, 0.005); opacity = 0.62; }
  let pixels = radius * figure.view.w;
  opacity *= min(1.0, pixels / 0.75);
  let outer = max(pixels, 0.75) + 0.7;
  let quad = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2.0 - 1.0;
  if (mirrored) {
    // The polished floor holds a dimmer, softer one, fading as it reaches down.
    let down = 2.0 * (floorLine + 0.018) - uv.y;
    opacity *= 0.20 * exp(-2.2 * max(0.0, down - floorLine)) * f32(g.w > 0.0);
    placeAt = vec2f(uv.x, down);
  }
  var position = onScreen(placeAt);
  position = vec4f(position.xy + quad * outer * 2.0 / (figure.view.xy * figure.view.w), position.z, 1.0);
  return Grain(position, quad * outer, vec4f(tint, opacity * figure.place.w), max(pixels, 0.75));
}
@fragment fn grainFragment(in: Grain) -> @location(0) vec4f {
  let cover = clamp(in.edge + 0.5 - length(in.sprite), 0.0, 1.0) * in.tint.a;
  return vec4f(in.tint.rgb * cover, cover);
}
`;

  // Joins the scene's own device and render pass (renderer.js). Everything about the figure stays here.
  async function create({ device, format, sampleCount, stage, motion, redraw }) {
    const module = device.createShaderModule({ code });
    const problems = (await module.getCompilationInfo()).messages.filter((item) => item.type === 'error');
    if (problems.length) throw new Error(problems.map((item) => `statue.js ${item.lineNum}: ${item.message}`).join('\n'));
    const button = stage.querySelector('.stage-about');
    const uniforms = new Float32Array(28);
    const uniformBuffer = device.createBuffer({ size: uniforms.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const grains = buildGrains();
    const grainBuffer = device.createBuffer({ size: grains.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(grainBuffer, 0, grains);
    const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: both, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
        { binding: 3, visibility: both, texture: {} },
        { binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      ],
    });
    const over = { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
    const scenePipeline = (vertex, fragment, solid = false) => device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: vertex },
      fragment: { module, entryPoint: fragment, targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
      multisample: { count: sampleCount },
      depthStencil: { format: 'depth32float', depthWriteEnabled: solid, depthCompare: 'less-equal' },
    });
    const [trace, pictures, opened, points, dark, floor] = await Promise.all([
      device.createRenderPipelineAsync({
        layout: 'auto', vertex: { module, entryPoint: 'wholePicture' },
        fragment: { module, entryPoint: 'traceStone', targets: [{ format: 'rgba8unorm' }, { format: 'rgba16float' }] },
      }),
      scenePipeline('pictureVertex', 'pictureFragment', true),
      scenePipeline('pictureVertex', 'openedFragment'),
      scenePipeline('grainVertex', 'grainFragment'),
      scenePipeline('darkVertex', 'darkFragment'),
      scenePipeline('floorVertex', 'floorFragment'),
    ]);
    const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });

    let ready; // The picture on show.
    let coming; // The one being traced, a band per frame.
    let wantedSize = 0;
    let steadyFrames = 0;
    let shown = 0;
    let open = 0;
    let clock = 0;
    let placed = '';
    new MutationObserver(redraw).observe(stage, { attributes: true, attributeFilter: ['data-about'] });

    function traceBand(encoder, size) {
      // While a window is being resized, wait for it to settle.
      steadyFrames = size === wantedSize ? steadyFrames + 1 : 0;
      wantedSize = size;
      if (!coming && ready?.size !== size && (!ready || motion.matches || steadyFrames > 12)) {
        const texture = (kind) => device.createTexture({
          size: [size, size], format: kind, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        });
        coming = { size, band: 0, color: texture('rgba8unorm'), depth: texture('rgba16float') };
      }
      if (!coming) return;
      const top = Math.floor(coming.band * coming.size / bandCount);
      const bottom = Math.floor((coming.band + 1) * coming.size / bandCount);
      const loadOp = coming.band ? 'load' : 'clear';
      const pass = encoder.beginRenderPass({
        colorAttachments: [coming.color, coming.depth].map((texture) => ({
          view: texture.createView(), loadOp, storeOp: 'store', clearValue: [0, 0, 0, 0],
        })),
      });
      pass.setPipeline(trace);
      pass.setScissorRect(0, top, coming.size, bottom - top);
      pass.draw(3);
      pass.end();
      if (++coming.band < bandCount) return;
      ready?.color.destroy();
      ready?.depth.destroy();
      ready = coming;
      coming = undefined;
      ready.group = device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: uniformBuffer } },
          { binding: 1, resource: ready.color.createView() },
          { binding: 2, resource: sampler },
          { binding: 3, resource: ready.depth.createView() },
          { binding: 4, resource: { buffer: grainBuffer } },
        ],
      });
    }

    // Before the scene's pass. home: 1 at home and 0 with a category open. spot: where on the floor it stands (z), with its
    // height on screen, its depth, the pixels one unit of the scene takes there, and the disc's middle on screen.
    function prepare(encoder, { width, height, ratio, delta, home, visible, spot, time, disc, lampHeight }) {
      const still = motion.matches;
      const place = placeFigure(width, height, spot.y, spot);
      const pictureSize = Math.min(1100, Math.round(place.size * Math.min(2, devicePixelRatio || 1) * textureZoom));
      // Without motion there may be no next frame, so the whole picture is traced in this one.
      do traceBand(encoder, pictureSize); while (still && coming);
      const target = ready && visible ? 1 : 0;
      shown = still ? target : Math.max(0, Math.min(1, shown + Math.sign(target - shown) * delta / 0.9));
      const opening = Number(stage.hasAttribute('data-about'));
      open = still ? opening : Math.max(0, Math.min(1, open + Math.sign(opening - open) * delta / 1.1));
      if (shown > 0 && !still) clock += delta;
      const ease = open * open * (3 - 2 * open);
      const strength = shown * home;
      const { from, to, progress } = formAt(clock);
      const narrow = width < 700 && height > width;
      const near = Math.min(narrow ? width * 0.62 : width * 0.44, height * (narrow ? 0.36 : 0.62),
        narrow ? Math.max(138, place.size) * 2.3 : place.size * 2.2);
      const size = place.size + (near - place.size) * ease;
      const x = place.x + ((narrow ? width * 0.5 : width * 0.76) - place.x) * ease;
      const y = place.y + (height * (narrow ? 0.27 : 0.52) - place.y) * ease;
      // The glasses slip down for a look, once it is near.
      const slip = Math.max(0, Math.min(1, (open - 0.45) / 0.45));
      // Opened, it hovers: a slow rise and fall, and a slight lean from side to side.
      const float = still ? 0 : ease;
      const awayX = place.x - spot.discX, awayY = spot.y - spot.discY, awayLength = Math.hypot(awayX, awayY) || 1;
      uniforms.set([width, height, clock, ratio, x, y + Math.sin(clock * 1.25) * size * 0.026 * float, size, strength,
        from, to, progress, slip * slip * (3 - 2 * slip), ease * 0.93, Number(Boolean(ready)), Number(!still),
        Math.sin(clock * 0.8 + 0.6) * 0.035 * float, 1 - ease, awayX / awayLength, awayY / awayLength, Number(spot.compact),
        (place.x - width / 2) / spot.scale, spot.z, place.size / span / spot.scale, spot.depth, time, disc, lampHeight, 0]);
      device.queue.writeBuffer(uniformBuffer, 0, uniforms);
      if (button) {
        const usable = strength > 0.5;
        if (button.hidden === usable) button.hidden = !usable;
        const key = [place.x, place.y, place.size].map(Math.round).join();
        if (key !== placed) {
          placed = key;
          button.style.setProperty('--about-x', `${Math.round(place.x)}px`);
          button.style.setProperty('--about-y', `${Math.round(place.y)}px`);
          button.style.setProperty('--about-size', `${Math.round(place.size)}px`);
        }
      }
    }

    function drawFigure(pass) {
      pass.setBindGroup(0, ready.group);
      pass.setPipeline(floor);
      pass.draw(4);
      if (open === 0) {
        pass.setPipeline(points);
        pass.draw(4, grainCount, 0, grainCount);
      }
      pass.setPipeline(open > 0 ? opened : pictures);
      pass.draw(4);
      pass.setPipeline(points);
      pass.draw(4, grainCount);
    }
    return {
      prepare,
      // At home it is drawn into the scene after the floor's light, before anything that can pass in front of it.
      drawInScene(pass) { if (ready && uniforms[7] > 0 && open === 0) drawFigure(pass); },
      // Opened, it comes forward over the darkened scene.
      drawOpened(pass) {
        if (!ready || open === 0) return;
        pass.setBindGroup(0, ready.group);
        pass.setPipeline(dark);
        pass.draw(3);
        drawFigure(pass);
      },
    };
  }

  // The introduction: a dialog over the scene, in the language chosen for the opening.
  const page = globalThis.document;
  const panel = page?.querySelector('.about-panel');
  if (panel) {
    const stage = page.querySelector('.resonance-stage');
    const button = stage.querySelector('.stage-about');
    const close = panel.querySelector('.about-close');

    // The same bar stays at the top: the scene's own is out of reach under a dialog, so a copy stands in
    // its place and passes every press on to it.
    const bar = stage.querySelector('.portfolio-toolbar');
    const copy = bar.cloneNode(true);
    copy.querySelector('.stage-project-close')?.replaceWith(close);
    panel.prepend(copy);
    for (const name of ['.stage-sound', '.stage-language']) {
      const real = bar.querySelector(name);
      const shown = copy.querySelector(name);
      const match = () => {
        shown.innerHTML = real.innerHTML;
        for (const key of ['aria-label', 'aria-pressed']) if (real.hasAttribute(key)) shown.setAttribute(key, real.getAttribute(key));
      };
      match();
      new MutationObserver(match).observe(real, { attributes: true, childList: true, characterData: true, subtree: true });
      shown.addEventListener('click', () => {
        real.click();
        translate();
      });
    }

    function translate() {
      const korean = page.querySelector('.stage-story')?.lang === 'ko';
      panel.lang = korean ? 'ko' : 'en';
      panel.querySelectorAll('[data-ko]').forEach((element) => {
        element.dataset.en ??= element.textContent;
        element.textContent = korean ? element.dataset.ko : element.dataset.en;
      });
    }
    button.addEventListener('click', (event) => {
      event.stopPropagation(); // The scene would take it for a press on the nearest icon.
      translate();
      stage.setAttribute('data-about', '');
      panel.showModal();
      panel.querySelector('.about-words').scrollTop = 0;
    });
    close.addEventListener('click', () => panel.close());
    panel.addEventListener('click', (event) => { if (event.target === panel) panel.close(); });
    panel.addEventListener('close', () => {
      stage.removeAttribute('data-about');
      button.focus({ preventScroll: true });
    });
  }

  globalThis.resonanceStatue = { create, formAt, placeFigure, buildGrains, forms, grainCount, code };
})();
