import * as THREE from 'three';
import { RAPIER, Physics } from './Physics';
import type { ViewMode } from './Settings';

/** La caméra ignore les piétons (groupe 0x0002) : elle ne « saute » pas quand l'un d'eux passe derrière Johnny. */
const CAMERA_QUERY_GROUPS = 0xfffffffd;

const damp = (current: number, target: number, rate: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt));

/** Hauteurs par rapport aux pieds de Johnny. */
export interface CameraHeights {
  /** Point visé par la caméra à la 3e personne (vers la tête). */
  pivot: number;
  /** Hauteur des yeux pour la vue à la 1re personne. */
  eyes: number;
}

/**
 * Caméra du joueur, en deux modes au choix (bascule à tout moment) :
 *  - 3e personne : orbite autour de la tête de Johnny (souris / stick droit), zoom à la molette,
 *    et se rapproche quand un mur s'interpose (lancer de sphère Rapier) ;
 *  - 1re personne : placée aux yeux de Johnny, qui tourne avec le regard.
 * Le passage d'un mode à l'autre est un court fondu de position (pas de coupure sèche).
 */
export class PlayerCamera {
  readonly camera: THREE.PerspectiveCamera;
  /** Angle horizontal (0 = caméra au sud du joueur, regardant vers le nord). */
  yaw = 0;
  /** Angle vertical (positif = caméra au-dessus / regard vers le bas). */
  pitch = 0.28;
  mode: ViewMode = 'third';
  /** 0 = 3e personne, 1 = 1re personne (valeur lissée pendant la transition). */
  firstPersonBlend = 0;
  private distance = 5.2;
  private targetDistance = 5.2;
  private currentDistance = 5.2;
  private pivot = new THREE.Vector3();
  private pivotY = 0;
  private eyeY = 0;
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

  setMode(mode: ViewMode): void {
    this.mode = mode;
    if (mode === 'third') this.pitch = THREE.MathUtils.clamp(this.pitch, -0.35, 1.25);
  }

  update(dt: number, feet: THREE.Vector3, heights: CameraHeights, look: { yaw: number; pitch: number; zoom: number }): void {
    const fp = this.mode === 'first';
    this.yaw += look.yaw;
    this.pitch = fp
      ? THREE.MathUtils.clamp(this.pitch + look.pitch, -1.3, 1.3)
      : THREE.MathUtils.clamp(this.pitch + look.pitch, -0.35, 1.25);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + look.zoom * 0.6, 2.2, 10);
    this.distance = damp(this.distance, this.targetDistance, 10, dt);
    this.firstPersonBlend = damp(this.firstPersonBlend, fp ? 1 : 0, 12, dt);
    if (Math.abs(this.firstPersonBlend - (fp ? 1 : 0)) < 0.002) this.firstPersonBlend = fp ? 1 : 0;

    // Pivot = tête du joueur. L'axe vertical est lissé pour que les sauts ne secouent pas l'image.
    const headY = feet.y + heights.pivot;
    const eyeY = feet.y + heights.eyes;
    const firstFrame = !this.initialized;
    if (firstFrame) {
      this.pivotY = headY;
      this.eyeY = eyeY;
      this.initialized = true;
    }
    this.pivotY = damp(this.pivotY, headY, 9, dt);
    // En vue subjective on suit les yeux de plus près (sinon le sol « flotte »).
    this.eyeY = damp(this.eyeY, eyeY, 20, dt);
    this.pivot.set(feet.x, this.pivotY, feet.z);

    // Direction du pivot vers la caméra (le regard est son opposé).
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );

    // --- Position à la 3e personne, avec test d'obstacle ---------------------------
    let allowed = this.distance;
    const hit = this.physics.world.castShape(
      this.pivot, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, this.distance, true,
      undefined, CAMERA_QUERY_GROUPS, this.exclude,
    );
    if (hit) allowed = Math.max(0.6, hit.time_of_impact - 0.05);
    // Se rapprocher vite (pas de mur traversé), s'éloigner doucement. Première image : direct.
    if (firstFrame) this.currentDistance = allowed;
    this.currentDistance = allowed < this.currentDistance
      ? damp(this.currentDistance, allowed, 30, dt)
      : damp(this.currentDistance, allowed, 4, dt);
    const thirdPos = this.pivot.clone().addScaledVector(dir, this.currentDistance);
    thirdPos.y = Math.max(thirdPos.y, 0.35);
    const thirdTarget = new THREE.Vector3(this.pivot.x, this.pivot.y + 0.1, this.pivot.z);

    // --- Position à la 1re personne : aux yeux, légèrement en avant du visage --------
    const flatForward = this.forward();
    const firstPos = new THREE.Vector3(feet.x, this.eyeY, feet.z).addScaledVector(flatForward, 0.12);
    const firstTarget = firstPos.clone().addScaledVector(dir, -10);

    const b = this.firstPersonBlend * this.firstPersonBlend * (3 - 2 * this.firstPersonBlend);
    this.camera.position.lerpVectors(thirdPos, firstPos, b);
    this.camera.lookAt(new THREE.Vector3().lerpVectors(thirdTarget, firstTarget, b));
    const near = b > 0.5 ? 0.05 : 0.1;
    if (this.camera.near !== near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Direction « avant » au sol (pour déplacer Johnny par rapport à la caméra). */
  forward(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** Angle de rotation d'un personnage qui regarderait dans la même direction que la caméra. */
  facingYaw(): number {
    return this.yaw + Math.PI;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
