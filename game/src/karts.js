// Kart state, arcade driving physics, AI drivers and race progress.
// A kart's `progress` is its unwrapped centre-line sample index: it grows
// past the sample count each lap, which makes laps, positions and the
// finish order all simple comparisons of one number.

import { RACERS, TOTAL_LAPS, KART_RADIUS } from './config.js';
import { TRACK, trackPoint, nearestSample, sampleDelta } from './track.js';
import { useItem } from './items.js';

const BASE_TOP_SPEED = 430;      // world units per second on tarmac
const BOOST_TOP_SPEED = 610;
const OFFROAD_TOP_SPEED = 235;
const ACCEL = 360;
const BRAKE = 620;
const REVERSE_TOP = 150;
const GRIP = 7.5;                // how fast velocity aligns with heading

export function makeKart(id) {
  const spec = RACERS[id];
  return {
    id,
    name: spec.name,
    spec,
    x: 0, y: 0, vx: 0, vy: 0,
    angle: 0, steerVis: 0,
    sample: 0, lateral: 0, progress: 0,
    lap: 1, position: id + 1,
    item: null, itemRoulette: 0,
    boostTimer: 0, starTimer: 0, shield: false,
    spinTimer: 0, spinDir: 1,
    drifting: false, driftCharge: 0, driftDir: 0,
    offroad: false, speed: 0,
    finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    aiOffset: 0, aiWander: Math.random() * 6.28, aiItemTimer: 2 + Math.random() * 4,
    lastHitBy: '', wheelSpin: 0,
  };
}

// Two-abreast starting grid behind the finish line, pole position first.
// The player starts 4th: close enough to fight for the lead by turn one.
export function placeOnGrid(karts) {
  const gridOrder = [1, 2, 4, 0, 5, 3, 7, 6]; // kart ids, pole first
  gridOrder.forEach((kartId, slot) => {
    const kart = karts[kartId];
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -38 : 38;
    const back = 46 + row * 62;
    const p = trackPoint(-back / (TRACK.length / TRACK.count), col);
    kart.x = p.x; kart.y = p.y;
    kart.angle = p.angle;
    kart.vx = 0; kart.vy = 0;
    const near = nearestSample(kart.x, kart.y);
    kart.sample = near.index;
    kart.lateral = near.lateral;
    kart.progress = sampleDelta(0, near.index) > 0
      ? sampleDelta(0, near.index) - TRACK.count
      : sampleDelta(0, near.index);
    kart.lap = 1;
    kart.position = slot + 1;
  });
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step. `control` is { throttle: -1..1, steer: -1..1, drift }.
export function driveKart(state, kart, control, dt) {
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * fx + kart.vy * fy;
  kart.speed = forwardSpeed;

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.angle += kart.spinDir * 9.5 * dt * Math.min(1, kart.spinTimer + 0.25);
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    // Steering bites harder at speed, and drifting sharpens it further.
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / 260);
    const wantDrift = control.drift && Math.abs(control.steer) > 0.1 && forwardSpeed > 190;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(control.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!control.drift || forwardSpeed < 130) {
        // Release: a charged drift pays out as a mini-turbo.
        if (kart.driftCharge > 0.55) kart.boostTimer = Math.max(kart.boostTimer, 0.55 + kart.driftCharge * 0.5);
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
      }
    }
    const turnRate = (1.55 + speedRatio * 1.15) * (kart.drifting ? 1.45 : 1);
    const steer = kart.drifting
      ? kart.driftDir * (0.55 + 0.45 * Math.max(0, control.steer * kart.driftDir))
      : control.steer;
    kart.angle += steer * turnRate * dt * (forwardSpeed < -5 ? -1 : 1) * Math.min(1, Math.abs(forwardSpeed) / 60 + 0.12);
    kart.steerVis += ((control.steer * 0.5) - kart.steerVis) * Math.min(1, dt * 10);

    // Engine, brake/reverse and the three top speeds (boost / tarmac / grass).
    let top = BASE_TOP_SPEED * (kart.id === 0 ? 1 : kart.spec.skill);
    if (kart.boostTimer > 0 || kart.starTimer > 0) top = BOOST_TOP_SPEED;
    else if (kart.offroad) top = OFFROAD_TOP_SPEED;
    if (control.throttle > 0) {
      const push = ACCEL * control.throttle * (forwardSpeed < top ? 1 : 0.12);
      kart.vx += fx * push * dt;
      kart.vy += fy * push * dt;
    } else if (control.throttle < 0) {
      if (forwardSpeed > 12) {
        kart.vx -= fx * BRAKE * dt;
        kart.vy -= fy * BRAKE * dt;
      } else if (forwardSpeed > -REVERSE_TOP) {
        kart.vx -= fx * ACCEL * 0.55 * dt;
        kart.vy -= fy * ACCEL * 0.55 * dt;
      }
    }
    // Rolling drag, stronger off-road and while drifting.
    const drag = kart.offroad ? 0.85 : 0.28;
    const keep = Math.pow(1 - drag * 0.32, dt * 3);
    kart.vx *= keep;
    kart.vy *= keep;
    // Grip: bleed sideways velocity so the kart mostly goes where it points.
    const nfx = Math.cos(kart.angle);
    const nfy = Math.sin(kart.angle);
    const fwd = kart.vx * nfx + kart.vy * nfy;
    const sideX = kart.vx - nfx * fwd;
    const sideY = kart.vy - nfy * fwd;
    const gripKeep = Math.exp(-(kart.drifting ? GRIP * 0.32 : GRIP) * dt);
    kart.vx = nfx * fwd + sideX * gripKeep;
    kart.vy = nfy * fwd + sideY * gripKeep;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += forwardSpeed * dt * 0.09;
  if (kart.boostTimer > 0) kart.boostTimer -= dt;
  if (kart.starTimer > 0) kart.starTimer -= dt;
  updateProgress(state, kart);
}

function updateProgress(state, kart) {
  const near = nearestSample(kart.x, kart.y, kart.sample);
  const delta = sampleDelta(kart.sample, near.index);
  kart.progress += delta;
  kart.sample = near.index;
  kart.lateral = near.lateral;
  kart.offroad = Math.abs(near.lateral) > TRACK.halfWidth + 6;

  const lapNow = Math.floor(kart.progress / TRACK.count) + 1;
  if (lapNow > kart.lap && !kart.finished) {
    const lapTime = state.time - kart.lapStart;
    if (kart.lapStart > 0 && (kart.bestLap === 0 || lapTime < kart.bestLap)) kart.bestLap = lapTime;
    kart.lapStart = state.time;
    kart.lap = lapNow;
    if (kart.lap > TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.time;
      state.finishOrder.push(kart.id);
      if (kart.id === 0) state.playerFinishedAt = state.time;
    } else if (kart.id === 0) {
      state.pendingBanner = kart.lap === TOTAL_LAPS
        ? { text: 'FINAL LAP!', sub: 'Bring it home — one lap to go', kind: 'final' }
        : { text: `LAP ${kart.lap} / ${TOTAL_LAPS}`, sub: '', kind: 'lap' };
    }
  }
}

// Soft kart-to-kart bumps: overlap pushes both apart and scrubs a little
// speed. A star kart barges through and spins whoever it touches.
export function collideKarts(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      const minDist = KART_RADIUS * 2 - 4;
      if (distSq > minDist * minDist || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
        if (a.id === 0 || b.id === 0) state.pendingBump = true;
      }
      if (a.starTimer > 0 && b.starTimer <= 0 && b.spinTimer <= 0) state.pendingStarHit = b;
      if (b.starTimer > 0 && a.starTimer <= 0 && a.spinTimer <= 0) state.pendingStarHit = a;
    }
  }
}

export function rankKarts(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}

// AI driver: chase a point on the racing line ahead, brake for curvature,
// wander a little so the field does not run on rails, spend items, and
// rubber-band gently so the race stays a race.
export function aiControl(state, kart, dt) {
  kart.aiWander += dt * 0.35;
  const player = state.karts[0];
  const gapToPlayer = (kart.progress - player.progress) / TRACK.count; // laps
  const rubber = Math.max(0.95, Math.min(1.05, 1 - gapToPlayer * 0.32));

  // Look-ahead in samples (~21 world units each): far enough to steer
  // smoothly, near enough to actually follow the circuit's bends.
  const lookAhead = 8 + Math.abs(kart.speed) * 0.018;
  const targetLateral = Math.sin(kart.aiWander + kart.id * 1.7) * 34 + kart.aiOffset;
  const target = trackPoint(kart.sample + lookAhead, targetLateral);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Curvature ahead: sample the heading change over the next stretch.
  const here = TRACK.samples[kart.sample].angle;
  const ahead = TRACK.samples[(kart.sample + 17) % TRACK.count].angle;
  const curve = Math.abs(wrapAngle(ahead - here));
  let throttle = 1;
  const cornerSpeed = 430 * kart.spec.skill * rubber * (curve > 1.15 ? 0.52 : curve > 0.75 ? 0.68 : curve > 0.45 ? 0.85 : 1);
  if (kart.speed > cornerSpeed && kart.boostTimer <= 0) throttle = curve > 0.9 ? -0.55 : 0.05;
  if (Math.abs(diff) > 2.0) {
    // Spun around and facing backwards: creep forward on full lock to
    // swing the nose back down the track instead of reversing the lap.
    return { throttle: 0.45, steer: Math.sign(diff), drift: false, rubber };
  }

  // Drift the tight ones sometimes, for show and for the mini-turbo.
  const drift = curve > 0.95 && kart.speed > 265 && Math.abs(steer) > 0.55;

  // Spend items with intent: boosts on straights, defence when threatened.
  kart.aiItemTimer -= dt;
  if (kart.item && kart.aiItemTimer <= 0 && state.phase === 'race') {
    const eager = Math.random() < kart.spec.aggression;
    const straight = curve < 0.35;
    const useful =
      (kart.item === 'chili' && straight) ||
      (kart.item === 'star' && kart.position >= 4) ||
      (kart.item === 'bubble' && kart.position <= 3) ||
      (kart.item === 'slick' && kart.position <= 4) ||
      (kart.item === 'coconut' && kart.position >= 2) ||
      (kart.item === 'rocket' && kart.position >= 3);
    if (eager && useful) {
      useItem(state, kart);
      kart.aiItemTimer = 3 + Math.random() * 5;
    } else {
      kart.aiItemTimer = 0.6 + Math.random() * 0.8;
    }
  }
  return { throttle, steer, drift, rubber };
}
