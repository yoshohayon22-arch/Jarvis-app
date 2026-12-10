// Contrôles : clavier (MacBook, QWERTY et AZERTY), écran tactile (iPhone) et manette.
export class Input {
  constructor(target) {
    this.handlers = new Set();
    this.pad = { prev: {}, axisX: 0, axisY: 0 };
    this.gamepadConnected = false;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.metaKey || e.ctrlKey) return;
      const a = KEYMAP[e.code];
      if (a) { this.emit(a, 'key', e.code); if (!(e.target && e.target.tagName === 'INPUT')) e.preventDefault(); }
      else this.emit('any', 'key', e.code);
    });

    // Glissements : on déclenche dès que le doigt a parcouru assez de distance.
    let sx = 0, sy = 0, fired = false, active = false;
    target.addEventListener('touchstart', (e) => {
      const p = e.changedTouches[0]; sx = p.clientX; sy = p.clientY; fired = false; active = true;
    }, { passive: true });
    target.addEventListener('touchmove', (e) => {
      if (!active || fired) return;
      const p = e.changedTouches[0], dx = p.clientX - sx, dy = p.clientY - sy;
      const th = Math.min(40, window.innerWidth * 0.06);
      if (Math.abs(dx) > th || Math.abs(dy) > th) {
        fired = true;
        if (Math.abs(dx) > Math.abs(dy)) this.emit(dx > 0 ? 'right' : 'left', 'touch');
        else this.emit(dy > 0 ? 'down' : 'jump', 'touch');
      }
      e.preventDefault();
    }, { passive: false });
    target.addEventListener('touchend', () => {
      if (active && !fired) this.emit('tap', 'touch');
      active = false;
    }, { passive: true });

    window.addEventListener('gamepadconnected', () => { this.gamepadConnected = true; });
  }

  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(action, source, raw = action) { for (const h of this.handlers) h(action, source, raw); }

  // La manette se lit à chaque image.
  poll() {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads && [...pads].find((p) => p && p.connected);
    if (!gp) return;
    const prev = this.pad.prev, now = {};
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const map = { 0: ['jump', 'A'], 1: ['down', 'B'], 2: ['trick', 'X'], 3: ['trick', 'Y'], 9: ['pause', 'start'], 12: ['jump', 'up'], 13: ['down', 'down'], 14: ['left', 'left'], 15: ['right', 'right'] };
    for (const i in map) {
      now[i] = btn(+i);
      if (now[i] && !prev[i]) this.emit(map[i][0], 'pad', map[i][1]);
    }
    // Stick gauche : déclenchement sur front, avec zone morte.
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const nx = ax > 0.55 ? 1 : ax < -0.55 ? -1 : 0, ny = ay > 0.6 ? 1 : ay < -0.6 ? -1 : 0;
    if (nx !== this.pad.axisX && nx !== 0) this.emit(nx > 0 ? 'right' : 'left', 'pad', nx > 0 ? 'right' : 'left');
    if (ny !== this.pad.axisY && ny !== 0) this.emit(ny > 0 ? 'down' : 'jump', 'pad', ny > 0 ? 'down' : 'up');
    this.pad.axisX = nx; this.pad.axisY = ny;
    this.pad.prev = now;
    this.gamepadConnected = true;
  }
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', Space: 'jump',
  ArrowDown: 'down', KeyS: 'down',
  KeyX: 'trick', ShiftLeft: 'trick', ShiftRight: 'trick', KeyE: 'trick', KeyF: 'trick',
  Escape: 'pause', KeyP: 'pause',
  Enter: 'confirm',
};
