// Tiny WebAudio synth: every sound in the game is generated here, so the
// game ships no audio files and makes no network requests. The context is
// created lazily on the first user gesture (browser autoplay rules).

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol = 0.2, freq = 900, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0.18); },
  countBeep(final) {
    if (final) { tone(880, 0.45, 'square', 0.16); tone(1320, 0.45, 'triangle', 0.14); }
    else tone(440, 0.18, 'square', 0.14);
  },
  pickup() { tone(740, 0.09, 'triangle', 0.22); tone(1108, 0.14, 'triangle', 0.22, null, 0.07); },
  itemReady() { tone(988, 0.1, 'sine', 0.2); tone(1318, 0.16, 'sine', 0.2, null, 0.08); },
  boost() { noiseBurst(0.5, 0.28, 1400); tone(220, 0.5, 'sawtooth', 0.08, 720); },
  driftSpark() { noiseBurst(0.12, 0.06, 2600); },
  shieldUp() { tone(523, 0.25, 'sine', 0.18, 784); },
  shieldPop() { tone(784, 0.2, 'sine', 0.22, 392); noiseBurst(0.15, 0.15, 1800); },
  throwItem() { tone(500, 0.18, 'triangle', 0.16, 900); },
  hit() { noiseBurst(0.3, 0.32, 500); tone(160, 0.35, 'square', 0.16, 70); },
  slip() { tone(900, 0.4, 'sine', 0.18, 300); },
  bump() { noiseBurst(0.12, 0.18, 350); },
  lap() { tone(784, 0.14, 'triangle', 0.22); tone(1046, 0.22, 'triangle', 0.22, null, 0.12); },
  finalLap() { tone(659, 0.14, 'square', 0.14); tone(880, 0.14, 'square', 0.14, null, 0.14); tone(1174, 0.3, 'square', 0.14, null, 0.28); },
  fanfare() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(f, 0.32, 'triangle', 0.24, null, i * 0.16));
  },
  rocket() { noiseBurst(0.7, 0.22, 2000); tone(300, 0.7, 'sawtooth', 0.07, 1100); },
};

// A soft two-stroke putter whose pitch follows the player's speed.
export function setEngine(speedRatio, racing) {
  if (!ctx) return;
  if (!engineOsc) {
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
  }
  const target = racing && !muted ? 0.028 + Math.abs(speedRatio) * 0.035 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(55 + Math.abs(speedRatio) * 165, ctx.currentTime, 0.06);
}
