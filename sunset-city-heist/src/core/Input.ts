// Entrées : manette PS5 (DualSense) en priorité, clavier + souris en secours.
// Tout passe par des « actions » pour que le reste du jeu ignore le périphérique.
//
// Correspondance Gamepad API « standard » de la DualSense (Chrome / Safari / Firefox) :
//  0 ✕   1 ○   2 □   3 △   4 L1   5 R1   6 L2   7 R2   8 Créer   9 Options
//  10 L3  11 R3  12 haut  13 bas  14 gauche  15 droite  16 PS  17 pavé tactile
//  Axes : 0/1 stick gauche, 2/3 stick droit.

import { settings } from './Settings';

export type Action =
  | 'jump' | 'crouch' | 'interact' | 'switchWeapon'
  | 'gadget' | 'throw' | 'aim' | 'fire'
  | 'run' | 'melee'
  | 'leanLeft' | 'leanRight' | 'lamp' | 'dropBag'
  | 'pause' | 'map' | 'debug';

export type UiKey = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

const PAD_BUTTONS: Record<Action, number> = {
  jump: 0, crouch: 1, interact: 2, switchWeapon: 3,
  gadget: 4, throw: 5, aim: 6, fire: 7,
  debug: 8, pause: 9, run: 10, melee: 11,
  lamp: 12, dropBag: 13, leanLeft: 14, leanRight: 15,
  map: 17,
};

const KEYS: Record<Action, string[]> = {
  jump: ['Space'], crouch: ['KeyC', 'ControlLeft'], interact: ['KeyE'], switchWeapon: ['KeyQ'],
  gadget: ['KeyG'], throw: ['KeyT'], aim: ['Mouse2'], fire: ['Mouse0'],
  run: ['ShiftLeft'], melee: ['KeyV'], leanLeft: ['KeyZ'], leanRight: ['KeyX'],
  lamp: ['KeyF'], dropBag: ['KeyB'], pause: ['Escape', 'KeyP'], map: ['Tab', 'KeyM'], debug: ['F3', 'Backquote'],
};

export type Device = 'gamepad' | 'keyboard';

export class Input {
  /** Déplacement (-1..1), x droite, y avant. */
  readonly move = { x: 0, y: 0 };
  /** Regard manette (-1..1, déjà avec zone morte et courbe). */
  readonly look = { x: 0, y: 0 };
  /** Déplacement souris accumulé depuis la dernière frame (pixels). */
  readonly mouse = { x: 0, y: 0 };
  lastDevice: Device = 'keyboard';
  padName = '';

  private down = new Set<Action>();
  private prev = new Set<Action>();
  private keys = new Set<string>();
  private uiQueue: UiKey[] = [];
  private uiRepeat = new Map<UiKey, number>();
  private padPrevButtons: boolean[] = [];
  private rumbleUntil = 0;
  pointerLocked = false;

  constructor(private canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'F3') e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.code);
        const ui = keyToUi(e.code);
        if (ui) this.uiQueue.push(ui);
      }
      this.lastDevice = 'keyboard';
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousedown', (e) => {
      this.keys.add('Mouse' + e.button);
      this.lastDevice = 'keyboard';
    });
    addEventListener('mouseup', (e) => this.keys.delete('Mouse' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      this.mouse.x += e.movementX;
      this.mouse.y += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    addEventListener('gamepadconnected', (e) => {
      this.padName = (e as GamepadEvent).gamepad.id;
      this.lastDevice = 'gamepad';
      console.info('Manette connectée :', this.padName);
    });
  }

  requestPointerLock(): void {
    if (this.lastDevice === 'keyboard' && !this.pointerLocked) {
      this.canvas.requestPointerLock?.()?.catch?.(() => {});
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** À appeler une fois par frame, avant la logique du jeu. */
  update(now: number): void {
    this.prev = new Set(this.down);
    this.down.clear();
    this.move.x = this.move.y = 0;
    this.look.x = this.look.y = 0;

    // Clavier / souris
    for (const a of Object.keys(KEYS) as Action[]) {
      if (KEYS[a].some((k) => this.keys.has(k))) this.down.add(a);
    }
    const k = this.keys;
    this.move.x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    this.move.y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);

    // Manette
    const p = this.pad();
    if (p) {
      const dz = settings.value.deadzone;
      const [lx, ly] = radialDeadzone(p.axes[0] ?? 0, p.axes[1] ?? 0, dz);
      const [rx, ry] = radialDeadzone(p.axes[2] ?? 0, p.axes[3] ?? 0, dz);
      if (Math.abs(lx) + Math.abs(ly) > 0) {
        this.move.x = lx;
        this.move.y = -ly;
      }
      // Courbe de réponse : précise au centre, rapide en bout de course.
      const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.8);
      this.look.x = curve(rx);
      this.look.y = curve(ry);

      const anyActivity = p.buttons.some((b) => b.pressed) || Math.hypot(lx, ly, rx, ry) > 0;
      if (anyActivity) {
        this.lastDevice = 'gamepad';
        if (this.pointerLocked) this.releasePointerLock();
      }
      for (const a of Object.keys(PAD_BUTTONS) as Action[]) {
        const b = p.buttons[PAD_BUTTONS[a]];
        if (b && (b.pressed || b.value > 0.35)) this.down.add(a);
      }
      // Navigation des menus : croix, stick gauche (avec répétition), ✕ / ○.
      const btn = (i: number) => !!p.buttons[i]?.pressed;
      const edge = (i: number) => btn(i) && !this.padPrevButtons[i];
      if (edge(0)) this.uiQueue.push('confirm');
      if (edge(1)) this.uiQueue.push('back');
      this.repeatUi('up', btn(12) || ly < -0.6, now);
      this.repeatUi('down', btn(13) || ly > 0.6, now);
      this.repeatUi('left', btn(14) || lx < -0.6, now);
      this.repeatUi('right', btn(15) || lx > 0.6, now);
      this.padPrevButtons = p.buttons.map((b) => b.pressed);
    }
    if (now > this.rumbleUntil) this.rumbleUntil = 0;
  }

  private repeatUi(key: UiKey, held: boolean, now: number): void {
    if (!held) {
      this.uiRepeat.delete(key);
      return;
    }
    const next = this.uiRepeat.get(key);
    if (next === undefined) {
      this.uiQueue.push(key);
      this.uiRepeat.set(key, now + 380);
    } else if (now >= next) {
      this.uiQueue.push(key);
      this.uiRepeat.set(key, now + 120);
    }
  }

  /** Consomme la file des touches de menu. */
  takeUi(): UiKey[] {
    const q = this.uiQueue;
    this.uiQueue = [];
    return q;
  }

  isDown(a: Action): boolean {
    return this.down.has(a);
  }

  pressed(a: Action): boolean {
    return this.down.has(a) && !this.prev.has(a);
  }

  released(a: Action): boolean {
    return !this.down.has(a) && this.prev.has(a);
  }

  /** Valeur analogique d'une gâchette (L2/R2), 0..1. */
  trigger(a: 'aim' | 'fire'): number {
    const p = this.pad();
    const v = p?.buttons[PAD_BUTTONS[a]]?.value ?? 0;
    return Math.max(v, this.isDown(a) ? 1 : 0);
  }

  consumeMouse(): { x: number; y: number } {
    const m = { x: this.mouse.x, y: this.mouse.y };
    this.mouse.x = this.mouse.y = 0;
    return m;
  }

  /** Vibrations (si le navigateur les gère). weak/strong : 0..1. */
  rumble(weak: number, strong: number, ms: number): void {
    if (!settings.value.vibration) return;
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect?: Function } }) | null;
    const act = p?.vibrationActuator;
    if (!act?.playEffect) return;
    try {
      act.playEffect('dual-rumble', { duration: ms, weakMagnitude: weak, strongMagnitude: strong });
    } catch {
      /* non pris en charge : on ignore */
    }
  }
}

function radialDeadzone(x: number, y: number, dz: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const s = Math.min(1, (m - dz) / (1 - dz)) / m;
  return [x * s, y * s];
}

function keyToUi(code: string): UiKey | null {
  switch (code) {
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    case 'Enter': case 'NumpadEnter': return 'confirm';
    case 'Escape': case 'Backspace': return 'back';
    default: return null;
  }
}
