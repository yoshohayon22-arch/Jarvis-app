import * as THREE from 'three';
import { RAPIER, Physics } from './Physics';
import { CONFIG } from '../data/palette';

const damp = (current: number, target: number, rate: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt));

/**
 * Caméra à la troisième personne : orbite autour de la tête de Johnny à la souris,
 * zoom à la molette, et se rapproche quand un mur s'interpose (lancer de sphère Rapier).
 */
export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  /** Angle horizontal (0 = caméra au sud du joueur, regardant vers le nord). */
  yaw = 0;
  /** Angle vertical (positif = caméra au-dessus). */
  pitch = 0.28;
  private distance = 5.2;
  private targetDistance = 5.2;
  private currentDistance = 5.2;
  private pivot = new THREE.Vector3();
  private pivotY = 0;
  private initialized = false;
  private probe = new RAPIER.Ball(0.25);
  private exclude: RAPIER.Collider | undefined;

  constructor(private readonly physics: Physics, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 900);
  }

  /** Le collider du joueur est ignoré par le test d'obstacle. */
  setIgnoredCollider(c: RAPIER.Collider): void {
    this.exclude = c;
  }

  update(dt: number, target: THREE.Vector3, mouse: { dx: number; dy: number; wheel: number }): void {
    this.yaw -= mouse.dx * CONFIG.mouseSensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + mouse.dy * CONFIG.mouseSensitivity, -0.35, 1.25);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + mouse.wheel * 0.6, 2.2, 10);
    this.distance = damp(this.distance, this.targetDistance, 10, dt);

    // Pivot = tête du joueur. L'axe vertical est lissé pour que les sauts ne secouent pas l'image.
    const headY = target.y + 1.55;
    if (!this.initialized) {
      this.pivotY = headY;
      this.initialized = true;
    }
    this.pivotY = damp(this.pivotY, headY, 9, dt);
    this.pivot.set(target.x, this.pivotY, target.z);

    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );

    // Obstacle entre la tête et la caméra ? On rapproche la caméra.
    let allowed = this.distance;
    const hit = this.physics.world.castShape(
      this.pivot, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, this.distance, true,
      undefined, undefined, this.exclude,
    );
    if (hit) allowed = Math.max(0.6, hit.time_of_impact - 0.05);

    // Se rapprocher vite (pas de mur traversé), s'éloigner doucement.
    this.currentDistance = allowed < this.currentDistance
      ? damp(this.currentDistance, allowed, 30, dt)
      : damp(this.currentDistance, allowed, 4, dt);

    const pos = this.pivot.clone().addScaledVector(dir, this.currentDistance);
    pos.y = Math.max(pos.y, 0.35);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.pivot.x, this.pivot.y + 0.1, this.pivot.z);
  }

  /** Direction « avant » au sol (pour déplacer Johnny par rapport à la caméra). */
  forward(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
