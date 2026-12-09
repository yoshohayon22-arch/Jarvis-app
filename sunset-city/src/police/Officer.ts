import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import type { AnimState } from '../characters/Animator';
import { PEDESTRIAN_GROUP } from '../world/Pedestrians';
import { POLICE } from '../data/police';

/**
 * Un policier à pied (jalon 6) : il descend de sa voiture, court après Johnny, l'attrape s'il le
 * touche… ou finit K.O. s'il se fait faucher par une voiture (cartoon : il s'envole, tourne,
 * puis reste étendu avec des étoiles autour de la tête).
 *
 * Le corps visible est fourni de l'extérieur (`OfficerBody`) : un agent en uniforme (modèle de
 * garde, tenue de police) ou l'inspecteur Harlow lui-même (son modèle de personnage).
 *
 * Physique : une capsule cinématique déplacée par le contrôleur de personnage de Rapier.
 * La capsule est rangée dans le groupe des piétons : les voitures la traversent (le choc est
 * géré à la main : K.O.), la caméra l'ignore. Pour ses propres déplacements, l'agent se cogne
 * aux murs, aux voitures et à Johnny (groupe de requête à part).
 */

export interface OfficerBody {
  root: THREE.Object3D;
  animate(dt: number, s: AnimState): void;
}

export type OfficerState = 'idle' | 'chase' | 'return' | 'ko';

const CAPSULE_HALF = 0.55;
const CAPSULE_RADIUS = 0.32;
/** Centre de la capsule au-dessus du sol : assez haut pour passer les bordures de trottoir (15 cm). */
const BODY_LIFT = CAPSULE_HALF + CAPSULE_RADIUS + 0.22;
/** Groupe « de requête » des agents (différent de celui de leur capsule). */
const QUERY_GROUP = 0x0010;
const MOVE_GROUPS = (QUERY_GROUP << 16) | (0xffff & ~PEDESTRIAN_GROUP);
const KO_TIME = 5;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Officer {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  readonly renderPos = new THREE.Vector3();
  facing = 0;
  private prevFacing = 0;
  private renderFacing = 0;
  speed = 0;
  state: OfficerState = 'idle';
  /** En service (visible, avec une capsule) ou rangé dans la voiture. */
  active = false;
  /** Johnny vu au dernier contrôle (rempli par Police). */
  sees = false;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private koTimer = 0;
  private fly = new THREE.Vector3();
  private spin = 0;
  private stars: THREE.Group;
  private stuck = 0;
  private dodge = 0;
  private dodgeSide = 1;

  constructor(scene: THREE.Scene, physics: Physics, readonly look: OfficerBody, readonly harlow: boolean,
    private readonly floorAt: (x: number, z: number) => number) {
    this.root.add(look.root);
    this.root.visible = false;
    scene.add(this.root);
    const world = physics.world;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_RADIUS).setCollisionGroups((PEDESTRIAN_GROUP << 16) | 0xffff),
      this.body,
    );
    this.collider.setEnabled(false);
    this.controller = world.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.stars = dizzyStars();
    this.stars.visible = false;
    scene.add(this.stars);
  }

  /** Supprime l'agent du jeu (renfort reparti). */
  dispose(scene: THREE.Scene, physics: Physics): void {
    scene.remove(this.root);
    scene.remove(this.stars);
    physics.world.removeCharacterController(this.controller);
    physics.world.removeRigidBody(this.body);
  }

  /** Descend de voiture en `x, z`. */
  spawn(x: number, z: number, facing: number): void {
    const y = this.floorAt(x, z);
    this.pos.set(x, y, z);
    this.prev.copy(this.pos);
    this.renderPos.copy(this.pos);
    this.facing = this.prevFacing = this.renderFacing = facing;
    this.body.setTranslation({ x, y: y + BODY_LIFT, z }, true);
    this.body.setNextKinematicTranslation({ x, y: y + BODY_LIFT, z });
    this.collider.setEnabled(true);
    this.active = true;
    this.state = 'chase';
    this.koTimer = 0;
    this.root.visible = true;
    this.root.rotation.set(0, facing, 0);
    this.stars.visible = false;
  }

  /** Remonte en voiture (ou disparaît). */
  despawn(): void {
    this.active = false;
    this.stars.visible = false;
    this.state = 'idle';
    this.sees = false;
    this.collider.setEnabled(false);
    this.body.setTranslation({ x: 0, y: -50, z: 0 }, false);
    this.root.visible = false;
  }

  get knockedOut(): boolean {
    return this.state === 'ko';
  }

  /** Fauché par une voiture : il s'envole dans la direction du choc. */
  knockOut(dx: number, dz: number, strength: number): void {
    if (this.state === 'ko') return;
    this.state = 'ko';
    this.koTimer = KO_TIME;
    const len = Math.hypot(dx, dz) || 1;
    const v = THREE.MathUtils.clamp(strength * 0.5, 4, 11);
    this.fly.set((dx / len) * v, 4.5, (dz / len) * v);
    this.spin = 11;
    this.collider.setEnabled(false);
  }

  /** Point des yeux (tests de vue). */
  eye(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }

  /**
   * Pas fixe. `target` : où courir (Johnny, son dernier endroit connu, ou la voiture pour y
   * remonter). Renvoie vrai quand l'agent est arrivé à moins de `reach` mètres.
   */
  fixedUpdate(dt: number, target: THREE.Vector3 | null, reach: number): boolean {
    this.prev.copy(this.pos);
    this.prevFacing = this.facing;
    if (!this.active) return false;

    if (this.state === 'ko') {
      this.koTimer -= dt;
      if (this.fly.lengthSq() > 0.01 || this.pos.y > this.floorAt(this.pos.x, this.pos.z) + 0.01) {
        // Vol plané cartoon (sans collision), puis atterrissage.
        this.fly.y -= 18 * dt;
        this.pos.addScaledVector(this.fly, dt);
        const floor = this.floorAt(this.pos.x, this.pos.z);
        if (this.pos.y <= floor) {
          this.pos.y = floor;
          this.fly.set(0, 0, 0);
        }
        this.facing += this.spin * dt;
        this.spin *= Math.exp(-1.5 * dt);
      }
      this.speed = 0;
      if (this.koTimer <= 0) {
        // Il se relève, encore un peu sonné.
        this.state = 'chase';
        this.body.setTranslation({ x: this.pos.x, y: this.pos.y + BODY_LIFT, z: this.pos.z }, true);
        this.collider.setEnabled(true);
      }
      return false;
    }

    if (!target) {
      this.speed = 0;
      return false;
    }
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < reach) {
      this.speed = 0;
      this.facing += wrap(Math.atan2(dx, dz) - this.facing) * (1 - Math.exp(-8 * dt));
      return true;
    }
    const run = this.state === 'chase' || dist > 6 ? POLICE.officerRun * (this.harlow ? 0.92 : 1) : POLICE.officerWalk * 2;
    let dir = Math.atan2(dx, dz);
    if (this.dodge > 0) {
      this.dodge -= dt;
      dir += this.dodgeSide * 1.25;
    }
    const want = { x: Math.sin(dir) * run * dt, y: 0, z: Math.cos(dir) * run * dt };
    this.controller.computeColliderMovement(this.collider, want, undefined, MOVE_GROUPS);
    const m = this.controller.computedMovement();
    const nx = this.pos.x + m.x;
    const nz = this.pos.z + m.z;
    const ny = this.floorAt(nx, nz);
    this.body.setNextKinematicTranslation({ x: nx, y: ny + BODY_LIFT, z: nz });
    const moved = Math.hypot(m.x, m.z);
    this.speed = moved / dt;
    this.pos.set(nx, ny, nz);
    // Coincé contre un obstacle : un pas de côté, en alternant.
    if (moved < run * dt * 0.3) {
      this.stuck += dt;
      if (this.stuck > 0.35) {
        this.stuck = 0;
        this.dodge = 0.6;
        this.dodgeSide = -this.dodgeSide;
      }
    } else this.stuck = 0;
    if (moved > 0.001) this.facing += wrap(Math.atan2(m.x, m.z) - this.facing) * (1 - Math.exp(-12 * dt));
    return false;
  }

  /** Affichage : interpolation, animation, pose K.O. */
  update(dt: number, alpha: number): void {
    if (!this.active) return;
    this.renderPos.lerpVectors(this.prev, this.pos, alpha);
    this.renderFacing = this.prevFacing + wrap(this.facing - this.prevFacing) * alpha;
    this.root.position.copy(this.renderPos);
    const ko = this.state === 'ko';
    // K.O. : allongé sur le dos (en vol, il tourne en l'air).
    const flat = ko ? (this.fly.lengthSq() > 0.01 ? 0.8 : 1) : 0;
    this.root.rotation.set(-Math.PI / 2 * flat, this.renderFacing, 0, 'YXZ');
    this.root.position.y += flat * 0.25;
    // Étoiles de vertige autour de la tête (allongé sur le dos : la tête est derrière lui).
    this.stars.visible = ko && this.fly.lengthSq() < 0.01;
    if (this.stars.visible) {
      this.stars.rotation.y += dt * 4;
      this.stars.position.set(
        this.renderPos.x - Math.sin(this.renderFacing) * 1.55, this.renderPos.y + 0.55,
        this.renderPos.z - Math.cos(this.renderFacing) * 1.55,
      );
    }
    this.look.animate(dt, {
      speed: ko ? 0 : this.speed, grounded: true, verticalVelocity: 0, running: this.speed > 3, crouching: false,
    });
  }
}

/** Couronne de petites étoiles jaunes qui tournent au-dessus d'un agent K.O. */
function dizzyStars(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#ffd23f' });
  const geo = new THREE.OctahedronGeometry(0.09, 0);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(geo, mat);
    const a = (i / 4) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.32, Math.sin(i * 1.7) * 0.05, Math.sin(a) * 0.32);
    g.add(s);
  }
  return g;
}
