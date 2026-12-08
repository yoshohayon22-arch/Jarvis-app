/**
 * Manette (DualSense PS5 en priorité) via la Gamepad API du navigateur.
 *
 * La Gamepad API ne fonctionne pas par événements pour les boutons : on « interroge »
 * la manette à chaque image (`poll`). On garde l'état de l'image précédente pour savoir
 * quel bouton vient d'être enfoncé.
 *
 * Correspondance « standard » (Chrome, Edge, Safari ; DualSense en USB ou Bluetooth) :
 *   0 ✕   1 ○   2 □   3 △   4 L1   5 R1   6 L2   7 R2   8 Create   9 Options
 *   10 L3 (clic stick gauche)   11 R3 (clic stick droit)   12-15 croix ↑ ↓ ← →
 *   16 bouton PS   17 pavé tactile (clic)
 *   axes : 0-1 stick gauche (x, y), 2-3 stick droit (x, y) ; y positif = vers le bas.
 */
export const PAD = {
  cross: 0,
  circle: 1,
  square: 2,
  triangle: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  create: 8,
  options: 9,
  l3: 10,
  r3: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
  ps: 16,
  touchpad: 17,
} as const;

export type PadButton = (typeof PAD)[keyof typeof PAD];

export interface Stick {
  x: number;
  y: number;
}

/** Applique une zone morte « radiale » puis remet l'échelle à [0, 1] (pas de saut à la sortie de la zone). */
function applyDeadzone(x: number, y: number, deadzone: number): Stick {
  const len = Math.hypot(x, y);
  if (len <= deadzone) return { x: 0, y: 0 };
  const scaled = Math.min(1, (len - deadzone) / (1 - deadzone));
  return { x: (x / len) * scaled, y: (y / len) * scaled };
}

export class GamepadInput {
  /** Index de la manette suivie (la dernière branchée ou utilisée). */
  private index: number | null = null;
  private prev: boolean[] = [];
  private curr: boolean[] = [];
  private analog: number[] = [];
  private axes: number[] = [0, 0, 0, 0];
  /** Nom lisible (« Manette PS5 », « Manette »), ou null si rien n'est branché. */
  name: string | null = null;
  /** Vrai si la manette a été touchée pendant cette image (bouton ou stick hors zone morte). */
  activeThisFrame = false;

  constructor(
    private readonly getDeadzone: () => number,
    private readonly onConnectionChange: (connected: boolean, name: string) => void,
  ) {
    window.addEventListener('gamepadconnected', (e) => {
      this.index = e.gamepad.index;
      this.name = GamepadInput.friendlyName(e.gamepad.id);
      this.onConnectionChange(true, this.name);
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index !== this.index) return;
      const name = this.name ?? 'Manette';
      this.index = null;
      this.name = null;
      this.prev = [];
      this.curr = [];
      this.axes = [0, 0, 0, 0];
      this.onConnectionChange(false, name);
    });
  }

  static friendlyName(id: string): string {
    // Sony = fabricant 054c ; la DualSense s'annonce souvent « DualSense Wireless Controller ».
    if (/dualsense|054c|playstation|wireless controller/i.test(id)) return 'Manette PS5';
    return 'Manette';
  }

  get connected(): boolean {
    return this.index !== null;
  }

  private pad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (this.index !== null && pads[this.index]) return pads[this.index];
    // Certaines plateformes n'envoient pas « gamepadconnected » avant le premier appui :
    // on adopte alors la première manette présente.
    for (const p of pads) {
      if (p && p.connected) {
        this.index = p.index;
        if (!this.name) {
          this.name = GamepadInput.friendlyName(p.id);
          this.onConnectionChange(true, this.name);
        }
        return p;
      }
    }
    return null;
  }

  /** À appeler une fois par image, avant de lire les boutons. */
  poll(): void {
    this.prev = this.curr;
    this.activeThisFrame = false;
    const p = this.pad();
    if (!p) {
      this.curr = [];
      this.analog = [];
      this.axes = [0, 0, 0, 0];
      return;
    }
    this.curr = p.buttons.map((b) => b.pressed || b.value > 0.5);
    this.analog = p.buttons.map((b) => b.value);
    this.axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0];
    const dz = this.getDeadzone();
    if (this.curr.some((b) => b)) this.activeThisFrame = true;
    if (Math.hypot(this.axes[0], this.axes[1]) > dz + 0.1 || Math.hypot(this.axes[2], this.axes[3]) > dz + 0.1) {
      this.activeThisFrame = true;
    }
  }

  isDown(b: PadButton): boolean {
    return !!this.curr[b];
  }

  /** Vrai uniquement à l'image où le bouton vient d'être enfoncé. */
  wasPressed(b: PadButton): boolean {
    return !!this.curr[b] && !this.prev[b];
  }

  /** Valeur analogique d'une gâchette (L2/R2), de 0 à 1. */
  trigger(b: PadButton): number {
    return this.analog[b] ?? 0;
  }

  /** Stick gauche, zone morte appliquée. y positif = vers l'avant (on inverse l'axe brut). */
  leftStick(): Stick {
    const s = applyDeadzone(this.axes[0], this.axes[1], this.getDeadzone());
    return { x: s.x, y: -s.y };
  }

  /** Stick droit, zone morte appliquée (y positif = vers le bas, comme la souris). */
  rightStick(): Stick {
    return applyDeadzone(this.axes[2], this.axes[3], this.getDeadzone());
  }

  /**
   * Vibration. `strong` = gros moteur (grave), `weak` = petit moteur (aigu), de 0 à 1.
   * Ne fait rien si le navigateur ou la manette ne gèrent pas les vibrations.
   */
  rumble(strong: number, weak: number, durationMs: number): void {
    const p = this.pad();
    const actuator = (p as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null)
      ?.vibrationActuator;
    if (!actuator?.playEffect) return;
    try {
      actuator
        .playEffect('dual-rumble', { duration: durationMs, strongMagnitude: strong, weakMagnitude: weak, startDelay: 0 })
        .catch(() => undefined);
    } catch {
      // Vibrations non prises en charge : on ignore.
    }
  }
}
