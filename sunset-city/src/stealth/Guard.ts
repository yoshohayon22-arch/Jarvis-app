import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import { Animator } from '../characters/Animator';
import type { CharacterRig } from '../characters/Rig';
import { STEALTH, type GuardDef, type PatrolPoint, type StealthZoneDef } from '../data/stealth';
import { buildGuard } from './GuardModel';
import { VisionCone } from './VisionCone';
import { Bubble } from './Indicators';

/**
 * Un garde : il fait sa ronde, s'arrête, regarde… et réagit à Johnny.
 *
 *   ronde ──(jauge ≥ 0,5 ou bruit)──► soupçon : il va voir l'endroit, regarde autour, repart
 *     │                                   │
 *     └──────────(jauge = 1)──────────────┴──► alerte : il court vers Johnny (alarme)
 *                                                │ perdu de vue
 *                                                ▼
 *                                   recherche : il fouille le dernier endroit vu, puis abandonne
 *
 * La perception (voir, entendre) est calculée par `Stealth` ; le garde ne fait qu'en
 * tirer les conséquences. Déplacement à pas fixe avec le contrôleur de personnage Rapier
 * (il contourne mal, mais il ne traverse rien).
 */

export const GUARD_GROUP = 0x0008;
/** Les gardes se heurtent à tout, sauf aux piétons. */
/** Hauteur du centre de la capsule au-dessus du sol (+ la marge du contrôleur, pour ne pas frotter). */
const BODY_LIFT = 0.55 + 0.32 + 0.03;
const GUARD_COLLISION = (GUARD_GROUP << 16) | (0xffff & ~0x0002);
const CAPSULE_HALF = 0.55;
const CAPSULE_RADIUS = 0.32;

export type GuardState = 'patrol' | 'suspicious' | 'alert' | 'search';

const SKINS = ['#e9b48a', '#b77b52'];
const HAIRS = ['#3a2a22', '#1c1612'];

/** Différence d'angle ramenée dans [-π, π]. */
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class Guard {
  readonly root = new THREE.Group();
  readonly rig: CharacterRig;
  private readonly animator: Animator;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  readonly cone: VisionCone;
  readonly bubble: Bubble;
  readonly markBubble: Bubble;
  readonly torchTip: THREE.Object3D;

  /** Position des pieds (pas physique courant) et rendu interpolé. */
  readonly pos = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  readonly renderPos = new THREE.Vector3();
  facing = 0;
  private prevFacing = 0;
  renderFacing = 0;
  speed = 0;

  state: GuardState = 'patrol';
  /** Jauge de détection, de 0 à 1. */
  awareness = 0;
  /** Endroit à aller voir (dernière position connue de Johnny, bruit…). */
  readonly interest = new THREE.Vector3();
  /** Johnny est-il vu à ce pas ? (rempli par `Stealth`) */
  seesJohnny = false;
  /** Secondes depuis que Johnny a été vu pour la dernière fois. */
  unseen = 99;
  marked = false;
  /** Révélé par Tony (« repérage ») : visible à travers les murs pendant ce temps. */
  revealTimer = 0;
  /** Présent (le vendeur rentre chez lui le soir, par exemple). Absent = invisible et inerte. */
  active = true;
  /** Ronde actuelle (de jour ou de nuit). */
  route: PatrolPoint[];
  /** Diversion : direction regardée et durée, une fois arrivé à l'endroit à aller voir. */
  private distractLook: number | null = null;
  private distractTime = 0;

  private routeIndex = 0;
  private waitTimer = 0;
  private stateTimer = 0;
  private lookBase = 0;
  private stuckTimer = 0;
  private dodge = 0;
  private dodgeSide = 1;

  constructor(scene: THREE.Scene, physics: Physics, readonly def: GuardDef,
    readonly zone: StealthZoneDef, index: number) {
    this.route = def.route;
    const built = buildGuard({ skin: SKINS[index % 2], hair: HAIRS[index % 2], mustache: !!def.mustache, vendor: def.role === 'vendor' });
    this.rig = built.rig;
    this.torchTip = built.torchTip;
    this.animator = new Animator(this.rig);
    this.root.add(this.rig.root);
    this.root.name = `garde-${def.id}`;
    scene.add(this.root);

    const start = def.route[0];
    this.pos.set(start.x, zone.floor, start.z);
    this.prev.copy(this.pos);
    this.renderPos.copy(this.pos);
    this.facing = this.prevFacing = this.renderFacing = start.look ?? 0;
    const world = physics.world;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, zone.floor + BODY_LIFT, start.z),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_RADIUS).setCollisionGroups(GUARD_COLLISION),
      this.body,
    );
    this.controller = world.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);

    this.cone = new VisionCone(scene, physics, zone.floor);
    this.bubble = new Bubble(scene, 'question', 0.62);
    this.markBubble = new Bubble(scene, 'mark', 0.36);
  }

  /** Point de vue (yeux) pour les tests de visibilité. */
  eye(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + STEALTH.guard.eyeHeight, this.pos.z);
  }

  /* ------------------------------------------------------------------ */
  /* Réactions (appelées par Stealth)                                    */
  /* ------------------------------------------------------------------ */

  get isVendor(): boolean {
    return this.def.role === 'vendor';
  }

  /** Il a entendu ou entrevu quelque chose : il ira voir. */
  investigate(x: number, z: number): void {
    if (this.state === 'alert' || !this.active) return;
    this.interest.set(x, this.zone.floor, z);
    if (this.state !== 'suspicious') {
      this.state = 'suspicious';
      this.stateTimer = 0.7; // un temps d'arrêt « hein ? » avant de bouger
      this.distractLook = null;
    }
  }

  /**
   * Diversion (jalon 5) : il va en `x, z` et y reste `seconds` secondes à regarder vers `look`
   * (dehors par la vitrine, vers la porte d'où vient le bruit…), le dos tourné au reste.
   */
  distract(x: number, z: number, look: number, seconds: number): void {
    if (this.state === 'alert' || !this.active) return;
    this.interest.set(x, this.zone.floor, z);
    this.state = 'suspicious';
    this.stateTimer = 0.5;
    this.distractLook = look;
    this.distractTime = seconds;
  }

  /** Change de ronde (boutique ouverte ou fermée) et repart du premier point. */
  setRoute(route: PatrolPoint[]): void {
    this.route = route;
    this.place(route[0].x, route[0].z, route[0].look ?? this.facing);
    this.calm();
    this.routeIndex = 0;
  }

  /** Téléporte le garde (changement de ronde, remise à zéro de la mission). */
  place(x: number, z: number, facing: number): void {
    this.pos.set(x, this.zone.floor, z);
    this.prev.copy(this.pos);
    this.renderPos.copy(this.pos);
    this.facing = this.prevFacing = this.renderFacing = facing;
    this.body.setTranslation({ x, y: this.zone.floor + BODY_LIFT, z }, true);
    this.body.setNextKinematicTranslation({ x, y: this.zone.floor + BODY_LIFT, z });
  }

  /** Présent ou absent (invisible, sans collision, ne voit rien). */
  setActive(on: boolean): void {
    this.active = on;
    this.root.visible = on;
    this.collider.setEnabled(on);
    if (!on) {
      this.calm();
      this.seesJohnny = false;
    }
  }

  /** Alerte : il fonce vers `x, z`. */
  alert(x: number, z: number): void {
    this.interest.set(x, this.zone.floor, z);
    this.state = 'alert';
    this.awareness = 1;
    this.unseen = 0;
  }

  /** Remise à zéro (après avoir raccompagné Johnny dehors, par exemple). */
  calm(): void {
    this.state = 'patrol';
    this.awareness = 0;
    this.unseen = 99;
    this.routeIndex = this.nearestRoutePoint();
    this.waitTimer = 0;
    this.distractLook = null;
  }

  /* ------------------------------------------------------------------ */
  /* Pas fixe                                                            */
  /* ------------------------------------------------------------------ */

  fixedUpdate(dt: number, johnny: THREE.Vector3): void {
    this.prev.copy(this.pos);
    this.prevFacing = this.facing;
    if (this.revealTimer > 0) this.revealTimer -= dt;
    if (!this.active) return;
    const G = STEALTH.guard;
    let target: { x: number; z: number } | null = null;
    let speed = 0;
    let look: number | null = null;

    switch (this.state) {
      case 'patrol': {
        // Il soupçonne quelque chose sans être sûr : il s'arrête et fixe Johnny.
        if (this.awareness > STEALTH.show && this.seesJohnny) {
          look = Math.atan2(johnny.x - this.pos.x, johnny.z - this.pos.z);
          break;
        }
        const p = this.route[this.routeIndex];
        if (this.waitTimer > 0) {
          this.waitTimer -= dt;
          if (p.look !== undefined) look = p.look;
          if (this.waitTimer <= 0) this.routeIndex = (this.routeIndex + 1) % this.route.length;
          break;
        }
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.35) {
          if (p.wait) this.waitTimer = p.wait;
          else this.routeIndex = (this.routeIndex + 1) % this.route.length;
          break;
        }
        target = p;
        speed = G.walkSpeed;
        break;
      }
      case 'suspicious': {
        if (this.stateTimer > 0) {
          // « Hein ? » : il se tourne vers ce qui l'intrigue.
          this.stateTimer -= dt;
          look = Math.atan2(this.interest.x - this.pos.x, this.interest.z - this.pos.z);
          if (this.stateTimer <= 0) this.stateTimer = -1;
          break;
        }
        // Le vendeur ne quitte pas son comptoir pour un simple doute (seulement pour une diversion).
        if (this.stateTimer === -1 && this.isVendor && this.distractLook === null) {
          this.stateTimer = -3;
          this.waitTimer = 0;
        }
        if (this.stateTimer === -3) {
          look = Math.atan2(this.interest.x - this.pos.x, this.interest.z - this.pos.z);
          this.waitTimer -= dt;
          if (this.waitTimer < -3) this.calm();
          break;
        }
        if (this.stateTimer === -1) {
          const near = this.distractLook !== null ? 0.45 : 1.2;
          if (Math.hypot(this.interest.x - this.pos.x, this.interest.z - this.pos.z) > near) {
            target = this.interest;
            speed = G.walkSpeed * 1.15;
            break;
          }
          // Arrivé : il regarde autour de lui.
          this.stateTimer = -2;
          this.lookBase = this.facing;
          this.waitTimer = this.distractLook !== null ? this.distractTime : 3.5;
        }
        this.waitTimer -= dt;
        look = this.distractLook ?? this.lookBase + Math.sin((3.5 - this.waitTimer) * 1.6) * 1.1;
        if (this.waitTimer <= 0) this.calm();
        break;
      }
      case 'alert': {
        if (this.seesJohnny) this.interest.set(johnny.x, this.zone.floor, johnny.z);
        if (this.isVendor) {
          // Le vendeur a appuyé sur le bouton d'alarme : il reste là, les mains en l'air.
          look = Math.atan2(this.interest.x - this.pos.x, this.interest.z - this.pos.z);
          break;
        }
        if (Math.hypot(this.interest.x - this.pos.x, this.interest.z - this.pos.z) > 0.8) {
          target = this.interest;
          speed = G.runSpeed;
        } else if (!this.seesJohnny) {
          // Plus personne au dernier endroit vu : on fouille.
          this.state = 'search';
          this.stateTimer = STEALTH.search;
          this.lookBase = this.facing;
          this.awareness = 0.8;
        }
        break;
      }
      case 'search': {
        this.stateTimer -= dt;
        look = this.lookBase + Math.sin((STEALTH.search - this.stateTimer) * 1.3) * 1.4;
        if (this.stateTimer <= 0) {
          this.calm();
          this.awareness = 0.3;
        }
        break;
      }
    }

    // --- Déplacement ---------------------------------------------------------------------
    let vx = 0;
    let vz = 0;
    if (target) {
      // On reste dans la zone (avec un peu de marge pour finir une poursuite à l'entrée).
      let tx = THREE.MathUtils.clamp(target.x, this.zone.x0 - 2, this.zone.x1 + 2);
      let tz = THREE.MathUtils.clamp(target.z, this.zone.z0 + 0.4, this.zone.z1 - 0.4);
      // Cible de l'autre côté d'une cloison : on passe d'abord par la porte.
      // (Une porte bornée sert d'abord la pièce de la destination, puis celle du garde.)
      const within = (p: { x0?: number; x1?: number }, x: number) => p.x0 === undefined || (x >= p.x0 && x <= (p.x1 ?? Infinity));
      const crossing = (this.zone.portals ?? []).filter((p) => {
        const mine = Math.sign(this.pos.z - p.z);
        return mine !== 0 && mine !== Math.sign(tz - p.z);
      });
      const pick = crossing.find((p) => within(p, tx)) ?? crossing.find((p) => within(p, this.pos.x));
      for (const p of pick ? [pick] : []) {
        const mine = Math.sign(this.pos.z - p.z);
        const aligned = Math.abs(this.pos.x - p.x) < 0.3;
        tx = p.x;
        tz = aligned ? p.z - mine * 1.0 : p.z + mine * 0.9;
        break;
      }
      let dir = Math.atan2(tx - this.pos.x, tz - this.pos.z);
      if (this.dodge > 0) {
        this.dodge -= dt;
        dir += this.dodgeSide * 1.2;
      }
      vx = Math.sin(dir) * speed;
      vz = Math.cos(dir) * speed;
      look = Math.atan2(vx, vz);
    }
    // Pas de gravité : la ruelle est plate. (Une poussée vers le bas collerait la capsule au sol
    // et le contrôleur de Rapier annulerait alors tout le déplacement horizontal.)
    const desired = { x: vx * dt, y: 0, z: vz * dt };
    this.controller.computeColliderMovement(this.collider, desired, undefined, GUARD_COLLISION);
    const m = this.controller.computedMovement();
    const t = this.body.translation();
    const nx = t.x + m.x;
    const nz = t.z + m.z;
    this.body.setNextKinematicTranslation({ x: nx, y: this.zone.floor + BODY_LIFT, z: nz });
    const moved = Math.hypot(m.x, m.z);
    this.speed = moved / dt;
    this.pos.set(nx, this.zone.floor, nz);

    // Bloqué contre une caisse ? Il fait un pas de côté.
    if (target && moved < speed * dt * 0.3) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 0.4) {
        this.stuckTimer = 0;
        this.dodge = 0.7;
        this.dodgeSide = -this.dodgeSide;
      }
    } else this.stuckTimer = 0;

    // Il tourne la tête et le corps en douceur.
    if (look !== null) {
      const rate = this.state === 'alert' ? 10 : 4.5;
      this.facing += angleDiff(look, this.facing) * (1 - Math.exp(-rate * dt));
    }
    if (this.seesJohnny) this.unseen = 0;
    else this.unseen += dt;
  }

  /** Point de ronde le plus proche (pour reprendre la ronde après une alerte). */
  private nearestRoutePoint(): number {
    let best = 0;
    let bestD = Infinity;
    this.route.forEach((p, i) => {
      const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  /* ------------------------------------------------------------------ */
  /* Affichage                                                           */
  /* ------------------------------------------------------------------ */

  update(dt: number, alpha: number): void {
    this.renderPos.lerpVectors(this.prev, this.pos, alpha);
    this.renderFacing = this.prevFacing + angleDiff(this.facing, this.prevFacing) * alpha;
    this.root.position.copy(this.renderPos);
    this.root.rotation.y = this.renderFacing;
    this.animator.update(dt, {
      speed: this.speed,
      grounded: true,
      verticalVelocity: 0,
      running: this.speed > 3,
      crouching: false,
    });
  }
}
