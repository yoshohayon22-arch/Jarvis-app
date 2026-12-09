import * as THREE from 'three';
import { RAPIER, Physics } from './Physics';
import type { ViewMode } from './Settings';

/**
 * La caméra ignore les piétons (groupe 0x0002) et les gardes (0x0008) : elle ne « saute » pas
 * quand l'un d'eux passe derrière Johnny.
 */
const CAMERA_QUERY_GROUPS = 0xfffffff5;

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
  // --- Conduite (jalon 3) ---
  /** Secondes depuis la dernière fois que le joueur a touché la caméra. */
  private lookIdle = 99;
  private carDistance = 7.6;
  private carTargetDistance = 7.6;
  /** Regard libre en vue capot (revient au centre tout seul). */
  private hoodYaw = 0;
  private hoodPitch = 0;
  private fov = 62;
  /** Sprint de Johnny (0 à 1) : élargit l'angle de vue à pied. */
  sprint = 0;

  constructor(private readonly physics: Physics, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 900);
  }

  /** Le collider du joueur est ignoré par le test d'obstacle. */
  setIgnoredCollider(c: RAPIER.Collider): void {
    this.exclude = c;
  }

  /** Distance réelle caméra – tête à la 3e personne (raccourcie par les murs). */
  get thirdDistance(): number {
    return this.currentDistance;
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

  /**
   * Caméra de conduite. En 3e personne : poursuite derrière la voiture, qui se replace toute
   * seule une seconde après qu'on a lâché la souris ou le stick ; elle recule et l'angle de
   * vue s'élargit avec la vitesse. En 1re personne : vue capot.
   * `carYaw` : cap de la voiture (avant = +X local) ; `speed` : vitesse avant en m/s.
   */
  updateVehicle(dt: number, car: THREE.Vector3, carYaw: number, speed: number,
    look: { yaw: number; pitch: number; zoom: number }): void {
    const fp = this.mode === 'first';
    const touched = Math.abs(look.yaw) + Math.abs(look.pitch) > 1e-5;
    this.lookIdle = touched ? 0 : this.lookIdle + dt;
    const fwd = new THREE.Vector3(Math.cos(carYaw), 0, -Math.sin(carYaw));
    const fast = THREE.MathUtils.clamp(Math.abs(speed) / 30, 0, 1);

    // Champ de vision : plus large à grande vitesse (sensation de vitesse).
    const wantFov = 62 + fast * 12;
    this.fov = damp(this.fov, wantFov, 3, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    if (fp) {
      // Vue capot : on regarde devant la voiture, avec un petit regard libre qui se recentre.
      this.hoodYaw = THREE.MathUtils.clamp(this.hoodYaw + look.yaw, -1.6, 1.6);
      this.hoodPitch = THREE.MathUtils.clamp(this.hoodPitch + look.pitch, -0.5, 0.5);
      if (this.lookIdle > 0.8) {
        this.hoodYaw = damp(this.hoodYaw, 0, 3, dt);
        this.hoodPitch = damp(this.hoodPitch, 0, 3, dt);
      }
      const pos = car.clone().addScaledVector(fwd, 0.9).setY(1.62);
      const a = carYaw + this.hoodYaw;
      const dir = new THREE.Vector3(Math.cos(a), -Math.sin(this.hoodPitch) - 0.04, -Math.sin(a));
      this.camera.position.copy(pos);
      this.camera.lookAt(pos.clone().add(dir));
      // La caméra orbitale reste derrière la voiture pour le retour en 3e personne.
      this.yaw = Math.atan2(-fwd.x, -fwd.z);
      this.firstPersonBlend = 1;
      return;
    }
    this.firstPersonBlend = 0;

    // --- Poursuite -------------------------------------------------------------
    this.yaw += look.yaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.pitch, -0.15, 1.0);
    if (this.lookIdle > 1.0 && Math.abs(speed) > 2) {
      // Derrière la voiture = direction opposée à son avant.
      const behind = Math.atan2(-fwd.x, -fwd.z);
      const diff = Math.atan2(Math.sin(behind - this.yaw), Math.cos(behind - this.yaw));
      this.yaw += diff * (1 - Math.exp(-2.6 * dt));
      this.pitch = damp(this.pitch, 0.2, 2, dt);
    }
    this.carTargetDistance = THREE.MathUtils.clamp(this.carTargetDistance + look.zoom * 0.8, 5, 14);
    this.carDistance = damp(this.carDistance, this.carTargetDistance + fast * 2.2, 3, dt);

    if (!this.initialized) {
      this.pivotY = car.y + 1.75;
      this.initialized = true;
    }
    this.pivotY = damp(this.pivotY, car.y + 1.75, 8, dt);
    this.pivot.set(car.x, this.pivotY, car.z);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    let allowed = this.carDistance;
    const hit = this.physics.world.castShape(
      this.pivot, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, this.carDistance, true,
      undefined, CAMERA_QUERY_GROUPS, this.exclude,
    );
    if (hit) allowed = Math.max(1.2, hit.time_of_impact - 0.05);
    this.currentDistance = allowed < this.currentDistance
      ? damp(this.currentDistance, allowed, 30, dt)
      : damp(this.currentDistance, allowed, 4, dt);
    const pos = this.pivot.clone().addScaledVector(dir, this.currentDistance);
    pos.y = Math.max(pos.y, 0.5);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.pivot.x, this.pivot.y + 0.2, this.pivot.z);
  }

  /**
   * Zoom de l'appareil photo (jalon 4) : `amount` de 0 (normal) à 1 (téléobjectif).
   * À appeler à chaque image à pied.
   */
  setPhotoZoom(amount: number, dt: number): void {
    // En sprint, l'angle de vue s'élargit un peu (sensation de vitesse), sauf au viseur.
    const want = 62 - amount * 26 + this.sprint * (1 - amount) * 9;
    this.fov = damp(this.fov, want, amount > 0 ? 10 : 4, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Retour à pied : angle de vue normal. */
  resetFov(): void {
    this.sprint = 0;
    this.fov = 62;
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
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
