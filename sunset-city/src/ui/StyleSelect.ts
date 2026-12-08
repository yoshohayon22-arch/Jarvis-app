import * as THREE from 'three';
import type { Input } from '../core/Input';
import { CharacterModel } from '../characters/CharacterModel';
import { STYLES, type CharacterId } from '../characters/styles';
import { hint, key, pad } from './Glyphs';

/**
 * Écran « Choisis ton style » : carrousel des styles de personnages.
 *
 *  - Au premier lancement (rien n'est encore choisi), puis à tout moment depuis le menu
 *    pause (« Apparence ») — et plus tard depuis la garde-robe de la planque.
 *  - Le modèle 3D tourne lentement dans un petit aperçu. Pour un trio, Johnny, Tony et
 *    Harlow sont côte à côte.
 *  - Manette : L1 / R1 ou stick gauche / croix pour changer, ✕ choisir, ○ annuler.
 *    Clavier : ← → (ou Q / D), Entrée choisir, Échap annuler. Souris : flèches et boutons.
 *
 * L'aperçu a son propre moteur de rendu (un petit canvas) : il ne touche pas à la ville.
 */
export class StyleSelect {
  private el: HTMLElement;
  private canvas: HTMLCanvasElement;
  private nameEl: HTMLElement;
  private blurbEl: HTMLElement;
  private noteEl: HTMLElement;
  private dotsEl: HTMLElement;
  private cancelEl: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  private stage = new THREE.Group();
  private models: CharacterModel[] = [];
  private index = 0;
  private spin = 0;
  private openedAt = 0;
  private resolve: ((id: string | null) => void) | null = null;
  private canCancel = true;

  constructor(root: HTMLElement, private readonly tick: (confirm: boolean) => void) {
    this.el = document.createElement('div');
    this.el.className = 'stylesel hidden';
    this.el.innerHTML = `
      <div class="stylesel-card">
        <div class="stylesel-title">CHOISIS TON STYLE</div>
        <div class="stylesel-stage">
          <button class="stylesel-arrow prev" aria-label="Style précédent">◀</button>
          <canvas></canvas>
          <button class="stylesel-arrow next" aria-label="Style suivant">▶</button>
        </div>
        <div class="stylesel-name"></div>
        <div class="stylesel-blurb"></div>
        <div class="stylesel-note"></div>
        <div class="stylesel-dots"></div>
        <div class="stylesel-buttons">
          <button class="stylesel-btn choose">Choisir ce style</button>
          <button class="stylesel-btn cancel">Annuler</button>
        </div>
        <div class="stylesel-hints">
          ${hint(key('←') + key('→') + ' changer', pad('L1') + pad('R1') + ' changer')}
          ${hint(key('Entrée') + ' choisir', pad('cross') + ' choisir')}
          <span class="stylesel-hint-cancel">${hint(key('Échap') + ' annuler', pad('circle') + ' annuler')}</span>
        </div>
      </div>`;
    root.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas')!;
    this.nameEl = this.el.querySelector('.stylesel-name')!;
    this.blurbEl = this.el.querySelector('.stylesel-blurb')!;
    this.noteEl = this.el.querySelector('.stylesel-note')!;
    this.dotsEl = this.el.querySelector('.stylesel-dots')!;
    this.cancelEl = this.el.querySelector('.stylesel-buttons .cancel')!;

    this.el.querySelector('.prev')!.addEventListener('click', () => this.go(-1));
    this.el.querySelector('.next')!.addEventListener('click', () => this.go(1));
    this.el.querySelector('.choose')!.addEventListener('click', () => this.finish(true));
    this.cancelEl.addEventListener('click', () => this.finish(false));

    // Lumière façon maquette : douce, venant de l'avant gauche.
    // (Calibrée pour que la face éclairée ait la couleur exacte de la maquette.)
    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb5ab9c, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-3, 5, 6);
    this.scene.add(sun);
    this.scene.add(this.stage);
    // Ombre douce au sol, comme sur les maquettes.
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.13, depthWrite: false }),
    );
    shadow.scale.set(1.1, 1, 0.5);
    this.scene.add(shadow);
  }

  get isOpen(): boolean {
    return this.resolve !== null;
  }

  /**
   * Ouvre le carrousel sur le style `current`. Renvoie l'identifiant choisi,
   * ou null si le joueur annule (impossible au premier lancement).
   */
  open(current: string | null, canCancel: boolean): Promise<string | null> {
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.NeutralToneMapping;
    }
    this.canCancel = canCancel;
    this.el.classList.toggle('first', !canCancel);
    this.index = Math.max(0, STYLES.findIndex((s) => s.id === current));
    this.openedAt = performance.now();
    this.show();
    this.el.classList.remove('hidden');
    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  /** À appeler à chaque image tant que l'écran est ouvert. */
  update(input: Input, dt: number): void {
    if (!this.isOpen) return;
    if (input.pressed('menuLeft') || input.pressed('weaponPrev')) this.go(-1);
    if (input.pressed('menuRight') || input.pressed('weaponNext')) this.go(1);
    const ready = performance.now() - this.openedAt > 250; // pas de double appui à l'ouverture
    if (ready && input.pressed('menuConfirm')) this.finish(true);
    else if (ready && input.pressed('menuBack') && this.canCancel) this.finish(false);
    this.renderPreview(dt);
  }

  private go(dir: number): void {
    this.index = (this.index + dir + STYLES.length) % STYLES.length;
    this.tick(false);
    this.show();
  }

  private finish(choose: boolean): void {
    if (!this.resolve || (!choose && !this.canCancel)) return;
    const resolve = this.resolve;
    this.resolve = null;
    this.tick(choose);
    this.el.classList.add('hidden');
    this.clearModels();
    resolve(choose ? STYLES[this.index].id : null);
  }

  /** Affiche le style courant : textes, points, modèles 3D. */
  private show(): void {
    const style = STYLES[this.index];
    this.nameEl.textContent = style.name;
    this.blurbEl.textContent = style.blurb;
    this.noteEl.textContent = style.kind === 'trio'
      ? 'Toute l\'équipe prend ce style : Johnny, Tony et Harlow.'
      : 'Style de Johnny seul : Tony et Harlow gardent le style « Formes fortes ».';
    this.dotsEl.innerHTML = STYLES.map((s, i) => `<i class="${i === this.index ? 'on' : ''}" title="${s.name}"></i>`).join('')
      + `<span>${this.index + 1} / ${STYLES.length}</span>`;
    this.scene.background = new THREE.Color(style.backdrop);

    this.clearModels();
    const cast: CharacterId[] = style.kind === 'trio' ? ['tony', 'johnny', 'harlow'] : ['johnny'];
    cast.forEach((who, i) => {
      const m = new CharacterModel(who, style.id);
      m.root.position.x = (i - (cast.length - 1) / 2) * 1.25;
      this.stage.add(m.root);
      this.models.push(m);
    });
    // Cadrage : un personnage seul en pied, ou le trio en entier.
    const wide = cast.length > 1;
    this.camera.position.set(0, 1.15, wide ? 8.2 : 5.6);
    this.camera.lookAt(0, wide ? 1.0 : 1.05, 0);
    this.spin = -0.5;
    this.renderPreview(0);
  }

  private clearModels(): void {
    for (const m of this.models) {
      this.stage.remove(m.root);
      m.root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    this.models = [];
  }

  private renderPreview(dt: number): void {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w && h && (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.camera.aspect !== w / h)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    // Rotation lente, avec une petite pause de face.
    this.spin += dt * 0.55;
    const yaw = Math.sin(this.spin) * 0.9 + this.spin * 0.25;
    for (const m of this.models) {
      m.root.rotation.y = yaw;
      m.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
    }
    this.renderer.render(this.scene, this.camera);
  }
}
