// track.js — Ember Canyon circuit: control points, spline sampling, road geometry,
// decorations and the start/finish layout. Everything is deterministic: the same
// seed builds the same canyon on every load, so practice and screenshots agree.

export const WORLD = { width: 4600, height: 3200 };
export const ROAD_HALF = 92; // half the road width in world units

// The lap in words: a long climb up the west wall, a fast plateau across the top,
// a drop through the east esses, then the Dustbowl hairpin on the way home.
const CONTROL_POINTS = [
  [700, 2400], [700, 1200], [1000, 700], [1800, 600],
  [2300, 950], [2600, 600], [3500, 650], [3950, 1100],
  [3800, 1700], [4100, 2300], [3600, 2700], [2700, 2500],
  [2350, 2750], [1600, 2750], [1100, 2650],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

// Builds the dense centreline: position, tangent, normal, cumulative length and a
// corner severity per sample (0 = flat out, 1 = hairpin) that drivers brake for.
function buildSamples() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  const perSegment = 26;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) pts.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  const count = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i++) {
    const prev = pts[(i + count - 1) % count];
    const next = pts[(i + 1) % count];
    if (i > 0) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    samples.push({
      x: pts[i].x, y: pts[i].y,
      tx: tx / tl, ty: ty / tl,
      nx: -ty / tl, ny: tx / tl,
      dist: length, curve: 0,
    });
  }
  const totalLength = length + Math.hypot(pts[0].x - pts[count - 1].x, pts[0].y - pts[count - 1].y);
  for (let i = 0; i < count; i++) {
    const a = samples[(i + count - 6) % count];
    const b = samples[(i + 6) % count];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    samples[i].curve = Math.min(1, Math.abs(Math.atan2(cross, dot)) * 2.6);
  }
  return { samples, totalLength };
}

export const TRACK = buildSamples();
export const SAMPLE_COUNT = TRACK.samples.length;

// The start/finish line sits on the west straight, halfway up the climb.
export const START_INDEX = (() => {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = TRACK.samples[i];
    const d = (s.x - 700) ** 2 + (s.y - 1800) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
})();

export function sampleAt(progress) {
  const i = ((Math.floor(progress) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return TRACK.samples[i];
}

// Finds the centreline sample nearest a point, searching a window around a hint
// first (cars move continuously) and falling back to a full scan.
export function nearestSample(x, y, hint = -1) {
  let best = -1;
  let bestD = Infinity;
  const scan = (i) => {
    const s = TRACK.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint >= 0) {
    for (let k = -50; k <= 50; k++) scan(((hint + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT);
    if (bestD < 260 * 260) return { index: best, distSq: bestD };
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) scan(i);
  return { index: best, distSq: bestD };
}

// Signed sideways distance from the centreline: positive to the left of travel.
export function lateralOffset(x, y, index) {
  const s = TRACK.samples[index];
  return (x - s.x) * s.nx + (y - s.y) * s.ny;
}

export function onRoad(x, y, index) {
  return Math.abs(lateralOffset(x, y, index)) <= ROAD_HALF;
}

// Deterministic scatter: a tiny LCG so the canyon never changes between loads.
function makeScatter() {
  let state = 1234567;
  const next = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
  const rocks = [];
  const cacti = [];
  const mesas = [];
  let guard = 0;
  while (rocks.length < 46 && guard++ < 4000) {
    const x = 200 + next() * (WORLD.width - 400);
    const y = 200 + next() * (WORLD.height - 400);
    const near = nearestSample(x, y);
    const d = Math.sqrt(near.distSq);
    if (d > ROAD_HALF + 60 && d < ROAD_HALF + 340) rocks.push({ x, y, r: 16 + next() * 26, shade: next() });
  }
  guard = 0;
  while (cacti.length < 60 && guard++ < 4000) {
    const x = 160 + next() * (WORLD.width - 320);
    const y = 160 + next() * (WORLD.height - 320);
    const near = nearestSample(x, y);
    if (Math.sqrt(near.distSq) > ROAD_HALF + 46) cacti.push({ x, y, s: 0.7 + next() * 0.8 });
  }
  const mesaSpots = [[300, 300], [2250, 1500], [4450, 300], [300, 3050], [4450, 3050], [2300, 3050], [4450, 1650]];
  for (const [x, y] of mesaSpots) mesas.push({ x, y, r: 200 + next() * 130, shade: next() });
  return { rocks, cacti, mesas };
}

export const SCENERY = makeScatter();

// Grid slots behind the start line: two columns, alternating sides.
export function gridSlot(slot) {
  const back = Math.floor(slot / 2) * 64 + 46;
  const side = slot % 2 === 0 ? -42 : 42;
  const idx = ((START_INDEX - Math.round(back / (TRACK.totalLength / SAMPLE_COUNT)) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const s = TRACK.samples[idx];
  return {
    x: s.x + s.nx * side - s.tx * (back % 64),
    y: s.y + s.ny * side - s.ty * (back % 64),
    heading: Math.atan2(s.ty, s.tx),
    index: idx,
  };
}
