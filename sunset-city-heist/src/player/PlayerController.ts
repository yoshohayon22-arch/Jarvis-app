// Contrôleur FPS : capsule cinématique Rapier, marche / course / accroupi / saut,
// regard à la manette (vitesse angulaire avec accélération) ou à la souris.

import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import { settings } from '../core/Settings';

const RADIUS = 0.32;
const HEIGHT_STAND = 1.8;
const HEIGHT_CROUCH = 1.15;
const EYE_OFFSET = 0.12; // yeux sous le sommet du crâne

export interface MotionState {
  speed: number;        // vitesse horizontale (m/s)
  speed01: number;      // 0 = arrêt, 1 = marche, ~1.8 = course
  grounded: boolean;
  running: boolean;
  crouch: number;       // 0..1 (lissé)
  stepPhase: number;    // phase du pas (radians), pour le balancement et les bruits de pas
  landed: number;       // impulsion d'atterrissage (0..1), décroît
  lookDelta: THREE.Vector2; // rotation de la frame (pour l'inertie des mains)
}

export class PlayerController {
  readonly camera: THREE.PerspectiveCamera;
  readonly position = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  readonly motion: MotionState = {
    speed: 0, speed01: 0, grounded: true, running: false, crouch: 0, stepPhase: 0, landed: 0,
    lookDelta: new THREE.Vector2(),
  };
  /** Appelé à chaque pas posé (pour le son). */
  onStep?: (intensity: number) => void;
  onLand?: (impact: number) => void;

  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private ctrl: RAPIER.KinematicCharacterController;
  private velocity = new THREE.Vector3();
  private vy = 0;
  private crouched = false;
  private height = HEIGHT_STAND;
  private lookVel = new THREE.Vector2();
  private lastStepSign = 1;
  private bob = 0;
  enabled = true;

  constructor(private physics: Physics, spawn: { pos: [number, number, number]; yaw: number }) {
    this.camera = new THREE.PerspectiveCamera(settings.value.fov, innerWidth / innerHeight, 0.05, 6000);
    const w = physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.pos[0], spawn.pos[1] + HEIGHT_STAND / 2 + 0.05, spawn.pos[2]),
    );
    this.collider = w.createCollider(RAPIER.ColliderDesc.capsule(HEIGHT_STAND / 2 - RADIUS, RADIUS), this.body);
    this.ctrl = w.createCharacterController(0.02);
    this.ctrl.enableAutostep(0.32, 0.2, true); // marches et seuils
    this.ctrl.enableSnapToGround(0.3);
    this.ctrl.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.ctrl.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    this.ctrl.setApplyImpulsesToDynamicBodies(true);
    this.yaw = spawn.yaw;
    this.syncCamera(0);
  }

  get eyeHeight(): number {
    return this.height - EYE_OFFSET;
  }

  get excludeCollider(): RAPIER.Collider {
    return this.collider;
  }

  update(dt: number, input: Input): void {
    const s = settings.value;
    // --- Regard ---
    const prevYaw = this.yaw, prevPitch = this.pitch;
    if (this.enabled) {
      const inv = s.invertY ? -1 : 1;
      // Manette : vitesse angulaire max ~ 60..330 °/s selon la sensibilité, avec
      // une légère accélération quand le stick est poussé à fond.
      const maxYaw = THREE.MathUtils.degToRad(60 + s.sensitivityX * 27);
      const maxPitch = THREE.MathUtils.degToRad(45 + s.sensitivityY * 20);
      const target = new THREE.Vector2(input.look.x * maxYaw, input.look.y * maxPitch);
      const boost = Math.abs(input.look.x) > 0.95 ? 1.35 : 1;
      target.x *= boost;
      // Lissage court : évite les saccades sans ajouter de latence perceptible.
      this.lookVel.lerp(target, 1 - Math.exp(-dt * 18));
      this.yaw -= this.lookVel.x * dt;
      this.pitch -= this.lookVel.y * dt * inv;
      // Souris
      const m = input.consumeMouse();
      const ms = 0.0011 * (0.4 + s.sensitivityX * 0.16);
      this.yaw -= m.x * ms;
      this.pitch -= m.y * ms * inv;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    } else input.consumeMouse();
    this.motion.lookDelta.set(this.yaw - prevYaw, this.pitch - prevPitch);

    // --- Accroupi (○ maintenu ou basculé) ---
    if (this.enabled && input.pressed('crouch')) this.crouched = !this.crouched;
    const wantH = this.crouched ? HEIGHT_CROUCH : HEIGHT_STAND;
    if (wantH > this.height && !this.canStandUp()) {
      // plafond bas : on reste accroupi
    } else this.height += (wantH - this.height) * (1 - Math.exp(-dt * 10));
    this.motion.crouch = 1 - (this.height - HEIGHT_CROUCH) / (HEIGHT_STAND - HEIGHT_CROUCH);

    // --- Déplacement ---
    const mv = this.enabled ? input.move : { x: 0, y: 0 };
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    const running = this.enabled && (input.isDown('run') || (this.motion.running && mag > 0.6)) && mv.y > 0.3 && this.motion.crouch < 0.5;
    if (running && this.crouched) this.crouched = false;
    this.motion.running = running;
    const maxSpeed = running ? 5.6 : this.crouched ? 1.7 : 3.1;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x));
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(maxSpeed);
    const accel = this.motion.grounded ? (wish.lengthSq() > 0.01 ? 11 : 14) : 2.5;
    this.velocity.lerp(wish, 1 - Math.exp(-dt * accel));

    // Saut
    if (this.enabled && input.pressed('jump') && this.motion.grounded && !this.crouched) {
      this.vy = 4.4;
      this.motion.grounded = false;
    }
    this.vy -= 17 * dt;
    if (this.vy < -30) this.vy = -30;

    // Mise à jour de la capsule selon la hauteur (accroupi).
    const shape = this.collider.shape as RAPIER.Capsule;
    const half = this.height / 2 - RADIUS;
    if (Math.abs(shape.halfHeight - half) > 0.005) {
      const t = this.body.translation();
      const dh = shape.halfHeight - half;
      this.collider.setShape(new RAPIER.Capsule(half, RADIUS));
      this.body.setTranslation({ x: t.x, y: t.y - dh, z: t.z }, true);
    }

    const desired = { x: this.velocity.x * dt, y: this.vy * dt, z: this.velocity.z * dt };
    this.ctrl.computeColliderMovement(this.collider, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    const mvmt = this.ctrl.computedMovement();
    const wasGrounded = this.motion.grounded;
    const t = this.body.translation();
    // Déplacement immédiat (pas de décalage d'une frame entre caméra et collisions).
    this.body.setTranslation({ x: t.x + mvmt.x, y: t.y + mvmt.y, z: t.z + mvmt.z }, true);
    this.motion.grounded = this.ctrl.computedGrounded();
    if (this.motion.grounded && this.vy < 0) {
      if (!wasGrounded && this.vy < -3) {
        const impact = Math.min(1, -this.vy / 12);
        this.motion.landed = impact;
        this.onLand?.(impact);
      }
      this.vy = -1;
    }
    // Vitesse réelle (après collisions) pour l'animation.
    const real = Math.hypot(mvmt.x, mvmt.z) / Math.max(dt, 1e-4);
    this.motion.speed = real;
    this.motion.speed01 = real / 3.1;
    this.motion.landed = Math.max(0, this.motion.landed - dt * 2.5);

    // Phase du pas : longueur de foulée ~0,75 m en marche, plus longue en course.
    if (this.motion.grounded && real > 0.3) {
      const stride = running ? 1.05 : this.crouched ? 0.55 : 0.78;
      this.motion.stepPhase += (real / stride) * Math.PI * dt;
      const sign = Math.sign(Math.sin(this.motion.stepPhase));
      if (sign !== this.lastStepSign) {
        this.lastStepSign = sign;
        this.onStep?.(Math.min(1.2, real / 3.1) * (this.crouched ? 0.4 : 1));
      }
    }
    this.syncCamera(dt);
  }

  private canStandUp(): boolean {
    const t = this.body.translation();
    const top = t.y + this.height / 2;
    return this.physics.raycast({ x: t.x, y: top - 0.05, z: t.z }, { x: 0, y: 1, z: 0 }, HEIGHT_STAND - this.height + 0.1, this.collider) === null;
  }

  private syncCamera(dt: number): void {
    const t = this.body.translation();
    this.position.set(t.x, t.y - this.height / 2, t.z); // pieds
    // Léger balancement de la tête, très discret (la vue FPS fait le reste).
    const target = this.motion.grounded ? Math.min(1, this.motion.speed / 3) : 0;
    this.bob += (target - this.bob) * (1 - Math.exp(-dt * 8));
    const ph = this.motion.stepPhase;
    const bobY = Math.abs(Math.sin(ph)) * 0.035 * this.bob - this.motion.landed * 0.08;
    const bobX = Math.cos(ph) * 0.012 * this.bob;
    this.camera.position.set(t.x, this.position.y + this.eyeHeight + bobY, t.z);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.camera.position.addScaledVector(right, bobX);
    this.camera.rotation.set(this.pitch, this.yaw, Math.cos(ph) * 0.004 * this.bob, 'YXZ');
  }

  teleport(pos: [number, number, number], yaw: number): void {
    this.body.setTranslation({ x: pos[0], y: pos[1] + this.height / 2 + 0.05, z: pos[2] }, true);
    this.yaw = yaw;
    this.pitch = 0;
    this.velocity.set(0, 0, 0);
    this.syncCamera(0);
  }
}
