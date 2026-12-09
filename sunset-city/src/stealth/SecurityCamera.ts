import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { STEALTH, type CameraDef, type StealthZoneDef } from '../data/stealth';
import { VisionCone } from './VisionCone';
import { Bubble } from './Indicators';
import { angleDiff } from './Guard';

/**
 * Caméra de surveillance murale, façon années 60 : boîtier crème sur un bras métallique,
 * gros objectif, voyant rouge qui clignote. Elle balaie lentement de gauche à droite ; si
 * elle aperçoit Johnny, elle s'arrête et le suit. Jauge pleine : elle déclenche l'alarme.
 */

export type CameraState = 'calm' | 'suspicious' | 'alert';

const LED_ON = new THREE.MeshBasicMaterial({ color: '#ff2a3d' });
const LED_OFF = new THREE.MeshBasicMaterial({ color: '#5a1d26' });
/** Inclinaison vers le bas du boîtier. */
const TILT = 0.5;

export class SecurityCamera {
  readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly led: THREE.Mesh;
  readonly cone: VisionCone;
  readonly bubble: Bubble;
  readonly markBubble: Bubble;
  readonly pos: THREE.Vector3;

  facing: number;
  state: CameraState = 'calm';
  awareness = 0;
  seesJohnny = false;
  unseen = 99;
  marked = false;
  /** Après une alarme, elle reste rouge un moment. */
  alertTimer = 0;
  /** Coupée à distance par Tony (jalon 5) : secondes restantes. Elle ne voit plus rien. */
  disabledTimer = 0;
  /** Toujours vrai pour une caméra (même interface que les gardes). */
  readonly active = true;
  private time = 0;
  private sweepPhase = 0;

  constructor(scene: THREE.Scene, physics: Physics, readonly def: CameraDef, readonly zone: StealthZoneDef) {
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.facing = def.facing;
    this.sweepPhase = Math.random() * Math.PI * 2;

    // Support fixé au mur (le mur est derrière, à l'opposé de la direction centrale).
    const back = def.facing + Math.PI;
    const metal = toon('#3a3442');
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.08), metal);
    bracket.position.set(Math.sin(back) * 0.32, 0.12, Math.cos(back) * 0.32);
    bracket.rotation.y = back;
    this.root.add(bracket);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8).rotateX(Math.PI / 2), metal);
    arm.position.set(Math.sin(back) * 0.16, 0.12, Math.cos(back) * 0.16);
    arm.rotation.y = back;
    this.root.add(arm);

    // Tête orientable : boîtier, pare-soleil, objectif, voyant.
    this.root.add(this.head);
    this.head.position.y = 0.04;
    const tilt = new THREE.Group();
    tilt.rotation.x = TILT;
    this.head.add(tilt);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.46), toon('#efe3c8'));
    tilt.add(body);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.54), toon('#2e2838'));
    hood.position.set(0, 0.13, 0.04);
    tilt.add(hood);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 16).rotateX(Math.PI / 2), toon('#1c1630'));
    lens.position.z = 0.27;
    tilt.add(lens);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshBasicMaterial({ color: '#4fd7e8' }));
    glass.position.z = 0.322;
    tilt.add(glass);
    this.led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), LED_ON);
    this.led.position.set(0.08, 0.06, 0.235);
    tilt.add(this.led);
    this.root.traverse((o) => { o.castShadow = true; });

    this.root.position.copy(this.pos);
    scene.add(this.root);

    this.cone = new VisionCone(scene, physics, zone.floor);
    this.bubble = new Bubble(scene, 'question', 0.55);
    this.markBubble = new Bubble(scene, 'mark', 0.32);
  }

  eye(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos);
  }

  get disabled(): boolean {
    return this.disabledTimer > 0;
  }

  fixedUpdate(dt: number, johnny: THREE.Vector3): void {
    this.time += dt;
    const d = this.def;
    if (this.alertTimer > 0) this.alertTimer -= dt;
    if (this.disabledTimer > 0) {
      // Coupée : elle pique du nez, immobile.
      this.disabledTimer -= dt;
      this.awareness = 0;
      this.alertTimer = 0;
      this.seesJohnny = false;
      this.state = 'calm';
      return;
    }
    if (this.seesJohnny && this.awareness > STEALTH.show) {
      // Elle suit Johnny (sans dépasser ses butées).
      const want = Math.atan2(johnny.x - this.pos.x, johnny.z - this.pos.z);
      const off = THREE.MathUtils.clamp(angleDiff(want, d.facing), -d.sweep - 0.3, d.sweep + 0.3);
      this.facing += angleDiff(d.facing + off, this.facing) * (1 - Math.exp(-4 * dt));
      this.unseen = 0;
    } else {
      // Balayage : de lents allers-retours, avec une petite pause à chaque bout.
      this.unseen += dt;
      if (this.unseen > 1.5) this.sweepPhase += (dt * Math.PI * 2) / d.period;
      const s = Math.sin(this.sweepPhase);
      const eased = Math.sign(s) * Math.min(1, Math.abs(s) * 1.25);
      const want = d.facing + eased * d.sweep;
      this.facing += angleDiff(want, this.facing) * (1 - Math.exp(-3 * dt));
    }
    this.state = this.alertTimer > 0 || this.awareness >= 1 ? 'alert' : this.awareness > STEALTH.show ? 'suspicious' : 'calm';
  }

  update(): void {
    this.head.rotation.y = this.facing;
    // Voyant : clignote doucement au calme, vite en soupçon, fixe en alerte.
    const rate = this.state === 'alert' ? 0 : this.state === 'suspicious' ? 6 : 1.2;
    const on = !this.disabled && (rate === 0 || Math.sin(this.time * rate * Math.PI * 2) > 0);
    this.led.material = on ? LED_ON : LED_OFF;
  }
}
