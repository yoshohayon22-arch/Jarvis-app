import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import { JohnnyModel } from './JohnnyModel';

/** Réglages de déplacement (faciles à ajuster pour le « feeling »). */
const MOVE = {
  walkSpeed: 3.6,
  runSpeed: 7.2,
  groundAccel: 28,
  airAccel: 9,
  jumpVelocity: 6.6,
  gravity: 21,
  coyoteTime: 0.12,
  jumpBuffer: 0.14,
  turnRate: 12,
};

const CAPSULE_HALF = 0.55;
const CAPSULE_RADIUS = 0.3;
/** Distance du centre de la capsule jusqu'aux pieds. */
const FEET_OFFSET = CAPSULE_HALF + CAPSULE_RADIUS;

/**
 * Contrôleur de Johnny : capsule cinématique Rapier + KinematicCharacterController
 * (marches et trottoirs franchis automatiquement, glisse le long des murs).
 * La physique tourne à pas fixe ; l'affichage interpole entre deux pas pour rester fluide.
 */
export class PlayerController {
  readonly model = new JohnnyModel();
  readonly collider: RAPIER.Collider;
  private body: RAPIER.RigidBody;
  private controller: RAPIER.KinematicCharacterController;
  private velocity = new THREE.Vector3();
  private grounded = true;
  private running = false;
  private sinceGrounded = 0;
  private jumpRequested = 99;
  private facing = Math.PI; // regarde vers le nord au départ
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  /** Position des pieds, interpolée pour l'affichage. */
  readonly renderPosition = new THREE.Vector3();

  constructor(physics: Physics, spawn: THREE.Vector3) {
    const world = physics.world;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + FEET_OFFSET + 0.05, spawn.z),
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_RADIUS), this.body);
    this.controller = world.createCharacterController(0.02);
    this.controller.enableAutostep(0.42, 0.15, false);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    this.controller.setSlideEnabled(true);

    const t = this.body.translation();
    this.currPos.set(t.x, t.y - FEET_OFFSET, t.z);
    this.prevPos.copy(this.currPos);
    this.renderPosition.copy(this.currPos);
    this.model.root.position.copy(this.currPos);
    this.model.root.rotation.y = this.facing;
  }

  /** Appelé une fois par image pour lire les touches « instantanées » (saut). */
  handleInput(input: Input): void {
    if (input.wasPressed('Space')) this.jumpRequested = 0;
  }

  /** Pas de simulation fixe. `forward` = direction avant de la caméra (au sol). */
  fixedUpdate(dt: number, input: Input, forward: THREE.Vector3): void {
    const axis = input.moveAxis();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const wish = new THREE.Vector3().addScaledVector(forward, axis.y).addScaledVector(right, axis.x);
    if (wish.lengthSq() > 1) wish.normalize();
    const running = input.isDown('ShiftLeft', 'ShiftRight');
    const target = wish.multiplyScalar(running ? MOVE.runSpeed : MOVE.walkSpeed);

    // Accélération progressive vers la vitesse voulue (plus molle en l'air).
    const accel = (this.grounded ? MOVE.groundAccel : MOVE.airAccel) * dt;
    const horiz = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
    const delta = target.clone().sub(horiz);
    if (delta.length() > accel) delta.setLength(accel);
    horiz.add(delta);
    this.velocity.x = horiz.x;
    this.velocity.z = horiz.z;

    // Saut avec « coyote time » (on peut encore sauter juste après le bord) et tampon d'appui.
    this.jumpRequested += dt;
    this.sinceGrounded = this.grounded ? 0 : this.sinceGrounded + dt;
    if (this.jumpRequested <= MOVE.jumpBuffer && this.sinceGrounded <= MOVE.coyoteTime) {
      this.velocity.y = MOVE.jumpVelocity;
      this.jumpRequested = 99;
      this.sinceGrounded = 99;
      this.grounded = false;
    }
    this.velocity.y -= MOVE.gravity * dt;

    const desired = { x: this.velocity.x * dt, y: this.velocity.y * dt, z: this.velocity.z * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    const wasRising = this.velocity.y > 0;
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.velocity.y < 0) this.velocity.y = -1;
    // Tête qui touche un plafond : on arrête la montée.
    if (wasRising && moved.y < desired.y * 0.5) this.velocity.y = Math.min(this.velocity.y, 0);
    // Bloqué contre un mur : la vitesse retombe pour ne pas « coller ».
    if (dt > 0) {
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moved.x / dt, 0.5);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moved.z / dt, 0.5);
    }

    const t = this.body.translation();
    const next = { x: t.x + moved.x, y: t.y + moved.y, z: t.z + moved.z };
    this.body.setNextKinematicTranslation(next);
    this.prevPos.copy(this.currPos);
    this.currPos.set(next.x, next.y - FEET_OFFSET, next.z);

    // Johnny se tourne vers sa direction de déplacement.
    if (target.lengthSq() > 0.01) {
      const want = Math.atan2(target.x, target.z);
      let diff = want - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.facing += diff * Math.min(1, MOVE.turnRate * dt);
    }
    this.running = running;
  }

  /** Mise à jour visuelle (interpolation + animation). `alpha` ∈ [0,1] entre deux pas physiques. */
  update(dt: number, alpha: number): void {
    this.renderPosition.lerpVectors(this.prevPos, this.currPos, alpha);
    this.model.root.position.copy(this.renderPosition);
    this.model.root.rotation.y = this.facing;
    this.model.animate(dt, {
      speed: Math.hypot(this.velocity.x, this.velocity.z),
      grounded: this.grounded,
      verticalVelocity: this.velocity.y,
      running: this.running,
    });
  }

  get position(): THREE.Vector3 {
    return this.renderPosition;
  }
}
