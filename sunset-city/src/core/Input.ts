/**
 * Gestion clavier + souris.
 *
 * On utilise `KeyboardEvent.code` (position physique de la touche) : la touche
 * « en haut à gauche » donne `KeyW` sur un clavier QWERTY comme sur un AZERTY (où elle
 * s'appelle Z). ZQSD et WASD fonctionnent donc automatiquement, sans réglage.
 */
export class Input {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  private wheel = 0;
  private dragging = false;
  private ignoreNextMove = false;
  pointerLocked = false;

  constructor(private readonly element: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressedThisFrame.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    // Si la fenêtre perd le focus, on relâche tout (évite un Johnny qui marche tout seul).
    window.addEventListener('blur', () => this.down.clear());

    element.addEventListener('mousedown', () => {
      this.dragging = true;
      if (!this.pointerLocked) this.requestPointerLock();
    });
    window.addEventListener('mouseup', () => (this.dragging = false));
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
      }
    });
    element.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === element;
      this.ignoreNextMove = true;
    });
  }

  requestPointerLock(): void {
    try {
      const result = this.element.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // Capture impossible (iframe, navigateur) : le cliquer-glisser prend le relais.
    }
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  /** Vrai uniquement à l'image où la touche vient d'être enfoncée. */
  wasPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressedThisFrame.has(c));
  }

  /** Axe de déplacement : x = droite/gauche, y = avant/arrière, dans [-1, 1]. */
  moveAxis(): { x: number; y: number } {
    const x = (this.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (this.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const y = (this.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (this.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    return { x, y };
  }

  /** Récupère (et remet à zéro) le mouvement de souris accumulé. */
  consumeMouse(): { dx: number; dy: number; wheel: number } {
    const out = { dx: this.mouseDX, dy: this.mouseDY, wheel: this.wheel };
    this.mouseDX = this.mouseDY = this.wheel = 0;
    return out;
  }

  /** À appeler à la fin de chaque image. */
  endFrame(): void {
    this.pressedThisFrame.clear();
  }
}
