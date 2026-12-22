// Item boxes, the item lottery, and live projectiles / hazards.
// main.js owns the race state; these helpers mutate it in place and report
// events back so main.js can play sounds and show banners for the player.

import { ITEMS } from './config.js';

// Position-weighted lottery: 1st place mostly draws defence, last place
// draws the race-swinging boosts. position is 1-based, field is kart count.
export function rollItem(position, field) {
  const back = field <= 1 ? 0 : (position - 1) / (field - 1); // 0 leader, 1 last
  const table = [
    ['bubble', 30 - back * 18],
    ['slick', 26 - back * 14],
    ['coconut', 22],
    ['chili', 10 + back * 26],
    ['rocket', 4 + back * 20],
    ['star', 1 + back * 12],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(0.5, w);
  let r = Math.random() * total;
  for (const [name, w] of table) {
    r -= Math.max(0.5, w);
    if (r <= 0) return name;
  }
  return 'chili';
}

export function itemLabel(name) {
  return name ? ITEMS[name].label : '';
}

// Fire / drop / consume a kart's held item. Returns an event string for
// sound + banner handling, or null when the kart holds nothing.
export function useItem(state, kart) {
  const item = kart.item;
  if (!item || kart.spinTimer > 0 || kart.finished) return null;
  kart.item = null;
  kart.itemRoulette = 0;
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  switch (item) {
    case 'chili':
      kart.boostTimer = Math.max(kart.boostTimer, 1.6);
      spawnBurst(state, kart.x - fx * 22, kart.y - fy * 22, '#ff7a2f', 16, 190);
      return 'boost';
    case 'star':
      kart.starTimer = 5.5;
      kart.boostTimer = Math.max(kart.boostTimer, 5.5);
      spawnBurst(state, kart.x, kart.y, '#ffe45e', 26, 240);
      return 'star';
    case 'bubble':
      kart.shield = true;
      return 'shield';
    case 'coconut':
      state.projectiles.push({
        kind: 'coconut',
        x: kart.x + fx * 30, y: kart.y + fy * 30,
        vx: kart.vx + fx * 560, vy: kart.vy + fy * 560,
        owner: kart.id, life: 4.5, spin: 0,
      });
      return 'throw';
    case 'rocket': {
      const target = kartAheadOf(state, kart);
      state.projectiles.push({
        kind: 'rocket',
        x: kart.x + fx * 30, y: kart.y + fy * 30,
        vx: fx * 420, vy: fy * 420,
        owner: kart.id, life: 6, spin: 0,
        targetId: target ? target.id : -1,
      });
      return 'rocket';
    }
    case 'slick':
      state.hazards.push({
        kind: 'slick',
        x: kart.x - fx * 34, y: kart.y - fy * 34,
        owner: kart.id, life: 22, born: state.time,
      });
      return 'drop';
    default:
      return null;
  }
}

export function kartAheadOf(state, kart) {
  let best = null;
  let bestGap = Infinity;
  for (const other of state.karts) {
    if (other.id === kart.id || other.finished) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
  }
  return best;
}

// Apply a hit to a kart: shield pops, star shrugs it off, otherwise spin.
export function hitKart(state, kart, source) {
  if (kart.finished || kart.spinTimer > 0) return 'immune';
  if (kart.starTimer > 0) return 'immune';
  if (kart.shield) {
    kart.shield = false;
    spawnBurst(state, kart.x, kart.y, '#9fe8ff', 18, 200);
    return 'shieldPop';
  }
  kart.spinTimer = 1.15;
  kart.spinDir = Math.random() < 0.5 ? -1 : 1;
  kart.vx *= 0.25;
  kart.vy *= 0.25;
  kart.boostTimer = 0;
  spawnBurst(state, kart.x, kart.y, '#ffffff', 14, 170);
  if (source) kart.lastHitBy = source;
  return 'spin';
}

export function spawnBurst(state, x, y, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.45 + Math.random() * 0.5, maxLife: 0.95,
      size: 3 + Math.random() * 5, colour, gravity: 0,
    });
  }
}

// Advance projectiles and hazards one step; returns events for the player.
export function stepItems(state, dt) {
  const events = [];
  for (const p of state.projectiles) {
    p.life -= dt;
    p.spin += dt * 9;
    if (p.kind === 'rocket') {
      const target = state.karts[p.targetId];
      if (target && !target.finished) {
        const want = Math.atan2(target.y - p.y, target.x - p.x);
        const have = Math.atan2(p.vy, p.vx);
        let turn = want - have;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        const speed = Math.min(760, Math.hypot(p.vx, p.vy) + 520 * dt);
        const na = have + Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
        p.vx = Math.cos(na) * speed;
        p.vy = Math.sin(na) * speed;
      }
      if (Math.random() < 0.8) {
        state.particles.push({
          x: p.x, y: p.y, vx: -p.vx * 0.12, vy: -p.vy * 0.12,
          life: 0.35, maxLife: 0.35, size: 5, colour: '#ffb35e', gravity: 0,
        });
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    for (const kart of state.karts) {
      if (kart.id === p.owner || kart.finished) continue;
      const dx = kart.x - p.x;
      const dy = kart.y - p.y;
      if (dx * dx + dy * dy < 30 * 30) {
        const result = hitKart(state, kart, state.karts[p.owner]?.name);
        p.life = 0;
        events.push({ type: result, kart, byPlayer: p.owner === 0 });
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);

  for (const h of state.hazards) {
    h.life -= dt;
    for (const kart of state.karts) {
      if (kart.finished) continue;
      if (kart.id === h.owner && state.time - h.born < 1.2) continue;
      const dx = kart.x - h.x;
      const dy = kart.y - h.y;
      if (dx * dx + dy * dy < 26 * 26) {
        const result = hitKart(state, kart, state.karts[h.owner]?.name);
        if (result === 'spin') events.push({ type: 'slip', kart, byPlayer: h.owner === 0 });
        else events.push({ type: result, kart, byPlayer: h.owner === 0 });
        h.life = 0;
        break;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.life > 0);
  return events;
}
