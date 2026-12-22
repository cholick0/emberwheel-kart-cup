// Keyboard + mouse input. Keys are tracked as held state for driving and
// as one-shot presses for menus/items; the mouse reports clicks in canvas
// coordinates so render.js buttons can be hit-tested by main.js.

export const keys = {
  up: false, down: false, left: false, right: false,
  drift: false, item: false,
};

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', KeyK: 'drift',
  Space: 'item', KeyE: 'item', KeyJ: 'item', Enter: 'item',
};

let pressQueue = [];
let clickQueue = [];
export const mouse = { x: -999, y: -999, down: false };

export function installInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    const action = KEYMAP[e.code];
    if (action && !e.repeat) {
      keys[action] = true;
      pressQueue.push(action);
    }
    if (!e.repeat) pressQueue.push('code:' + e.code);
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) keys[action] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true;
    clickQueue.push({ x: p.x, y: p.y });
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    const p = toCanvas(t);
    clickQueue.push({ x: p.x, y: p.y });
  }, { passive: true });
}

// Drain one-shot presses since last frame: driving actions ('item') and
// raw codes ('code:KeyP') for pause/mute/restart shortcuts.
export function takePresses() {
  const out = pressQueue;
  pressQueue = [];
  return out;
}

export function takeClicks() {
  const out = clickQueue;
  clickQueue = [];
  return out;
}

export function steering() {
  return (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
}
