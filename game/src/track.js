// Sunset Sprocket Circuit: a closed Catmull-Rom spline sampled into a
// centre line. Everything else (progress, laps, off-track, AI steering,
// the minimap) is measured against these samples, so the track shape is
// defined exactly once, here.

import { TRACK_HALF_WIDTH } from './config.js';

// Hand-placed control points: a fast opening sweep, a tight hairpin at the
// top, an S-bend down the right side and a long home straight at the bottom
// where the start/finish line sits. World units, y grows downward.
const CONTROL_POINTS = [
  [0, 620],      // start/finish straight (bottom)
  [520, 640],
  [940, 560],
  [1120, 300],
  [980, 40],     // S-bend entry
  [1080, -260],
  [820, -470],
  [430, -420],
  [330, -700],   // hairpin climb
  [40, -820],    // hairpin apex
  [-300, -720],
  [-430, -430],
  [-760, -330],
  [-980, -60],
  [-900, 300],
  [-560, 520],
];

// The circuit is scaled up so a lap takes roughly half a minute at racing
// speed: three laps is a proper little grand prix, not a sprint.
const CIRCUIT_SCALE = 1.45;
for (const p of CONTROL_POINTS) {
  p[0] *= CIRCUIT_SCALE;
  p[1] *= CIRCUIT_SCALE;
}

const SAMPLES_PER_SEGMENT = 26;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = CONTROL_POINTS;
  const samples = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0, nx: 0, ny: 0 });
    }
  }
  // Tangent + normal per sample, from neighbours on the loop.
  const n = samples.length;
  let length = 0;
  for (let i = 0; i < n; i++) {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    samples[i].angle = Math.atan2(dy, dx);
    samples[i].nx = -dy / m;
    samples[i].ny = dx / m;
    length += Math.hypot(samples[i].x - prev.x, samples[i].y - prev.y);
  }
  return { samples, count: n, length, halfWidth: TRACK_HALF_WIDTH };
}

export const TRACK = buildTrack();

// World bounds, for the minimap and decoration scatter.
export const TRACK_BOUNDS = (() => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of TRACK.samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const pad = 260;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
})();

// Point on the centre line at a fractional sample index, offset sideways.
export function trackPoint(indexFloat, lateral = 0) {
  const n = TRACK.count;
  const i = ((Math.floor(indexFloat) % n) + n) % n;
  const j = (i + 1) % n;
  const f = indexFloat - Math.floor(indexFloat);
  const a = TRACK.samples[i];
  const b = TRACK.samples[j];
  const x = a.x + (b.x - a.x) * f;
  const y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f;
  const ny = a.ny + (b.ny - a.ny) * f;
  return { x: x + nx * lateral, y: y + ny * lateral, angle: a.angle, nx, ny };
}

// Nearest centre-line sample to a world point. `hint` (the kart's last
// sample) keeps the search local and stops hairpin shortcuts from
// teleporting progress across the loop.
export function nearestSample(x, y, hint = -1) {
  const samples = TRACK.samples;
  const n = TRACK.count;
  let best = 0;
  let bestD = Infinity;
  if (hint >= 0) {
    for (let k = -70; k <= 70; k++) {
      const i = (((hint + k) % n) + n) % n;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, distance: Math.sqrt(bestD), lateral };
}

// Signed smallest step from sample a to sample b around the loop.
export function sampleDelta(a, b) {
  const n = TRACK.count;
  let d = (b - a) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

// Item boxes sit in rows across the track at these fractions of a lap.
export const ITEM_BOX_ROWS = [0.10, 0.26, 0.42, 0.58, 0.74, 0.90];
export const ITEM_BOX_LATERALS = [-52, 0, 52];

export function itemBoxSpots() {
  const spots = [];
  for (const frac of ITEM_BOX_ROWS) {
    for (const lateral of ITEM_BOX_LATERALS) {
      const p = trackPoint(frac * TRACK.count, lateral);
      spots.push({ x: p.x, y: p.y, angle: p.angle, active: true, respawnAt: 0, spin: Math.random() * 6.28 });
    }
  }
  return spots;
}

// Deterministic decoration scatter (seeded, so every load and every
// screenshot shows the same circuit): palms, round trees, tents, cones,
// flags and a pond in the infield. Kept clear of the racing surface.
export function buildDecorations() {
  let seed = 20261222;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const decor = [];
  const kinds = ['palm', 'palm', 'tree', 'tree', 'tent', 'cone', 'flag', 'rock'];
  let guard = 0;
  while (decor.length < 240 && guard++ < 6000) {
    const x = TRACK_BOUNDS.minX + rand() * (TRACK_BOUNDS.maxX - TRACK_BOUNDS.minX);
    const y = TRACK_BOUNDS.minY + rand() * (TRACK_BOUNDS.maxY - TRACK_BOUNDS.minY);
    const near = nearestSample(x, y);
    if (near.distance < TRACK_HALF_WIDTH + 46) continue;
    decor.push({
      kind: kinds[Math.floor(rand() * kinds.length)],
      x, y,
      size: 0.75 + rand() * 0.7,
      hue: rand(),
      phase: rand() * 6.28,
    });
  }
  // Grandstand + start gantry anchors beside the home straight.
  const gantry = trackPoint(0, 0);
  decor.push({ kind: 'grandstand', x: gantry.x + 40, y: gantry.y + 235, size: 1, hue: 0.1, phase: 0 });
  decor.push({ kind: 'pond', x: 180, y: -90, size: 1, hue: 0.55, phase: 0 });
  decor.push({ kind: 'pond', x: -620, y: 140, size: 0.7, hue: 0.6, phase: 2 });
  return decor;
}
