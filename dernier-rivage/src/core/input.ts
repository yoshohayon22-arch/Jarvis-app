import { CONFIG } from './config';

/**
 * Entrées clavier-souris et manette, réunies en actions.
 * Le clavier est lu par position physique (KeyboardEvent.code) : sur un AZERTY,
 * KeyW/KeyA/KeyS/KeyD correspondent bien à Z/Q/S/D.
 */
export class Input {
  moveX = 0; moveY = 0;
  lookX = 0; lookY = 0; // radians à appliquer cette image
  run = false; jump = false; interactHeld = false; wheelHeld = false;
  usingGamepad = false;
  locked = false;

  private keys = new Set<string>();
  private pressed = new Set<string>();
  private mouseDX = 0; private mouseDY = 0;
  private padPrev: boolean[] = [];
  private padPressed = new Set<number>();
  private padSprint = false;
  private navRepeat = 0;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || (e.code === 'Space' && this.locked)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.usingGamepad = false;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX; this.mouseDY += e.movementY;
      this.usingGamepad = false;
    });
    document.addEventListener('mousedown', (e) => { if (this.locked && e.button === 0) this.pressed.add('Mouse0'); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === this.canvas; });
  }

  lock(): void {
    if (this.locked) return;
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* refusé hors geste utilisateur */ }
  }
  unlock(): void { if (document.pointerLockElement) document.exitPointerLock(); }

  /** À appeler une fois par image, avant la logique. */
  update(dt: number): void {
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let lx = this.mouseDX * CONFIG.player.mouseSensitivity, ly = this.mouseDY * CONFIG.player.mouseSensitivity;
    this.mouseDX = 0; this.mouseDY = 0;
    let run = k.has('ShiftLeft') || k.has('ShiftRight');
    let jump = k.has('Space');
    let interact = k.has('KeyE');

    this.padPressed.clear();
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected && p.mapping === 'standard') ?? [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      const ax = dz(pad.axes[0] ?? 0), ay = dz(pad.axes[1] ?? 0), rx = dz(pad.axes[2] ?? 0), ry = dz(pad.axes[3] ?? 0);
      pad.buttons.forEach((b, i) => { if (b.pressed && !this.padPrev[i]) this.padPressed.add(i); this.padPrev[i] = b.pressed; });
      if (ax || ay || rx || ry || this.padPressed.size) this.usingGamepad = true;
      if (this.usingGamepad) {
        mx += ax; my -= ay;
        // Courbe douce : précision au centre, vitesse en butée
        const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
        lx += curve(rx) * CONFIG.player.stickLookSpeed * dt; ly += curve(ry) * CONFIG.player.stickLookSpeed * 0.75 * dt;
        if (this.padPressed.has(10)) this.padSprint = !this.padSprint;
        if (Math.hypot(ax, ay) < 0.3) this.padSprint = false;
        run = run || this.padSprint || !!pad.buttons[5]?.pressed;
        jump = jump || !!pad.buttons[0]?.pressed;
        interact = interact || !!pad.buttons[2]?.pressed;
      }
    }
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    this.moveX = mx; this.moveY = my; this.lookX = lx; this.lookY = ly;
    this.run = run; this.jump = jump; this.interactHeld = interact;
    this.wheelHeld = k.has('KeyQ') || (this.usingGamepad && !!pad?.buttons[6]?.pressed);
    this.navRepeat = Math.max(0, this.navRepeat - dt);
  }

  private key(...codes: string[]): boolean { return codes.some((c) => this.pressed.has(c)); }
  private pad(...buttons: number[]): boolean { return buttons.some((b) => this.padPressed.has(b)); }

  get interactPressed() { return this.key('KeyE', 'Mouse0') || this.pad(2); }
  get altPressed() { return this.key('KeyG') || this.pad(12); }
  get crouchPressed() { return this.key('KeyC', 'ControlLeft') || this.pad(1); }
  get watchPressed() { return this.key('Tab', 'KeyM') || this.pad(3, 9); }
  get firePressed() { return this.key('KeyF') || this.pad(4); }
  get sleepPressed() { return this.key('KeyR') || this.pad(13); }
  get confirmPressed() { return this.key('Enter', 'Space') || this.pad(0); }
  get backPressed() { return this.key('Escape', 'Backspace') || this.pad(1); }
  /** Choix direct dans la roue d'ordres : touches 1 à 5 (rangée du haut, lue par position). */
  get digitPressed(): number { for (let i = 1; i <= 5; i++) if (this.pressed.has(`Digit${i}`)) return i; return 0; }
  get jumpPressed() { return this.key('Space') || this.pad(0); }

  /** Navigation dans les menus : -1/0/1 sur chaque axe, avec répétition lente au stick. */
  nav(): { x: number; y: number } {
    let x = (this.key('ArrowRight', 'KeyD') ? 1 : 0) - (this.key('ArrowLeft', 'KeyA') ? 1 : 0) + (this.pad(15, 5) ? 1 : 0) - (this.pad(14, 4) ? 1 : 0);
    let y = (this.key('ArrowDown', 'KeyS') ? 1 : 0) - (this.key('ArrowUp', 'KeyW') ? 1 : 0) + (this.pad(13) ? 1 : 0) - (this.pad(12) ? 1 : 0);
    if (!x && !y && this.usingGamepad && this.navRepeat <= 0 && (Math.abs(this.moveX) > 0.6 || Math.abs(this.moveY) > 0.6)) {
      if (Math.abs(this.moveX) > Math.abs(this.moveY)) x = Math.sign(this.moveX); else y = -Math.sign(this.moveY);
      this.navRepeat = 0.25;
    }
    return { x: Math.sign(x), y: Math.sign(y) };
  }

  /** À appeler en fin d'image : les appuis « instantanés » ne durent qu'une image. */
  endFrame(): void { this.pressed.clear(); }

  /** Nom de la touche à afficher selon le périphérique utilisé. */
  label(action: 'interagir' | 'second' | 'montre' | 'feu' | 'dormir' | 'courir' | 'sauter' | 'accroupir' | 'ordres'): string {
    const kb = { interagir: 'E', second: 'G', montre: 'Tab', feu: 'F', dormir: 'R', courir: 'Maj', sauter: 'Espace', accroupir: 'C', ordres: 'A' };
    const gp = { interagir: 'X / ▢', second: '↑', montre: 'Y / △', feu: 'LB / L1', dormir: '↓', courir: 'L3', sauter: 'A / ✕', accroupir: 'B / ○', ordres: 'LT / L2' };
    return (this.usingGamepad ? gp : kb)[action];
  }
}
