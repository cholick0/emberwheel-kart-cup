// Screen-space layer: race HUD (position, lap counter, item slot, speed,
// standings, minimap), countdown lights, banners, and the menu / help /
// pause / finish screens with mouse-clickable buttons.

import { COLOURS, GAME_TITLE, TRACK_NAME, TOTAL_LAPS, ITEMS } from './config.js';
import { TRACK, TRACK_BOUNDS } from './track.js';
import { roundRect } from './render.js';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = COLOURS.panel;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

export function drawHud(ctx, state, width, height) {
  const player = state.karts[0];
  drawPositionAndLap(ctx, state, player);
  drawStandings(ctx, state, width);
  drawItemSlot(ctx, state, player, width, height);
  drawSpeedometer(ctx, player, width, height);
  drawMinimap(ctx, state, width, height);
  drawRaceClock(ctx, state, width);
  // Banners wait for the race: during the countdown the lights panel
  // owns that part of the screen.
  if (state.banner && state.phase === 'race') drawBanner(ctx, state, width, height);
  if (state.phase === 'countdown') drawCountdown(ctx, state, width, height);
  if (player.offroad && state.phase === 'race' && !player.finished) {
    ctx.fillStyle = 'rgba(255, 207, 63, 0.95)';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ OFF TRACK — grass is slow!', width / 2, height - 108);
  }
  if (player.spinTimer > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💫 SPUN OUT!', width / 2, height * 0.30);
  }
}

function drawPositionAndLap(ctx, state, player) {
  panel(ctx, 18, 16, 196, 108);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(ordinal(player.position), 34, 72);
  ctx.fillStyle = COLOURS.cream;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`of ${state.karts.length} karts`, 128, 72);
  // The lap counter the whole race hangs on.
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px system-ui, sans-serif';
  const lapShown = Math.min(player.lap, TOTAL_LAPS);
  ctx.fillText(player.finished ? '🏁 FINISHED' : `LAP ${lapShown} / ${TOTAL_LAPS}`, 34, 108);
  // Lap progress pips (hidden once the FINISHED label takes the row).
  for (let i = 0; i < (player.finished ? 0 : TOTAL_LAPS); i++) {
    ctx.fillStyle = i < lapShown - 1 || player.finished ? COLOURS.gold : 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(168 + i * 17, 100, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStandings(ctx, state, width) {
  const rows = state.order;
  const w = 196;
  const x = width - w - 18;
  panel(ctx, x, 16, w, 34 + rows.length * 25);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('🏆 STANDINGS', x + 14, 40);
  rows.forEach((kart, i) => {
    const y = 66 + i * 25;
    if (kart.id === 0) {
      ctx.fillStyle = 'rgba(255,207,63,0.22)';
      roundRect(ctx, x + 7, y - 16, w - 14, 22, 6);
      ctx.fill();
    }
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(x + 24, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLOURS.cream;
    ctx.font = kart.id === 0 ? '900 15px system-ui, sans-serif' : '600 15px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${kart.name}`, x + 40, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,247,224,0.75)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(kart.finished ? '🏁' : `L${Math.min(kart.lap, TOTAL_LAPS)}`, x + w - 14, y);
    ctx.textAlign = 'left';
  });
}

function drawItemSlot(ctx, state, player, width, height) {
  const size = 104;
  const x = 18;
  const y = height - size - 18;
  panel(ctx, x, y, size, size, 16);
  ctx.textAlign = 'center';
  if (player.itemRoulette > 0) {
    const icons = Object.values(ITEMS).map((i) => i.icon);
    const icon = icons[Math.floor(state.time * 14) % icons.length];
    ctx.font = '46px system-ui, sans-serif';
    ctx.fillText(icon, x + size / 2, y + 58);
    ctx.fillStyle = COLOURS.cream;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('rolling…', x + size / 2, y + 86);
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '46px system-ui, sans-serif';
    ctx.fillText(item.icon, x + size / 2, y + 56);
    ctx.fillStyle = COLOURS.gold;
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText(item.label.toUpperCase(), x + size / 2, y + 82);
    ctx.fillStyle = 'rgba(255,247,224,0.8)';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('SPACE / click', x + size / 2, y + 97);
  } else {
    ctx.font = '40px system-ui, sans-serif';
    ctx.globalAlpha = 0.55;
    ctx.fillText('🎁', x + size / 2, y + 56);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,247,224,0.75)';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('grab a ? box', x + size / 2, y + 84);
  }
  if (player.shield) {
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('🫧', x + size - 6, y + 12);
  }
  void width;
}

function drawSpeedometer(ctx, player, width, height) {
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  panel(ctx, width - 168, height - 92, 150, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTimer > 0 ? '#ff8a3d' : '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), width - 66, height - 42);
  ctx.fillStyle = 'rgba(255,247,224,0.8)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('km/h', width - 34, height - 42);
  // Drift charge bar.
  if (player.drifting || player.driftCharge > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, width - 152, height - 32, 118, 8, 4);
    ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.85 ? '#5ec8ff' : COLOURS.gold;
    roundRect(ctx, width - 152, height - 32, 118 * Math.min(1, player.driftCharge / 1.1), 8, 4);
    ctx.fill();
  }
}

function drawMinimap(ctx, state, width, height) {
  const w = 208;
  const h = 168;
  const x = width - w - 18;
  const y = height - h - 112;
  panel(ctx, x, y, w, h);
  const b = TRACK_BOUNDS;
  const sx = (wx) => x + 14 + ((wx - b.minX) / (b.maxX - b.minX)) * (w - 28);
  const sy = (wy) => y + 14 + ((wy - b.minY) / (b.maxY - b.minY)) * (h - 28);
  ctx.beginPath();
  TRACK.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y));
    else ctx.lineTo(sx(s.x), sy(s.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#4a4f5e';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Finish tick.
  const f = TRACK.samples[0];
  ctx.fillStyle = COLOURS.gold;
  ctx.fillRect(sx(f.x) - 4, sy(f.y) - 4, 8, 8);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.id === 0 ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = kart.id === 0 ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = kart.id === 0 ? 2.5 : 1.2;
    ctx.stroke();
  }
}

function drawRaceClock(ctx, state, width) {
  panel(ctx, width / 2 - 118, 14, 236, 52);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText(`⏱ ${state.time > 0 ? formatTime(state.time) : '0:00.0'}`, width / 2, 50);
}

function drawBanner(ctx, state, width, height) {
  const banner = state.banner;
  const age = state.time - banner.at;
  const alpha = age < 0.18 ? age / 0.18 : age > banner.until - 0.4 ? Math.max(0, (banner.until - age) / 0.4) : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(width / 2, height * 0.21);
  const scale = 1 + Math.max(0, 0.25 - age) * 0.9;
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,24,40,0.9)';
  ctx.strokeText(banner.text, 0, 0);
  ctx.fillStyle = banner.kind === 'final' ? '#ff8a3d' : COLOURS.gold;
  ctx.fillText(banner.text, 0, 0);
  if (banner.sub) {
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, 0, 36);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(banner.sub, 0, 36);
  }
  ctx.restore();
}

function drawCountdown(ctx, state, width, height) {
  const t = state.countdown; // 3.6 -> 0
  const lit = t > 2.6 ? 1 : t > 1.6 ? 2 : t > 0.6 ? 3 : 3;
  const go = t <= 0.6;
  panel(ctx, width / 2 - 150, height * 0.16, 300, 118, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.cream;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(go ? 'GO GO GO!' : 'ON THE GRID — GET READY…', width / 2, height * 0.16 + 34);
  for (let i = 0; i < 3; i++) {
    const cx = width / 2 - 72 + i * 72;
    const cy = height * 0.16 + 78;
    ctx.fillStyle = go ? '#2fd45e' : i < lit ? '#e2492f' : 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx - 9, cy - 10, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- Full screens. Each returns clickable button rects for main.js. ----

export function button(ctx, x, y, w, h, label, primary, mouse) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffd95e' : COLOURS.gold) : hover ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = primary ? '#b8860b' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  ctx.fillStyle = primary ? '#1d2130' : '#ffffff';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return { x, y, w, h };
}

export function drawMenu(ctx, state, width, height, mouse) {
  // Sunset wash over the live circuit behind.
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(43, 24, 84, 0.55)');
  grad.addColorStop(0.55, 'rgba(226, 73, 47, 0.30)');
  grad.addColorStop(1, 'rgba(20, 24, 40, 0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'center';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,24,40,0.92)';
  ctx.strokeText('🏎️ EMBERWHEEL', width / 2, height * 0.20);
  ctx.fillStyle = COLOURS.gold;
  ctx.fillText('🏎️ EMBERWHEEL', width / 2, height * 0.20);
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.strokeText('KART CUP', width / 2, height * 0.20 + 62);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KART CUP', width / 2, height * 0.20 + 62);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.cream;
  ctx.fillText(`🌅 ${TRACK_NAME} · 8 karts · ${TOTAL_LAPS} laps · item boxes · one trophy`, width / 2, height * 0.20 + 104);

  const bw = 330;
  const bx = width / 2 - bw / 2;
  const by = height * 0.52;
  const buttons = {
    start: button(ctx, bx, by, bw, 64, '🏁  START RACE', true, mouse),
    help: button(ctx, bx, by + 80, bw, 54, '❓  HOW TO PLAY', false, mouse),
  };

  panel(ctx, width / 2 - 330, height - 118, 660, 88);
  ctx.fillStyle = COLOURS.cream;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('Drive:  W A S D / arrows      Drift:  SHIFT      Item:  SPACE / click', width / 2, height - 80);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,224,0.82)';
  ctx.fillText('Grab a glowing ? box, cross the chequered finish first — grass is slow, soap is slippery!', width / 2, height - 50);
  void state;
  return buttons;
}

export function drawHelp(ctx, width, height, mouse) {
  ctx.fillStyle = 'rgba(14, 17, 30, 0.78)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(760, width - 60);
  const h = Math.min(560, height - 60);
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText('❓ HOW TO PLAY', width / 2, y + 56);
  const lines = [
    ['🏁 Goal', `Beat 7 rival karts over ${TOTAL_LAPS} laps of ${TRACK_NAME}.`],
    ['🕹 Drive', 'W / ↑ accelerate · S / ↓ brake & reverse · A D / ← → steer'],
    ['💨 Drift', 'Hold SHIFT while steering at speed, release for a mini-turbo.'],
    ['🎁 Items', 'Drive through a glowing ? box, then SPACE (or click) to use it.'],
    ['🌶 Turbo Chili', 'Fiery speed burst.  ⭐ Comet Star: fast + unstoppable.'],
    ['🫧 Bubble Shield', 'Blocks one hit.  🧼 Soap Slick: dropped behind you.'],
    ['🥥 Coconut', 'Rolls ahead and spins a rival.  🚀 Pocket Rocket homes in.'],
    ['⚠ Watch out', 'Grass and sand slow you down. The lap counter is top-left;'],
    ['', 'the minimap (bottom-right) shows every kart. P pauses, M mutes.'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([head, body], i) => {
    const ly = y + 104 + i * 40;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(head, x + 42, ly);
    ctx.fillStyle = 'rgba(255,247,224,0.9)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(body, x + 232, ly);
  });
  return {
    back: button(ctx, width / 2 - 150, y + h - 78, 300, 54, '⬅  BACK', true, mouse),
  };
}

export function drawPause(ctx, width, height, mouse) {
  ctx.fillStyle = 'rgba(14, 17, 30, 0.66)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('⏸ PAUSED', width / 2, height * 0.34);
  const bw = 320;
  const bx = width / 2 - bw / 2;
  const by = height * 0.44;
  return {
    resume: button(ctx, bx, by, bw, 58, '▶  RESUME', true, mouse),
    restart: button(ctx, bx, by + 74, bw, 54, '↻  RESTART RACE', false, mouse),
    menu: button(ctx, bx, by + 144, bw, 54, '🏠  MAIN MENU', false, mouse),
  };
}

export function drawFinish(ctx, state, width, height, mouse) {
  const player = state.karts[0];
  ctx.fillStyle = 'rgba(14, 17, 30, 0.58)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(620, width - 50);
  const x = width / 2 - w / 2;
  const y = height * 0.10;
  panel(ctx, x, y, w, height * 0.80, 22);
  ctx.textAlign = 'center';
  const won = player.position === 1;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillStyle = won ? COLOURS.gold : '#ffffff';
  ctx.fillText(won ? '🏆 YOU WIN!' : `🏁 ${ordinal(player.position).toUpperCase()} PLACE`, width / 2, y + 68);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.cream;
  ctx.fillText(
    `${GAME_TITLE} · your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    width / 2, y + 102,
  );
  // Full classification.
  state.order.forEach((kart, i) => {
    const ry = y + 148 + i * 42;
    if (kart.id === 0) {
      ctx.fillStyle = 'rgba(255,207,63,0.24)';
      roundRect(ctx, x + 26, ry - 28, w - 52, 38, 9);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = '900 23px system-ui, sans-serif';
    ctx.fillStyle = i === 0 ? COLOURS.gold : '#ffffff';
    ctx.fillText(`${['🥇', '🥈', '🥉'][i] || `${i + 1}.`}`, x + 44, ry);
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(x + 104, ry - 8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
    ctx.fillStyle = COLOURS.cream;
    ctx.font = kart.id === 0 ? '900 22px system-ui, sans-serif' : '700 22px system-ui, sans-serif';
    ctx.fillText(kart.name, x + 128, ry);
    ctx.textAlign = 'right';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,247,224,0.85)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(kart.lap, TOTAL_LAPS)}`, x + w - 44, ry);
  });
  ctx.textAlign = 'center';
  const bw = 300;
  return {
    again: button(ctx, width / 2 - bw - 12, y + height * 0.80 - 76, bw, 56, '↻  RACE AGAIN', true, mouse),
    menu: button(ctx, width / 2 + 12, y + height * 0.80 - 76, bw, 56, '🏠  MAIN MENU', false, mouse),
  };
}
