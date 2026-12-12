import * as THREE from 'three/webgpu';
import type { ToolId } from '../core/config';

/**
 * L'outil tenu, visible en bas à droite de l'écran.
 * Choix assumé : on montre l'objet seul, sans mains ni bras. Des bras crédibles demandent un modèle
 * animé de qualité (introuvable en CC0 au niveau du reste du rendu) ; un objet seul reste juste.
 */
export class Hands {
  readonly group = new THREE.Group();
  private tools = new Map<ToolId, THREE.Group>();
  private swing = 0; private shown = 0; private current: ToolId | null = null;

  constructor() {
    const wood = new THREE.MeshStandardNodeMaterial({ color: 0x6b5237, roughness: 0.9 });
    const stone = new THREE.MeshStandardNodeMaterial({ color: 0x77746e, roughness: 0.85, flatShading: true });
    const flint = new THREE.MeshStandardNodeMaterial({ color: 0x2f3237, roughness: 0.4, flatShading: true });
    const vine = new THREE.MeshStandardNodeMaterial({ color: 0x55602e, roughness: 0.9 });
    const add = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); g.add(m);
    };

    const axe = new THREE.Group();
    add(axe, new THREE.CylinderGeometry(0.014, 0.018, 0.52, 7), wood, [0, 0, 0]);
    add(axe, new THREE.IcosahedronGeometry(0.06, 1), stone, [0, 0.2, -0.05], [0.3, 0.2, 0], [0.45, 0.9, 1.6]);
    for (let i = 0; i < 4; i++) add(axe, new THREE.TorusGeometry(0.026, 0.006, 5, 10), vine, [0, 0.17 + i * 0.018, 0], [Math.PI / 2 + (i % 2 ? 0.5 : -0.5), 0, 0]);
    this.tools.set('hache', axe);

    const knife = new THREE.Group();
    add(knife, new THREE.CylinderGeometry(0.013, 0.015, 0.13, 7), wood, [0, -0.02, 0]);
    add(knife, new THREE.ConeGeometry(0.03, 0.16, 5), flint, [0, 0.12, 0], [0, 0.4, 0], [0.35, 1, 1]);
    for (let i = 0; i < 3; i++) add(knife, new THREE.TorusGeometry(0.017, 0.005, 5, 10), vine, [0, 0.03 + i * 0.012, 0], [Math.PI / 2, 0, 0]);
    this.tools.set('couteau', knife);

    for (const g of this.tools.values()) { g.visible = false; this.group.add(g); }
  }

  /** Lance le geste : un coup porté. */
  strike(): void { this.swing = 1; }

  update(dt: number, tool: ToolId | null, visible: boolean, bob: number): void {
    if (tool !== this.current && this.shown < 0.05) { this.current = tool; for (const [id, g] of this.tools) g.visible = id === tool; }
    const target = visible && tool && tool === this.current ? 1 : 0;
    this.shown += (target - this.shown) * Math.min(1, dt * 7);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    const k = Math.sin((1 - this.swing) * Math.PI) * (this.swing > 0 ? 1 : 0); // aller-retour du coup
    this.group.visible = this.shown > 0.02;
    this.group.position.set(0.27 - k * 0.14, -0.27 - (1 - this.shown) * 0.4 + Math.sin(bob * 2) * 0.006 + k * 0.05, -0.48 - k * 0.12);
    this.group.rotation.set(-0.35 - k * 1.15, -0.25 + k * 0.3, -0.12 + Math.cos(bob) * 0.012);
  }
}
