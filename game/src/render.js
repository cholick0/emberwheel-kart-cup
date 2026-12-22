// World rendering: grass, the circuit, decorations, item boxes, hazards,
// projectiles, particles and the karts themselves. North-up camera that
// follows the player with a little look-ahead; everything is drawn with
// canvas paths — no image assets, no network.

import { COLOURS, TRACK_HALF_WIDTH } from './config.js';
import { TRACK, trackPoint } from './track.js';

export function cameraFor(state, width, height) {
  const player = state.karts[0];
  const zoom = Math.max(0.62, Math.min(1.05, Math.min(width, height) / 760));
  const lookX = player.vx * 0.32;
  const lookY = player.vy * 0.32;
  return {
    x: player.x + lookX,
    y: player.y + lookY,
    zoom,
    width,
    height,
  };
}

function applyCamera(ctx, cam) {
  ctx.translate(cam.width / 2, cam.height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
}

function visible(cam, x, y, margin = 220) {
  const hw = cam.width / 2 / cam.zoom + margin;
  const hh = cam.height / 2 / cam.zoom + margin;
  return Math.abs(x - cam.x) < hw && Math.abs(y - cam.y) < hh;
}

export function drawWorld(ctx, state, cam, time) {
  drawGrass(ctx, cam);
  drawDecorations(ctx, state, cam, time, 'under');
  drawTrack(ctx, cam, time);
  drawItemBoxes(ctx, state, cam, time);
  drawHazards(ctx, state, cam);
  drawDecorations(ctx, state, cam, time, 'over');
  drawProjectiles(ctx, state, cam, time);
  // Karts sorted by y so overlaps read correctly.
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, state);
}

function drawGrass(ctx, cam) {
  const hw = cam.width / 2 / cam.zoom + 40;
  const hh = cam.height / 2 / cam.zoom + 40;
  ctx.fillStyle = COLOURS.grassA;
  ctx.fillRect(cam.x - hw, cam.y - hh, hw * 2, hh * 2);
  // Mown stripes in world space.
  ctx.fillStyle = COLOURS.grassB;
  const stripe = 190;
  const startX = Math.floor((cam.x - hw) / stripe) * stripe;
  for (let x = startX; x < cam.x + hw; x += stripe * 2) {
    ctx.fillRect(x, cam.y - hh, stripe, hh * 2);
  }
}

function strokeCentreLine(ctx, width, style, dash = null, dashOffset = 0) {
  const samples = TRACK.samples;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineDashOffset = dashOffset;
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTrack(ctx, cam, time) {
  const half = TRACK_HALF_WIDTH;
  // Sandy run-off, then red/white kerbs, then asphalt.
  strokeCentreLine(ctx, (half + 30) * 2, COLOURS.sand);
  strokeCentreLine(ctx, (half + 13) * 2, COLOURS.kerbWhite);
  strokeCentreLine(ctx, (half + 13) * 2, COLOURS.kerbRed, [46, 46]);
  strokeCentreLine(ctx, half * 2, COLOURS.asphalt);
  // Subtle tyre-polished racing line.
  strokeCentreLine(ctx, half * 1.15, 'rgba(255,255,255,0.045)');
  // Centre dashes.
  strokeCentreLine(ctx, 5, 'rgba(255,247,224,0.55)', [34, 40]);
  drawStartLine(ctx);
  drawGridSlots(ctx);
  drawDirectionArrows(ctx, time);
}

function drawStartLine(ctx) {
  const a = trackPoint(0, -TRACK_HALF_WIDTH);
  const b = trackPoint(0, TRACK_HALF_WIDTH);
  const cols = 8;
  const rows = 2;
  const cell = 15;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  const width = Math.hypot(b.x - a.x, b.y - a.y);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#15161c' : '#fdfdf8';
      // Offset up-track of the gantry banner so the chequers stay visible.
      ctx.fillRect((c / cols) * width, (r - rows / 2) * cell - 30, width / cols + 1, cell);
    }
  }
  ctx.restore();
  // Start gantry: two posts and a chequered banner over the line.
  const left = trackPoint(0, -TRACK_HALF_WIDTH - 26);
  const right = trackPoint(0, TRACK_HALF_WIDTH + 26);
  ctx.strokeStyle = '#2b2f3d';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(right.x, right.y);
  ctx.stroke();
  const mid = trackPoint(0, 0);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(mid.angle + Math.PI / 2);
  ctx.fillStyle = '#1d2130';
  roundRect(ctx, -118, -21, 236, 42, 9);
  ctx.fill();
  ctx.fillStyle = COLOURS.gold;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ START · FINISH ★', 0, 1);
  ctx.restore();
}

function drawGridSlots(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -38 : 38;
    const back = 46 + row * 62;
    const p = trackPoint(-back / (TRACK.length / TRACK.count), col);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-26, -17, 52, 34);
    ctx.restore();
  }
}

function drawDirectionArrows(ctx, time) {
  ctx.fillStyle = 'rgba(255,207,63,0.8)';
  for (let i = 0; i < TRACK.count; i += 52) {
    const p = trackPoint(i, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -15);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-12, 15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  void time;
}

function drawItemBoxes(ctx, state, cam, time) {
  for (const box of state.itemBoxes) {
    if (!visible(cam, box.x, box.y, 90)) continue;
    const bob = Math.sin(time * 3.2 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    // Ground glow + shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 16 - bob, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (box.active) {
      const pulse = 0.55 + Math.sin(time * 4 + box.spin) * 0.2;
      ctx.fillStyle = `rgba(255, 207, 63, ${pulse * 0.35})`;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(Math.sin(time * 2.2 + box.spin) * 0.16);
      const grad = ctx.createLinearGradient(-19, -19, 19, 19);
      grad.addColorStop(0, '#ffe98a');
      grad.addColorStop(0.55, '#ffb52e');
      grad.addColorStop(1, '#ff7a2f');
      ctx.fillStyle = grad;
      roundRect(ctx, -19, -19, 38, 38, 8);
      ctx.fill();
      ctx.strokeStyle = '#fff7e0';
      ctx.lineWidth = 3;
      roundRect(ctx, -19, -19, 38, 38, 8);
      ctx.stroke();
      ctx.fillStyle = '#7a2d12';
      ctx.font = '900 27px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 2);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 3;
      roundRect(ctx, -16, -16, 32, 32, 8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawHazards(ctx, state, cam) {
  for (const h of state.hazards) {
    if (!visible(cam, h.x, h.y, 80)) continue;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.fillStyle = 'rgba(140, 220, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 27, 19, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [bx, by, r] of [[-10, -5, 6], [7, 3, 8], [14, -8, 4], [-16, 7, 4]]) {
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🧼', 0, 6);
    ctx.restore();
  }
}

function drawProjectiles(ctx, state, cam, time) {
  for (const p of state.projectiles) {
    if (!visible(cam, p.x, p.y, 90)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.kind === 'coconut') {
      ctx.rotate(p.spin);
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a06a35';
      ctx.beginPath();
      ctx.arc(-4, -4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2c12';
      for (const [ex, ey] of [[-4, 2], [4, 2], [0, 7]]) {
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.rotate(Math.atan2(p.vy, p.vx));
      const flame = 16 + Math.sin(time * 40) * 6;
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.lineTo(-14 - flame, 0);
      ctx.lineTo(-14, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2f2f2';
      roundRect(ctx, -15, -8, 32, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#e2492f';
      ctx.beginPath();
      ctx.moveTo(17, -8);
      ctx.lineTo(30, 0);
      ctx.lineTo(17, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-15, -14, 9, 6);
      ctx.fillRect(-15, 8, 9, 6);
    }
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.25, dt);
    p.vy *= Math.pow(0.25, dt);
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// One kart, drawn pointing along +x in local space: chunky tyres, coloured
// bodywork, seat, driver with helmet, exhaust flames when boosting, a
// bubble when shielded, stars when spinning, and a name plate above.
export function drawKart(ctx, kart, time) {
  const spec = kart.spec;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 9, 27, 15, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle);

  // Boost flames.
  if ((kart.boostTimer > 0 || kart.starTimer > 0) && kart.spinTimer <= 0) {
    const flicker = 0.75 + Math.sin(time * 42 + kart.id * 2) * 0.35;
    for (const side of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, side, -24 - 44 * flicker, side);
      grad.addColorStop(0, kart.starTimer > 0 ? '#fff3a0' : '#ffd23f');
      grad.addColorStop(0.5, '#ff8a3d');
      grad.addColorStop(1, 'rgba(226,73,47,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-23, side - 5);
      ctx.lineTo(-24 - 46 * flicker, side);
      ctx.lineTo(-23, side + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Drift sparks.
  if (kart.drifting) {
    ctx.fillStyle = kart.driftCharge > 0.85 ? '#5ec8ff' : '#ffd23f';
    for (let i = 0; i < 5; i++) {
      const sx = -20 - Math.random() * 14;
      const sy = (i % 2 === 0 ? -15 : 15) + (Math.random() - 0.5) * 7;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tyres.
  ctx.fillStyle = '#1b1d26';
  for (const [wx, wy, front] of [[15, -16, 1], [15, 16, 1], [-16, -17, 0], [-16, 17, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis);
    roundRect(ctx, -8, -5.5, 16, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#3c404e';
    roundRect(ctx, -8, -2, 16, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#1b1d26';
    ctx.restore();
  }
  // Chassis + nose + rear wing.
  ctx.fillStyle = spec.trim;
  roundRect(ctx, -24, -14, 50, 28, 9);
  ctx.fill();
  ctx.fillStyle = spec.body;
  roundRect(ctx, -21, -12, 46, 24, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(25, -10);
  ctx.lineTo(36, 0);
  ctx.lineTo(25, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = spec.trim;
  roundRect(ctx, -28, -17, 8, 34, 3);
  ctx.fill();
  // Racing stripe + number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-20, -3, 44, 6);
  ctx.beginPath();
  ctx.arc(14, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2130';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.id + 1), 14, 0.5);
  // Seat + driver: suit, arms to the wheel, helmet with visor.
  ctx.fillStyle = '#262a38';
  roundRect(ctx, -16, -10, 20, 20, 6);
  ctx.fill();
  ctx.strokeStyle = spec.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(7, -6);
  ctx.moveTo(-6, 8);
  ctx.lineTo(7, 6);
  ctx.stroke();
  ctx.strokeStyle = '#15161c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(9, 0, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = spec.helmet;
  ctx.beginPath();
  ctx.arc(-7, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.body;
  ctx.beginPath();
  ctx.arc(-7, 0, 10, Math.PI * 0.85, Math.PI * 1.75);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#22304a';
  roundRect(ctx, -2, -7, 7, 14, 3.5);
  ctx.fill();

  ctx.restore();

  // Shield bubble + spin stars + name plate (screen-aligned).
  if (kart.shield) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(159,232,255,0.9)';
    ctx.fillStyle = 'rgba(159,232,255,0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34 + Math.sin(time * 5 + kart.id) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(-13, -16, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (kart.starTimer > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.font = '17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 4 + (i * Math.PI * 2) / 3;
      ctx.fillText('⭐', Math.cos(a) * 32, Math.sin(a) * 26 - 6);
    }
    ctx.restore();
  }
  if (kart.spinTimer > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 34);
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i * Math.PI * 2) / 3;
      ctx.fillText('💫', Math.cos(a) * 17, Math.sin(a) * 6);
    }
    ctx.restore();
  }
  // Name plate: the player gets a gold plate and a bouncing marker.
  ctx.save();
  ctx.translate(kart.x, kart.y - 40);
  const label = kart.id === 0 ? '▼ YOU' : kart.name;
  ctx.font = kart.id === 0 ? '900 15px system-ui, sans-serif' : '700 13px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.id === 0 ? COLOURS.gold : 'rgba(20,24,40,0.78)';
  roundRect(ctx, -w / 2, -12, w, 22, 11);
  ctx.fill();
  ctx.fillStyle = kart.id === 0 ? '#1d2130' : '#fff7e0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawDecorations(ctx, state, cam, time, layer) {
  for (const d of state.decorations) {
    const tall = d.kind === 'palm' || d.kind === 'tree' || d.kind === 'grandstand' || d.kind === 'flag';
    if (layer === 'under' && tall) continue;
    if (layer === 'over' && !tall) continue;
    if (!visible(cam, d.x, d.y, 340)) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.size, d.size);
    switch (d.kind) {
      case 'pond': drawPond(ctx, time, d); break;
      case 'palm': drawPalm(ctx, time, d); break;
      case 'tree': drawTree(ctx, d); break;
      case 'tent': drawTent(ctx, d); break;
      case 'cone': drawCone(ctx); break;
      case 'flag': drawFlag(ctx, time, d); break;
      case 'rock': drawRock(ctx, d); break;
      case 'grandstand': drawGrandstand(ctx, time); break;
      default: break;
    }
    ctx.restore();
  }
}

function drawPond(ctx, time, d) {
  ctx.fillStyle = COLOURS.sand;
  ctx.beginPath();
  ctx.ellipse(0, 0, 215, 140, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3fa7d6';
  ctx.beginPath();
  ctx.ellipse(0, 0, 195, 122, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const r = 46 + i * 38 + Math.sin(time * 1.4 + d.phase + i) * 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.5, r * 0.92, 0.3, 0.4, 2.4);
    ctx.stroke();
  }
}

function drawPalm(ctx, time, d) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(10, 12, 30, 12, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.quadraticCurveTo(6, -8, 14, -26);
  ctx.stroke();
  const sway = Math.sin(time * 1.3 + d.phase) * 0.05;
  ctx.strokeStyle = '#2e9e57';
  ctx.lineWidth = 6;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + sway;
    ctx.beginPath();
    ctx.moveTo(14, -26);
    ctx.quadraticCurveTo(
      14 + Math.cos(a) * 26, -26 + Math.sin(a) * 20 - 12,
      14 + Math.cos(a) * 44, -26 + Math.sin(a) * 34 + 6,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#6e4525';
  ctx.beginPath();
  ctx.arc(10, -22, 5, 0, Math.PI * 2);
  ctx.arc(19, -21, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, d) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(8, 12, 34, 13, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(-4, -4, 8, 18);
  const greens = ['#2e8b4f', '#35a35c', '#43b96a'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc((i - 1) * 15, -20 - (i === 1 ? 13 : 0), 24 - i * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (d.hue > 0.6) {
    ctx.fillStyle = '#ff8fab';
    for (const [fx, fy] of [[-18, -28], [4, -42], [20, -24], [-4, -18]]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTent(ctx, d) {
  const stripes = ['#e2492f', '#ffcf3f', '#3fa7ff', '#2fd4a7'];
  const c = stripes[Math.floor(d.hue * stripes.length) % stripes.length];
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(6, 16, 40, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  ctx.beginPath();
  ctx.moveTo(-38, 16);
  ctx.lineTo(0, -34);
  ctx.lineTo(38, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c;
  for (const t of [-0.66, -0.22, 0.22, 0.66]) {
    ctx.beginPath();
    ctx.moveTo(t * 38 - 7, 16);
    ctx.lineTo(0, -34);
    ctx.lineTo(t * 38 + 7, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.moveTo(-9, 16);
  ctx.lineTo(0, -6);
  ctx.lineTo(9, 16);
  ctx.closePath();
  ctx.fill();
}

function drawCone(ctx) {
  ctx.fillStyle = '#ff7a2f';
  ctx.beginPath();
  ctx.moveTo(-9, 9);
  ctx.lineTo(0, -13);
  ctx.lineTo(9, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fdfdf8';
  ctx.fillRect(-5.5, -3, 11, 5);
  ctx.fillStyle = '#d95d1e';
  ctx.fillRect(-11, 8, 22, 4);
}

function drawFlag(ctx, time, d) {
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(0, -42);
  ctx.stroke();
  const wave = Math.sin(time * 6 + d.phase) * 4;
  const colours = ['#e2492f', '#3fa7ff', '#ffcf3f', '#2fd4a7', '#ff5d8f'];
  ctx.fillStyle = colours[Math.floor(d.hue * colours.length) % colours.length];
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.quadraticCurveTo(16, -44 + wave, 32, -38 + wave);
  ctx.quadraticCurveTo(16, -32 + wave, 0, -28);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, d) {
  ctx.fillStyle = '#9aa0ae';
  ctx.beginPath();
  ctx.moveTo(-20, 10);
  ctx.lineTo(-12, -12);
  ctx.lineTo(6, -18);
  ctx.lineTo(21, -4);
  ctx.lineTo(18, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b7bdc9';
  ctx.beginPath();
  ctx.moveTo(-12, -12);
  ctx.lineTo(6, -18);
  ctx.lineTo(4, 2);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fill();
  void d;
}

function drawGrandstand(ctx, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(ctx, -238, -52, 490, 128, 14);
  ctx.fill();
  ctx.fillStyle = '#2b3a67';
  roundRect(ctx, -248, -66, 490, 128, 14);
  ctx.fill();
  // Crowd rows: bobbing dots in bright colours.
  const crowd = ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd4a7', '#fdfdf8', '#ff8a3d'];
  let seed = 7;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 34; i++) {
      const x = -228 + i * 13.6 + rand() * 5;
      const y = -44 + row * 24 + Math.sin(time * 5 + i * 0.9 + row) * 2.2;
      ctx.fillStyle = crowd[Math.floor(rand() * crowd.length)];
      ctx.beginPath();
      ctx.arc(x, y, 5.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = COLOURS.gold;
  roundRect(ctx, -248, -86, 490, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#1d2130';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBERWHEEL GRANDSTAND', -3, -72);
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export { applyCamera };
