import { GamepadInput, PAD, type PadButton, type Stick } from './Gamepad';
import type { Settings } from './Settings';
import { CONFIG } from '../data/palette';

/**
 * Entrées du joueur : clavier + souris + manette PS5, réunis en « actions » de jeu.
 *
 * Le reste du jeu ne connaît pas les touches : il demande `pressed('jump')` ou `move()`.
 * Changer une touche, ou ajouter un périphérique, se fait donc uniquement ici.
 *
 * Clavier : on utilise `KeyboardEvent.code` (position physique de la touche) : la touche
 * « en haut à gauche » donne `KeyW` sur un clavier QWERTY comme sur un AZERTY (où elle
 * s'appelle Z). ZQSD et WASD fonctionnent donc automatiquement, sans réglage.
 */

/** Actions « boutons » du jeu. */
export type Action =
  | 'jump' // ✕ / Espace
  | 'crouch' // ○ / C
  | 'toggleView' // △ / V
  | 'interact' // □ / E
  | 'hatTip' // R3 / T
  | 'map' // pavé tactile / M
  | 'pause' // Options / Échap, P
  | 'help' // Create / H
  | 'fps' // F3
  | 'aim' // L2 / clic droit
  | 'shoot' // R2 / clic gauche
  | 'weaponPrev' // L1 / 1
  | 'weaponNext' // R1 / 2
  | 'crewWheel' // croix directionnelle / Tab
  | 'menuUp'
  | 'menuDown'
  | 'menuLeft'
  | 'menuRight'
  | 'menuConfirm' // ✕ / Entrée, Espace
  | 'menuBack'; // ○ / Échap, Retour arrière

export type Device = 'keyboard' | 'gamepad';

const KEYS: Partial<Record<Action, string[]>> = {
  jump: ['Space'],
  crouch: ['KeyC', 'ControlLeft'],
  toggleView: ['KeyV'],
  interact: ['KeyE'],
  hatTip: ['KeyT'],
  map: ['KeyM'],
  pause: ['KeyP', 'Escape'],
  help: ['KeyH'],
  fps: ['F3'],
  weaponPrev: ['Digit1'],
  weaponNext: ['Digit2'],
  crewWheel: ['Tab'],
  menuUp: ['ArrowUp', 'KeyW'],
  menuDown: ['ArrowDown', 'KeyS'],
  menuLeft: ['ArrowLeft', 'KeyA'],
  menuRight: ['ArrowRight', 'KeyD'],
  menuConfirm: ['Enter', 'Space'],
  menuBack: ['Escape', 'Backspace'],
};

const PAD_BUTTONS: Partial<Record<Action, PadButton[]>> = {
  jump: [PAD.cross],
  crouch: [PAD.circle],
  toggleView: [PAD.triangle],
  interact: [PAD.square],
  hatTip: [PAD.r3],
  map: [PAD.touchpad],
  pause: [PAD.options],
  help: [PAD.create],
  aim: [PAD.l2],
  shoot: [PAD.r2],
  weaponPrev: [PAD.l1],
  weaponNext: [PAD.r1],
  crewWheel: [PAD.up, PAD.down, PAD.left, PAD.right],
  menuConfirm: [PAD.cross],
  menuBack: [PAD.circle, PAD.options],
};

/** Vitesse de rotation de la caméra au stick droit (radians par seconde, stick à fond). */
const STICK_YAW_RATE = 3.0;
const STICK_PITCH_RATE = 2.0;

/** Directions de menu répétées quand on maintient la croix, le stick ou une flèche. */
const MENU_DIRS = ['menuUp', 'menuDown', 'menuLeft', 'menuRight'] as const;
type MenuDir = (typeof MENU_DIRS)[number];

export class Input {
  readonly pad: GamepadInput;
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private mouseDown = new Set<number>();
  private mousePressed = new Set<number>();
  private mouseDX = 0;
  private mouseDY = 0;
  private wheel = 0;
  private dragging = false;
  private ignoreNextMove = false;
  pointerLocked = false;
  /** Dernier périphérique utilisé : sert à afficher les bonnes icônes (✕ ou Espace). */
  lastDevice: Device = 'keyboard';
  /** Course à la manette : un clic sur L3 l'active, elle s'arrête quand on lâche le stick. */
  private padSprint = false;
  /** Répétition des directions de menu. */
  private menuHeld: MenuDir | null = null;
  private menuRepeat = 0;
  private menuPulse: MenuDir | null = null;

  /** Appelé quand le dernier périphérique utilisé change. */
  onDeviceChange: (d: Device) => void = () => undefined;
  /** Appelé quand une manette est branchée ou débranchée. */
  onPadConnection: (connected: boolean, name: string) => void = () => undefined;

  constructor(private readonly element: HTMLElement, private readonly settings: Settings) {
    this.pad = new GamepadInput(
      () => this.settings.data.deadzone,
      (connected, name) => this.onPadConnection(connected, name),
    );

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressedThisFrame.add(e.code);
      this.down.add(e.code);
      this.setDevice('keyboard');
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    // Si la fenêtre perd le focus, on relâche tout (évite un Johnny qui marche tout seul).
    window.addEventListener('blur', () => {
      this.down.clear();
      this.mouseDown.clear();
    });

    element.addEventListener('contextmenu', (e) => e.preventDefault());
    element.addEventListener('mousedown', (e) => {
      this.setDevice('keyboard');
      if (!this.pointerLocked) {
        // Premier clic : il sert à capturer la souris, pas à tirer.
        this.dragging = true;
        this.requestPointerLock();
        return;
      }
      this.mouseDown.add(e.button);
      this.mousePressed.add(e.button);
    });
    window.addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.mouseDown.delete(e.button);
    });
    window.addEventListener('mousemove', (e) => {
      // Souris capturée, ou repli en « cliquer-glisser » si la capture est refusée.
      if (this.pointerLocked || this.dragging) {
        // Chrome envoie parfois un saut énorme juste après la capture de la souris : on l'ignore.
        if (this.ignoreNextMove || Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) {
          this.ignoreNextMove = false;
          return;
        }
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
        if (e.movementX !== 0 || e.movementY !== 0) this.setDevice('keyboard');
      }
    });
    element.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === element;
      this.ignoreNextMove = true;
      this.mouseDown.clear();
    });
  }

  private setDevice(d: Device): void {
    if (d === this.lastDevice) return;
    this.lastDevice = d;
    this.onDeviceChange(d);
  }

  requestPointerLock(): void {
    try {
      const result = this.element.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // Capture impossible (iframe, navigateur) : le cliquer-glisser prend le relais.
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /**
   * À appeler au début de chaque image : lit la manette et prépare les répétitions de menu.
   */
  beginFrame(dt: number): void {
    this.pad.poll();
    if (this.pad.activeThisFrame) this.setDevice('gamepad');

    // Course à la manette.
    const stick = this.pad.leftStick();
    if (this.pad.wasPressed(PAD.l3)) this.padSprint = !this.padSprint;
    if (Math.hypot(stick.x, stick.y) < 0.2) this.padSprint = false;

    // Direction de menu actuellement tenue (croix, stick gauche ou flèches/ZQSD).
    let dir: MenuDir | null = null;
    const raw = this.pad.leftStick();
    if (this.pad.isDown(PAD.up) || raw.y > 0.6 || this.keyHeld('menuUp')) dir = 'menuUp';
    else if (this.pad.isDown(PAD.down) || raw.y < -0.6 || this.keyHeld('menuDown')) dir = 'menuDown';
    else if (this.pad.isDown(PAD.left) || raw.x < -0.6 || this.keyHeld('menuLeft')) dir = 'menuLeft';
    else if (this.pad.isDown(PAD.right) || raw.x > 0.6 || this.keyHeld('menuRight')) dir = 'menuRight';
    this.menuPulse = null;
    if (dir !== this.menuHeld) {
      this.menuHeld = dir;
      this.menuRepeat = 0.38;
      this.menuPulse = dir;
    } else if (dir) {
      this.menuRepeat -= dt;
      if (this.menuRepeat <= 0) {
        this.menuRepeat = 0.12;
        this.menuPulse = dir;
      }
    }
  }

  /** Touche tenue, ou tapée puis relâchée depuis la dernière image (tap très rapide). */
  private keyHeld(action: Action): boolean {
    return !!KEYS[action]?.some((c) => this.down.has(c) || this.pressedThisFrame.has(c));
  }

  /** L'action est-elle maintenue ? */
  held(action: Action): boolean {
    if (KEYS[action]?.some((c) => this.down.has(c))) return true;
    if (PAD_BUTTONS[action]?.some((b) => this.pad.isDown(b))) return true;
    if (action === 'aim' && this.mouseDown.has(2)) return true;
    if (action === 'shoot' && this.mouseDown.has(0)) return true;
    return false;
  }

  /** L'action vient-elle d'être déclenchée à cette image ? */
  pressed(action: Action): boolean {
    if ((MENU_DIRS as readonly string[]).includes(action)) {
      // Pour les menus : pression initiale + répétition quand on maintient.
      return this.menuPulse === action;
    }
    if (KEYS[action]?.some((c) => this.pressedThisFrame.has(c))) return true;
    if (PAD_BUTTONS[action]?.some((b) => this.pad.wasPressed(b))) return true;
    if (action === 'aim' && this.mousePressed.has(2)) return true;
    if (action === 'shoot' && this.mousePressed.has(0)) return true;
    return false;
  }

  /** Une touche précise du clavier vient-elle d'être enfoncée ? (pour les cas particuliers) */
  keyPressed(code: string): boolean {
    return this.pressedThisFrame.has(code);
  }

  /**
   * Déplacement voulu : x = droite/gauche, y = avant/arrière.
   * La longueur va de 0 à 1 : au stick, pousser à moitié fait marcher lentement.
   */
  move(): Stick {
    const kx = (this.down.has('KeyD') || this.down.has('ArrowRight') ? 1 : 0) - (this.down.has('KeyA') || this.down.has('ArrowLeft') ? 1 : 0);
    const ky = (this.down.has('KeyW') || this.down.has('ArrowUp') ? 1 : 0) - (this.down.has('KeyS') || this.down.has('ArrowDown') ? 1 : 0);
    const s = this.pad.leftStick();
    // On garde l'entrée la plus forte des deux périphériques.
    if (Math.hypot(kx, ky) >= Math.hypot(s.x, s.y)) {
      const len = Math.hypot(kx, ky) || 1;
      return { x: kx / len, y: ky / len };
    }
    return s;
  }

  /* ------------------------------------------------------------------ */
  /* Conduite (jalon 3)                                                  */
  /* ------------------------------------------------------------------ */

  /** Accélérateur, de 0 à 1 : Z/W ou ↑ au clavier, gâchette R2 (analogique) à la manette. */
  throttle(): number {
    const k = this.down.has('KeyW') || this.down.has('ArrowUp') ? 1 : 0;
    return Math.max(k, this.pad.trigger(PAD.r2));
  }

  /** Frein / marche arrière, de 0 à 1 : S ou ↓ au clavier, gâchette L2 à la manette. */
  brake(): number {
    const k = this.down.has('KeyS') || this.down.has('ArrowDown') ? 1 : 0;
    return Math.max(k, this.pad.trigger(PAD.l2));
  }

  /** Volant, de -1 (gauche) à 1 (droite) : Q/A, D ou ← → au clavier, stick gauche à la manette. */
  steer(): number {
    const k = (this.down.has('KeyD') || this.down.has('ArrowRight') ? 1 : 0) - (this.down.has('KeyA') || this.down.has('ArrowLeft') ? 1 : 0);
    const s = this.pad.leftStick().x;
    return Math.abs(k) >= Math.abs(s) ? k : s;
  }

  /** Frein à main (dérapage) : Espace ou ✕. */
  handbrake(): boolean {
    return this.held('jump');
  }

  /** Courir : Maj maintenue au clavier, ou course activée par L3 à la manette. */
  sprinting(): boolean {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight') || this.padSprint;
  }

  /**
   * Rotation de caméra demandée pour cette image (radians), souris + stick droit, et zoom.
   * Remet à zéro le mouvement de souris accumulé.
   */
  consumeLook(dt: number): { yaw: number; pitch: number; zoom: number } {
    const sens = this.settings.data.cameraSensitivity;
    const invert = this.settings.data.invertY ? -1 : 1;
    const r = this.pad.rightStick();
    // Courbe de réponse : précis près du centre, rapide à fond.
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.6);
    const yaw = -(this.mouseDX * CONFIG.mouseSensitivity + curve(r.x) * STICK_YAW_RATE * dt) * sens;
    const pitch = (this.mouseDY * CONFIG.mouseSensitivity + curve(r.y) * STICK_PITCH_RATE * dt) * sens * invert;
    const zoom = this.wheel;
    this.mouseDX = this.mouseDY = this.wheel = 0;
    return { yaw, pitch, zoom };
  }

  /** Vibration de la manette (respecte le réglage « Vibrations »). */
  rumble(strong: number, weak: number, durationMs: number): void {
    if (this.settings.data.vibration) this.pad.rumble(strong, weak, durationMs);
  }

  /** À appeler à la fin de chaque image. */
  endFrame(): void {
    this.pressedThisFrame.clear();
    this.mousePressed.clear();
  }
}
