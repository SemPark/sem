struct Frame {
  viewport: vec4f,
  sculpture: vec4f,
  camera: vec4f,
  projection: vec4f, // Lens fit, default shift multiplier, deck shift, and material turn.
  deck: vec4f, // Reveal, tile half-width, tile half-height, and tile count.
  deckPose: vec4f, // Camera transition, horizontal lens shift, tile orbit radius, signed scene treatment.
  deckTiles: array<vec4f, 8>, // Center XZ, angle, and atlas image index.
  tileHover: array<vec4f, 8>, // Per-slot hover progress, scale and orbit angle.
  deckPointer: vec4f, // Pointer in clip coordinates and active flag.
  edgeRelease: vec4f, // Signed slot (negative for gap), angle or gap fraction, age, start.
  releasePointer: vec4f, // Pointer position at particle separation in zw.
  media: vec4f, // Opening artwork time, darkness over the stage, CSS viewport size.
  entryRing: vec4f, // Time spent spinning before the fly-through, trace progress, disc visibility, how far the fourth line reaches from its centre in CSS pixels.
  discTransform: vec4f, // Horizontal center offset and x/z scale.
  globeTouch: vec4f, // Pointer in clip coordinates and how strongly it lights the globe; half the fourth line's letter height in CSS pixels.
}

struct Orbit {
  figures: array<vec4f, 5>, // Center XZ, yaw, base height.
  focus: array<vec4f, 2>,
  labels: array<vec4f, 5>, // Projected center, view depth, and opacity.
  rim: array<vec4f, 5>, // Orbit XZ, uniform sculpture scale, and resolved fraction.
  payload: vec4u, // Draw count, base grains per sculpture, and CSS viewport size.
  seedRanges: vec4u, // First sculpture seed index.
  rotations: array<vec4f, 15>, // Three rows per icon, with the pivot height in the first row.
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> seeds: array<vec4f>;
@group(0) @binding(2) var<uniform> orbit: Orbit;
@group(0) @binding(3) var labelAtlas: texture_2d<f32>;
@group(0) @binding(4) var labelSampler: sampler;
@group(0) @binding(5) var<storage, read> surfaceDisplacement: array<vec4f>;
@group(0) @binding(6) var projectAtlas: texture_2d<f32>;

const gold = vec3f(1.0, 0.52, 0.24);
const paleGold = vec3f(1.0, 0.80, 0.60);
const topY = 0.55;
const bottomY = 0.37;
const backWallZ = -6.1;
const tau = 6.2831853;
const contactStart = 0.72;
const sculptureStart = 4.65;
const musicCategory = 0u;
const gamesCategory = 2u;
const appsCategory = 3u;
const videoCategory = 4u;
const impactCenter = vec2f(0.0, 0.17);

fn square(x: f32) -> f32 { return x * x; }
fn eye() -> vec3f { return vec3f(0.0, frame.camera.x, frame.camera.y); }
fn forward() -> vec3f { return normalize(vec3f(0.0, frame.camera.z, 0.0) - eye()); }
fn upward() -> vec3f { return cross(vec3f(1.0, 0.0, 0.0), forward()); }
fn aspect() -> f32 { return frame.viewport.y / frame.viewport.z; }
fn focal() -> f32 { return frame.camera.w * frame.projection.x; }
fn descent() -> f32 { return 1.0 - smoothstep(1.69, 13.2, frame.camera.x); }
fn lensShift() -> f32 { return 0.026 * frame.projection.y * descent() + frame.projection.z; }

fn renderDepth(depth: f32) -> f32 {
  return depth / (depth + 1.0);
}

fn project(p: vec3f) -> vec3f {
  let relative = p - eye();
  let depth = max(0.01, dot(relative, forward()));
  let point = vec2f(relative.x / aspect(), dot(relative, upward())) * focal() / depth;
  return vec3f(point + vec2f(frame.deckPose.y, lensShift()), depth);
}

fn aboveFrame(z: f32) -> f32 {
  // Solve the projection at the settled lens for a point beyond the top
  // edge. In a tall viewport the source has to sit much higher in space.
  let settledForward = normalize(vec2f(0.75 - 1.69, -7.4));
  let settledUp = vec2f(-settledForward.y, settledForward.x);
  let gradient = (1.13 - 0.026 * frame.projection.y) / (3.70 * frame.projection.x);
  return 1.69 + (z - 7.4) * (gradient * settledForward.y - settledUp.y)
      / (settledUp.x - gradient * settledForward.x);
}

// Keep the emitter above the viewport even while the camera is moving.
fn rainSource(point: vec2f, grain: f32) -> vec3f {
  let source = vec3f(point.x, aboveFrame(point.y) + 0.08 + grain * 0.54, point.y);
  let relative = source - eye();
  let depth = max(0.01, dot(relative, forward()));
  let above = (1.12 - lensShift()) * depth / focal();
  let offscreen = source + upward() * max(0.0, above - dot(relative, upward()));
  return mix(offscreen, source, frame.deckPose.x);
}

fn rotate(p: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let s = sin(angle);
  return vec2f(c * p.x - s * p.y, s * p.x + c * p.y);
}

const grooveSpacing = 0.115;
const grooveOrigin = vec2f(-1.15, -1.0);
const grooveBias = vec2f(0.12, -0.04);
const litArc = 2.10;

fn grooveCoordinate(p: vec2f) -> f32 {
  // Off-center tooling leaves arcs which cross the face of the disc.
  let offset = p - grooveOrigin;
  return length(offset) + dot(offset, grooveBias);
}

fn travelingLight(p: vec2f, time: f32) -> f32 {
  let passage = smoothstep(0.68, 3.54, time);
  let angle = mix(1.87, 0.90, passage);
  let direction = vec2f(cos(angle), sin(angle));
  let head = grooveOrigin + direction * litArc / (1.0 + dot(direction, grooveBias));
  let tangent = vec2f(-direction.y, direction.x);
  let along = dot(p - head, tangent);
  let tail = mix(3.86, 2.30, smoothstep(-0.10, 0.22, along));
  let width = (grooveCoordinate(p) - litArc) * 3.5;
  let envelope = smoothstep(0.68, 1.18, time) * (1.0 - smoothstep(3.12, 4.0, time));
  return exp(-square(width) - square(along * tail)) * envelope;
}

fn settledLight(p: vec2f, time: f32) -> f32 {
  let arc = exp(-square((grooveCoordinate(p) - litArc) * 4.15));
  let taper = exp(-square((p.x - 0.14) * 1.69) - square((p.y - 0.63) * 1.30));
  return arc * taper * smoothstep(2.28, 3.54, time);
}

fn hash(p: vec2f) -> f32 {
  var mixed = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}

fn noise(p: vec2f) -> f32 {
  let cell = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2f(1, 0)), s.x),
             mix(hash(cell + vec2f(0, 1)), hash(cell + 1.0), s.x), s.y);
}

fn stone(p: vec2f) -> f32 {
  return noise(p * 3.5) * 0.52 + noise(p * 11.0 + 4.7) * 0.29
      + noise(p * 37.0) * 0.13 + noise(p * 104.0) * 0.06;
}

fn tide(t: f32) -> f32 { return smoothstep(2.46, 4.35, t); }

fn frontPhase(p: vec2f, t: f32) -> f32 {
  return 3.15 * (p.y + p.x * 0.45) + 0.69 * sin(p.x * 1.75) - t * 2.18;
}

fn crossPhase(p: vec2f, t: f32) -> f32 {
  return 2.43 * (p.x - p.y * 0.27) + 0.49 * sin(p.y * 1.69 + 0.4) - t * 1.55;
}

fn surfaceClock(t: f32) -> f32 {
  let elapsed = max(0.0, t - sculptureStart);
  let ramp = min(elapsed, 2.0);
  return t - 0.76 * (ramp * ramp * 0.25 + max(0.0, elapsed - 2.0));
}

fn wavePattern(p: vec2f, clock: f32) -> vec2f {
  let a = frontPhase(p, clock);
  let b = crossPhase(p, clock);
  let c = 5.15 * (p.y * 0.38 - p.x * 0.85) - clock * 2.57;
  let primary = square(0.5 + 0.5 * sin(a));
  let crossing = square(0.5 + 0.5 * sin(b));
  let detail = 0.5 + 0.5 * cos(c);
  let height = 0.32 * primary + 0.21 * crossing + 0.045 * detail;
  let crest = clamp(0.64 * primary + 0.42 * crossing + 0.09 * detail, 0.0, 1.0);
  return vec2f(0.025 + height, crest);
}

fn waves(p: vec2f, t: f32, flow: f32) -> vec2f {
  if (flow == 0.0) { return vec2f(0.0); }
  return wavePattern(p, t);
}

fn waterHeight(p: vec2f, t: f32, flow: f32) -> f32 {
  return topY + flow * waves(p, t, flow).x;
}

// Keep moving grains closer together just after they reach the floor.
fn floorSpread(progress: f32, grain: f32) -> f32 {
  return progress * (1.0 - (0.44 + 0.10 * grain) * square(1.0 - progress));
}

fn rotateSculpture(vector: vec3f, category: u32) -> vec3f {
  let row = category * 3u;
  return vec3f(dot(orbit.rotations[row].xyz, vector),
               dot(orbit.rotations[row + 1u].xyz, vector),
               dot(orbit.rotations[row + 2u].xyz, vector));
}

fn sculptureCenterHeight(category: u32) -> f32 {
  return orbit.rotations[category * 3u].w;
}

fn spinSculpture(point: vec3f, category: u32) -> vec3f {
  let center = vec3f(0.0, sculptureCenterHeight(category), 0.0);
  return center + rotateSculpture(point - center, category);
}

fn isMesh(category: u32) -> bool {
  return category == musicCategory || category == gamesCategory || category == appsCategory || category == videoCategory;
}

const globeRadius = 0.49;
const iconHideDepth = 0.06; // How far behind a face its grains start to hide others, in icon sizes.
const iconLeast = 0.22; // The smallest share of an icon's grains that is drawn.
const iconSpread = 0.00024; // Share per squared icon half width, measured in grain radii.
const iconKeep = 2.3;
const iconSoften = 0.24; // How much wider an icon's grain is than the scene's others.

// How near a point of an icon is to the pointer, 0 to 1, over about the icon's half height on screen.
fn iconLight(point: vec3f, category: u32) -> f32 {
  if (frame.globeTouch.z < 0.01) { return 0.0; }
  let figure = orbit.figures[category];
  let scale = orbit.rim[category].z;
  let depth = project(vec3f(figure.x, figure.w + globeRadius * scale, figure.y)).z;
  let reach = 0.95 * globeRadius * scale * focal() / depth;
  let offset = (project(point).xy - frame.globeTouch.xy) * vec2f(aspect(), 1.0) / reach;
  return frame.globeTouch.z * square(max(0.0, 1.0 - dot(offset, offset)));
}

// A light that wanders over the side of an icon facing the camera, 1 at its middle. Each icon has its
// own moment. The big icon's sweep in renderer.js follows the same path.
fn iconSweep(offset: vec3f, toEye: vec3f, category: u32) -> f32 {
  let t = frame.viewport.x + 5.3 * (f32(category) - 1.0);
  let across = 0.68 * sin(t * 0.9);
  let up = 0.55 * sin(t * 1.27 + 1.0);
  if (category != 1u) {
    // The other icons are nearly flat, so there it is a spot that crosses their face.
    let place = vec2f(offset.x, dot(offset, upward())) / (0.52 * orbit.rim[category].z);
    return 1.0 - smoothstep(0.0, 0.85, length(place - vec2f(across, up)));
  }
  let light = across * vec3f(1.0, 0.0, 0.0) + up * upward() + sqrt(1.0 - across * across - up * up) * toEye;
  return smoothstep(0.62, 1.0, dot(normalize(offset), normalize(light)));
}

fn meshNormal(packed: f32, category: u32, yaw: f32, focus: f32) -> vec3f {
  let bits = u32(packed * 1048576.0);
  let map = vec2f(f32(bits & 127u), f32((bits >> 7u) & 127u)) * (2.0 / 127.0) - 1.0;
  let z = 1.0 - abs(map.x) - abs(map.y);
  let local = normalize(vec3f(map - select(vec2f(-1.0), vec2f(1.0), map >= vec2f(0.0)) * max(0.0, -z), z));
  let spun = rotateSculpture(local, category);
  let tilt = frame.deckPose.x * smoothstep(0.03, 0.45, focus);
  let tilted = rotate(spun.yz, -1.36 * tilt);
  let horizontal = rotate(vec2f(spun.x, tilted.y), yaw);
  return vec3f(horizontal.x, tilted.x, horizontal.y);
}

fn solidMaterial(category: u32, seed: f32, point: vec3f, pose: vec4f, scale: f32, focus: f32) -> vec4f {
  let center = vec3f(pose.x, pose.w + sculptureCenterHeight(category) * scale, pose.y);
  var finish = fract(seed);
  var normal = normalize(point - center);
  if (isMesh(category)) {
    normal = meshNormal(finish, category, pose.z, focus);
    finish = f32(u32(finish * 1048576.0) >> 14u) / 63.0;
  }
  let facing = dot(normal, normalize(eye() - center));
  // Only the globe is shaded by which way it faces; the flat icons read evenly, as on the large front icon.
  let front = select(1.0, smoothstep(-0.10, 0.14, facing), category == 1u);
  // The dark parts are lifted so the whole shape reads, the globe's sea most, still under its land.
  let intensity = front * select(mix(0.70, 2.60, finish), mix(1.35, 2.44, smoothstep(0.12, 0.86, finish)), category == 1u);
  return vec4f(mix(gold, paleGold, finish), intensity);
}

fn selectionLight(point: vec2f) -> f32 {
  let offset = (point - frame.sculpture.yz) * vec2f(aspect(), 1.0) * vec2f(7.8, 11.4);
  return exp(-dot(offset, offset)) * frame.viewport.w * step(0.5, frame.sculpture.x);
}

const categoryCount = 5u;

fn categoryFocus(index: u32) -> f32 {
  return orbit.focus[index / 4u][index % 4u];
}

fn selectedWeight() -> f32 {
  let focus = orbit.focus[0];
  return max(max(max(focus.x, focus.y), max(focus.z, focus.w)), orbit.focus[1].x);
}

// Half-width, half-depth, minimum height, and fore-aft position of each foot.
const iconFeet = array<vec4f, 5>(
    vec4f(0.59, 0.31, 0.08, 0.0),
    vec4f(0.37, 0.37, 0.0, 0.0),
    vec4f(0.57, 0.32, 0.025, 0.02),
    vec4f(0.49, 0.29, 0.065, 0.46),
    vec4f(0.55, 0.21, 0.052, 0.06));

fn footCenter(pose: vec4f, foot: vec4f, scale: f32) -> vec2f {
  return pose.xy + rotate(vec2f(0.0, foot.w * scale), pose.z);
}

// Keep the sample lattice in sync with the renderer's surface integration.
const surfaceFieldSize = 33u;

fn waveDisplacement(position: vec2f, disc: f32) -> vec3f {
  let uv = clamp(position / disc * 0.5 + vec2f(0.5), vec2f(0.0), vec2f(1.0));
  let grid = uv * f32(surfaceFieldSize - 1u);
  let low = min(vec2u(grid), vec2u(surfaceFieldSize - 2u));
  let blend = grid - vec2f(low);
  let address = low.y * surfaceFieldSize + low.x;
  let top = mix(surfaceDisplacement[address].xyz, surfaceDisplacement[address + 1u].xyz, blend.x);
  let bottom = mix(surfaceDisplacement[address + surfaceFieldSize].xyz,
      surfaceDisplacement[address + surfaceFieldSize + 1u].xyz, blend.x);
  return mix(top, bottom, blend.y);
}

fn pullSurfaceTowardIcons(point: vec3f, t: f32, surfaceAmount: f32) -> vec3f {
  let position = point.xz;
  let disc = frame.sculpture.w;
  let radius = length(position);
  if (radius >= disc || orbit.payload.y == 0u) { return point; }

  let formation = smoothstep(sculptureStart, sculptureStart + 1.90, t);
  let edge = 1.0 - smoothstep(disc - 0.21, disc, radius);
  let coverage = surfaceAmount * formation * edge;
  let selected = selectedWeight();
  let displacement = waveDisplacement(position, disc) * coverage;
  let warped = position + displacement.xz;
  let movingHeight = point.y + displacement.y;
  var contactHeight = 0.0;
  var contactWeight = 0.0;
  var contactBlend = 0.0;

  for (var category = 0u; category < categoryCount; category++) {
    let pose = orbit.figures[category];
    let rim = orbit.rim[category];
    let foot = iconFeet[category];
    let center = footCenter(pose, foot, rim.z);
    let delta = warped - center;
    let width = foot.xy * rim.z + vec2f(0.38, 0.40);
    if (dot(delta, delta) > square(max(width.x, width.y))) { continue; }

    let local = rotate(delta, -pose.z) / width;
    let contact = 1.0 - smoothstep(0.14, 1.0, dot(local, local));
    let visible = rim.w * (1.0 - smoothstep(0.0, 0.26, selected - categoryFocus(category)));
    let blend = 0.76 * contact * coverage * visible;
    let targetHeight = max(topY + 0.025, pose.w + foot.z * rim.z) + 0.30 * displacement.y;
    contactHeight += targetHeight * blend;
    contactWeight += blend;
    contactBlend = max(contactBlend, blend);
  }

  let height = max(min(topY + 0.008, point.y), mix(movingHeight, contactHeight / max(0.00001, contactWeight), contactBlend));
  return vec3f(warped.x, height, warped.y);
}

fn cascadeStrength(bearing: vec2f, t: f32) -> f32 {
  let left = vec2f(-0.48, 0.877);
  let right = vec2f(0.53, 0.848);
  let front = exp(-square((1.0 - dot(bearing, left)) * 18.0))
      + exp(-square((1.0 - dot(bearing, right)) * 18.0));
  let side = pow(max(0.0, dot(bearing, vec2f(-0.95, 0.312))), 44.0)
      + pow(max(0.0, dot(bearing, vec2f(0.979, -0.204))), 48.0)
      + 0.55 * pow(max(0.0, -bearing.y), 20.0);
  let beat = 0.79 + 0.21 * sin(t * 2.12 + 5.0 * bearing.x);
  return clamp((front * 0.93 + side * 0.58) * beat, 0.0, 1.0);
}

fn deckFigure(point: vec3f, category: u32, focus: f32) -> vec3f {
  let tilt = frame.deckPose.x * smoothstep(0.03, 0.45, focus);
  if (category == 1u) {
    let equator = rotate(point.yz - vec2f(0.49, 0.0), -1.44 * tilt);
    return vec3f(point.x, equator.x + 0.49, equator.y);
  }
  let local = rotate(point.yz - vec2f(0.43, 0.0), -1.36 * tilt);
  return vec3f(point.x, local.x + 0.43 + 0.20 * tilt, local.y);
}

fn tileCorner(orbitAngle: f32) -> vec2f {
  let neighbor = max(0.0, -frame.deckPose.w) * smoothstep(0.20, 0.94, abs(orbitAngle));
  return mix(vec2f(0.05, 0.075), vec2f(0.11, 0.165), neighbor);
}

fn tileEdge(uv: vec2f, corner: vec2f) -> f32 {
  let inset = max(abs(uv - 0.5) - (0.5 - corner), vec2f(0.0));
  return (1.0 - length(inset / corner)) * 0.05;
}

fn projectArtwork(tile: vec4f, uv: vec2f) -> vec3f {
  let imageIndex = u32(tile.w);
  let cell = vec2f(f32(imageIndex % 4u), f32(imageIndex / 4u));
  let atlasGrid = vec2f(4.0, 3.0);
  let cellSize = vec2f(textureDimensions(projectAtlas)) / atlasGrid;
  let imageAspect = cellSize.x / cellSize.y;
  let tileAspect = frame.deck.y / frame.deck.z;
  let cover = min(vec2f(tileAspect / imageAspect, imageAspect / tileAspect), vec2f(1.0));
  let imageUV = (uv - 0.5) * cover + 0.5;
  let atlasUV = (cell + mix(vec2f(0.005), vec2f(0.995), imageUV)) / atlasGrid;
  return textureSampleLevel(projectAtlas, labelSampler, atlasUV, 0.0).rgb;
}

fn discSideColor(side: vec3f, disc: f32, t: f32) -> vec3f {
  let left = clamp((-side.x / disc + 0.17) * 0.85, 0.0, 1.0);
  let bevel = smoothstep(topY - 0.038, topY - 0.009, side.y);
  let face = smoothstep(bottomY, bottomY + 0.038, side.y);
  let cut = rotate(side.xz, -(t * 0.12 + frame.projection.w));
  let toolMarks = noise(vec2f(cut.x * 86.0 + cut.y * 34.0, side.y * 48.0));
  let brushed = 0.07 + 0.14 * toolMarks + 0.30 * bevel;
  let rightRim = smoothstep(-0.15,0.87,side.x/disc);
  return vec3f(0.038,0.051,0.056) * face + vec3f(1.0, 0.66, 0.38) * face * left * brushed * 0.85
      + vec3f(0.17,0.26,0.28) * rightRim * face * bevel;
}

fn discLocal(point: vec2f) -> vec2f {
  return (point - vec2f(frame.discTransform.x, 0.0)) / frame.discTransform.yz;
}

fn floorContact(z: f32) -> f32 {
  return smoothstep(backWallZ, backWallZ + 2.4, z);
}

fn floorReflectance(directionY: f32) -> f32 {
  return mix(0.38, 0.72, square(1.0 - abs(directionY)));
}

fn floorDiscColor(point: vec2f, direction: vec3f, disc: f32, t: f32, floorColor: vec3f) -> vec3f {
  let origin = vec3f(point.x, 0.0, point.y);
  let bottom = origin + direction * (bottomY / direction.y);
  var reflected = floorColor;
  if (dot(bottom.xz, bottom.xz) <= square(disc)) {
    let rim = smoothstep(disc - 0.08, disc, length(bottom.xz));
    let warmLight = exp(-0.32 * square(bottom.x + 1.6));
    reflected = vec3f(0.013, 0.019, 0.022) + gold * (0.018 + 0.045 * rim) * warmLight;
  } else {
    let across = dot(direction.xz, direction.xz);
    let b = dot(point, direction.xz);
    let crossing = b * b - across * (dot(point, point) - square(disc));
    if (crossing >= 0.0 && across > 0.000001) {
      let distance = (-b - sqrt(crossing)) / across;
      let side = origin + direction * distance;
      if (distance > 0.0 && side.y >= bottomY && side.y <= topY) {
        reflected = discSideColor(side, disc, t);
      }
    }
  }
  return mix(floorColor, reflected, floorReflectance(direction.y));
}

struct SceneOutput {
  @builtin(position) position: vec4f,
  @location(0) plane: vec2f,
}

@vertex fn sceneVertex(@builtin(vertex_index) id: u32) -> SceneOutput {
  let points = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return SceneOutput(vec4f(points[id], 0.0, 1.0), points[id]);
}

struct SceneFragmentOutput {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

fn sceneShade(in: SceneOutput) -> SceneFragmentOutput {
  let artBackground = vec3f(20.0, 18.0, 13.0) / 255.0;
  let artClear = artBackground * mix(1.0, 0.44, smoothstep(0.0, 1.6, frame.media.x));
  let camera = eye();
  let ray = normalize(forward() + vec3f((in.plane.x - frame.deckPose.y) * aspect() / focal(), 0, 0)
      + upward() * (in.plane.y - lensShift()) / focal());
  let disc = frame.sculpture.w;
  let t = frame.viewport.x;
  let finish = descent();
  let spotlight = smoothstep(1.0, 3.2, t) * (1.0 - smoothstep(0.0, 0.85, frame.deckPose.x));
  let spotAxis = vec2f(frame.discTransform.x, -0.20);
  let room = vec3f(0.014, 0.016, 0.018);
  let wallDistance = (backWallZ - camera.z) / min(ray.z, -0.001);
  let wallPoint = (camera + ray * wallDistance).xy;
  let wallLight = exp(-0.09 * square(wallPoint.x + 2.6) - 0.12 * square(wallPoint.y - 1.9));
  var color = room + vec3f(0.027, 0.021, 0.014) * wallLight;
  var distance = wallDistance;
  var hitsDisc = false;

  if (ray.y < -0.001) {
    let floorDistance = -camera.y / ray.y;
    if (floorDistance < distance) {
      distance = floorDistance;
      let floorPoint = (camera + ray * floorDistance).xz;
      let radius = length(discLocal(floorPoint));
      let shadow = smoothstep(disc * 0.79, disc * 1.24, radius);
      let pool = exp(-0.083 * square(floorPoint.x + 1.27) - 0.044 * square(floorPoint.y - 0.5));
      let spill = spotlight * exp(-0.24 * dot(floorPoint - spotAxis, floorPoint - spotAxis));
      let floorColor = room * 0.72 + shadow * (pool * vec3f(0.038, 0.033, 0.026)
          + spill * vec3f(0.052, 0.026, 0.009));
      let floor = floorDiscColor(discLocal(floorPoint),
          vec3f(ray.x / frame.discTransform.y, -ray.y, ray.z / frame.discTransform.z), disc, t, floorColor);
      color = mix(color, floor, floorContact(floorPoint.y));
    }
  }

  let discEye = discLocal(camera.xz);
  let discRay = ray.xz / frame.discTransform.yz;
  let across = dot(discRay, discRay);
  let b = dot(discEye, discRay);
  let c = dot(discEye, discEye) - square(disc);
  let crossing = b * b - across * c;
  if (crossing >= 0.0 && across > 0.000001) {
    let near = (-b - sqrt(crossing)) / across;
    let side = camera + ray * near;
    if (near > 0.0 && near < distance && side.y <= topY && side.y >= bottomY) {
      distance = near;
      hitsDisc = true;
      let localSide = discLocal(side.xz);
      color = discSideColor(vec3f(localSide.x, side.y, localSide.y), disc, t);
      let topEdge = exp(-square((topY - side.y) / 0.027)) * exp(-square(localSide.x * 0.52));
      color += spotlight * topEdge * vec3f(0.074, 0.038, 0.013);
    }
  }

  if (ray.y < -0.001) {
    let plateDistance = (topY - camera.y) / ray.y;
    let top = camera + ray * plateDistance;
    let localTop = discLocal(top.xz);
    if (plateDistance > 0.0 && plateDistance < distance && dot(localTop, localTop) <= square(disc)) {
      distance = plateDistance;
      hitsDisc = true;
      let fromCenter = length(localTop);
      let topDistance = plateDistance;
      let angle = t * 0.12 + frame.projection.w;
      let materialPoint = rotate(localTop, -angle);
      let surface = stone(materialPoint);
      let micro = noise(materialPoint * 126.0);
      let grit = noise(materialPoint * 42.0 + 3.4);
      let rim = square(smoothstep(disc - 0.046, disc, fromCenter));
      let grazing = exp(-0.42 * square(localTop.x + 2.2));
      let rake = exp(-square((localTop.x + 0.46 * localTop.y + 1.86) * 0.98));
      let albedo = 0.69 + 0.44 * surface + 0.22 * grit - 0.14 * micro;

      // Filter the engraved profile where its projected pitch becomes subpixel.
      let coordinate = grooveCoordinate(materialPoint) + (surface - 0.5) * 0.013;
      let phase = fract(coordinate / grooveSpacing);
      let footprint = 2.0 * topDistance
          / (focal() * frame.viewport.z * max(0.08, -ray.y) * grooveSpacing);
      let relief = 1.0 - smoothstep(0.10, 0.52, footprint);
      let channel = exp(-square((phase - 0.47) * 7.0)) * relief;
      let lip = exp(-square((phase - 0.63) * 12.0)) * relief;
      let scan = travelingLight(materialPoint, t);
      let ember = settledLight(materialPoint, t);
      let focus = selectionLight(in.plane);
      let incidence = 0.29 + 0.71 * rake;
      let reflectedStripe = exp(-square((localTop.x + 0.52 * localTop.y + 1.32) * 2.32));
      let flakes = smoothstep(0.72, 0.96, micro) * square(grit);
      let filteredLip = lip + (1.0 - relief) * 0.082;
      let radialDirection = (materialPoint - grooveOrigin) / max(length(materialPoint - grooveOrigin), 0.001);
      let slope = 0.17 * sin(phase * 6.2831853) * relief;
      let normalXZ = rotate(-(radialDirection + grooveBias) * slope, angle);
      let surfaceNormal = normalize(vec3f(normalXZ.x / frame.discTransform.y, 1.0,
          normalXZ.y / frame.discTransform.z));
      let backLight = normalize(vec3f(-3.10, 2.10, -3.40) - top);
      let sheen = pow(max(0.0, dot(reflect(ray, surfaceNormal), backLight)), 23.0);
      let polish = 0.34 + 0.46 * grit + 0.44 * lip;
      color = vec3f(0.102, 0.121, 0.128) * albedo * (1.0 - channel * 0.36)
          + vec3f(0.181, 0.180, 0.160) * rake * (square(surface) + grit * 0.19);
      let keyLanding = exp(-square((localTop.x + 1.90) * 0.83) - square((localTop.y - 0.76) * 1.25));
      color += vec3f(0.29, 0.184, 0.096) * keyLanding * (0.11 + 0.23 * surface + 0.14 * lip);
      let spotOffset = top.xz - spotAxis;
      let spotPool = exp(-dot(spotOffset, spotOffset) * 1.24);
      color += spotlight * spotPool * vec3f(0.32, 0.155, 0.049) * (0.55 + 0.28 * albedo + 0.20 * lip);
      color += vec3f(0.29, 0.22, 0.14) * sheen * polish;
      color += vec3f(1.0, 0.66, 0.38) * (rim * (0.018 + grazing * 0.24)
          + lip * (0.044 * incidence + 0.10 * reflectedStripe)
          + filteredLip * (0.69 * scan + 0.42 * ember + 0.36 * focus)
          + flakes * (0.22 * reflectedStripe + 0.46 * scan + 0.46 * ember)
          + grit * (0.048 * scan + 0.083 * ember + 0.046 * focus));
      let deckLight = mix(1.0, 0.90, frame.deckPose.x);
      color *= deckLight;
      color += vec3f(0.11, 0.076, 0.036) * rim * frame.deckPose.x;
    }
  }

  if (!hitsDisc && frame.media.y >= 1.0) {
    return SceneFragmentOutput(vec4f(artClear, 1.0), 1.0);
  }

  // The artwork travels above the disc and may extend beyond its silhouette.
  if (frame.deck.x > 0.0 && ray.y < -0.001) {
    for (var i = 0u; i < u32(frame.deck.w); i++) {
      let tile = frame.deckTiles[i];
      let amount = frame.tileHover[i].x;
      let scale = frame.tileHover[i].y;
      let tileDistance = (topY + 0.075 * amount - camera.y) / ray.y;
      if (tileDistance <= 0.0 || tileDistance > distance + 0.00015) { continue; }
      let point = (camera + ray * tileDistance).xz;
      let uv = rotate(point - tile.xy, -tile.z) / (2.0 * frame.deck.yz * scale) + vec2f(0.5);
      let orbitAngle = abs(frame.tileHover[i].z);
      let edge = tileEdge(uv, tileCorner(orbitAngle));
      let facing = 1.0 - smoothstep(0.13, 0.82, orbitAngle);
      let visible = 1.0 - smoothstep(1.12, 1.43, orbitAngle);
      if (edge <= 0.0 || visible <= 0.001) { continue; }
      let reveal = frame.deck.x * visible * smoothstep(0.0, 0.009, edge);
      var card = color * 0.53 + vec3f(0.047, 0.034, 0.017);
      if (tile.w >= 0.0) {
        card = projectArtwork(tile, uv) * (mix(0.57, 1.0, facing) + 0.07 * amount);
      }
      color = mix(color, card + color * 0.055, reveal * 0.97);
      distance = tileDistance;
      hitsDisc = true;
    }
  }

  if (spotlight > 0.0) {
    // A vertical cone widens toward the record. Solid geometry masks the haze behind it.
    // Project the lamp above the frame in both wide and tall layouts.
    let sourceSlope = (1.16 - lensShift()) / focal();
    let axisFromEye = vec3f(spotAxis.x - camera.x, 0.0, spotAxis.y - camera.z);
    let heightScale = max(0.1, upward().y - sourceSlope * forward().y);
    let sourceY = max(topY + 0.18, camera.y
        + (sourceSlope * dot(axisFromEye, forward()) - dot(axisFromEye, upward())) / heightScale);
    let closest = dot(spotAxis - camera.xz, ray.xz) / max(dot(ray.xz, ray.xz), 0.0001);
    let beamPoint = camera + closest * ray;
    let fall = (sourceY - beamPoint.y) / (sourceY - topY);
    let coneWidth = mix(0.12, 0.94, clamp(fall, 0.0, 1.0));
    let radial = length(beamPoint.xz - spotAxis);
    let haze = exp(-square(radial / coneWidth));
    let beamEnds = smoothstep(-0.014, 0.055, fall) * (1.0 - smoothstep(0.91, 1.035, fall));
    let visibleBeam = smoothstep(0.0, 0.35, closest) * smoothstep(0.0, 0.24, distance - closest);
    color += spotlight * visibleBeam * vec3f(0.19, 0.086, 0.025)
        * haze * beamEnds * mix(0.91, 0.32, clamp(fall, 0.0, 1.0));
  }

  let vignette = 1.0 - 0.23 * smoothstep(0.38, 1.42, length(in.plane * vec2f(0.73, 0.78)));
  let grain = (hash(in.position.xy) - 0.5) * 0.009;
  let lighting = 0.66 + 0.34 * finish;
  var shaded = max(vec3f(0), color * vignette * lighting + grain);
  if (frame.deckPose.w > 0.0) {
    let warmBackground = vec3f(20.0, 18.0, 13.0) / 255.0;
    shaded = mix(shaded, select(warmBackground, shaded, hitsDisc), frame.deckPose.w);
  }
  let depth = select(1.0, renderDepth(distance * dot(ray, forward())), hitsDisc);
  return SceneFragmentOutput(vec4f(mix(shaded, artClear, select(frame.media.y, 1.0 - frame.entryRing.z, hitsDisc)), 1.0), depth);
}

@fragment fn sceneFragment(in: SceneOutput) -> SceneFragmentOutput { return sceneShade(in); }

// The scene is one full-screen triangle, so multisampling cannot smooth the disc's outline inside it.
// A few pixels along the outline are drawn again with every sample worked out on its own.
struct SceneEdgeOutput {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(linear, sample) plane: vec2f,
}

const edgeSegments = 256u; // Around the disc's top rim, and as many around its bottom rim.

fn discEdge(angle: f32, y: f32) -> vec3f {
  let at = vec2f(cos(angle), sin(angle)) * frame.sculpture.w * frame.discTransform.yz;
  return vec3f(at.x + frame.discTransform.x, y, at.y);
}

@vertex fn sceneEdgeVertex(@builtin(vertex_index) vertex: u32) -> SceneEdgeOutput {
  let segment = vertex / 6u;
  let corner = quad[vertex % 6u];
  let turnStep = tau / f32(edgeSegments);
  var start: vec3f;
  var end: vec3f;
  if (segment < 2u * edgeSegments) {
    let y = select(topY, bottomY, segment >= edgeSegments);
    let angle = f32(segment % edgeSegments) * turnStep;
    start = discEdge(angle, y);
    end = discEdge(angle + turnStep, y);
  } else { // The two upright sides, where the eye's line just touches the disc.
    let viewer = discLocal(eye().xz);
    let turn = acos(clamp(frame.sculpture.w / max(length(viewer), 0.001), -1.0, 1.0));
    let angle = atan2(viewer.y, viewer.x) + select(-turn, turn, segment % 2u == 0u);
    start = discEdge(angle, topY);
    end = discEdge(angle, bottomY);
  }
  let a = project(start);
  let b = project(end);
  let halfSize = 0.5 * frame.viewport.yz;
  let line = (b.xy - a.xy) * halfSize;
  let along = line / max(length(line), 0.0001);
  let reach = (along * corner.x + vec2f(-along.y, along.x) * corner.y) * 2.5;
  let plane = select(a.xy, b.xy, corner.x > 0.0) + reach / halfSize;
  let behind = min(a.z, b.z) < 0.1;
  return SceneEdgeOutput(select(vec4f(plane, 0.0, 1.0), vec4f(2.0, 2.0, 0.0, 1.0), behind), plane);
}

@fragment fn sceneEdgeFragment(in: SceneEdgeOutput) -> SceneFragmentOutput {
  return sceneShade(SceneOutput(in.position, in.plane));
}

const quad = array<vec2f, 6>(
    vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1));

struct ParticleOutput {
  @builtin(position) position: vec4f,
  @location(0) sprite: vec2f,
  @location(1) @interpolate(flat) tint: vec3f,
  @location(2) @interpolate(flat) strength: f32,
  @location(3) @interpolate(flat) pixelRadius: f32,
}

// Each reflection ray is the union of the two segments that meet at the floor.
fn discBlocksReflection(floorPoint: vec3f, endpoint: vec3f, disc: f32) -> bool {
  if (endpoint.y <= bottomY) { return false; }
  let start = discLocal(mix(floorPoint.xz, endpoint.xz, bottomY / endpoint.y));
  let end = discLocal(mix(floorPoint.xz, endpoint.xz, min(1.0, topY / endpoint.y)));
  let span = end - start;
  let nearest = clamp(-dot(start, span) / max(dot(span, span), 0.000001), 0.0, 1.0);
  let point = start + span * nearest;
  return dot(point, point) <= square(disc);
}

// The silk around the disc. From the rim it climbs to a wandering crest, folds over and runs outward to
// the floor; it stands higher at the sides and back, so its wings frame the disc. Returns the height
// and how close the point is to the crest.
fn silk(angle: f32, radius: f32, disc: f32, t: f32) -> vec2f {
  let crest = disc + 1.10 + 0.34 * sin(angle * 3.0 + 0.9 * sin(angle * 2.0 - t * 0.17) + t * 0.16)
      + 0.13 * sin(angle * 7.0 - t * 0.33);
  let away = radius - crest;
  let ridge = exp(-square(away / select(0.95, 0.50, away < 0.0)));
  let second = exp(-square((away - 1.55 - 0.25 * sin(angle * 4.0 + t * 0.21)) / 0.55));
  let stand = mix(1.75, 1.0, smoothstep(-0.3, 0.75, sin(angle)))
      * (0.74 + 0.26 * sin(angle * 2.0 + t * 0.23 + 1.0));
  let pleat = 0.045 * sin(angle * 23.0 + 3.0 * sin(angle * 5.0 + t * 0.12) + radius * 0.8);
  let grow = smoothstep(disc + 0.02, disc + 0.55, radius);
  return vec2f(grow * (stand * (0.40 * ridge + 0.17 * second) + pleat * (0.25 + ridge)), ridge);
}

fn silkPoint(angle: f32, radius: f32, disc: f32, t: f32) -> vec3f {
  let fold = silk(angle, radius, disc, t);
  // The crest leans outward and back along its length, so in places the sheet doubles over itself.
  let lean = radius + 0.30 * fold.y * sin(angle * 5.0 + t * 0.27) * smoothstep(disc + 0.1, disc + 0.8, radius);
  // The sheet follows the disc as an open category widens it, and lies lower there, under the cards.
  return vec3f(cos(angle) * lean * frame.discTransform.y + frame.discTransform.x,
      0.008 + max(0.0, fold.x) * mix(1.0, 0.55, frame.deckPose.x), sin(angle) * lean * frame.discTransform.z);
}

fn silkShown(t: f32) -> f32 {
  // It keeps flowing while a category is open, a little quieter so the words over it stay clear.
  return smoothstep(5.2, 7.6, t) * mix(1.0, 0.8, frame.deckPose.x);
}

// Draws grains together into fine strands, so the folds show a grain of their own.
fn strand(angle: f32, t: f32) -> f32 {
  return angle + 0.022 * sin(angle * 26.0 + 3.0 * sin(angle * 5.0 + t * 0.11));
}

fn drawParticle(corner: u32, index: u32, reflected: bool, carrierOnly: bool, depthOnly: bool) -> ParticleOutput {
  let seed = seeds[index];
  let t = frame.viewport.x;
  let disc = frame.sculpture.w;
  let flow = tide(t);
  let grain = square(seed.z);
  let desktop = smoothstep(0.55, 1.22, aspect());
  let central = seed.w == 2.0 && seed.y < 0.29;
  var p: vec3f;
  var strength: f32;
  var standing = 0.0;
  var iconScale = 1.0; // Of the icon this grain stands on.
  var landed = 1.0;
  var onFloor = false;
  var color = mix(gold, paleGold, 0.23 + 0.69 * seed.z);

  let ground = seed.w == 3.0;
  if (seed.w == 0.0 || ground) {
    let fallDelay = hash(vec2f(f32(index % 16411u) + 4.2, f32(index / 16411u) + 2.6));
    let launchTime = fallDelay * 0.37;
    if (t <= launchTime) { return hiddenGrain(corner); }
    // Start the broad leading fall beyond the upper edge before it joins
    // the existing outward sweep.
    let launch = hash(vec2f(f32(index % 15373u), f32(index / 15373u) + 13.0));
    let scatter = hash(vec2f(f32(index % 19913u) + 51.0, f32(index / 19913u)));
    let heading = fract(f32(index % 8191u) * 0.618034) * tau;
    let ascent = smoothstep(0.022 + launch * 0.10, 0.46 + scatter * 0.09, t);
    let flight = smoothstep(0.41 + launch * 0.13, 1.50 + scatter * 0.34, t);
    let sweep = smoothstep(1.22 + launch * 0.21, 2.66 + scatter * 0.12, t);
    let angle = heading + 0.23 * (flight + scatter * sweep);
    let lobe = 0.955 + 0.045 * sin(heading * 4.0 + scatter * 4.0);
    let floorRadius = (disc + 0.25 + 0.82 * scatter) * lobe;
    let discRadius = mix(disc * 0.22, disc - 0.005, sqrt(scatter));
    let flare = mix(0.14 + 0.93 * sqrt(scatter), select(discRadius, floorRadius, ground), flight);
    let landingEnd = 1.61 + scatter * 0.37;
    let travel = max(0.0, t - (landingEnd - 0.18 + 0.10 * launch));
    let outward = (0.22 + 0.22 * scatter) * (travel - 0.48 * (1.0 - exp(-travel / 0.48)));
    let radius = flare + select(0.0, (sweep * (0.19 + 1.16 * square(scatter)) + outward) * lobe, ground);
    let peak = topY + ascent * (0.55 + 2.31 * square(launch)) * (0.80 + 0.20 * lobe);
    let land = smoothstep(0.59 + launch * 0.21, landingEnd, t);
    let breach = select(0.0, smoothstep(disc - 0.18, disc + 0.33 + launch * 0.29, radius), ground);
    let surface = mix(topY + 0.014, 0.012, breach);
    let bounce = sin(sweep * 3.14159265) * (0.025 + 0.076 * launch) * breach;
    let origin = vec3f(cos(angle) * radius, mix(peak, surface, land) + bounce, sin(angle) * radius);
    let entry = smoothstep(launchTime, 0.68 + 0.42 * launch + 0.12 * fallDelay, t);
    var arriving = origin;
    if (entry < 1.0) {
      let bearing = vec2f(cos(heading), sin(heading));
      let inlet = impactCenter + bearing * vec2f(0.83, 0.52) * sqrt(scatter);
      arriving = mix(rainSource(inlet, grain), origin, entry);
    }
    let ignition = smoothstep(launchTime, launchTime + 0.14, t);
    let dust = (0.09 + 0.73 * square(scatter)) * (0.77 + 0.23 * sin(scatter * 21.0 + heading * 3.0));
    let openingLight = ignition * dust * mix(0.72, 1.0, desktop) * mix(0.32, 1.0, entry);
    let airborne = 1.0 - smoothstep(0.50, 0.93, land);
    if (ground) {
      p = arriving;
      strength = openingLight * mix(1.37, 0.86, sweep)
          * (1.0 - smoothstep(6.2, 10.8, radius));
    } else {
      let rest = smoothstep(1.70 + launch * 0.17, 2.75 + scatter * 0.20, t);
      let water = waves(origin.xz, t, flow);
      let crest = smoothstep(0.32, 0.96, water.y);
      let atEdge = smoothstep(disc - 0.15, disc - 0.005, radius);
      let onDisc = flow * rest * (1.0 - atEdge);
      let surfaceArrival = contactStart + 0.18 * length(origin.xz - impactCenter) + 0.09 * launch;
      let deposited = smoothstep(surfaceArrival, surfaceArrival + 0.22, t);
      // Let the settled layer follow the disc plane as it reaches the edge.
      let lift = onDisc * (water.x + 0.052 * grain * crest) - 0.006 * atEdge * land;
      p = arriving + vec3f(0.0, lift, 0.0);
      strength = max(airborne, deposited) * openingLight * mix(1.0, 0.31, rest)
          + rest * (0.024 + 0.060 * grain + flow * crest * (0.04 + 0.22 * grain))
          * mix(0.37, 1.0, desktop);

    }
  } else if (central) {
    // The leading grains leave at the start of the camera move. The other
    // grains are staggered across a full pass to keep the fall continuous.
    let delay = fract(seed.x * 12.736 + seed.y * 7.31);
    let fallSpeed = mix(0.21, 0.34, grain);
    let ongoing = fract(seed.y * 137.41 + seed.z * 47.1) > 0.48;
    let release = select(0.45 * delay, delay / fallSpeed, ongoing);
    if (t <= release) { return hiddenGrain(corner); }
    let contact = 0.23 + 0.065 * seed.z;
    let lap = fract(max(0.0, t - release) * fallSpeed);
    let age = 1.0 - pow(1.0 - lap, 1.30);
    let landing = min(1.0, age / contact);
    let spin = seed.x + 0.16 * sin(t * 0.68 + seed.x * 3.9);
    let direction = vec2f(cos(spin), sin(spin));
    let solo = selectedWeight();
    let center = vec2f(impactCenter.x, mix(impactCenter.y, -0.57, solo));
    let inlet = center + direction * (0.045 + grain * 0.41);
    let strike = inlet + direction * (0.10 + (1.0 - grain) * 0.22);
    let source = rainSource(inlet, grain);
    var drop = mix(source, vec3f(strike.x, waterHeight(strike, t, flow), strike.y), square(landing));
    // The falling column sways like a hanging cloth, and folds of light slide down it.
    let hang = smoothstep(3.2, 5.4, t) * (1.0 - solo) * (1.0 - square(landing));
    drop.x += hang * (0.10 * sin(drop.y * 1.9 + t * 1.05) + 0.05 * sin(drop.y * 4.3 + t * 1.7 + spin));
    let foldLight = mix(1.0, 0.62 + 1.5 * pow(0.5 + 0.5 * sin(drop.y * 2.6 + t * 2.1 + 1.6 * sin(spin * 2.0)), 4.0), hang);

    let across = smoothstep(contact, 0.58, age);
    let spill = smoothstep(0.58, 0.77, age);
    let deposit = smoothstep(0.77, 0.99, age);
    let rim = direction * (disc + 0.054);
    let surfacePoint = mix(strike, rim, across);
    let spread = floorSpread(deposit, grain);
    let floorReach = spread * (0.39 + 0.75 * grain) + square(spread) * (0.49 + 0.52 * grain);
    let outside = rotate(direction, deposit * (0.13 + 0.18 * grain))
        * (disc + 0.054 + floorReach);
    let point = mix(surfacePoint, outside, spill);
    let height = mix(waterHeight(surfacePoint, t, flow), 0.014 + 0.027 * grain, square(spill));
    p = select(drop, vec3f(point.x, height, point.y), age >= contact);
    landed = smoothstep(contact, contact + 0.035, age);

    let glint = 0.68 + 0.32 * sin(t * 7.2 + seed.x * 42.0);
    let rainLight = (0.51 + 0.79 * grain) * glint * mix(1.0, 0.53, solo) * foldLight;
    let surfaceLight = 0.15 + 0.33 * grain + 0.16 * flow * waves(surfacePoint, t, flow).y;
    let floorCrest = 0.70 + 0.30 * square(sin(deposit * 9.0 - seed.x * 0.8));
    let nearFloor = smoothstep(0.94, 1.0, spill) * (1.0 - smoothstep(0.14, 0.55, floorReach));
    let floorLight = (0.19 + 0.48 * grain) * floorCrest * (1.0 + 0.18 * nearFloor);
    let light = mix(rainLight, mix(surfaceLight, floorLight, spill), across);
    strength = light * smoothstep(release, release + 0.11, t) * (1.0 - smoothstep(0.92, 1.0, age));
  } else if (seed.w < 3.0) {
    // The existing rim spill keeps flowing during the camera move and hold.
    let outsideSpeed = mix(0.15, 0.25, grain);
    let age = fract(t * outsideSpeed + fract(seed.x * 12.736 + seed.y * 7.31));
    let fall = smoothstep(0.30, 0.63, age);
    let edgeArrival = contactStart + mix(0.49, 1.02, fall) + 0.14 * seed.y;
    if (t <= edgeArrival) { return hiddenGrain(corner); }
    let home = smoothstep(3.2, 5.4, t) * (1.0 - frame.deckPose.x);
    let heading = seed.x + t * 0.085 + 0.052 * sin(seed.x * 23.8 + seed.z * 6.4 + age * tau);
    // Off the rim the grains fall in strands, like silk drawn over the edge.
    let angle = mix(heading, strand(heading, t), home * smoothstep(0.20, 0.45, age));
    let bearing = vec2f(cos(angle), sin(angle));
    let approach = smoothstep(0.0, 0.31, age);
    let deposit = smoothstep(0.62, 0.90, age);
    let returnUnderneath = smoothstep(0.89, 1.0, age);
    let lobe = 0.60 + 0.40 * square(sin(seed.x * 2.5 + 0.5));
    let carrierRadius = disc * (0.57 + 0.27 * seed.y);
    let drape = mix(carrierRadius, disc + 0.025, approach) + fall * (0.07 + grain * 0.14)
        + home * 0.05 * sin(fall * 3.14159265) * sin(heading * 9.0 - t * 0.9 + fall * 4.0);
    let spread = floorSpread(deposit, grain);
    let floorReach = spread * (0.56 + grain * 1.76) + square(spread) * (0.55 + grain * 0.72);
    let floorRadius = drape + floorReach * lobe;
    let radius = mix(floorRadius, carrierRadius, returnUnderneath);
    let crest = waves(bearing * min(radius, disc - 0.018), t, flow);
    let above = topY + flow * (0.025 + crest.x * mix(1.0, 0.48, approach * (1.0 - returnUnderneath)));
    let folds = silk(angle, radius, disc, t) * home * deposit;
    onFloor = home > 0.0 && deposit > 0.5;
    let floor = 0.013 + sin(deposit * 3.14159265) * 0.031 * grain + folds.x;
    let sunk = mix(mix(above, floor, fall * fall), -0.064, returnUnderneath);
    let rejoin = smoothstep(0.956, 1.0, age);
    let height = mix(sunk, above, rejoin);
    p = vec3f(bearing.x * radius, height, bearing.y * radius);
    let gathering = 0.34 + 0.31 * flow * crest.y + cascadeStrength(bearing, t) * 0.40;
    let floorGlint = 0.44 + 0.56 * square(sin(radius * 21.0 + angle * 13.0 - t * 1.74));
    let surfaceLight = 0.07 + 0.19 * grain + flow * crest.y * 0.23;
    let curtainLight = gathering * (0.41 + 1.04 * grain);
    let hasLanded = smoothstep(0.62, 0.78, age);
    let nearFloor = hasLanded * (1.0 - smoothstep(0.14, 0.55, floorReach));
    let floorLight = floorGlint * (0.39 + grain * 0.82) * (1.0 + 0.26 * nearFloor)
        * mix(1.0, 0.70 + 2.2 * folds.y, home * deposit);
    let fallingLight = mix(mix(surfaceLight, curtainLight, approach), floorLight, hasLanded)
        * (1.0 - smoothstep(0.89, 0.98, age));
    let visible = smoothstep(edgeArrival, edgeArrival + 0.38, t);
    strength = visible * mix(fallingLight, surfaceLight, rejoin) * mix(0.61, 1.0, desktop);
  } else if (seed.w >= 4.0) {
    // Unselected icon grains emit no light or depth before their carrier fade starts.
    let focusWeight = selectedWeight();
    if (t <= sculptureStart - 1.05 && focusWeight == 0.0) { return hiddenGrain(corner); }
    let category = u32(seed.w) - 4u;
    let figure = orbit.figures[category];
    let focus = categoryFocus(category);
    let phase = hash(vec2f(f32(index % 17081u), f32(index / 17081u)));
    let clock = surfaceClock(t);
    let shimmer = 0.5 + 0.5 * sin(phase * 38.0 + clock * 3.45);
    let form = smoothstep(sculptureStart + phase * 0.23, sculptureStart + 1.90 + phase * 0.24, t);
    let grain = square(phase);
    let rim = orbit.rim[category];
    let scale = rim.z;
    iconScale = scale;
    let breathing = sin(wavePattern(figure.xy, clock).x * 9.0 - clock + phase * 7.0);
    let fray = pow(shimmer, 7.0) * (0.028 + 0.10 * smoothstep(0.83, 1.0, phase))
        * (1.0 - 0.63 * focus);
    let atHome = 1.0 - smoothstep(0.0, 0.26, focusWeight);
    let shapePoint = deckFigure(spinSculpture(seed.xyz, category), category, focus);
    let localDepth = shapePoint.z + fray * breathing;
    let local = rotate(vec2f(shapePoint.x - fray, localDepth) * scale, figure.z);
    let plane = figure.xy + local;
    let y = figure.w + (shapePoint.y + fray * 0.68) * scale;
    p = vec3f(plane.x, y, plane.y);
    strength = (0.56 + 1.48 * grain + 0.19 * shimmer)
        * (0.91 + focus * 0.89) * mix(0.72, 1.0, desktop);
    color = mix(gold, paleGold, 0.35 + 0.65 * phase);

    if (category == 1u || isMesh(category)) {
      let material = solidMaterial(category, seed.w, p, figure, scale, focus);
      strength *= material.w;
      color = material.xyz;
    }
    if (atHome > 0.0) {
      // Grains under the pointer light up; the shape itself never moves.
      let lit = atHome * iconLight(p, category);
      let center = vec3f(figure.x, figure.w + sculptureCenterHeight(category) * scale, figure.y);
      // A few grains at a time flash, each to its own beat, and the wandering light passes over them.
      let twinkle = pow(max(0.0, sin(t * (1.3 + 2.2 * fract(phase * 17.0)) + phase * 90.0)), 40.0);
      let sweep = iconSweep(p - center, normalize(eye() - center), category);
      strength *= 1.0 + 2.0 * lit + atHome * smoothstep(6.6, 8.0, t) * (4.5 * twinkle + 1.1 * sweep);
    }
    let transfer = form * rim.w * (1.0 - smoothstep(0.0, 0.26, selectedWeight() - focus));
    // The same seeds pass through the surface between the small and large
    // forms, so the shape can dissolve completely before it gathers again.
    let orbitDirection = normalize(rim.xy);
    let laneAngle = (phase - 0.5) * 1.28 + sin(clock * 1.27 + phase * 19.0) * 0.13;
    // Decouple radius from heading while each opening sculpture forms.
    // Sharing the phase for both made its source grains trace narrow loops.
    let openingScatter = hash(vec2f(f32(index % 4093u) + 9.7, f32(index / 4093u) + 27.1));
    let spreadAcrossSurface = max(1.0 - step(1.0, form), frame.deckPose.x);
    let radialPhase = mix(fract(phase * 31.0), openingScatter, spreadAcrossSurface);
    let laneRadius = disc * (0.60 + 0.38 * radialPhase);
    let gathering = smoothstep(0.28, 0.59, focus);
    let carrier = rotate(orbitDirection, laneAngle) * mix(laneRadius, laneRadius * 0.47, gathering);
    let water = wavePattern(carrier, clock);
    let carried = vec3f(carrier.x, topY + flow * (water.x + phase * 0.063), carrier.y);
    p = mix(carried, p, transfer);
    standing = transfer;
    let surfaceGrains = smoothstep(sculptureStart - 1.05, sculptureStart - 0.30, t);
    strength = mix(surfaceGrains * (0.048 + water.y * (0.13 + grain * 0.18)), strength, transfer);

    if (focusWeight > 0.46 && focus < focusWeight) {
      // Reassign existing grains from the other three sculptures to distinct
      // samples on the selected sculpture, after they have joined the wave.
      var lead = 0u;
      for (var item = 1u; item < categoryCount; item++) {
        if (categoryFocus(item) > categoryFocus(lead)) { lead = item; }
      }
      let baseCount = orbit.payload.y;
      let localIndex = (index - orbit.seedRanges.x) % baseCount;
      let ordinal = category - select(0u, 1u, category > lead);
      let detail = localIndex * 3u + ordinal;
      let magnification = orbit.rim[lead].z / mix(0.76, 1.0, desktop);
      let extra = min(f32(baseCount * 3u), f32(baseCount) * max(0.0, magnification * magnification - 1.0));
      if (ordinal < 3u && f32(detail) < extra) {
        let detailPoint = seeds[orbit.payload.x + lead * baseCount * 3u + detail];
        let destination = orbit.figures[lead];
        let selectedScale = orbit.rim[lead].z;
        let detailSample = deckFigure(spinSculpture(detailPoint.xyz, lead), lead, focusWeight);
        let point = destination.xy + rotate(detailSample.xz * selectedScale, destination.z);
        let gather = orbit.rim[lead].w * smoothstep(0.46 + 0.16 * phase, 0.89 + 0.105 * phase, focusWeight);
        let destinationPoint = vec3f(point.x, destination.w + detailSample.y * selectedScale, point.y);
        p = mix(p, destinationPoint, gather);
        standing = max(standing, gather);
        iconScale = mix(iconScale, selectedScale, gather);
        var lit = (0.48 + 1.33 * grain + 0.14 * shimmer) * mix(0.72, 1.0, desktop);
        var tint = mix(gold, paleGold, 0.35 + 0.65 * phase);
        if (lead == 1u || isMesh(lead)) {
          let material = solidMaterial(lead, detailPoint.w, destinationPoint, destination, selectedScale, focusWeight);
          lit *= material.w;
          tint = material.xyz;
        }
        strength = mix(strength, lit, gather);
        color = mix(color, tint, gather);
      }
    }
  } else {
    p = vec3f(0.0);
    strength = 0.0;
  }


  let solid = smoothstep(0.35, 0.76, standing);
  if (!ground && t > sculptureStart) {
    let abovePlate = smoothstep(topY - 0.045, topY + 0.025, p.y);
    let belowRain = 1.0 - smoothstep(topY + 0.60, topY + 0.91, p.y);
    let surfaceAmount = flow * landed * abovePlate * belowRain * (1.0 - solid);
    if (surfaceAmount > 0.0) {
      p = pullSurfaceTowardIcons(p, t, surfaceAmount);
      // Soften bright crests while the surface grains collect into the icons.
      let buildup = smoothstep(sculptureStart, sculptureStart + 0.58, t)
          * (1.0 - smoothstep(6.35, 6.98, t));
      strength *= 1.0 - surfaceAmount * buildup * mix(0.40, 0.19, desktop);
    }
  }

  if (frame.deckPose.x > 0.0 && seed.w < 4.0) {
    let followsDisc = landed * (1.0 - solid);
    let placed = vec2f(frame.discTransform.x, 0.0) + p.xz * frame.discTransform.yz;
    let xz = mix(p.xz, placed, followsDisc);
    p = vec3f(xz.x, p.y, xz.y);
  }
  let relative = p - eye();
  let hidden = ParticleOutput(vec4f(2.0, 2.0, 0.0, 1.0), quad[corner], color, 0.0, 1.0);
  if ((!reflected && dot(relative, forward()) <= 0.01) || (carrierOnly && solid >= 1.0)) {
    return hidden;
  }

  let point = project(p);
  if (frame.sculpture.x >= 0.0 && (seed.w < 1.0 || seed.w == 2.0)) {
    let ambient = 0.16 * smoothstep(sculptureStart, sculptureStart + 1.90, t);
    strength *= 1.0 - ambient * select(1.0, 0.53, central);
  }
  var intensity = strength * (1.0 + selectionLight(point.xy) * 0.36);
  if (seed.w >= 4.0) {
    intensity *= 1.0 - max(0.0, -frame.deckPose.w);
  }
  if (!reflected && seed.w >= 4.0) {
    intensity *= select(solid, (1.0 - solid) * (1.0 - frame.deckPose.x), carrierOnly);
  }
  if (frame.deckPose.x > 0.0 && seed.w < 4.0 && p.y < 0.20) {
    let fromRim = length(discLocal(p.xz)) - disc;
    let spreading = smoothstep(0.06, 0.27, fromRim) * (1.0 - smoothstep(1.40, 2.55, fromRim));
    let low = 1.0 - smoothstep(0.06, 0.20, p.y);
    intensity *= 1.0 + 0.42 * spreading * low * frame.deckPose.x;
  }
  var center = point.xy;
  var depth = renderDepth(point.z);
  if (reflected) {
    if (p.y <= 0.04 || onFloor || intensity <= 0.0) { return hidden; }
    let mirror = vec3f(p.x, -p.y, p.z);
    let camera = eye();
    let direction = mirror - camera;
    let floorPoint = mix(camera, mirror, camera.y / (camera.y + p.y));
    if (floorPoint.z <= backWallZ || dot(direction, forward()) <= 0.01
        || discBlocksReflection(floorPoint, camera, disc) || discBlocksReflection(floorPoint, p, disc)) {
      return hidden;
    }
    center = project(mirror).xy;
    depth = 1.0;
    intensity *= 0.65 * floorReflectance(normalize(direction).y)
        * smoothstep(0.04, 0.26, p.y) * floorContact(floorPoint.z);
  }

  // Choose one screen-space grain radius for the entire scene, independent
  // of particle role, camera depth, or the selected sculpture's scale.
  let pixels = 0.90 * clamp(frame.viewport.z / 770.0, 0.43, 3.5);
  var soften = 1.0;
  if (seed.w >= 4.0 && standing > 0.0) {
    let away = normalize(p - eye());
    if (depthOnly) {
      // Neighbours on one face lie at almost the same depth. Were they to hide each other, each would
      // blink as the icon turns, so a grain only hides what is clearly behind the face.
      depth = renderDepth(project(p + away * iconHideDepth * iconScale).z);
    } else if (!reflected) {
      // How closely the grains are packed on screen.
      // Measured sideways, which looks the same from the front and from above.
      let beside = project(p + vec3f(globeRadius * iconScale, 0.0, 0.0));
      let half = 0.5 * length((beside.xy - point.xy) * frame.viewport.yz);
      let share = clamp(iconSpread * square(half / pixels), iconLeast, 1.0);
      // Where grains lie many deep, painting every one costs the GPU dearly and adds nothing, since the
      // brightest grain sets each pixel, so only some of them are drawn, always the same ones.
      let kept = mix(1.0, min(1.0, iconKeep * share), solid);
      if (hash(vec2f(f32(index % 9973u) + 3.7, f32(index / 9973u) + 11.3)) > kept) {
        return hidden;
      }
      // As on the large front icon a grain covers its neighbours a little, which closes the bright faces
      // and lets the brightest grain change less as they move.
      soften = 1.0 + iconSoften * solid;
    }
  }
  let footprint = pixels * soften * select(1.0, 1.30, depthOnly);
  // The color pass samples the part of each grain that overlaps the pixel.
  let quadRadius = footprint + select(0.5, 0.0, depthOnly);
  let vertex = center + quad[corner] * quadRadius * 2.0 / frame.viewport.yz;
  let sprite = quad[corner] * (quadRadius / footprint);
  return ParticleOutput(vec4f(vertex, depth, 1.0), sprite, color, intensity, footprint);
}

// The strip visits the same four corners as the two triangles in quad.
fn stripCorner(vertex: u32) -> u32 {
  return select(vertex, 5u, vertex == 3u);
}

@vertex fn particleVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  return drawParticle(stripCorner(vertex), index, false, false, false);
}

@vertex fn reflectedParticleVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  return drawParticle(stripCorner(vertex), index * 4u, true, false, false);
}

@vertex fn carrierVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  return drawParticle(stripCorner(vertex), index, false, true, false);
}

@vertex fn iconDepthVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  return drawParticle(stripCorner(vertex), index, false, false, true);
}

@vertex fn iconOcclusionVertex(@location(0) position: vec3f) -> @builtin(position) vec4f {
  return vec4f(position, 1.0);
}

// The large front icon stands on black. This darkens the disc and waves behind each icon's outline, so
// they do not show grey between its grains. It comes with the icon and leaves as a category opens.
@fragment fn iconVeilFragment() -> @location(0) vec4f {
  let formed = smoothstep(sculptureStart + 1.0, sculptureStart + 2.1, frame.viewport.x);
  return vec4f(0.0, 0.0, 0.0, 0.82 * formed * (1.0 - smoothstep(0.0, 0.35, selectedWeight())));
}

@fragment fn iconOcclusionFragment() -> @location(0) vec4f {
  return vec4f(0.0);
}

fn projectGrain(corner: u32, point: vec3f, pixels: f32, strength: f32) -> ParticleOutput {
  let quadRadius = pixels + 0.5;
  let vertex = point.xy + quad[corner] * quadRadius * 2.0 / frame.viewport.yz;
  return ParticleOutput(vec4f(vertex, renderDepth(point.z), 1.0),
      quad[corner] * quadRadius / pixels, mix(gold, paleGold, 0.44), strength, pixels);
}

struct SilkOutput {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) place: vec2f, // Angle and radius on the sheet.
  @location(3) crest: f32,
}

const silkAround = 420u;
const silkOut = 56u;

@vertex fn silkSheetVertex(@builtin(vertex_index) vertex: u32) -> SilkOutput {
  let t = frame.viewport.x;
  let disc = frame.sculpture.w;
  var out: SilkOutput;
  if (silkShown(t) <= 0.0) { out.position = vec4f(2.0, 2.0, 0.0, 1.0); return out; }
  let cell = vertex / 6u;
  let corner = quad[vertex % 6u] * 0.5 + 0.5;
  let angle = (f32(cell % silkAround) + corner.x) * tau / f32(silkAround);
  let along = (f32(cell / silkAround) + corner.y) / f32(silkOut);
  let radius = disc + 0.02 + 4.6 * along * mix(0.55, 1.0, along);
  let deck = frame.deckPose.x;
  var p = vec3f(cos(angle) * radius * frame.discTransform.y + frame.discTransform.x,
      0.008, sin(angle) * radius * frame.discTransform.z);
  var normal = vec3f(0.0, 1.0, 0.0);
  var crest = 0.0;
  // The home strands stay on a flat plane; the actual particles keep their own trajectories.
  if (deck > 0.0) {
    let folded = silkPoint(angle, radius, disc, t);
    let around = silkPoint(angle + 0.004, radius, disc, t) - folded;
    let outward = silkPoint(angle, radius + 0.01, disc, t) - folded;
    p = mix(p, folded, deck);
    normal = mix(normal, normalize(cross(around, outward)), deck);
    crest = silk(angle, radius, disc, t).y * deck;
  }
  // Kept in clip space, so the GPU trims the sheet cleanly where the camera flies past it.
  let away = p - eye();
  let depth = dot(away, forward());
  let flat = vec2f(away.x / aspect(), dot(away, upward())) * focal();
  out.position = vec4f(flat + vec2f(frame.deckPose.y, lensShift()) * depth, depth * depth / (max(depth, 0.0) + 1.0), depth);
  out.point = p;
  out.normal = normal;
  out.place = vec2f(angle, radius);
  out.crest = crest;
  return out;
}

// Smooth noise over the sheet that joins up all the way round: `cells` around, and along its length.
fn silkNoise(angle: f32, along: f32, cells: f32) -> f32 {
  let at = vec2f(fract(angle / tau) * cells, along);
  let base = floor(at);
  let part = at - base;
  let blend = part * part * (3.0 - 2.0 * part);
  let next = (base.x + 1.0) % cells;
  return mix(mix(hash(vec2f(base.x + cells, base.y + 71.5)), hash(vec2f(next + cells, base.y + 71.5)), blend.x),
      mix(hash(vec2f(base.x + cells, base.y + 72.5)), hash(vec2f(next + cells, base.y + 72.5)), blend.x), blend.y);
}

// A thin, see-through sheet: threads run outward along it, and it glows where it is seen edge-on, which
// is what draws the bright line of each fold.
@fragment fn silkSheetFragment(in: SilkOutput) -> @location(0) vec4f {
  let t = frame.viewport.x;
  let disc = frame.sculpture.w;
  let angle = in.place.x + frame.deckPose.x * 0.05 * sin(in.place.y * 1.1 - t * 0.15 + 3.0 * in.place.x);
  let radius = in.place.y;
  let width = fwidth(in.place.x) / tau;
  let broad = silkNoise(angle, radius * 0.45 - t * 0.16, 38.0);
  let middle = silkNoise(angle, radius * 0.60 - t * 0.24, 120.0);
  let fine = mix(silkNoise(angle, radius * 0.50 - t * 0.30, 420.0), 0.5, smoothstep(0.25, 0.8, width * 420.0));
  let threads = smoothstep(0.24, 0.80, 0.36 * broad + 0.36 * middle + 0.28 * fine);
  let toEye = normalize(eye() - in.point);
  // An open category looks straight down on the sheet, where little of it is edge-on; it is lit more evenly.
  let edge = 1.0 / (1.0 + mix(9.0, 2.2, frame.deckPose.x) * abs(dot(normalize(in.normal), toEye)));
  let out = smoothstep(disc + 0.02, disc + 0.45, radius) * (1.0 - smoothstep(disc + 1.9, disc + 4.5, radius));
  // Close to the camera the sheet thins away instead of veiling the view as a category opens.
  let passing = smoothstep(0.8, 2.6, length(eye() - in.point));
  var light = silkShown(t) * passing * out * (0.022 + 0.78 * threads * threads * edge + 0.60 * square(edge) * edge * in.crest
      + 0.15 * in.crest * threads);
  // Brightness travels outward over the existing sheet, even while the home sheet is flat.
  let deck = frame.deckPose.x;
  let reachOut = radius - disc;
  let bend = 1.05 * sin(angle * 3.0 + 0.9 * sin(angle * 2.0 - t * 0.17) + t * 0.16)
      + 0.42 * sin(angle * 7.0 - t * 0.33) + 0.16 * sin(angle * 16.0 + t * 0.4);
  let phase = reachOut * 0.62 - t * 0.15 + mix(0.05, 0.22, deck) * bend;
  let wave = fract(phase);
  let front = smoothstep(mix(0.40, 0.30, deck), mix(0.88, 0.94, deck), wave)
      * (1.0 - smoothstep(mix(0.91, 0.955, deck), 1.0, wave));
  let line = exp(-square((wave - mix(0.91, 0.95, deck)) / mix(0.042, 0.010, deck)));
  let lineDetail = mix(1.0 - smoothstep(0.035, 0.105, fwidth(phase)), 1.0, deck);
  let spread = smoothstep(0.0, 0.18, reachOut) * (1.0 - smoothstep(2.6, 4.4, reachOut));
  let frontLight = mix(0.035 + 0.19 * threads, 0.07 + 0.42 * threads, deck);
  let lineLight = mix(0.035 + 0.105 * threads, 0.14 + 0.34 * threads, deck);
  light += silkShown(t) * passing * spread * (front * frontLight + line * lineDetail * lineLight);
  let tint = mix(vec3f(1.0, 0.43, 0.13), vec3f(1.0, 0.66, 0.34), clamp(light * 1.5, 0.0, 1.0));
  let dither = (hash(in.position.xy * 0.731) - 0.5) / 255.0;
  return vec4f(max(vec3f(0.0), tint * light + dither), light);
}

// A few loose grains ride the silk and lift off it.
@vertex fn silkVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = frame.viewport.x;
  let disc = frame.sculpture.w;
  let shown = silkShown(t);
  if (shown <= 0.0) { return hiddenGrain(corner); }
  let seed = f32(index);
  let grain = hash(vec2f(seed + 0.8, 4.2));
  let lap = fract(hash(vec2f(seed + 6.7, 1.9)) + t * mix(0.012, 0.030, grain));
  let angle = hash(vec2f(seed + 3.1, 8.4)) * tau;
  var p = silkPoint(angle, disc + 0.15 + 4.2 * lap, disc, t);
  let lift = hash(vec2f(seed + 2.3, 5.6));
  p.y += 0.02 + 0.9 * square(square(lift)) * (0.6 + 0.4 * sin(t * 0.5 + seed));
  if (dot(p - eye(), forward()) <= 0.3) { return hiddenGrain(corner); }
  let pixels = 0.90 * clamp(frame.viewport.z / 770.0, 0.43, 3.5);
  let glint = 0.5 + 0.5 * sin(t * (0.8 + 1.7 * grain) + seed * 2.1);
  return projectGrain(corner, project(p), pixels, shown * (0.12 + 0.75 * grain * grain * glint)
      * smoothstep(0.0, 0.1, lap) * (1.0 - smoothstep(0.7, 1.0, lap)));
}

override ringLeadSeconds: f32;
override ringPassSeconds: f32;
override grainsPerRing: u32;
override ringCount: u32;

// The chapters were timed against a four-second ring pass. Their clock runs in those design
// seconds from the moment the first ring framed, so every chapter keeps its place against the
// rings, and slows with them, whatever the ring pass is set to.
const designPassSeconds = 4.0;

fn storyTime() -> f32 {
  return (frame.media.x - ringLeadSeconds) * designPassSeconds / ringPassSeconds;
}

// Real seconds since the first ring framed, for what follows the page's words.
fn openingTime() -> f32 {
  return frame.media.x - ringLeadSeconds;
}

// The film chapter's projector starting up: its lamp catches, dips and steadies over 2.7 s from the moment the last
// line appears. The words (ko-lamp in styles.css), their grains and the film itself all share this light.
const lampAt = array<f32, 11>(0.00, 0.07, 0.13, 0.20, 0.27, 0.36, 0.43, 0.55, 0.61, 0.72, 1.00);
const lampLight = array<f32, 11>(0.00, 0.85, 0.18, 0.90, 0.30, 1.00, 0.45, 1.00, 0.70, 1.00, 1.00);
fn projector() -> f32 {
  let share = (openingTime() - 4.0 * ringPassSeconds - 0.6) / 2.7;
  if (share <= 0.0 || share >= 1.0) { return 1.0; }
  var at = lampAt;
  var light = lampLight;
  var key = 0u;
  for (var i = 1u; i < 10u; i++) { if (share >= at[i]) { key = i; } }
  return mix(light[key], light[key + 1u], (share - at[key]) / (at[key + 1u] - at[key]));
}

// A grain parked off screen with no light, for grains a chapter does not use this frame.
fn hiddenGrain(corner: u32) -> ParticleOutput {
  return projectGrain(corner, vec3f(3.0, 3.0, 1.0), 1.0, 0.0);
}

// Grain size follows the stage height, so the opening reads alike on small and large screens.
fn grainScale() -> f32 {
  return clamp(frame.viewport.z / max(1.0, frame.media.w), 0.68, 2.35);
}

// The disc's centre on screen and its radius in screen-height units, as the camera brings it in.
fn discOnScreen() -> vec3f {
  let center = project(vec3f(frame.discTransform.x, topY, 0.0));
  let rim = project(vec3f(frame.discTransform.x + frame.sculpture.w * frame.discTransform.y, topY, 0.0));
  return vec3f(center.xy, max(0.02, (rim.x - center.x) * aspect()));
}

// The camera depth of an opening ring's plane at the current artwork time.
// Strong, weak, medium, rest, strongest: how hard each ring speeds off once it has framed the view.
// The fifth goes hardest, so the film rings are gone early and the signature has room.
const passRush = array<f32, 5>(0.7, 0.35, 0.5, 0.25, 2.2);

// The depth of a ring's plane at steady speed, before it rushes off: the camera's own travel.
fn mediaBaseDepth(ring: f32) -> f32 {
  let focal = 1.58;
  let ratio = aspect();
  let height = max(1.0, frame.media.w);
  let diameter = min(173.0, min(0.58 * frame.media.z, 0.45 * height));
  let initialDepth = focal * height / diameter;
  let framingDepth = focal / (0.67 * min(1.0, ratio));
  // Each plane reaches the frame corners just as the next reaches the main framing.
  let exitDepth = focal * 0.94 / length(vec2f(ratio, 1.0)) - 0.04;
  let spacing = framingDepth - exitDepth;
  let speed = spacing / ringPassSeconds;
  let time = frame.media.x;
  let lead = clamp(time / ringLeadSeconds, 0.0, 1.0);
  let leadTravel = (initialDepth - framingDepth) * smoothstep(0.0, 1.0, lead)
    - speed * ringLeadSeconds * square(lead) * (1.0 - lead);
  let finalPass = ringLeadSeconds + f32(ringCount) * ringPassSeconds;
  // Finish crossing the last plane as its outermost grains leave the corners.
  let finalTravel = max(0.0, exitDepth + 0.13) * square(smoothstep(finalPass - 0.18, finalPass, time));
  let travel = leadTravel + speed * max(0.0, time - ringLeadSeconds) + finalTravel;
  return initialDepth + spacing * ring - travel;
}

// The depth of a lane that moves steadily until it frames the view, then gathers speed by rush.
fn mediaRushDepth(ring: f32, rush: f32) -> f32 {
  let focal = 1.58;
  let ratio = aspect();
  let framingDepth = focal / (0.67 * min(1.0, ratio));
  let exitDepth = focal * 0.94 / length(vec2f(ratio, 1.0)) - 0.04;
  let spacing = framingDepth - exitDepth;
  let base = mediaBaseDepth(ring);
  let past = max(0.0, (framingDepth - base) / spacing);
  return base - spacing * rush * square(past);
}

// The depth of a ring's plane, or of a lane between planes. Planes move steadily until they frame
// the view, then gather speed and rush past the camera. The chapters' effects use the same planes,
// so they rush off with their ring and nothing comes apart.
fn mediaPlaneDepth(ring: f32) -> f32 {
  let lane = clamp(ring, 0.0, 4.0);
  return mediaRushDepth(ring, mix(passRush[u32(floor(lane))], passRush[u32(ceil(lane))], fract(lane)));
}

// The fifth ring and the two film rings that follow it: how far behind it each rides, in ring
// spacings, and how hard each rushes off, faster each time, like film gathering speed. They follow
// close behind, so all three are gone well before the signature.
const trailGap = array<f32, 3>(0.0, 0.35, 0.7);
const trailRush = array<f32, 3>(2.2, 3.2, 4.5);

// The third ring (games) is drawn on a pixel grid: one cell, in ring radii.
const pixelCell = 0.05;
// The first ring (music) rings like a string: the still nodes round the ring.
const waveLobes = 7.0;
// When each chapter's background effect begins, in design seconds from the first ring's framing
// (the clock storyTime runs on): the sand, the web's first nodes, the balls, the dust, the film.
const effectStart = array<f32, 5>(-0.25, 3.6, 7.9, 11.8, 16.0);

// When chapter k's background effect begins, in seconds of the opening.
fn chapterStart(k: u32) -> f32 {
  return ringLeadSeconds + effectStart[k] * ringPassSeconds / designPassSeconds;
}
// The second ring (websites) is a net of nodes round the ring.
const netNodes = 36.0;
// The fourth ring (apps) is an app icon's design grid built in depth. Each part is a line in
// space, x and y on the ring's plane (the ring is radius 1) and z in depth, s running along it:
// 0 the ring, 1 a smaller circle further back, 2 the square round the ring, nearer, 3 and 4 the
// two rectangles, 5 struts joining the layers, 6 the circle through the square's corners.
fn gridPoint(part: f32, s: f32) -> vec3f {
  if (part < 0.5) {
    return vec3f(cos(tau * s), sin(tau * s), 0.0);
  }
  if (part < 1.5) {
    return vec3f(vec2f(cos(tau * s), sin(tau * s)) * 0.8, 0.28);
  }
  if (part < 4.5) {
    let half = select(select(vec2f(1.0, 1.0), vec2f(0.78, 1.0), part > 2.5), vec2f(1.0, 0.78), part > 3.5);
    let side = floor(s * 4.0);
    let t = fract(s * 4.0) * 2.0 - 1.0;
    let edge = select(select(select(vec2f(t * half.x, -half.y), vec2f(t * half.x, half.y), side < 2.5),
      vec2f(-half.x, t * half.y), side < 1.5), vec2f(half.x, t * half.y), side < 0.5);
    return vec3f(edge, select(0.12, -0.16, part < 2.5));
  }
  if (part < 5.5) {
    let strut = floor(s * 12.0);
    let t = fract(s * 12.0);
    if (strut < 8.0) {
      let way = vec2f(cos(strut * tau / 8.0), sin(strut * tau / 8.0));
      return mix(vec3f(way, 0.0), vec3f(way * 0.8, 0.28), t);
    }
    let corner = tau / 8.0 + (strut - 8.0) * tau / 4.0;
    let way = vec2f(cos(corner), sin(corner));
    return mix(vec3f(way * 1.4142, -0.16), vec3f(way, 0.0), t);
  }
  return vec3f(vec2f(cos(tau * s), sin(tau * s)) * 1.4142, -0.16);
}
// The fifth ring (video) is a strip of film: frames round the ring, four sprocket holes a frame.
const filmFrames = 24.0;

// Where node k of the net sits on the ring's plane, turning with the ring.
fn netNode(k: f32, time: f32) -> vec2f {
  let node = k - netNodes * floor(k / netNodes);
  let angle = (node + 0.6 * (hash(vec2f(node, 1.3)) - 0.5)) * tau / netNodes + 0.33 * time;
  // Nodes sit at uneven depths across the band, so links zigzag and cross like a net. They hold
  // still: the turning ring and its sparks are movement enough for a quiet chapter.
  let radius = 1.0 + 0.2 * (hash(vec2f(node, 7.1)) - 0.5);
  return vec2f(cos(angle), sin(angle)) * radius;
}

// Where the current on the link from node k, hop nodes along, has reached: 0 at its start, 1 at
// its end, past 1 once through, or -1 when the link carries none. Every 1.1 s each link draws
// lots, and about one in six carries a spark, which crosses in 0.4 s.
fn netSpark(k: f32, hop: f32, since: f32) -> f32 {
  let node = k - netNodes * floor(k / netNodes);
  let clock = since / 1.1 + hash(vec2f(node, hop + 3.1));
  let live = hash(vec2f(node * 7.0 + hop, floor(clock))) < 0.2;
  return select(-1.0, fract(clock) / 0.4, live);
}

// When node k of the net lights, in seconds after the ring takes its shape.
fn netLit(k: f32) -> f32 {
  let node = k - netNodes * floor(k / netNodes);
  return 0.9 * hash(vec2f(node, 4.2));
}

// One ring grain's place and light in a chapter's ring design: shape 0 is the plain band, 1 the
// full design, which then runs on its own clock from shapeStart.
struct RingForm {
  plane: vec2f, // On the ring's plane, the ring at radius 1.
  lift: f32, // Shift in depth.
  spread: f32, // How far the ring spreads in depth.
  light: f32,
}

fn ringForm(design: f32, shape: f32, shapeStart: f32, seed: vec2f, r: vec4f, orbitAngle: f32,
    band: f32, theta: f32, bloom: f32, time: f32, trail: f32) -> RingForm {
  // Games: the ring is an 8-bit circle. Its grains gather into square cells of a grid on the
  // ring's plane, so it reads as pixels, like the pixel letters of its line. The grid holds still
  // while the grains keep circling through it, and the plane stays flat so the squares stay crisp.
  // A narrow band, two or three cells deep, so each cell fills into a solid pixel.
  let pixelRing = design == 2.0;
  // Music: the ring is a plucked string, photographed. It keeps its circle, but between seven
  // still nodes its grains shiver fast across a widening blur, as a vibrating string looks; the
  // band is thin, so the nodes stay sharp. It is plucked as the rings set off and again every
  // 1.5 s, each pluck ringing down, and each sends faint echo rings outward, like a ripple. The
  // first pluck comes with the sand.
  let waveRing = design == 0.0;
  let since = max(0.0, time - shapeStart);
  let sincePluck = fract(since / 1.5) * 1.5;
  let ringDown = 0.35 + 0.65 * exp(-2.4 * sincePluck);
  let pluck = select(0.0, shape * ringDown, waveRing);
  let envelope = pluck * 0.11 * abs(sin(waveLobes * theta));
  let shiver = envelope * sin(tau * (8.0 * time + hash(seed + vec2f(6.4, 3.1))));
  // A fifth of the grains carry the echoes: three faint rings a beat apart, spreading and fading.
  let echo = waveRing && since > 0.0 && hash(seed + vec2f(5.9, 1.1)) < 0.25;
  let echoAge = sincePluck - 0.14 * floor(3.0 * hash(seed + vec2f(2.2, 9.4)));
  let echoRadius = 1.0 + 0.6 * sqrt(max(0.0, echoAge)) + 0.01 * (r.x - 0.5);
  let echoLight = select(1.0, 1.1 * step(0.0, echoAge) * exp(-2.2 * max(0.0, echoAge)), echo);
  // Websites: the ring is a net. Most grains gather into bright nodes round the ring and
  // the rest lie on thin links between neighbouring nodes, now and then reaching two or three
  // along. Nodes light one by one as the ring comes in, and a link shows once both ends are lit.
  let netRing = design == 1.0;
  var netLight = 1.0;
  // Apps: the ring is an app icon's design grid, built in depth: circles, a square and two
  // rectangles on layers at different depths, joined by struts, drawn line by line and tilting
  // slowly, so it reads as a structure in space. It is a rest, so the lines stay thin.
  let gridRing = design == 3.0;
  var gridLight = 1.0;
  var gridLift = 0.0;
  let bandScale = mix(1.0, select(select(select(1.0, 0.45, gridRing), 0.3, waveRing), 0.4, pixelRing), shape);
  let radius = select(1.0 + band * bloom * bandScale + shiver, echoRadius, echo);
  var plane = vec2f(cos(theta), sin(theta)) * radius;
  if (pixelRing) {
    let home = (floor(plane / pixelCell) + 0.5) * pixelCell;
    // Spread over the whole cell with fresh rolls: the angle and band rolls barely vary inside one
    // cell, and using them left each cell a thin stripe.
    let spread = vec2f(hash(seed + vec2f(3.3, 7.7)), hash(seed + vec2f(8.1, 2.6)));
    let inside = (spread - 0.5) * pixelCell * 0.72;
    plane = mix(plane, home + inside, shape);
  }
  if (netRing) {
    let node = floor(r.y * netNodes);
    let onLink = hash(seed + vec2f(7.1, 0.6)) < 0.45;
    let pick = hash(seed + vec2f(4.4, 8.8));
    let hop = select(1.0, select(2.0, 3.0, pick > 0.92), pick > 0.75);
    let other = node + select(0.0, hop, onLink);
    let head = netNode(node, time);
    let tail = netNode(other, time);
    let along = hash(seed + vec2f(1.7, 5.3));
    let spread = (vec2f(hash(seed + vec2f(3.3, 7.7)), hash(seed + vec2f(8.1, 2.6))) - 0.5)
      * select(0.024, 0.005, onLink);
    let litFrom = shapeStart + netLit(node);
    let litBoth = max(litFrom, shapeStart + netLit(other));
    let lit = select(smoothstep(litFrom, litFrom + 0.4, time), smoothstep(litBoth + 0.2, litBoth + 0.8, time), onLink);
    // Once linked, a few links at a time carry a current: a bright spark darts from end to end,
    // flickering, the line crackling sideways as it passes and glowing behind it a moment.
    let since = max(0.0, time - shapeStart - 0.5);
    let runner = netSpark(node, hop, since);
    let live = onLink && runner >= 0.0 && time > litBoth + 0.4;
    let spark = 5.0 * exp(-square((along - runner) / 0.035));
    let wake = 1.4 * step(along, runner) * exp(-5.0 * (runner - along));
    let charge = select(0.0, spark + wake, live);
    let flicker = 0.55 + 0.45 * hash(vec2f(floor(time * 40.0), node + 0.1 * hop));
    let crackle = (hash(seed + vec2f(floor(time * 36.0), 2.3)) - 0.5) * 0.016 * min(1.0, charge);
    let link = tail - head;
    let across = vec2f(-link.y, link.x) / max(length(link), 0.001);
    let netPlane = mix(head, tail, select(0.0, along, onLink)) + spread + across * crackle;
    plane = mix(plane, netPlane, shape);
    let packet = charge * flicker;
    // The node a spark reaches flashes, then fades.
    let incoming = netSpark(node - 1.0, 1.0, since);
    let struck = select(0.0, 3.0 * exp(-4.0 * (incoming - 1.0)), !onLink && incoming >= 1.0);
    netLight = mix(1.0, lit * (select(0.85, 0.5, onLink) + packet + struck), shape);
  }
  if (gridRing) {
    let pick = hash(seed + vec2f(5.2, 0.7));
    let part = select(select(select(select(select(select(6.0, 5.0, pick < 0.86), 4.0, pick < 0.72),
      3.0, pick < 0.62), 2.0, pick < 0.52), 1.0, pick < 0.38), 0.0, pick < 0.24);
    let s = hash(seed + vec2f(5.5, 3.3));
    let local = gridPoint(part, s);
    // The grid turns slowly on the ring's plane and tilts about two axes, so its layers shift
    // against each other and show their depth.
    let since = max(0.0, time - shapeStart);
    let turn = 0.1 * time;
    let tilt = vec2f(0.38 * sin(0.45 * since), 0.26 * sin(0.33 * since + 1.1)) * shape;
    let flat = vec2f(local.x * cos(turn) - local.y * sin(turn), local.x * sin(turn) + local.y * cos(turn));
    let yawed = vec3f(flat.x * cos(tilt.x) + local.z * sin(tilt.x), flat.y, local.z * cos(tilt.x) - flat.x * sin(tilt.x));
    let tilted = vec3f(yawed.x, yawed.y * cos(tilt.y) - yawed.z * sin(tilt.y), yawed.z * cos(tilt.y) + yawed.y * sin(tilt.y));
    let jitter = (vec2f(r.x, r.z) - 0.5) * 0.008;
    let gridPlane = tilted.xy + jitter;
    plane = mix(plane, gridPlane, shape);
    gridLift = tilted.z * shape;
    // Each part is drawn along its length in turn, the ring first.
    let drawn = smoothstep(shapeStart + 0.35 * part, shapeStart + 0.35 * part + 0.8, time);
    let stroke = clamp((drawn * 1.02 - s) * 40.0, 0.0, 1.0);
    gridLight = mix(1.0, stroke * select(0.9, 1.2, part < 0.5), shape);
  }
  // Video: the ring is a strip of film. Sprocket rails run along both edges with holes cut
  // out, frames sit between them split by bright frame lines, each frame exposed a little
  // differently, and the strip is pulled round a frame at a time, like film through a gate.
  let filmRing = design == 4.0;
  var filmLight = 1.0;
  if (filmRing) {
    let framePitch = tau / filmFrames;
    let beat = (2.0 + 2.0 * trail) * max(0.0, time - shapeStart);
    let pull = (floor(beat) + smoothstep(0.0, 0.35, fract(beat))) * framePitch;
    // The pattern is cut on the strip itself (each grain's own place along it), so the frames and
    // holes travel with the strip as it is pulled.
    let part = hash(seed + vec2f(6.6, 0.9));
    let onRail = part < 0.45;
    let onLine = !onRail && part < 0.7;
    let side = select(-1.0, 1.0, hash(seed + vec2f(2.4, 7.3)) < 0.5);
    let across = select((2.0 * r.x - 1.0) * 0.62, side * mix(0.7, 1.0, r.x), onRail);
    let lineStrip = (round(orbitAngle / framePitch) + 0.05 * (r.z - 0.5)) * framePitch;
    let strip = select(orbitAngle, lineStrip, onLine);
    let phi = theta - orbitAngle + strip + pull;
    let filmPlane = vec2f(cos(phi), sin(phi)) * (1.0 + 0.12 * across);
    plane = mix(plane, filmPlane, shape);
    let hole = onRail && abs(fract(strip / (framePitch * 0.25)) - 0.5) < 0.22
      && abs(abs(across) - 0.85) < 0.1;
    let exposure = 0.18 + 0.32 * hash(vec2f(floor(strip / framePitch), 0.5));
    let inside = select(exposure, 2.2, onLine);
    filmLight = mix(1.0, select(select(inside, 1.8, onRail), 0.0, hole), shape) * mix(1.0, projector(), 0.7);
  }
  // The pixel and string rings stay flat: spread in depth, they blur and lose their shape.
  let depthSpread = mix(0.23, select(select(select(0.23, 0.03, netRing || gridRing || filmRing), 0.03, waveRing), 0.02, pixelRing), shape);
  return RingForm(plane, gridLift, depthSpread, echoLight * netLight * gridLight * filmLight);
}

@vertex fn mediaArtVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  // Slots past the fifth are the film rings that trail it: drawn as the fifth, on their own lanes.
  let slot = f32(index / grainsPerRing);
  let ring = min(slot, 4.0);
  let trail = slot - ring;
  let key = f32(index % grainsPerRing);
  let focal = 1.58;
  let ratio = aspect();
  let height = max(1.0, frame.media.w);
  let framingDepth = focal / (0.67 * min(1.0, ratio));
  let exitDepth = focal * 0.94 / length(vec2f(ratio, 1.0)) - 0.04;
  let spacing = framingDepth - exitDepth;
  let time = frame.media.x;
  if (ring > 0.0 && time <= 1.2) { return hiddenGrain(corner); }
  let lead = clamp(time / ringLeadSeconds, 0.0, 1.0);
  let planeDepth = select(mediaPlaneDepth(ring),
    mediaRushDepth(4.0 + trailGap[u32(trail)], trailRush[u32(trail)]), trail > 0.0);
  if (planeDepth < -0.12) {
    return hiddenGrain(corner);
  }

  let seed = vec2f(key % 337.0, floor(key / 337.0)) + slot * vec2f(29.17, 67.93);
  let r = vec4f(hash(seed + vec2f(0.32, 8.5)), hash(seed + vec2f(12.3, 45.6)),
    hash(seed + vec2f(41.3, 67.9)), hash(seed + vec2f(94.0, 12.9)));
  let orbitAngle = tau * r.y;
  let band = (r.x + r.z - 1.0) * 0.12 + 0.018 * sin(orbitAngle * 11.0 + ring);
  let theta = orbitAngle + 0.33 * (time + select(0.0, frame.entryRing.x, ring == 0.0));
  let bloom = mix(0.21, 1.0, smoothstep(0.0, ringLeadSeconds, time));
  // Every ring on screen, near or far, wears the current chapter's design, which begins as the
  // chapter's background effect does, so the rings and the space around them change together.
  // The first design winds in from the plain band; each later one grows straight out of the one
  // before over 0.8 s, every grain moving from its old place to its new one.
  var design = 0.0;
  for (var k = 1u; k < 5u; k++) {
    if (time >= chapterStart(k)) { design = f32(k); }
  }
  let shapeStart = chapterStart(u32(design));
  let morph = smoothstep(shapeStart, shapeStart + 0.8, time);
  let fresh = ringForm(design, select(1.0, morph, design == 0.0), shapeStart, seed, r, orbitAngle, band, theta, bloom, time, trail);
  var form = fresh;
  if (morph < 1.0 && design > 0.0) {
    let prior = ringForm(design - 1.0, 1.0, chapterStart(u32(design) - 1u), seed, r, orbitAngle, band, theta, bloom, time, trail);
    form = RingForm(mix(prior.plane, fresh.plane, morph), mix(prior.lift, fresh.lift, morph),
      mix(prior.spread, fresh.spread, morph), mix(prior.light, fresh.light, morph));
  }
  let plane = form.plane;
  let depth = planeDepth + form.spread * (r.w - 0.5) * bloom + form.lift;
  let lift = 2.0 * clamp(254.9 - height * 0.52, 10.5, 52.0) / height * (1.0 - smoothstep(0.0, 1.0, lead));
  let position = vec2f(plane.x / ratio, plane.y) * focal / max(0.06, depth) + vec2f(0.0, lift);
  let edge = 1.0 - smoothstep(1.0, 1.12, max(abs(position.x), abs(position.y)));
  let distance = max(0.0, (planeDepth - framingDepth) / spacing);
  let distantLight = exp(-3.5 * distance) * smoothstep(1.2, 3.4, time);
  let firstRingLight = mix(0.35, 1.0, smoothstep(0.12, ringLeadSeconds, time));
  let distanceLight = select(distantLight, firstRingLight, ring == 0.0);
  let glint = 0.84 + 0.29 * sin(3.0 * orbitAngle + 1.7 * ring)
    + 0.22 * cos(2.0 * orbitAngle - 0.8 * ring);
  let trace = select(1.0, 1.0 - smoothstep(frame.entryRing.y, frame.entryRing.y + 0.028, r.y), ring == 0.0);
  let light = (1.02 + 2.84 * square(r.w)) * glint * distanceLight * edge * trace * form.light
    * smoothstep(0.05, 0.18, depth);
  let pixels = (0.52 + 0.66 * square(r.z) + 0.22 * (1.0 - smoothstep(0.25, 3.5, depth)))
    * clamp(frame.viewport.z / height, 0.68, 2.35);
  var output = projectGrain(corner, vec3f(position, max(0.06, depth)), pixels, light);
  output.tint = mix(vec3f(0.74, 0.40, 0.20), paleGold, 0.33 + 0.61 * square(r.z));
  return output;
}

// A Chladni plate for the first chapter: sand dances where the plate shakes and settles
// where the standing waves cancel, so the figure appears on its own. It lies on the second
// ring's plane, outside that ring, and moves exactly with the rings from the start, so it never
// covers that ring and leaves the frame with it.
struct SandParams {
  clock: vec4f, // Seconds since the first ring framed, step seconds, reseed flag, step count.
}

@group(1) @binding(0) var<storage, read_write> sandState: array<vec4f>; // Plate XY, velocity XY.
@group(1) @binding(1) var<uniform> sandParams: SandParams;
@group(1) @binding(2) var<storage, read> sandView: array<vec4f>;

// Plate units are the second ring's radius; the sand clings to that ring's outside and never enters it.
const plateInner = 1.0;
// No outer wall: the sand thins out past the first ring and fades, so the plate has no edge.
const plateFar = 2.8;

// Standing waves on the plate. Six tones of different kinds take over about every second; the
// figures ride the plate, so the sand spreads out with the ring.
fn plateAmplitude(p: vec2f, t: f32) -> f32 {
  let pi = 3.14159265;
  let q = 0.5 * p;
  let r = length(q);
  let a = atan2(q.y, q.x);
  // Round plate, four petals.
  let petals = cos(4.0 * a) * sin(3.0 * pi * r) + 0.8 * cos(2.0 * a + 0.6) * sin(4.5 * pi * r);
  // Round plate, a seven-pointed star.
  let star = cos(7.0 * a) * sin(4.0 * pi * r) + 0.75 * cos(3.0 * a - 0.4) * sin(6.0 * pi * r);
  // Square plate: the classic crossing grid.
  let grid = cos(3.0 * pi * q.x) * cos(5.0 * pi * q.y) - cos(5.0 * pi * q.x) * cos(3.0 * pi * q.y);
  // A spiral wave winding out from the disc.
  let spiral = sin(5.0 * a + 9.0 * r);
  // Three crossing waves: a honeycomb.
  let honeycomb = cos(4.0 * pi * q.x) + cos(4.0 * pi * (0.5 * q.x + 0.866 * q.y))
    + cos(4.0 * pi * (0.5 * q.x - 0.866 * q.y)) + 0.6;
  // Rings crossed by four arms.
  let cross = sin(6.0 * pi * r) * cos(2.0 * a) + 0.6 * sin(2.5 * pi * r) * cos(6.0 * a);
  // All six pass while there is still room around the second ring to see them.
  var wave = mix(petals, star, smoothstep(1.3, 1.5, t));
  wave = mix(wave, grid, smoothstep(2.2, 2.4, t));
  wave = mix(wave, spiral, smoothstep(3.1, 3.3, t));
  wave = mix(wave, honeycomb, smoothstep(4.0, 4.2, t));
  return mix(wave, cross, smoothstep(4.9, 5.1, t));
}

@compute @workgroup_size(64) fn sandStep(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= arrayLength(&sandState)) { return; }
  let key = f32(index);
  let seed = vec2f(key % 409.0, floor(key / 409.0));
  let clock = sandParams.clock;
  if (clock.z > 0.5) {
    // Pour most of the sand inside the ring and let the rest drift thinly beyond it.
    let angle = tau * hash(seed + vec2f(3.1, 7.7));
    let radius = mix(plateInner, plateFar, pow(hash(seed + vec2f(9.2, 1.3)), 1.45));
    sandState[index] = vec4f(vec2f(cos(angle), sin(angle)) * radius, 0.0, 0.0);
    return;
  }
  let state = sandState[index];
  let t = clock.x;
  let dt = clock.y;
  // The tone swells in, so the sand is seen dancing before the figure forms.
  let drive = smoothstep(0.15, 1.1, t);
  let amplitude = abs(plateAmplitude(state.xy, t)) * drive;
  let turn = tau * hash(seed + vec2f(clock.w * 0.1373, clock.w * 0.0719));
  var velocity = state.zw * pow(0.55, dt * 60.0) + vec2f(cos(turn), sin(turn)) * amplitude * 1.5;
  var position = state.xy + velocity * dt;
  let r = length(position);
  if (r > plateFar) {
    let normal = position / r;
    position = normal * plateFar;
    velocity = reflect(velocity, normal) * 0.5;
  } else if (r < plateInner) {
    let normal = position / max(r, 0.0001);
    position = normal * plateInner;
    velocity = reflect(velocity, normal) * 0.5;
  }
  sandState[index] = vec4f(position, velocity);
}

@vertex fn sandVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let state = sandView[index];
  let t = storyTime();
  if (t <= -0.25) { return hiddenGrain(corner); }
  let key = f32(index);
  let grain = hash(vec2f(key % 409.0, floor(key / 409.0)) + vec2f(5.5, 2.2));
  let depth = mediaPlaneDepth(1.0) + 0.03 * (grain - 0.5);
  if (depth < 0.05) {
    return hiddenGrain(corner);
  }
  let focal = 1.58;
  let position = vec2f(state.x / aspect(), state.y) * focal / depth;
  // The plate stays until the second ring carries it out of the frame.
  let appear = smoothstep(-0.25, 0.45, t);
  // Grains in flight catch the light; the settled figure glows where sand piles up.
  let flight = smoothstep(0.05, 0.6, length(state.zw));
  let clearRing = smoothstep(plateInner, plateInner + 0.06, length(state.xy));
  let fadeOut = 1.0 - smoothstep(1.5, 2.6, length(state.xy));
  // Once the tone sounds, sand that has come to rest on a nodal line glows a little more.
  let settled = (1.0 - flight) * smoothstep(0.15, 1.1, t);
  let light = (0.15 + 0.24 * square(grain) + 0.5 * flight + 0.32 * settled) * appear * clearRing * fadeOut
    * smoothstep(0.05, 0.2, depth);
  let pixels = (0.45 + 0.4 * grain) * grainScale();
  var output = projectGrain(corner, vec3f(position, depth), pixels, light);
  output.tint = mix(vec3f(0.74, 0.40, 0.20), paleGold, 0.4 + 0.5 * grain);
  return output;
}

// The second chapter: a faint network on the third ring's plane. Nodes light up one by one,
// then the near ones join with fine lines of grains, like pages linked into a web. It stays
// outside the third ring and inside the second, so it never meets the first chapter's sand,
// and leaves the frame with its ring.
override webNodes: u32 = 1u;
override webLinkGrains: u32 = 1u;
@group(1) @binding(3) var<storage, read> webView: array<vec4f>; // Nodes (XY, delay, grain), then links (node A, node B, delay, 0).

fn webNode(index: u32, t: f32) -> vec2f {
  let node = webView[index];
  let phase = node.w * tau;
  return node.xy + 0.018 * vec2f(sin(0.5 * t + phase), cos(0.4 * t + 1.7 * phase));
}

// The web lies on a tunnel wall just outside the third ring: the nearer to the rim a node sat
// in the flat layout, the nearer the camera it sits on the wall, so the links run toward the viewer.
const webDepthSpan = 0.9; // How far the wall runs toward the camera, in ring spacings.
const webWallRadius = 1.12;

fn webWall(point: vec2f) -> vec3f {
  let lane = 2.0 - webDepthSpan * (length(point) - 1.08) / 1.52;
  let depth = mediaPlaneDepth(lane);
  let flat = normalize(point) * webWallRadius * 1.58 / max(depth, 0.01);
  return vec3f(flat.x / aspect(), flat.y, depth);
}

@vertex fn webVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let homeDepth = mediaPlaneDepth(2.0);
  let hidden = hiddenGrain(corner);
  if (homeDepth < 0.05) {
    return hidden;
  }
  var point: vec2f;
  var light: f32;
  var size: f32;
  if (index < webNodes) {
    // A node switches on at its own moment as the chapter opens.
    point = webNode(index, t);
    let delay = webView[index].z;
    light = 2.2 * smoothstep(delay, delay + 0.5, t);
    size = 1.5;
  } else {
    // Grains along a link fill in from one end, so each line is seen being drawn.
    let grain = index - webNodes;
    let link = webView[webNodes + grain / webLinkGrains];
    let along = (f32(grain % webLinkGrains) + 0.5) / f32(webLinkGrains);
    let grow = smoothstep(link.z, link.z + 0.7, t);
    if (along > grow) {
      return hidden;
    }
    // Once drawn, a link draws lots every 1.1 s, and about one in ten carries a current: a spark
    // darts out along it from the node it grew from in 0.55 s, flickering and crackling sideways,
    // glowing behind it a moment, as on the second ring. The background grains are small and
    // faint, so a charged grain also swells, or the current is lost among the lines.
    let linkKey = f32(grain / webLinkGrains);
    let clock = max(0.0, t - link.z - 0.9) / 1.1 + hash(vec2f(linkKey, 3.7));
    let live = t > link.z + 0.9 && hash(vec2f(linkKey, floor(clock) + 0.5)) < 0.1;
    let runner = fract(clock) / 0.55;
    let spark = 12.0 * exp(-square((along - runner) / 0.06));
    let wake = 3.0 * step(along, runner) * exp(-3.0 * (runner - along));
    let charge = select(0.0, spark + wake, live);
    let flicker = 0.55 + 0.45 * hash(vec2f(floor(t * 40.0), linkKey));
    let crackle = (hash(vec2f(f32(grain), floor(t * 36.0))) - 0.5) * 0.035 * min(1.0, charge);
    let head = webNode(u32(link.x), t);
    let tail = webNode(u32(link.y), t);
    let across = vec2f(head.y - tail.y, tail.x - head.x) / max(length(tail - head), 0.001);
    point = mix(head, tail, along) + across * crackle;
    light = 0.8 * (0.6 + 0.4 * sin(along * 3.14159265)) + charge * flicker;
    size = 0.7 + 1.6 * min(1.0, 0.25 * charge);
  }
  let wall = webWall(point);
  let depth = wall.z;
  // Measured against the third ring's plane: only inside the second ring while it is on screen.
  let reach = webWallRadius * homeDepth / max(depth, 0.01);
  let nextDepth = mediaPlaneDepth(1.0);
  let limit = select(100.0, 0.97 * homeDepth / nextDepth, nextDepth > 0.08);
  let insideNext = 1.0 - smoothstep(limit - 0.12, limit, reach);
  let fadeOut = 1.0 - smoothstep(2.2, 2.6, length(point));
  let position = wall.xy;
  let strength = light * insideNext * fadeOut * smoothstep(0.05, 0.2, depth);
  let pixels = size * grainScale();
  var output = projectGrain(corner, vec3f(position, depth), pixels, strength);
  output.tint = paleGold;
  return output;
}

// The third chapter: two balls of light, their trails and the pixel sparks of their bounces,
// laid out by the page. Each cell is a four-by-four patch of grains: tight for a ball, square
// for a spark. It leaves the frame with the fourth ring.
@group(1) @binding(4) var<storage, read> playView: array<vec4f>; // Cell XY, light, cell size.

// Like the web, the band lies on a tunnel wall: its inner edge far down the tunnel and its outer
// edge near the camera, so the balls bounce toward the viewer and away again.
const playDepthSpan = 0.9; // How far the wall runs toward the camera, in ring spacings.
const playWallRadius = 1.1;

fn playWall(point: vec2f) -> vec3f {
  let lane = 3.0 - playDepthSpan * (length(point) - 1.08) / 0.47;
  let depth = mediaPlaneDepth(lane);
  let flat = normalize(point) * playWallRadius * 1.58 / max(depth, 0.01);
  return vec3f(flat.x / aspect(), flat.y, depth);
}

@vertex fn playVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let homeDepth = mediaPlaneDepth(3.0);
  let hidden = hiddenGrain(corner);
  let cell = playView[index / 16u];
  if (homeDepth < 0.05 || cell.z <= 0.0) {
    return hidden;
  }
  let speck = index % 16u;
  let offset = (vec2f(f32(speck % 4u), f32(speck / 4u)) - 1.5) * cell.w * 0.22;
  let point = cell.xy + offset;
  let wall = playWall(point);
  let depth = wall.z;
  // Measured against the fourth ring's plane: only inside the third ring while it is on screen.
  let reach = playWallRadius * homeDepth / max(depth, 0.01);
  let nextDepth = mediaPlaneDepth(2.0);
  let limit = select(100.0, 0.97 * homeDepth / nextDepth, nextDepth > 0.08);
  let insideNext = 1.0 - smoothstep(limit - 0.08, limit, reach);
  let strength = 2.2 * cell.z * insideNext * smoothstep(0.05, 0.2, depth);
  // Nearer pixels read larger, as they would on a wall coming toward the camera.
  let nearer = clamp(homeDepth / max(depth, 0.01), 1.0, 2.5);
  let position = wall.xy;
  let pixels = 2.0 * nearer * grainScale();
  var output = projectGrain(corner, vec3f(position, depth), pixels, strength);
  output.tint = mix(gold, paleGold, 0.55);
  return output;
}

// The fourth chapter, a rest: faint dust on the disc and around it drifts down onto the
// disc's groove rings, carried on past its rim, and settles into neat circles that turn slowly
// with the record. It is measured from the disc's own rim, so it grows with the disc as the
// camera comes in. The words, the fifth ring and everything past the fourth ring stay clear.
const restSpacing = 0.12; // Ring spacing in disc radii.
const pulseSpeed = 1.2; // How fast a pulse runs outward, in disc radii a second.
const restDepthSpan = 1.6; // How far the wall runs toward the camera, in ring spacings.
const restRails = 24.0; // Lines running along the wall, evenly round the tunnel.
const restWallRadius = 1.12;

// Like the web and the games, the dust lies on the tunnel wall: a grain's radius in disc radii
// becomes how far it sits from the fourth ring toward the camera, so the groove rings become hoops
// around the tunnel and a pulse running outward runs along the wall toward the viewer.
fn restWall(direction: vec2f, radius: f32) -> vec3f {
  let lane = 4.0 - restDepthSpan * (radius - 1.08) / 0.72;
  let depth = mediaPlaneDepth(lane);
  let flat = direction * restWallRadius * 1.58 / max(depth, 0.01);
  return vec3f(flat.x / aspect(), flat.y, depth);
}

@vertex fn restVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let key = f32(index);
  let seed = vec2f(key % 211.0, floor(key / 211.0)) + vec2f(17.3, 4.1);
  let roll = vec4f(hash(seed), hash(seed + vec2f(3.7, 9.1)), hash(seed + vec2f(8.2, 1.9)), hash(seed + vec2f(5.5, 6.6)));
  // Each grain wanders a little, then settles onto the nearest groove ring at its own moment.
  let start = mix(1.08, 1.8, sqrt(roll.x));
  let groove = round(start / restSpacing) * restSpacing;
  // Each finished line of digits sends a pulse of light out from the rim. The dust stays
  // scattered until the first pulse reaches it, then settles onto its ring: the code tidies it.
  let reached = codeRingDone(0u) + (start - 1.0) / pulseSpeed;
  let settle = smoothstep(reached, reached + 1.2, t);
  var flash = 0.0;
  for (var k = 0u; k < codeRings; k++) {
    let born = codeRingDone(k);
    let front = 1.0 + pulseSpeed * (t - born);
    flash += step(born, t) * exp(-square((start - front) / 0.04)) * (1.0 - smoothstep(born + 1.3, born + 1.9, t));
  }
  let wander = 0.13 * sin(0.9 * t + tau * roll.w) * (1.0 - settle);
  // Seen straight down the tunnel, hoops alone look like flat rings. Some dust settles instead onto
  // rails running along the wall, so hoops and rails draw the cylinder as a grid in perspective.
  let onRail = roll.z < 0.4;
  let drift = 0.03 * t;
  let loose = tau * roll.y + 0.1 * sin(0.7 * t + tau * roll.z);
  let railAngle = round(tau * roll.y / (tau / restRails)) * (tau / restRails);
  let radius = select(mix(start + wander, groove, settle), start + wander, onRail);
  let angle = drift + select(mix(loose, tau * roll.y, settle), mix(loose, railAngle, settle), onRail);
  let direction = vec2f(cos(angle), sin(angle));
  let wall = restWall(direction, radius);
  if (wall.z < 0.06) {
    return hiddenGrain(corner);
  }
  // Fade where the wall passes the camera.
  let near = smoothstep(0.06, 0.4, wall.z);
  let appear = smoothstep(11.8, 12.6, t) * (1.0 - smoothstep(16.0, 16.8, t));
  // A rest: the hoops stay faint and thin out toward the camera end of the wall.
  let thin = 1.0 - 0.6 * smoothstep(1.3, 1.8, start);
  let light = 2.1 * (0.2 + 0.4 * settle + 2.0 * flash) * thin * near * appear;
  let pixels = 0.8 * grainScale();
  var output = projectGrain(corner, wall, pixels, light);
  output.tint = mix(vec3f(0.74, 0.40, 0.20), paleGold, 0.5 + 0.5 * roll.w);
  return output;
}

// On the disc itself, ones and zeros are written along the groove rings, the outermost ring
// first, like a record being cut. Each digit is a three-by-five pixel glyph made of grains; a
// freshly written digit glows for a moment. The rings open on both
// sides of the words: every ring is an upper and a lower half circle of whole digits, their ends level
// with the top and bottom of the words. All rings hold the same number, so digits also line up as spokes.
const codeRings = 4u; // Only the outer four grooves, so the disc keeps some room.
const codeDot = 0.012; // Glyph pixel spacing, in disc radii.

fn codeRing(k: u32) -> f32 {
  return 0.94 - 0.078 * f32(k);
}

const codeArcDigits = 39u; // Odd, so one digit stands exactly at the top and one at the bottom.
const codeHalfWidth = 0.018; // Half a digit, in disc radii.
const codePitch = 0.045; // The closest two digits may stand, in disc radii.

fn codeCount(k: u32) -> u32 {
  return 2u * codeArcDigits;
}

const codeWriteSeconds = 3.0;

// When the digits of groove ring k are finished, and with it the pulse it sends out.
fn codeRingDone(k: u32) -> f32 {
  var total = 0u;
  var done = 0u;
  for (var ring = 0u; ring < codeRings; ring++) {
    total += codeCount(ring);
    if (ring <= k) {
      done += codeCount(ring);
    }
  }
  return 12.2 + codeWriteSeconds * f32(done) / f32(total);
}

@vertex fn codeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let hidden = hiddenGrain(corner);
  let glyph = index / 15u;
  let pixel = index % 15u;
  var total = 0u;
  var ring = codeRings;
  var slot = glyph;
  for (var k = 0u; k < codeRings; k++) {
    let count = codeCount(k);
    total += count;
    if (ring == codeRings) {
      if (slot < count) {
        ring = k;
      } else {
        slot -= count;
      }
    }
  }
  if (ring == codeRings) {
    return hidden;
  }
  // Glyph bits, row by row from the top, three columns each: a zero, then a one.
  let isOne = hash(vec2f(f32(glyph), 7.1)) < 0.5;
  let mask = select(31599u, 29850u, isOne);
  if (((mask >> pixel) & 1u) == 0u) {
    return hidden;
  }
  let written = 12.2 + codeWriteSeconds * f32(glyph) / f32(total);
  let appear = smoothstep(written, written + 0.12, t) * (1.0 - smoothstep(16.0, 16.8, t));
  let fresh = 1.0 - smoothstep(written, written + 0.7, t);
  // Clockwise: the upper arc from left to right, then the lower one back. Every ring ends at the same
  // height, the edge of the words' letters, and the arcs hold still so no digit drifts across it.
  let disc = discOnScreen();
  let discReach = disc.z;
  let reachPx = discReach * 0.5 * frame.media.w;
  let opening = clamp(frame.globeTouch.w / reachPx, 0.06, 0.4);
  let edge = asin((opening + codeHalfWidth) / codeRing(ring));
  // Two lines of words shorten the arcs; a ring whose digits would then run together is left out.
  if (codeRing(ring) * (0.5 * tau - 2.0 * edge) / f32(codeArcDigits - 1u) < codePitch) {
    return hidden;
  }
  let along01 = f32(slot % codeArcDigits) / f32(codeArcDigits - 1u);
  let angle = 0.5 * tau * (1.0 - f32(slot / codeArcDigits)) - mix(edge, 0.5 * tau - edge, along01);
  let radial = vec2f(cos(angle), sin(angle));
  let along = vec2f(radial.y, -radial.x);
  let column = f32(pixel % 3u) - 1.0;
  let row = 2.0 - f32(pixel / 3u);
  let p = radial * codeRing(ring) + (along * column + radial * row) * codeDot;
  // A ring shows whole or not at all: the words, in CSS pixels, have to fit inside it. The outer two
  // always show; where the words are wider than the disc, whole digits step aside and none is cut.
  let inner = (codeRing(ring) - 3.0 * codeDot) * reachPx;
  let halfWords = frame.entryRing.w + 3.0;
  let fits = smoothstep(halfWords - 4.0, halfWords, inner);
  let center = radial * codeRing(ring) * reachPx;
  let fontPx = clamp(min(0.036 * frame.media.z, 0.056 * frame.media.w), 28.0, 52.0);
  let aside = step(fontPx, abs(center.y)) + step(halfWords + 4.0 * codeDot * reachPx, abs(center.x));
  let clearWords = max(fits, select(0.0, min(1.0, aside), ring < 2u));
  let position = disc.xy + vec2f(p.x * discReach / aspect(), p.y * discReach);
  let light = (2.4 + 3.0 * fresh) * appear * clearWords;
  let pixels = 1.0 * grainScale();
  var output = projectGrain(corner, vec3f(position, 0.5), pixels, light);
  output.tint = paleGold;
  return output;
}

// A faint field of cool stars on a cylinder around the path, outside every ring, riding the
// same plane clock as the rings so they stream past at ring speed. They stay a step behind the
// chapters: dimmer through the fourth chapter's rest, with short streaks at the entry and finale.
const starTint = vec3f(0.78, 0.84, 0.96);

@vertex fn starVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let hidden = hiddenGrain(corner);
  let star = f32(index / 4u);
  let tail = f32(index % 4u);
  let seed = vec2f(star % 173.0, floor(star / 173.0)) + vec2f(2.3, 8.9);
  let roll = vec4f(hash(seed), hash(seed + vec2f(4.1, 1.3)), hash(seed + vec2f(7.7, 3.9)), hash(seed + vec2f(1.9, 6.2)));
  // Only the film's speed-up streaks the stars; the entrance keeps them still and quiet.
  let rest = smoothstep(11.6, 12.4, t) * (1.0 - smoothstep(16.0, 16.8, t));
  // Dimmer through the web too, so the network has the space to itself.
  let web = smoothstep(3.6, 4.4, t) * (1.0 - smoothstep(7.6, 8.4, t));
  // Spread along the whole journey; the tail trails toward the far end.
  let lane = mix(-1.0, 6.5, roll.x) + tail * 0.006;
  let depth = mediaPlaneDepth(lane);
  if (depth < 0.06) {
    return hidden;
  }
  let angle = tau * roll.y;
  let point = vec2f(cos(angle), sin(angle)) * mix(1.9, 3.6, roll.z);
  let focal = 1.58;
  let position = vec2f(point.x / aspect(), point.y) * focal / depth;
  let near = smoothstep(0.06, 0.4, depth) * (1.0 - smoothstep(4.0, 9.0, depth));
  // Most stars are faint specks and a few are clear, as in a quiet night sky.
  let glow = 0.15 + 0.85 * roll.w * roll.w * roll.w;
  // A star is a single speck, never streaked: the film rings already carry the speed at the end.
  let trail = select(0.0, 1.0, tail == 0.0);
  let light = 2.4 * glow * trail * (1.0 - 0.3 * max(rest, web)) * near * (1.0 - 0.22 * tail);
  let pixels = 1.1 * grainScale();
  var output = projectGrain(corner, vec3f(position, depth), pixels, light);
  output.tint = starTint;
  return output;
}

// The fifth chapter, video: four strips of film run down the tunnel wall past the last ring, each
// frame an afterimage of an earlier chapter in turn (sand, web, balls, digits). The film speeds
// up until its frames smear into streaks of light just before the signature. Grains sit on a grid
// that is even in screen radius, so the far and near ends of the wall read alike. The strips sit
// at uneven angles, all off the horizontal so the centred words stay clear, and each starts at
// its own distance and runs at its own pace so the frames never march in step.
const filmStrips = 4u;
const filmAngles = array<f32, 4>(1.08, 2.24, 4.12, 5.32);
const filmInset = array<f32, 4>(0.0, 0.16, 0.06, 0.24); // Extra screen radius before a strip starts.
const filmPace = array<f32, 4>(1.0, 0.82, 1.16, 0.93);
const filmAcross = 64u;
const filmAlong = 240u;
const filmRadius = 1.25;
const filmHalfAngle = 0.15;
const filmFrameLength = 0.3; // World units along the tunnel per frame.

fn filmRamp(t: f32) -> f32 {
  return clamp((t - 17.4) / 2.0, 0.0, 1.0);
}

// Frames passed so far: slow at first, then sixteen frames a second as the streaks form.
fn filmScroll(t: f32) -> f32 {
  let ramp = filmRamp(t);
  return 0.7 * max(0.0, t - 16.0) + 32.0 * ramp * ramp * ramp / 3.0 + 16.0 * max(0.0, t - 19.4);
}

fn filmSpeed(t: f32) -> f32 {
  return 0.7 + 16.0 * square(filmRamp(t));
}

fn segmentDistance(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let ab = b - a;
  let h = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  return length(p - a - ab * h);
}

fn filmNode(seed: vec2f, i: u32) -> vec2f {
  return (vec2f(hash(seed + vec2f(f32(i), 1.1)), hash(seed + vec2f(f32(i), 5.3))) * 2.0 - 1.0) * 0.72;
}

// One frame's picture, with p across the frame in [-1, 1].
fn filmImage(p: vec2f, frameIndex: f32) -> f32 {
  let kind = u32(frameIndex - 4.0 * floor(frameIndex / 4.0));
  let seed = vec2f(frameIndex, 3.7);
  if (kind == 0u) {
    // Sand: a Chladni figure.
    let n = 2.0 + floor(3.0 * hash(seed));
    let m = n + 1.0;
    let q = (p + 1.0) * 0.25 * tau;
    let c = cos(n * q.x) * cos(m * q.y) - cos(m * q.x) * cos(n * q.y);
    return 1.0 - smoothstep(0.12, 0.28, abs(c));
  }
  if (kind == 1u) {
    // Web: five nodes joined in a loop.
    var light = 0.0;
    for (var i = 0u; i < 5u; i++) {
      let a = filmNode(seed, i);
      let b = filmNode(seed, (i + 1u) % 5u);
      light = max(light, 1.0 - smoothstep(0.13, 0.19, length(p - a)));
      light = max(light, 0.7 * (1.0 - smoothstep(0.04, 0.07, segmentDistance(p, a, b))));
    }
    return light;
  }
  if (kind == 2u) {
    // Balls: two lights with fading trails.
    var light = 0.0;
    for (var ball = 0u; ball < 2u; ball++) {
      let key = seed + vec2f(f32(ball), 0.0);
      let head = (vec2f(hash(key + vec2f(9.1, 0.4)), hash(key + vec2f(2.7, 6.6))) * 2.0 - 1.0) * 0.6;
      let heading = tau * hash(key + vec2f(4.4, 8.2));
      let back = -vec2f(cos(heading), sin(heading));
      light = max(light, 1.0 - smoothstep(0.2, 0.26, length(p - head)));
      for (var k = 1u; k < 3u; k++) {
        let trail = head + back * 0.3 * f32(k);
        light = max(light, (1.0 - 0.3 * f32(k)) * (1.0 - smoothstep(0.07, 0.11, length(p - trail))));
      }
    }
    return light;
  }
  // Digits: four ones and zeros in the code chapter's font.
  let column4 = clamp(floor((p.x + 1.0) * 2.0), 0.0, 3.0);
  let local = vec2f((p.x + 1.0) * 2.0 - column4, (0.6 - p.y) / 1.2);
  if (local.y < 0.0 || local.y >= 1.0 || local.x < 0.15 || local.x >= 0.85) {
    return 0.0;
  }
  let column = min(2u, u32((local.x - 0.15) / 0.7 * 3.0));
  let row = min(4u, u32(local.y * 5.0));
  let isOne = hash(seed + vec2f(column4, 0.0)) < 0.5;
  let mask = select(31599u, 29850u, isOne);
  return f32((mask >> (row * 3u + column)) & 1u);
}

@vertex fn filmVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let hidden = hiddenGrain(corner);
  let show = smoothstep(16.0, 16.8, t) * (1.0 - smoothstep(19.4, 19.95, t));
  if (show <= 0.0) {
    return hidden;
  }
  let strip = index / (filmAcross * filmAlong);
  let cell = index % (filmAcross * filmAlong);
  let across = f32(cell % filmAcross);
  let along = f32(cell / filmAcross);
  let focal = 1.58;
  // Even steps in screen radius, from just outside the disc's rim out past the corners.
  let disc = discOnScreen();
  let inner = max(0.36, 1.04 * disc.z) + filmInset[strip];
  let screenRadius = mix(inner, 2.2, (along + 0.5) / f32(filmAlong));
  let depth = filmRadius * focal / screenRadius;
  let u = (across + 0.5) / f32(filmAcross) * 2.0 - 1.0;
  let stripAngle = filmAngles[strip];
  let angle = stripAngle + u * filmHalfAngle;
  // Fixed to the tunnel, so the camera flies past it, and running toward the camera as well.
  let world = depth - mediaBaseDepth(0.0);
  let pace = filmPace[strip];
  let smear = hash(vec2f(f32(index), 0.7)) * filmSpeed(t) * pace * 0.05;
  let v = world / filmFrameLength + filmScroll(t) * pace + 0.37 * f32(strip) - smear;
  var light = 0.0;
  if (abs(u) > 0.78) {
    // The edge of the film, with its sprocket holes.
    let hole = abs(u) > 0.84 && abs(u) < 0.94 && abs(fract(v * 4.0) - 0.5) < 0.2;
    light = select(0.15, 0.0, hole);
  } else if (abs(u) < 0.7) {
    let f = fract(v);
    if (f > 0.06 && f < 0.94) {
      light = 0.04 + filmImage(vec2f(u / 0.7, (f - 0.5) / 0.44), floor(v));
    }
  }
  if (light <= 0.0) {
    return hidden;
  }
  let ramp = filmRamp(t);
  let far = smoothstep(inner, inner + 0.2, screenRadius);
  // Behind the film rings, the strips stay in the background.
  let strength = 1.3 * light * (1.0 + 1.4 * ramp) * far * show * mix(1.0, projector(), 0.8);
  let position = vec2f(cos(angle) / aspect(), sin(angle)) * screenRadius;
  let pixels = (0.8 + 0.6 * screenRadius) * grainScale();
  var output = projectGrain(corner, vec3f(position, depth), pixels, strength);
  output.tint = select(gold, paleGold, abs(u) < 0.7);
  return output;
}

// Each story line is also drawn in grains: they leave the line's own ring, swing in and land on
// the lettering as the crisp words clear, glow faintly while the line is read, then scatter
// outward with the ring as it passes the viewer. The words stay in the page, so they remain
// crisp and readable; the grains only carry them in and out.
@group(1) @binding(6) var<storage, read> lineView: array<vec4f>; // Five line frames (centre in clip space, width and height scale), five entrances (which way letters come in, or none; one em in clip space), then targets (offset from the centre, line, and 1 plus its landing time from the line's first frame).
override lineCopies: u32;
const storyLines = 5u;

// Where a letter is on its way in, from its settled place, in em (y up), at a time since it set out. One way
// for each ring, with the heights, times and easing, cubic-bezier(.3, 0, .4, 1), of its entrance in styles.css.
fn entranceEase(x: f32) -> f32 {
  var s = x;
  for (var i = 0; i < 4; i++) {
    let r = 1.0 - s;
    let error = 0.9 * r * r * s + 1.2 * r * s * s + s * s * s - x;
    s = clamp(s - error / max(0.2, 0.9 * r * r + 0.6 * r * s + 1.8 * s * s), 0.0, 1.0);
  }
  return s * s * (3.0 - 2.0 * s);
}

fn keyed(share: f32, at: array<f32, 8>, values: array<f32, 8>) -> f32 {
  var times = at;
  var heights = values;
  let now = clamp(share, 0.0, 1.0);
  var key = 0u;
  for (var i = 1u; i < 7u; i++) { if (now >= times[i]) { key = i; } }
  let x = clamp((now - times[key]) / max(0.0001, times[key + 1u] - times[key]), 0.0, 1.0);
  return mix(heights[key], heights[key + 1u], entranceEase(x));
}

const stringAt = array<f32, 8>(0.0, 0.22, 0.42, 0.62, 0.80, 1.0, 1.0, 1.0);
const stringSwing = array<f32, 8>(0.42, 0.17, 0.27, 0.08, 0.13, 0.0, 0.0, 0.0);
const bounceAt = array<f32, 8>(0.0, 0.40, 0.58, 0.74, 0.87, 1.0, 1.0, 1.0);
const bounceHeight = array<f32, 8>(1.1, 0.0, 0.28, 0.0, 0.08, 0.0, 0.0, 0.0);
fn letterShift(entrance: u32, since: f32, letter: f32, phase: f32) -> vec2f {
  // Every grain swings on its own, so together they fill the same narrowing blur as the letter.
  if (entrance == 1u) { return vec2f(0.0, sin(tau * (phase + 3.0 * since)) * keyed(since / 2.4, stringAt, stringSwing)); }
  if (entrance == 2u) {
    let angle = letter * 2.399963;
    let reach = 0.6 + 0.5 * ((letter * 7.0) % 5.0) / 4.0;
    return vec2f(cos(angle), -sin(angle)) * reach * 1.9 * (1.0 - entranceEase(clamp(since / 1.25, 0.0, 1.0)));
  }
  if (entrance == 3u) { return vec2f(0.0, keyed(since / 0.8, bounceAt, bounceHeight)); }
  return vec2f(0.0); // Typed letters appear where they belong, and the last line grows as a whole.
}

@vertex fn lineVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = openingTime();
  let hidden = hiddenGrain(corner);
  let goal = lineView[2u * storyLines + index / lineCopies];
  if (goal.w <= 0.0) {
    return hidden;
  }
  let line = u32(goal.z) % 8u;
  let letter = floor(goal.z / 8.0);
  let shape = lineView[line];
  let seed = vec2f(f32(index % 383u), f32(index / 383u)) + vec2f(2.9, 7.3);
  let roll = vec4f(hash(seed), hash(seed + vec2f(5.1, 1.7)), hash(seed + vec2f(9.3, 4.4)), hash(seed + vec2f(3.6, 8.8)));
  // The line shows from its ring's framing plus 0.6 s until 0.55 s before the next ring.
  // Grains that belong to a letter join it as it sets out and then move as it does.
  let entrance = lineView[storyLines + line];
  let carried = entrance.x > 0.5;
  let letterStart = f32(line) * ringPassSeconds + 0.6 + (goal.w - 1.0);
  let landed = letterStart + 0.12 * roll.w + select(0.0, 0.10, carried);
  let start = landed - 0.75 - 0.35 * roll.x;
  let leave = f32(line) * ringPassSeconds + ringPassSeconds - 0.55;
  let travel = clamp((t - start) / (landed - start), 0.0, 1.0);
  // Letters turn to dust one after another, 55 ms apart, as they fade in the page.
  let depart = leave + select(0.25 * roll.x, letter * 0.055, carried) + 0.45 * roll.z;
  let gone = clamp((t - depart) / (0.75 + 0.55 * roll.w), 0.0, 1.0);
  if (travel <= 0.0 || gone >= 1.0 || (index % lineCopies >= 2u && t < leave)) {
    return hidden;
  }
  let ratio = aspect();
  // Leave from the ring itself, which sits at its framing size as the line begins.
  let ringReach = 1.58 / max(0.06, mediaPlaneDepth(f32(line)));
  let angle0 = tau * roll.y;
  let source = vec2f(cos(angle0), sin(angle0)) * ringReach * (1.0 + 0.08 * (roll.z - 0.5));
  let shift = letterShift(u32(entrance.x), t - letterStart, letter, roll.y) * entrance.y;
  let landing = vec2f((shape.x + goal.x * shape.z) * ratio + shift.x * shape.z, shape.y + (goal.y + shift.y) * shape.w)
    + (vec2f(roll.z, roll.w) - 0.5) * 0.003;
  let ease = travel * travel * (3.0 - 2.0 * travel);
  let swirl = 0.5 * sin(0.5 * tau * ease);
  // Each grain slips off its stroke, turns in the air and drifts outward, the way the ring passes the viewer.
  let outward = normalize(landing + vec2f(0.0001, 0.0)) * (0.3 + 0.7 * roll.y);
  let parting = 0.42 * gone * sqrt(gone);
  let curl = tau * roll.x + 5.0 * landing.x + 4.0 * gone;
  let waft = vec2f(cos(curl), 0.5 + sin(curl)) * 0.085 * gone * (0.4 + roll.w);
  let point = landing + rotate(source - landing, swirl) * (1.0 - ease) + outward * parting + waft;
  let flying = 1.0 - step(1.0, travel);
  let fresh = (1.0 - smoothstep(landed, landed + 0.6, t)) * (1.0 - flying);
  let shimmer = 0.75 + 0.25 * sin(3.0 * t + tau * roll.x);
  let resting = 0.32 * shimmer * (1.0 - flying);
  // As its letter fades a grain takes over its light, then goes out in the air.
  let dust = smoothstep(leave, leave + 0.35, t) * smoothstep(depart - 0.25, depart + 0.1, t);
  let lamp = select(1.0, projector(), entrance.x > 4.5);
  let light = lamp * (1.2 * flying + 1.4 * fresh + resting + 2.4 * dust) * (1.0 - gone) * smoothstep(0.0, 0.1, travel);
  let pixels = (0.75 + 0.55 * dust * roll.y) * grainScale();
  var output = projectGrain(corner, vec3f(point.x / ratio, point.y, 0.5), pixels, light);
  output.tint = paleGold;
  return output;
}

// The finale: the film's light gathers into the signature. Each grain leaves a point on one of the
// film strips, swings inward on a short curve and lands on a point sampled from the signature's
// own lettering just as the words appear, flashes, then lingers under them as an afterglow.
@group(1) @binding(5) var<storage, read> wordView: array<vec4f>; // Target in clip space, in use.
override wordCopies: u32;

@vertex fn wordVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  let corner = stripCorner(vertex);
  let t = storyTime();
  let hidden = hiddenGrain(corner);
  let goal = wordView[index / wordCopies];
  if (goal.z <= 0.0) {
    return hidden;
  }
  let seed = vec2f(f32(index % 409u), f32(index / 409u)) + vec2f(5.3, 1.7);
  let roll = vec4f(hash(seed), hash(seed + vec2f(3.1, 7.7)), hash(seed + vec2f(8.4, 2.2)), hash(seed + vec2f(6.6, 9.9)));
  // Sets out only once the last line has gone, so the name never gathers on top of it.
  let start = 20.1 + 0.4 * roll.x;
  let landed = start + 0.75 + 0.25 * roll.w;
  let travel = clamp((t - start) / (landed - start), 0.0, 1.0);
  // Hand over to the crisp name as it comes in, rather than glittering over it.
  let fade = 1.0 - smoothstep(21.6, 22.4, t);
  if (travel <= 0.0 || fade <= 0.0) {
    return hidden;
  }
  let ratio = aspect();
  let strip = min(filmStrips - 1u, u32(roll.y * f32(filmStrips)));
  let angle0 = filmAngles[strip] + (2.0 * roll.z - 1.0) * filmHalfAngle;
  let disc = discOnScreen();
  let inner = max(0.36, 1.04 * disc.z);
  let source = vec2f(cos(angle0), sin(angle0)) * mix(inner, 1.5, roll.w);
  // Copies of one target spread a hair apart, so a stroke reads as a line of light.
  let landing = vec2f(goal.x * ratio, goal.y) + (vec2f(roll.z, roll.x) - 0.5) * 0.006;
  let ease = travel * travel * (3.0 - 2.0 * travel);
  let swirl = 0.6 * sin(0.5 * tau * ease);
  let settled = max(0.0, t - landed);
  let drift = vec2f(cos(tau * roll.y), sin(tau * roll.y)) * 0.006 * settled;
  let point = landing + rotate(source - landing, swirl) * (1.0 - ease) + drift;
  let fresh = 1.0 - smoothstep(landed, landed + 0.5, t);
  let flying = 1.0 - step(1.0, travel);
  let light = (0.8 + 1.6 * flying + 2.2 * fresh * (1.0 - flying)) * fade * smoothstep(0.0, 0.08, travel);
  let pixels = (0.8 + 0.4 * flying) * grainScale();
  var output = projectGrain(corner, vec3f(point.x / ratio, point.y, 0.5), pixels, light);
  output.tint = paleGold;
  return output;
}

fn cardEdgeWorld(tile: vec4f, motion: vec4f, angle: f32, drift: f32, lift: f32) -> vec3f {
  let direction = vec2f(cos(angle), sin(angle));
  let edge = direction / max(abs(direction.x), abs(direction.y));
  let inner = 1.0 - 2.0 * tileCorner(motion.z);
  let corner = max(abs(edge) - inner, vec2f(0.0));
  let rounded = sign(edge) * (min(abs(edge), inner) + corner / max(1.0, length(corner / (1.0 - inner))));
  let outward = normalize(direction / frame.deck.yz);
  let local = rounded * frame.deck.yz * motion.y + outward * drift;
  let xz = tile.xy + rotate(local, tile.z);
  return vec3f(xz.x, topY + 0.075 * motion.x + lift, xz.y);
}

fn routeAngle(progress: f32, side: f32) -> f32 {
  return -0.5 * 3.14159265 + side * 3.14159265 * progress;
}

fn routeInfluence(distance: f32) -> f32 {
  return frame.deckPointer.z * (1.0 - smoothstep(22.0, 182.0, distance));
}

fn routeFocus(distance: f32) -> f32 {
  return frame.deckPointer.z * (1.0 - smoothstep(6.0, 64.0, distance));
}

fn routeFalloff(distance: f32) -> f32 {
  return mix(1.0, 0.12, smoothstep(0.08, 1.0, abs(distance)));
}

fn edgePull(point: vec3f, progress: f32, cssToClip: vec2f) -> vec3f {
  let delta = frame.deckPointer.xy - point.xy;
  let influence = routeInfluence(length(delta / cssToClip));
  let freeSpan = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  return vec3f(point.xy + delta * influence * freeSpan * 0.2964, point.z);
}

// Every eighth circulating grain is uniformly spaced. Both branches carry 150
// of these per route unit, so a passing grain can be located without a readback.
const streamSpeed = 0.46;
fn streamPosition(tile: vec4f, hover: vec4f, progress: f32, side: f32, cssToClip: vec2f) -> vec3f {
  let position = cardEdgeWorld(tile, hover, routeAngle(progress, side), 0.013, 0.011);
  return edgePull(project(position), progress, cssToClip);
}

fn movingSource(slot: u32, exitAngle: f32, cssToClip: vec2f) -> vec3f {
  let side = select(-1.0, 1.0, cos(exitAngle) >= 0.0);
  let lane = select(0.75, 0.25, side > 0.0);
  let entry = acos(clamp(-sin(exitAngle), -1.0, 1.0)) * (4.0 / tau);
  let travel = (frame.viewport.x - frame.edgeRelease.w) * streamSpeed;
  // Follow the departing group, handing off to the next grains on long holds.
  let desired = clamp(entry + 0.145 * (1.0 - exp(-travel / 0.145)), 0.008, 1.992);
  let advance = frame.viewport.x * streamSpeed;
  let rank = round((desired - advance) * 150.0 - lane);
  let segment = (rank + lane) / 150.0 + advance;
  return streamPosition(frame.deckTiles[slot], frame.tileHover[slot], segment * 0.5, side, cssToClip);
}

fn routeSeed(index: u32) -> vec2f {
  return vec2f(f32(index % 4093u), f32(index / 4093u) + 3.2);
}

// The hit strand and the ordinary connection use the same moving points,
// including hover displacement, the curved bridge and its pointer bend.
fn gapGrain(slot: u32, along: f32, seed: vec2f, drift: f32, lift: f32, cssToClip: vec2f) -> vec4f {
  let tile = frame.deckTiles[slot];
  let hover = frame.tileHover[slot];
  let nextTile = frame.deckTiles[slot + 1u];
  let nextHover = frame.tileHover[slot + 1u];
  let a = tile.z;
  let b = nextTile.z;
  let start = tile.xy + vec2f(-sin(a), cos(a)) * frame.deck.z * hover.y;
  let end = nextTile.xy - vec2f(-sin(b), cos(b)) * frame.deck.z * nextHover.y;
  let wave = sin(3.14159265 * along);
  let curve = along * along * (3.0 - 2.0 * along);
  let separation = end - start;
  let normal = vec2f(separation.y, -separation.x) / max(length(separation), 0.001);
  let sample = 2.0 * hash(seed + vec2f(12.9, 47.8)) - 1.0;
  let spread = sign(sample) * square(square(sample));
  let drawIn = hover.x * square(1.0 - along) + nextHover.x * square(along);
  let width = (0.13 + wave * 0.15) * (1.0 + 0.65 * drawIn);
  let xz = mix(start, end, vec2f(curve, along)) + normal * spread * width;
  let y = topY + 0.075 * mix(hover.x, nextHover.x, along)
      + 0.022 + wave * (0.033 + 0.057 * hash(seed + vec2f(2.8, 9.5)));
  let ends = min(along, 1.0 - along);
  let join = mix(cardEdgeWorld(tile, hover, tau * 0.25, drift, lift),
      cardEdgeWorld(nextTile, nextHover, -tau * 0.25, drift, lift), along);
  var point = project(mix(join, vec3f(xz.x, y, xz.y), smoothstep(0.0, 0.042, ends)));
  let toPointer = (frame.deckPointer.xy - point.xy) / cssToClip;
  let distance = length(toPointer);
  let influence = routeInfluence(distance);
  let core = routeFocus(distance);
  let bend = (toPointer * 0.60 + vec2f(-toPointer.y, toPointer.x) * spread * 0.175)
      * influence * smoothstep(0.0, 0.12, ends) * (0.56 + 0.44 * wave);
  point = vec3f(point.xy + bend * cssToClip, point.z);
  let pathFade = smoothstep(0.02, 0.14, along) * (1.0 - smoothstep(0.85, 1.0, along));
  let onScreen = 1.0 - smoothstep(1.12, 1.50, abs(mix(hover.z, nextHover.z, along)));
  let glow = 1.0 + 0.75 * drawIn + 0.85 * influence + 1.15 * core;
  let light = onScreen * glow * mix(0.72, 1.0, pathFade) * routeFalloff(spread)
      * (0.45 + 1.10 * square(hash(seed + vec2f(7.8, 51.4))));
  return vec4f(point, light);
}

fn movingGapSource(slot: u32, contact: f32, cssToClip: vec2f) -> vec3f {
  let total = 3.0 * frame.deck.w - 1.0;
  let advance = frame.viewport.x * streamSpeed;
  let travel = (frame.viewport.x - frame.edgeRelease.w) * streamSpeed;
  let entry = 3.0 * f32(slot) + 2.0;
  let desired = clamp(contact + 0.052 * (1.0 - exp(-travel / 0.052)), 0.025, 0.975);
  let nearest = round((entry + desired - advance) * 300.0 - 0.5);
  // Prefer a nearby core grain to an outlier from the diffuse spray.
  var rank = nearest;
  var best = 1e3;
  for (var i = -4; i <= 4; i++) {
    let candidate = nearest + f32(i);
    let wrapped = candidate - floor(candidate / (300.0 * total)) * (300.0 * total);
    let seed = routeSeed(8u * u32(wrapped));
    let spread = abs(2.0 * hash(seed + vec2f(12.9, 47.8)) - 1.0);
    let score = square(square(spread)) + abs(f32(i)) * 0.085;
    if (score < best) {
      best = score;
      rank = candidate;
    }
  }
  let wrapped = rank - floor(rank / (300.0 * total)) * (300.0 * total);
  let along = (rank + 0.5) / 300.0 + advance - entry;
  return gapGrain(slot, along, routeSeed(8u * u32(wrapped)), 0.013, 0.011, cssToClip).xyz;
}

@vertex fn projectConnectionVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> ParticleOutput {
  // One population flows through both sides of each card and the intervening gaps.
  let lengthInSegments = max(0.0, 3.0 * frame.deck.w - 1.0);
  let seed = routeSeed(index);
  let inStream = index % 8u == 0u;
  let rank = index / 8u;
  let speed = select(mix(0.34, 0.64, hash(seed + 23.7)), streamSpeed, inStream);
  let phase = select(hash(seed + 8.1), (f32(rank) + 0.5) / (300.0 * lengthInSegments), inStream);
  let route = lengthInSegments * fract(phase + frame.viewport.x * speed / lengthInSegments);
  let slot = u32(route / 3.0);
  let segment = route - 3.0 * f32(slot);
  let inGap = segment >= 2.0;
  let tile = frame.deckTiles[slot];
  let hover = frame.tileHover[slot];
  let grain = hash(seed + 14.2);
  let side = select(-1.0, 1.0, select(hash(seed + 34.1) < 0.5, rank % 2u == 0u, inStream));
  let lateralNoise = hash(seed + 16.9);
  let lateral = square(square(lateralNoise));
  let offset = 0.225 * lateral;
  let drift = select(0.006 + offset, 0.013, inStream);
  let lift = select(0.008 + mix(0.006, 0.020, lateral) * grain, 0.011, inStream);
  let pixelsPerCss = frame.viewport.z / max(1.0, f32(orbit.payload.w));
  let cssToClip = (2.0 * pixelsPerCss) / frame.viewport.yz;
  let lightFalloff = routeFalloff(lateral);
  var point: vec3f;
  var light: f32;

  if (inGap) {
    let sample = gapGrain(slot, segment - 2.0, seed, drift, lift, cssToClip);
    point = sample.xyz;
    light = sample.w;
  } else {
    let along = segment * 0.5;
    let raw = project(cardEdgeWorld(tile, hover, routeAngle(along, side), drift, lift));
    point = edgePull(raw, along, cssToClip);
    let distance = length((frame.deckPointer.xy - raw.xy) / cssToClip);
    let influence = routeInfluence(distance);
    let nearPointer = routeFocus(distance);
    let pulse = 0.67 + 0.33 * square(sin(route * 4.8 - frame.viewport.x * 1.45));
    let visible = 1.0 - smoothstep(1.12, 1.50, abs(hover.z));
    light = (0.33 + 1.46 * square(grain)) * lightFalloff * pulse * visible
        * (0.72 + 0.56 * hover.x + 0.52 * influence + 0.79 * nearPointer);
  }

  // The passing stream stays intact. Particles beside it pull out, break apart,
  // then rejoin their live route once the spray has become invisible.
  var routeFade = smoothstep(0.0, 0.085, route)
      * (1.0 - smoothstep(lengthInSegments - 0.085, lengthInSegments, route));
  if (!inStream && lateralNoise > 0.58 && frame.edgeRelease.x != 0.0 && frame.deckPointer.z > 0.0) {
    let initialRoute = lengthInSegments * fract(phase + frame.edgeRelease.w * speed / lengthInSegments);
    let fromGap = frame.edgeRelease.x < 0.0;
    let releaseSlot = u32(abs(frame.edgeRelease.x)) - 1u;
    let initialSegment = initialRoute - 3.0 * f32(releaseSlot);
    let cardEligible = initialSegment >= 0.0 && initialSegment < 2.0;
    let gapEligible = initialSegment >= 2.0 && initialSegment < 3.0;
    let eligible = select(cardEligible, gapEligible, fromGap);
    if (eligible) {
      let initialAngle = routeAngle(initialSegment * 0.5, side);
      let exitAngle = frame.edgeRelease.y;
      let difference = initialAngle - exitAngle;
      let arc = abs(atan2(sin(difference), cos(difference)));
      let reach = select(1.0 - smoothstep(0.38, 1.16, arc),
          1.0 - smoothstep(0.055, 0.245, abs(initialSegment - 2.0 - exitAngle)), fromGap);
      let age = frame.edgeRelease.z;
      if (hash(seed + 42.1) < reach) {
        let handoff = mix(0.92, 0.975, hash(seed + 73.6));
        if (age < handoff) {
          var anchor: vec3f;
          if (fromGap) {
            anchor = movingGapSource(releaseSlot, exitAngle, cssToClip);
          } else {
            anchor = movingSource(releaseSlot, exitAngle, cssToClip);
          }
          let drag = (frame.releasePointer.zw - anchor.xy) / cssToClip;
          let distance = length(drag);
          let direction = drag / max(1.0, distance);
          let normal = vec2f(-direction.y, direction.x);
          let along = hash(seed + 62.7);
          let pinch = 1.0 - smoothstep(0.36, 0.75, age);
          let width = (2.5 + 13.0 * sqrt(1.0 - along)) * (0.38 + 0.62 * pinch);
          let sag = vec2f(0.0, -1.0) * sin(along * 3.14159265) * min(28.0, distance * 0.11) * pinch;
          let spray = 2.0 * hash(seed + 38.9) - 1.0;
          let spread = sign(spray) * square(spray);
          let stretch = direction * min(distance, 240.0) * along + normal * spread * width + sag;
          // The middle of the stretched group separates first, recoiling toward both ends.
          let split = 0.67 + 0.15 * abs(along - 0.5) + 0.024 * grain;
          let dt = max(0.0, age - split) * 1.45;
          let lateral = (hash(seed + 99.3) - 0.5) * 280.0;
          let recoil = sign(along - 0.5) * (30.0 + 85.0 * hash(seed + 78.9));
          let scatter = dt * (lateral * normal + recoil * direction) - vec2f(0.0, 156.0 * square(dt));
          let emitted = anchor.xy + (stretch + scatter) * cssToClip;
          let grab = select(1.0, smoothstep(6.0, 32.0, distance), fromGap);
          let pull = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(split + 0.05, handoff, age)) * grab;
          point = vec3f(mix(point.xy, emitted, pull), mix(point.z, anchor.z, pull));
          let threadLight = 0.60 * mix(1.35, 0.64, along) * (0.64 + 1.1 * square(grain));
          light = mix(light, threadLight * lightFalloff * routeFalloff(spread), pull);
          routeFade = mix(routeFade, 1.0, pull);
        }
      }
    }
  }
  let pixels = 0.86 * clamp(frame.viewport.z / 770.0, 0.43, 3.5);
  return projectGrain(corner, point, pixels, frame.deck.x * light * routeFade);
}

fn particleGlow(in: ParticleOutput) -> f32 {
  let radiusSquared = dot(in.sprite, in.sprite);
  // Approximate a one-pixel box filter by adding its variance to both
  // Gaussian lobes. Normalize their energy as the footprint widens.
  let variance = 1.0 / (12.0 * square(in.pixelRadius));
  let wide = 1.0 + 8.8 * variance;
  let core = 1.0 + 24.0 * variance;
  let support = square(1.0 + 0.70710678 / in.pixelRadius);
  let taper = 1.0 - smoothstep(0.55, 1.0, radiusSquared / support);
  return (0.31 / wide * exp(-4.4 * radiusSquared / wide)
      + 0.69 / core * exp(-12.0 * radiusSquared / core)) * taper * in.strength;
}

@fragment fn particleDepth(in: ParticleOutput) -> @location(0) vec4f {
  let radiusSquared = dot(in.sprite, in.sprite);
  let core = (exp(-radiusSquared * 4.4) * 0.31 + exp(-radiusSquared * 12.0) * 0.69)
      * (1.0 - smoothstep(0.55, 1.0, radiusSquared)) * in.strength;
  if (core < 0.16) { discard; }
  return vec4f(0.0);
}

@fragment fn particleFragment(in: ParticleOutput) -> @location(0) vec4f {
  let glow = particleGlow(in);
  return vec4f(in.tint * glow, glow);
}

// The opening's grains: faint ones come up by about double and bright ones less, so they do not blur white.
@fragment fn openingFragment(in: ParticleOutput) -> @location(0) vec4f {
  let glow = particleGlow(in);
  let light = 2.1 * glow / (1.0 + 0.35 * glow);
  return vec4f(in.tint * light, light);
}

// Icons are drawn as the large front icon is (develop in renderer.js): each pixel takes its brightest
// grain rather than the sum, and a grain past full light pales toward a warm white, never to white.
const iconFull = vec3f(1.0, 0.86, 0.71);
const iconExposure = 1.6;

@fragment fn iconColorFragment(in: ParticleOutput) -> @location(0) vec4f {
  let light = iconExposure * particleGlow(in);
  let past = clamp((light - 1.0) * 0.6, 0.0, 1.0);
  let level = min(1.0, light);
  return vec4f(mix(in.tint, iconFull, past) * level, level);
}

@fragment fn flowFragment(in: ParticleOutput) -> @location(0) vec4f {
  let glow = particleGlow(in);
  let opacity = 0.28 * (1.0 - exp(-1.4 * glow));
  return vec4f(in.tint * glow, opacity);
}

struct LabelOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) opacity: f32,
}

@vertex fn labelVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> LabelOutput {
  let label = orbit.labels[index];
  let size = vec2f(orbit.payload.zw);
  let fontScale = clamp(size.x * 0.0108, 12.0, 15.0) / 15.0;
  let position = label.xy + quad[corner] * vec2f(128.0, 32.0) * fontScale / size;
  let uv = quad[corner] * vec2f(0.5, -0.5) + vec2f(0.5);
  return LabelOutput(vec4f(position, renderDepth(label.z), 1.0),
      vec2f(uv.x, (uv.y + f32(index)) / f32(categoryCount)), label.w);
}

@fragment fn labelFragment(in: LabelOutput) -> @location(0) vec4f {
  let opacity = textureSample(labelAtlas, labelSampler, in.uv).a * in.opacity;
  if (opacity < 0.075) { discard; }
  return vec4f(vec3f(1.0, 0.965, 0.89) * opacity, opacity);
}
