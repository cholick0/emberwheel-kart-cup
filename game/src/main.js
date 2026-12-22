// Emberwheel Kart Cup — game loop and race state machine.
// Phases: menu -> countdown (karts on the grid, lights) -> race -> finish.
// `?shot=grid|race|final|finish` stages a deterministic real render of the
// game's own code for screenshots; normal play never uses it.

import { TOTAL_LAPS } from './config.js';
import { TRACK, trackPoint, itemBoxSpots, buildDecorations, nearestSample } from './track.js';
import { makeKart, placeOnGrid, driveKart, collideKarts, rankKarts, aiControl } from './karts.js';
import { rollItem, useItem, hitKart, stepItems, spawnBurst } from './items.js';
import { applyCamera, cameraFor, drawWorld, stepParticles } from './render.js';
import { drawHud, drawMenu, drawHelp, drawPause, drawFinish } from './hud.js';
import { installInput, keys, steering, takePresses, takeClicks, mouse } from './input.js';
import { ensureAudio, sfx, setEngine, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
}
window.addEventListener('resize', resize);
resize();
installInput(canvas);

function freshState() {
  const karts = [];
  for (let i = 0; i < 8; i++) karts.push(makeKart(i));
  placeOnGrid(karts);
  return {
    phase: 'menu', // menu | help | countdown | race | paused | finish
    time: 0,
    countdown: 0,
    countdownBeep: 4,
    karts,
    order: rankKarts(karts),
    itemBoxes: itemBoxSpots(),
    projectiles: [],
    hazards: [],
    particles: [],
    decorations: buildDecorations(),
    finishOrder: [],
    playerFinishedAt: 0,
    banner: null,
    pendingBanner: null,
    pendingBump: false,
    pendingStarHit: null,
    buttons: {},
    confettiAt: 0,
  };
}

let state = freshState();

function announce(text, sub = '', kind = 'info', seconds = 2.4) {
  state.banner = { text, sub, kind, at: state.time, until: seconds };
  if (statusEl) statusEl.textContent = sub ? `${text} ${sub}` : text;
}

function startCountdown() {
  const keepDecor = state.decorations;
  state = freshState();
  state.decorations = keepDecor;
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.countdownBeep = 4;
  announce('🏁 ON THE GRID', '8 karts · 3 laps · cross the finish first!', 'info', 2.2);
}

function toMenu() {
  const keepDecor = state.decorations;
  state = freshState();
  state.decorations = keepDecor;
  state.phase = 'menu';
}

function playerControl() {
  return {
    throttle: (keys.up ? 1 : 0) - (keys.down ? 1 : 0),
    steer: steering(),
    drift: keys.drift,
  };
}

function handleItemEvent(event, kart) {
  if (!event) return;
  if (kart.id !== 0) return; // rival item sounds stay off-screen quiet
  if (event === 'boost' || event === 'star') sfx.boost();
  else if (event === 'shield') sfx.shieldUp();
  else if (event === 'throw') sfx.throwItem();
  else if (event === 'rocket') sfx.rocket();
  else if (event === 'drop') sfx.click();
}

function stepRace(dt) {
  state.time += dt;
  const player = state.karts[0];

  // Player first, then the AI field.
  if (!player.finished) driveKart(state, player, playerControl(), dt);
  else driveKart(state, player, aiControl(state, player, dt), dt); // victory lap autopilot
  for (const kart of state.karts) {
    if (kart.id === 0) continue;
    driveKart(state, kart, aiControl(state, kart, dt), dt);
  }
  collideKarts(state);
  if (state.pendingBump) { sfx.bump(); state.pendingBump = false; }
  if (state.pendingStarHit) {
    const victim = state.pendingStarHit;
    state.pendingStarHit = null;
    const result = hitKart(state, victim, 'Comet Star');
    if (victim.id === 0 && result === 'spin') sfx.hit();
  }
  state.order = rankKarts(state.karts);

  // Item boxes: pickup starts the roulette, then the item lands.
  for (const box of state.itemBoxes) {
    if (!box.active && state.time >= box.respawnAt) box.active = true;
    if (!box.active) continue;
    for (const kart of state.karts) {
      if (kart.finished || kart.item || kart.itemRoulette > 0) continue;
      const dx = kart.x - box.x;
      const dy = kart.y - box.y;
      if (dx * dx + dy * dy < 44 * 44) {
        box.active = false;
        box.respawnAt = state.time + 6;
        kart.itemRoulette = 0.85;
        spawnBurst(state, box.x, box.y, '#ffcf3f', 12, 150);
        if (kart.id === 0) sfx.pickup();
        break;
      }
    }
  }
  for (const kart of state.karts) {
    if (kart.itemRoulette > 0) {
      kart.itemRoulette -= dt;
      if (kart.itemRoulette <= 0) {
        kart.item = rollItem(kart.position, state.karts.length);
        if (kart.id === 0) sfx.itemReady();
      }
    }
  }

  const events = stepItems(state, dt);
  for (const ev of events) {
    if (ev.kart.id === 0) {
      if (ev.type === 'spin') { sfx.hit(); announce('💫 SPUN OUT!', ev.byPlayer ? '' : 'Shake it off — keep driving!', 'hit', 1.6); }
      if (ev.type === 'slip') { sfx.slip(); announce('🧼 SOAP SLICK!', 'Slippery!', 'hit', 1.6); }
      if (ev.type === 'shieldPop') { sfx.shieldPop(); announce('🫧 SHIELD POPPED!', 'It saved you that time', 'info', 1.6); }
    } else if (ev.byPlayer && ev.type === 'spin') {
      announce(`🎯 GOT ${ev.kart.name.toUpperCase()}!`, 'Direct hit!', 'info', 1.5);
      sfx.lap();
    }
  }

  // Boost / drift particle trails for the player.
  if ((player.boostTimer > 0 || player.starTimer > 0) && Math.random() < 0.75) {
    state.particles.push({
      x: player.x - Math.cos(player.angle) * 30,
      y: player.y - Math.sin(player.angle) * 30,
      vx: -player.vx * 0.25, vy: -player.vy * 0.25,
      life: 0.4, maxLife: 0.4, size: 7,
      colour: player.starTimer > 0 ? '#ffe45e' : '#ff8a3d', gravity: 0,
    });
  }
  if (player.drifting && Math.random() < 0.5) sfx.driftSpark();

  if (state.pendingBanner) {
    const b = state.pendingBanner;
    state.pendingBanner = null;
    announce(b.text, b.sub, b.kind, 2.6);
    if (b.kind === 'final') sfx.finalLap();
    else sfx.lap();
  }

  // Player finished: celebrate, let the field stream in, then classify.
  if (player.finished && state.phase === 'race') {
    if (state.confettiAt === 0) {
      state.confettiAt = state.time;
      sfx.fanfare();
      announce(player.position === 1 ? '🏆 YOU WIN!' : '🏁 FINISH!', `You crossed the line ${player.position === 1 ? 'first' : 'in ' + player.position + 'th'}`, 'final', 3.2);
      for (let i = 0; i < 90; i++) {
        state.particles.push({
          x: player.x + (Math.random() - 0.5) * 420,
          y: player.y - 120 + Math.random() * 160,
          vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 130,
          life: 1.6 + Math.random(), maxLife: 2.4, size: 4 + Math.random() * 5,
          colour: ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd4a7', '#ff8a3d'][i % 5], gravity: 0,
        });
      }
    }
    if (state.time - state.playerFinishedAt > 4.5 || state.finishOrder.length >= state.karts.length) {
      state.phase = 'finish';
      state.order = rankKarts(state.karts);
    }
  }
}

function stepCountdown(dt) {
  state.countdown -= dt;
  const beep = Math.ceil(state.countdown - 0.6);
  if (beep !== state.countdownBeep && beep >= 0) {
    state.countdownBeep = beep;
    sfx.countBeep(beep === 0);
  }
  // Engines rev on the grid; karts stay put until GO.
  if (state.countdown <= 0) {
    state.phase = 'race';
    state.time = 0;
    for (const kart of state.karts) kart.lapStart = 0;
    announce('🟢 GO!', 'Race to the chequered finish — 3 laps!', 'final', 1.8);
  }
}

function hitButton(buttons, click) {
  for (const [name, r] of Object.entries(buttons || {})) {
    if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) return name;
  }
  return null;
}

function handleInput() {
  const presses = takePresses();
  const clicks = takeClicks();
  const player = state.karts[0];
  for (const press of presses) {
    ensureAudio();
    if (press === 'code:KeyM') {
      const nowMuted = toggleMute();
      announce(nowMuted ? '🔇 MUTED' : '🔊 SOUND ON', '', 'info', 1.2);
    }
    if (press === 'code:KeyP' || press === 'code:Escape') {
      if (state.phase === 'race' || state.phase === 'countdown') state.phase = 'paused';
      else if (state.phase === 'paused') state.phase = 'race';
      else if (state.phase === 'help') state.phase = 'menu';
    }
    if (press === 'item') {
      if (state.phase === 'race') handleItemEvent(useItem(state, player), player);
      else if (state.phase === 'menu') { sfx.click(); startCountdown(); }
      else if (state.phase === 'finish') { sfx.click(); startCountdown(); }
    }
    if (press === 'code:KeyR' && (state.phase === 'race' || state.phase === 'paused' || state.phase === 'finish')) {
      startCountdown();
    }
    if (press === 'code:KeyH' && state.phase === 'menu') state.phase = 'help';
  }
  for (const click of clicks) {
    ensureAudio();
    if (state.phase === 'race') {
      // Clicking anywhere fires the held item (mouse play).
      handleItemEvent(useItem(state, player), player);
      continue;
    }
    const name = hitButton(state.buttons, click);
    if (!name) continue;
    sfx.click();
    if (name === 'start' || name === 'again' || name === 'restart') startCountdown();
    else if (name === 'help') state.phase = 'help';
    else if (name === 'back') state.phase = 'menu';
    else if (name === 'resume') state.phase = 'race';
    else if (name === 'menu') toMenu();
  }
}

// ---- Screenshot staging: deterministic scenes rendered by the real code. ----
function stageShot(kind) {
  state = freshState();
  const player = state.karts[0];
  const place = (kart, frac, lateral, progressLaps) => {
    const p = trackPoint(frac * TRACK.count, lateral);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * 330;
    kart.vy = Math.sin(p.angle) * 330;
    kart.speed = 330;
    const near = nearestSample(kart.x, kart.y);
    kart.sample = near.index;
    kart.lateral = near.lateral;
    kart.progress = progressLaps * TRACK.count + near.index;
    kart.lap = Math.min(TOTAL_LAPS, progressLaps + 1);
  };
  if (kind === 'grid') {
    state.phase = 'countdown';
    state.countdown = 1.9; // two red lights lit
    state.time = 0;
    announce('🏁 ON THE GRID', '8 karts · 3 laps · cross the finish first!', 'info', 99);
  } else if (kind === 'race') {
    state.phase = 'race';
    state.time = 34.7;
    // Player mid-pack on lap 2, boosting toward an item-box row.
    place(player, 0.082, -18, 1);
    player.item = 'chili';
    player.boostTimer = 1.2;
    const spots = [[1, 0.094, 58], [2, 0.108, -58], [4, 0.075, 42], [5, 0.069, -46], [3, 0.063, 8], [7, 0.055, -30], [6, 0.047, 36]];
    for (const [id, frac, lat] of spots) place(state.karts[id], frac, lat, 1);
    state.karts[2].shield = true;
    state.karts[5].item = 'coconut';
    announce('🎁 ITEM BOX!', 'Turbo Chili ready — SPACE to fire it!', 'info', 99);
  } else if (kind === 'final') {
    state.phase = 'race';
    state.time = 58.2;
    // Final lap, player leading through the S-bend, rocket incoming behind.
    place(player, 0.335, 12, 2);
    player.item = 'bubble';
    player.shield = true;
    const spots = [[4, 0.318, -34], [1, 0.31, 40], [2, 0.3, -8], [5, 0.292, 44], [3, 0.284, -42], [7, 0.276, 16], [6, 0.266, -24]];
    for (const [id, frac, lat] of spots) place(state.karts[id], frac, lat, 2);
    state.projectiles.push({
      kind: 'rocket',
      x: player.x - Math.cos(player.angle) * 150,
      y: player.y - Math.sin(player.angle) * 150,
      vx: Math.cos(player.angle) * 500, vy: Math.sin(player.angle) * 500,
      owner: 4, life: 5, spin: 0, targetId: 0,
    });
    announce('FINAL LAP!', 'Bring it home — one lap to go', 'final', 99);
  } else if (kind === 'finish') {
    state.phase = 'race';
    state.time = 74.6;
    // Player crossing the chequered line first, rivals streaming behind.
    place(player, 0.016, -10, 3);
    player.finished = true;
    player.finishTime = 74.6;
    player.bestLap = 23.4;
    player.boostTimer = 0.8;
    const spots = [[4, 0.972, 36], [1, 0.964, -42], [2, 0.955, 10], [5, 0.946, -20], [3, 0.938, 44], [7, 0.93, -38], [6, 0.922, 22]];
    for (const [id, frac, lat] of spots) place(state.karts[id], frac, lat, 2);
    for (let i = 0; i < 70; i++) {
      state.particles.push({
        x: player.x + (Math.random() - 0.5) * 460,
        y: player.y - 130 + Math.random() * 190,
        vx: 0, vy: 40, life: 2, maxLife: 2.4, size: 4 + Math.random() * 5,
        colour: ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd4a7', '#ff8a3d'][i % 5], gravity: 0,
      });
    }
    announce('🏆 YOU WIN!', 'You crossed the finish line first!', 'final', 99);
  } else {
    state.phase = 'menu';
  }
  state.order = rankKarts(state.karts);
  if (kind === 'finish') player.position = 1;
  // Age the banner past its fade-in so the staged render shows it fully.
  if (state.banner) state.banner.at = state.time - 0.6;
  if (statusEl) statusEl.textContent = `Emberwheel Kart Cup screenshot scene: ${kind}`;
}

const shotKind = new URLSearchParams(location.search).get('shot');
if (shotKind) stageShot(shotKind);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 1 / 30);
  const width = canvas.width;
  const height = canvas.height;

  if (!shotKind) handleInput();
  if (state.phase === 'countdown' && !shotKind) stepCountdown(dt);
  else if (state.phase === 'race' && !shotKind) stepRace(dt);
  if (state.banner && state.time - state.banner.at > state.banner.until) state.banner = null;
  if (!shotKind) stepParticles(state, dt);
  setEngine(Math.abs(state.karts[0].speed) / 610, state.phase === 'race' && !isMuted());

  // World.
  ctx.save();
  const cam = cameraFor(state, width, height);
  if (state.phase === 'menu' || state.phase === 'help') {
    // Slow orbit over the circuit behind the menu.
    const t = now / 1000;
    cam.x = Math.cos(t * 0.07) * 420;
    cam.y = Math.sin(t * 0.07) * 330 - 60;
    cam.zoom = Math.max(0.4, Math.min(width, height) / 1500);
  }
  applyCamera(ctx, cam);
  drawWorld(ctx, state, cam, now / 1000);
  ctx.restore();

  // Screen layer.
  state.buttons = {};
  if (state.phase === 'menu') state.buttons = drawMenu(ctx, state, width, height, mouse);
  else if (state.phase === 'help') state.buttons = drawHelp(ctx, width, height, mouse);
  else {
    drawHud(ctx, state, width, height);
    if (state.phase === 'paused') state.buttons = drawPause(ctx, width, height, mouse);
    if (state.phase === 'finish') state.buttons = drawFinish(ctx, state, width, height, mouse);
  }
}
requestAnimationFrame(frame);
