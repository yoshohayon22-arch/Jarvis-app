import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import { CharacterModel } from '../characters/CharacterModel';

/** Réglages de déplacement (faciles à ajuster pour le « feeling »). */
export const MOVE = {
  walkSpeed: 3.8,
  /** Course (Maj quand l'endurance est vide). */
  runSpeed: 7.2,
  /** Sprint (Maj, tant qu'il reste de l'endurance). */
  sprintSpeed: 10.5,
  crouchSpeed: 1.8,
  /** Accélération au sol : vive en marchant, l'élan du sprint se prend plus progressivement. */
  groundAccel: 30,
  sprintAccel: 14,
  /** Freinage au sol (lâcher les touches, changer de sens) : on s'arrête net. */
  groundDecel: 42,
  airAccel: 9,
  jumpVelocity: 6.8,
  /** Saut court : lâcher la touche pendant la montée coupe l'élan vertical. */
  jumpCut: 0.5,
  gravity: 21,
  /** Chute plus rapide que la montée (saut plus « sec », moins flottant). */
  fallGravity: 27,
  coyoteTime: 0.12,
  jumpBuffer: 0.14,
  /** Vitesse de rotation : vive à l'arrêt et en marchant, plus large en sprint (on tourne en arc). */
  turnRate: 14,
  sprintTurnRate: 6.5,
  /** Endurance : 5 s de sprint ; elle remonte en 3,5 s, 0,8 s après l'effort. */
  staminaDrain: 1 / 5,
  staminaRegen: 1 / 3.5,
  staminaDelay: 0.8,
  /** À bout de souffle : il faut retrouver ce niveau pour sprinter à nouveau. */
  staminaRecover: 0.3,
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
  /** Modèle visuel de Johnny (style au choix du joueur ; la capsule ne change jamais). */
  readonly model: CharacterModel;
  readonly collider: RAPIER.Collider;
  private body: RAPIER.RigidBody;
  private controller: RAPIER.KinematicCharacterController;
  private velocity = new THREE.Vector3();
  private grounded = true;
  private running = false;
  /** Sprint en cours (plus rapide que la course, consomme l'endurance). */
  private sprinting = false;
  /** Endurance (0 à 1). */
  stamina = 1;
  /** Gadgets de Tony (jalon 16) : vitesse à laquelle le sprint vide l'endurance, et hauteur de saut. */
  staminaScale = 1;
  jumpScale = 1;
  private winded = false;
  private sinceSprint = 99;
  /** Vitesse de rotation (rad/s) : l'animation penche Johnny dans les virages. */
  private turnSpeed = 0;
  /** Dérapage : demi-tour pris en pleine course (petite glissade, poussière). */
  skid = 0;
  /** Accroupi (discrétion) : plus lent, plus bas. Bascule avec ○ / C. */
  crouching = false;
  /** Johnny regarde dans le viseur de son appareil photo (jalon 4) : il ne court pas. */
  aiming = false;
  /** Johnny est occupé (mini-jeu de Tony, roue de commandes) : il ne bouge plus mais reste soumis à la gravité. */
  locked = false;
  /** Vitesse verticale au dernier atterrissage (lue une fois par le jeu pour les vibrations). */
  private landingImpact = 0;
  private sinceGrounded = 0;
  private jumpRequested = 99;
  facing = Math.PI; // regarde vers le nord au départ
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  /** Position des pieds, interpolée pour l'affichage. */
  readonly renderPosition = new THREE.Vector3();

  constructor(physics: Physics, spawn: THREE.Vector3, styleId: string | null) {
    this.model = new CharacterModel('johnny', styleId);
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

  /** Appelé une fois par image pour lire les actions « instantanées » (saut, accroupi). */
  handleInput(input: Input): void {
    if (input.pressed('jump')) {
      // Sauter fait se relever.
      if (this.crouching) this.crouching = false;
      else this.jumpRequested = 0;
    }
    if (input.pressed('crouch')) this.crouching = !this.crouching;
  }

  /**
   * Pas de simulation fixe. `forward` = direction avant de la caméra (au sol).
   * `lookYaw` : en vue à la 1re personne, Johnny regarde là où regarde la caméra (sinon null).
   */
  fixedUpdate(dt: number, input: Input, forward: THREE.Vector3, lookYaw: number | null): void {
    const axis = this.locked ? { x: 0, y: 0 } : input.move();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const wish = new THREE.Vector3().addScaledVector(forward, axis.y).addScaledVector(right, axis.x);
    if (wish.lengthSq() > 1) wish.normalize();
    // Courir annule l'accroupi.
    // (On ne court pas l'œil collé au viseur de l'appareil photo.)
    const running = !this.locked && input.sprinting() && wish.lengthSq() > 0.01 && !this.aiming;
    if (running) this.crouching = false;
    // Sprint : la course à fond, tant qu'il reste du souffle (au sol seulement pour démarrer).
    if (this.stamina <= 0) this.winded = true;
    if (this.winded && this.stamina >= MOVE.staminaRecover) this.winded = false;
    const sprinting = running && !this.winded && (this.grounded || this.sprinting);
    this.sinceSprint = sprinting ? 0 : this.sinceSprint + dt;
    if (sprinting) this.stamina = Math.max(0, this.stamina - MOVE.staminaDrain * this.staminaScale * dt);
    else if (this.sinceSprint > MOVE.staminaDelay) this.stamina = Math.min(1, this.stamina + MOVE.staminaRegen * dt * (this.winded ? 0.8 : 1));
    this.sprinting = sprinting;
    const speed = this.crouching ? MOVE.crouchSpeed : sprinting ? MOVE.sprintSpeed : running ? MOVE.runSpeed : MOVE.walkSpeed;
    // Au stick, l'amplitude compte : pousser à moitié = marcher lentement.
    const target = wish.multiplyScalar(speed);

    // Accélération progressive vers la vitesse voulue (plus molle en l'air), freinage net.
    const horiz = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
    const cur = horiz.length();
    const along = cur > 0.01 ? target.dot(horiz) / cur : target.length();
    let rate: number;
    if (!this.grounded) rate = MOVE.airAccel;
    else if (along < cur - 0.05) rate = MOVE.groundDecel;
    else rate = cur > MOVE.runSpeed - 0.3 ? MOVE.sprintAccel : MOVE.groundAccel;
    // Demi-tour en pleine course : Johnny dérape (il freine fort avant de repartir).
    if (this.grounded && cur > MOVE.runSpeed * 0.8 && target.lengthSq() > 1 && target.dot(horiz) < -0.5 * cur * target.length()) {
      this.skid = 0.25;
    }
    this.skid = Math.max(0, this.skid - dt);
    if (this.skid > 0) rate = MOVE.groundDecel * 0.7;
    const delta = target.clone().sub(horiz);
    if (delta.length() > rate * dt) delta.setLength(rate * dt);
    horiz.add(delta);
    this.velocity.x = horiz.x;
    this.velocity.z = horiz.z;

    // Saut avec « coyote time » (on peut encore sauter juste après le bord) et tampon d'appui.
    this.jumpRequested += dt;
    this.sinceGrounded = this.grounded ? 0 : this.sinceGrounded + dt;
    if (this.jumpRequested <= MOVE.jumpBuffer && this.sinceGrounded <= MOVE.coyoteTime) {
      this.velocity.y = MOVE.jumpVelocity * this.jumpScale;
      this.jumpRequested = 99;
      this.sinceGrounded = 99;
      this.grounded = false;
    }
    // Saut à hauteur variable : lâcher ✕ / Espace pendant la montée raccourcit le saut.
    if (!this.grounded && this.velocity.y > 0 && !input.held('jump')) this.velocity.y *= Math.pow(MOVE.jumpCut, dt * 10);
    this.velocity.y -= (this.velocity.y > 0 ? MOVE.gravity : MOVE.fallGravity) * dt;

    const desired = { x: this.velocity.x * dt, y: this.velocity.y * dt, z: this.velocity.z * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    let moved = this.controller.computedMovement();
    let grounded = this.controller.computedGrounded();
    // Bordure de trottoir : à petits pas, la poussée vers le sol empêche la montée automatique
    // de la marche. Si Johnny est arrêté net alors qu'il est au sol, on retente le pas à plat.
    const want = Math.hypot(desired.x, desired.z);
    if (this.grounded && desired.y < 0 && want > 1e-4 && Math.hypot(moved.x, moved.z) < want * 0.5) {
      this.controller.computeColliderMovement(this.collider, { x: desired.x, y: 0, z: desired.z });
      const flat = this.controller.computedMovement();
      if (Math.hypot(flat.x, flat.z) > Math.hypot(moved.x, moved.z) + 1e-4) {
        moved = { x: flat.x, y: flat.y, z: flat.z };
        grounded = true;
      }
    }
    const wasRising = this.velocity.y > 0;
    const wasGrounded = this.grounded;
    this.grounded = grounded;
    if (this.grounded && !wasGrounded) {
      this.landingImpact = Math.max(this.landingImpact, -this.velocity.y);
      // Grosse chute : la réception freine Johnny un instant.
      if (this.velocity.y < -11) {
        this.velocity.x *= 0.45;
        this.velocity.z *= 0.45;
      }
    }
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

    // Johnny se tourne vers sa direction de déplacement (ou vers le regard en vue subjective).
    const before = this.facing;
    if (lookYaw !== null) {
      this.facing = lookYaw;
    } else if (target.lengthSq() > 0.01) {
      const want = Math.atan2(target.x, target.z);
      let diff = want - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      // Plus on va vite, plus le virage est large (sauf demi-tour : on pivote sur place).
      const fast = THREE.MathUtils.clamp((cur - MOVE.walkSpeed) / (MOVE.sprintSpeed - MOVE.walkSpeed), 0, 1);
      const turn = this.skid > 0 ? MOVE.turnRate * 1.4 : THREE.MathUtils.lerp(MOVE.turnRate, MOVE.sprintTurnRate, fast);
      this.facing += diff * Math.min(1, turn * dt);
    }
    if (dt > 0) {
      const d = Math.atan2(Math.sin(this.facing - before), Math.cos(this.facing - before));
      this.turnSpeed = THREE.MathUtils.lerp(this.turnSpeed, d / dt, 0.3);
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
      crouching: this.crouching,
      sprinting: this.sprinting,
      turnSpeed: this.turnSpeed,
      skid: this.skid > 0,
    });
  }

  /**
   * Johnny monte en voiture (sa capsule est désactivée : elle ne gêne ni la voiture ni la
   * caméra) ou en descend.
   */
  setDriving(driving: boolean): void {
    this.collider.setEnabled(!driving);
    this.velocity.set(0, 0, 0);
    this.crouching = false;
    this.running = false;
    this.sprinting = false;
  }

  /** Pose Johnny à un endroit précis (sortie de voiture). `y` = hauteur des pieds. */
  teleport(x: number, y: number, z: number, facing: number): void {
    this.body.setTranslation({ x, y: y + FEET_OFFSET + 0.05, z }, true);
    this.body.setNextKinematicTranslation({ x, y: y + FEET_OFFSET + 0.05, z });
    this.currPos.set(x, y + 0.05, z);
    this.prevPos.copy(this.currPos);
    this.renderPosition.copy(this.currPos);
    this.facing = facing;
    this.velocity.set(0, 0, 0);
    this.grounded = false;
  }

  /** Suit la voiture pendant qu'il conduit (pour la mini-carte, les piétons, la caméra). */
  followCar(x: number, z: number, yaw: number): void {
    this.renderPosition.set(x, 0, z);
    this.currPos.copy(this.renderPosition);
    this.prevPos.copy(this.renderPosition);
    // Le modèle de Johnny regarde dans le sens de la voiture (avant = +X local de la voiture).
    this.facing = yaw + Math.PI / 2;
  }

  /** Renvoie (une seule fois) la vitesse de chute du dernier atterrissage, en m/s. */
  consumeLanding(): number {
    const v = this.landingImpact;
    this.landingImpact = 0;
    return v;
  }

  get position(): THREE.Vector3 {
    return this.renderPosition;
  }

  /** Vitesse au sol (m/s), pour les bruits de pas. */
  get groundSpeed(): number {
    return this.grounded ? Math.hypot(this.velocity.x, this.velocity.z) : 0;
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Sprint en cours (pour la caméra, le souffle, les bruits de pas). */
  get isSprinting(): boolean {
    return this.sprinting;
  }

  /** À bout de souffle : plus de sprint avant d'avoir récupéré. */
  get isWinded(): boolean {
    return this.winded;
  }
}
