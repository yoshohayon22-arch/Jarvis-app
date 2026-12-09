import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import { createVintageCar, type CarParts } from './VintageCarModel';
import { PEDESTRIAN_GROUP } from '../world/Pedestrians';

/**
 * Une voiture du jeu : modèle 3D + corps physique Rapier + conduite arcade + dégâts.
 *
 * Choix de la physique (la plus simple qui reste fun) : un corps rigide « dynamique » dont
 * on bloque la hauteur et les bascules (la voiture reste toujours à plat, elle ne se retourne
 * jamais). Rapier s'occupe des collisions (murs, poteaux, autres voitures que l'on pousse) ;
 * la tenue de route est écrite à la main : on impose la vitesse avant/latérale à chaque pas.
 * Dérapage = on réduit l'adhérence latérale (frein à main, ou gros coup de volant en
 * accélérant) : l'arrière glisse et on contre-braque.
 *
 * États :
 *  - 'parked'  : garée (ou abandonnée) ; on peut la pousser, la cabosser, la voler ;
 *  - 'driven'  : conduite par Johnny ;
 *  - 'traffic' : pilotée par le trafic (corps cinématique, voir Traffic.ts) ;
 *  - 'police'  : voiture de police en poursuite (jalon 6) : même conduite arcade que celle de
 *                Johnny, mais les commandes viennent de l'IA (`ai`).
 */
export type VehicleMode = 'parked' | 'driven' | 'traffic' | 'police';

/** Groupe de collision des voitures. Elles ignorent les piétons (qui, eux, s'écartent). */
export const CAR_GROUP = 0x0004;
const CAR_COLLISION = (CAR_GROUP << 16) | (0xffff & ~PEDESTRIAN_GROUP);

/** Réglages de conduite (faciles à ajuster pour le « feeling »). */
export const DRIVE = {
  maxSpeed: 31, // m/s (≈ 110 km/h)
  maxReverse: 9,
  engine: 15, // accélération à bas régime (m/s²)
  brake: 26,
  reverseAccel: 9,
  rolling: 0.55, // frein moteur quand on lâche tout (1/s)
  drag: 0.0028, // frottement de l'air (× v²)
  grip: 11, // adhérence latérale normale (1/s)
  driftGrip: 1.7, // adhérence au frein à main
  powerSlideGrip: 4.2, // gros coup de volant en accélérant à haute vitesse
  steerRate: 2.35, // vitesse de rotation maxi (rad/s)
  handbrakeDecel: 7,
};

/** Demi-dimensions de la caisse (collision). */
const HALF = { x: 2.38, y: 0.5, z: 0.96 };
/** Hauteur du bas de la caisse : les bordures de trottoir (15 cm) passent dessous. */
const CLEARANCE = 0.28;

export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
}

export interface Impact {
  /** Variation brutale de vitesse (m/s). */
  strength: number;
  /** Point du choc dans le repère de la voiture. */
  local: THREE.Vector3;
}

const yawOf = (q: { x: number; y: number; z: number; w: number }) =>
  Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
const quatYaw = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Vehicle {
  readonly parts: CarParts;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  mode: VehicleMode;
  /** La voiture de Johnny (icône sur la carte). */
  readonly isJohnnys: boolean;
  /** Usure cumulée, de 0 (neuve) à 1 (fumante). Ne l'empêche jamais de rouler. */
  damage = 0;
  /** Vitesse le long de l'axe avant (m/s, négative en marche arrière). */
  forwardSpeed = 0;
  /** Vitesse de glissade latérale (m/s) : sert au crissement des pneus et à la fumée. */
  slip = 0;
  /** Choc détecté au dernier pas de physique (lu une fois par le gestionnaire). */
  impact: Impact | null = null;
  /** Secondes pendant lesquelles un conducteur du trafic reste « sonné » après un choc. */
  stunned = 0;
  /** Commandes de l'IA (voitures de police) : lues à chaque pas quand Johnny n'est pas au volant. */
  ai: DriveInput | null = null;
  /** Fermée à clé (équipage à bord) : Johnny ne peut pas y monter. */
  locked = false;
  /** Position et cap interpolés pour l'affichage. */
  readonly renderPos = new THREE.Vector3();
  renderYaw = 0;

  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  private prevYaw = 0;
  private currYaw = 0;
  private vSet = new THREE.Vector3();
  private steerVis = 0;
  private lift = 0;
  private roll = 0;
  private pitch = 0;
  private lastSpeed = 0;
  private lastLateral = 0;
  private squash = 0;
  /** Positions d'origine des sommets (les bosses ne s'enfoncent pas indéfiniment). */
  private original: Float32Array;
  /** Normales d'origine (la remise à neuf du garage efface les bosses). */
  private originalNormals: Float32Array;
  /** Couleur actuelle de la carrosserie (repérée dans les couleurs par sommet pour repeindre). */
  private paint: THREE.Color;

  constructor(
    physics: Physics, colors: [string, string, string?], x: number, z: number, yaw: number,
    mode: VehicleMode, isJohnnys = false,
  ) {
    this.parts = createVintageCar(colors[0], colors[1], colors[2]);
    this.mode = mode;
    this.isJohnnys = isJohnnys;
    const desc = (mode === 'traffic'
      ? RAPIER.RigidBodyDesc.kinematicPositionBased()
      : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(x, 0, z)
      .setRotation(quatYaw(yaw))
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setGravityScale(0)
      .setLinearDamping(mode === 'parked' ? 2.2 : 0)
      .setAngularDamping(mode === 'parked' ? 3 : 0)
      .setCcdEnabled(true);
    this.body = physics.world.createRigidBody(desc);
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(HALF.x - 0.25, HALF.y - 0.2, HALF.z - 0.25, 0.25)
        .setTranslation(0, CLEARANCE + HALF.y, 0)
        .setDensity(115) // ≈ 1,2 tonne
        .setFriction(0.3)
        .setRestitution(0.15)
        .setCollisionGroups(CAR_COLLISION),
      this.body,
    );
    this.currPos.set(x, 0, z);
    this.prevPos.copy(this.currPos);
    this.renderPos.copy(this.currPos);
    this.currYaw = this.prevYaw = this.renderYaw = yaw;
    const pos = this.parts.body.geometry.attributes.position;
    this.original = new Float32Array(pos.array as Float32Array);
    this.originalNormals = new Float32Array(this.parts.body.geometry.attributes.normal.array as Float32Array);
    this.paint = new THREE.Color(colors[0]);
    this.syncModel();
  }

  get root(): THREE.Group {
    return this.parts.root;
  }

  /** Cap actuel (rotation Y ; l'avant est le +X local). */
  get yaw(): number {
    return this.currYaw;
  }

  /** Direction avant au sol. */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.currYaw), 0, -Math.sin(this.currYaw));
  }

  /** Passe de « trafic » ou « garée » à « conduite par Johnny ». */
  takeControl(): void {
    if (this.mode === 'traffic') {
      const v = this.forward().multiplyScalar(this.forwardSpeed);
      this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      this.body.setLinvel({ x: v.x, y: 0, z: v.z }, true);
    }
    this.mode = 'driven';
    this.stunned = 0;
    this.body.setLinearDamping(0);
    this.body.setAngularDamping(0);
    this.body.wakeUp();
  }

  /** Johnny descend : la voiture roule encore un peu puis s'arrête. */
  release(): void {
    this.mode = 'parked';
    this.ai = null;
    this.body.setLinearDamping(1.2);
    this.body.setAngularDamping(2.5);
  }

  /** Une voiture du trafic (ou garée) part en poursuite : corps dynamique piloté par l'IA. */
  startPursuit(): void {
    if (this.mode === 'traffic') {
      const v = this.forward().multiplyScalar(this.forwardSpeed);
      this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      this.body.setLinvel({ x: v.x, y: 0, z: v.z }, true);
    }
    this.mode = 'police';
    this.stunned = 0;
    this.body.setLinearDamping(0);
    this.body.setAngularDamping(0);
    this.body.wakeUp();
  }

  /** Retour dans le trafic (corps cinématique, piloté par Traffic). */
  backToTraffic(): void {
    this.ai = null;
    this.mode = 'traffic';
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  }

  /* ------------------------------------------------------------------ */
  /* Physique                                                            */
  /* ------------------------------------------------------------------ */

  /** Avant le pas de physique : conduite arcade (voiture de Johnny) ou simple mémoire de vitesse. */
  beforeStep(dt: number, input: DriveInput | null): void {
    if (this.mode === 'traffic') return;
    const v = this.body.linvel();
    if (!input) {
      this.vSet.set(v.x, 0, v.z);
      return;
    }
    const yaw = yawOf(this.body.rotation());
    const fx = Math.cos(yaw);
    const fz = -Math.sin(yaw);
    // Droite de la voiture = +Z local.
    const rx = Math.sin(yaw);
    const rz = Math.cos(yaw);
    let vf = v.x * fx + v.z * fz;
    let vr = v.x * rx + v.z * rz;
    const worn = 1 - this.damage * 0.12; // une voiture très abîmée est un peu moins vive

    // --- Moteur, frein, marche arrière ---------------------------------------
    const { throttle, brake, steer, handbrake } = input;
    if (throttle > 0.02 && vf > -1) {
      vf += DRIVE.engine * worn * throttle * Math.max(0.12, 1 - vf / (DRIVE.maxSpeed * worn)) * dt;
    } else if (throttle > 0.02) {
      vf = Math.min(0, vf + DRIVE.brake * throttle * dt); // on roulait en arrière : on freine
    }
    if (brake > 0.02) {
      if (vf > 0.6) vf = Math.max(0, vf - DRIVE.brake * brake * dt);
      else vf = Math.max(-DRIVE.maxReverse, vf - DRIVE.reverseAccel * brake * dt);
    }
    if (throttle <= 0.02 && brake <= 0.02) vf *= Math.exp(-DRIVE.rolling * dt);
    vf -= Math.sign(vf) * DRIVE.drag * vf * vf * dt;
    if (handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), DRIVE.handbrakeDecel * dt);

    // --- Adhérence latérale : c'est elle qui fait (ou non) déraper --------------
    const fast = THREE.MathUtils.clamp((Math.abs(vf) - 12) / 10, 0, 1);
    let grip = DRIVE.grip;
    if (handbrake) grip = DRIVE.driftGrip;
    else if (throttle > 0.6 && Math.abs(steer) > 0.7) grip = THREE.MathUtils.lerp(DRIVE.grip, DRIVE.powerSlideGrip, fast);
    vr *= Math.exp(-grip * dt);
    this.slip = Math.abs(vr);

    // --- Volant : on tourne d'autant plus vite qu'on roule (jusqu'à un plafond) --
    const speedFactor = THREE.MathUtils.clamp(Math.abs(vf) / 7, 0, 1) * (1 - 0.35 * THREE.MathUtils.clamp(Math.abs(vf) / DRIVE.maxSpeed, 0, 1));
    const drifting = handbrake || this.slip > 2.5;
    const target = -steer * DRIVE.steerRate * speedFactor * Math.sign(vf || 1) * (drifting ? 1.45 : 1);
    const w = this.body.angvel().y;
    const nw = THREE.MathUtils.lerp(w, target, 1 - Math.exp(-9 * dt));

    this.vSet.set(fx * vf + rx * vr, 0, fz * vf + rz * vr);
    this.body.setLinvel({ x: this.vSet.x, y: 0, z: this.vSet.z }, true);
    this.body.setAngvel({ x: 0, y: nw, z: 0 }, true);
    this.steerVis = THREE.MathUtils.lerp(this.steerVis, steer, 1 - Math.exp(-12 * dt));
  }

  /** Après le pas de physique : position pour l'affichage et détection des chocs. */
  afterStep(dt: number): void {
    const t = this.body.translation();
    const q = this.body.rotation();
    this.prevPos.copy(this.currPos);
    this.prevYaw = this.currYaw;
    this.currPos.set(t.x, 0, t.z);
    this.currYaw = yawOf(q);
    if (this.mode === 'traffic') return;

    const v = this.body.linvel();
    const f = this.forward();
    this.forwardSpeed = v.x * f.x + v.z * f.z;
    if (this.mode !== 'driven') {
      this.slip = Math.abs(v.x * -f.z + v.z * f.x) * 0.5;
      this.steerVis *= Math.exp(-4 * dt);
    }
    // Un choc = la vitesse a brutalement changé pendant le pas (le moteur n'y est pour rien).
    const dvx = v.x - this.vSet.x;
    const dvz = v.z - this.vSet.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 2.4) {
      // L'impulsion repousse la voiture : le point touché est de l'autre côté.
      const lx = -(dvx * f.x + dvz * f.z) / dv;
      const lz = -(dvx * -f.z + dvz * f.x) / dv;
      const k = 1 / Math.max(Math.abs(lx) / HALF.x, Math.abs(lz) / HALF.z);
      this.hit(dv, new THREE.Vector3(lx * k, 0.75, lz * k));
    }
  }

  /** Pose la voiture d'un coup, sans interpolation (apparition). */
  snap(x: number, z: number, yaw: number): void {
    this.body.setTranslation({ x, y: 0, z }, false);
    this.body.setRotation(quatYaw(yaw), false);
    this.currPos.set(x, 0, z);
    this.prevPos.copy(this.currPos);
    this.renderPos.copy(this.currPos);
    this.currYaw = this.prevYaw = this.renderYaw = yaw;
    this.syncModel();
  }

  /** Place le corps cinématique (voitures du trafic). */
  setKinematic(x: number, z: number, yaw: number, speed: number): void {
    this.body.setNextKinematicTranslation({ x, y: 0, z });
    this.body.setNextKinematicRotation(quatYaw(yaw));
    this.forwardSpeed = speed;
  }

  /** Volant affiché (trafic : braquage déduit du virage). */
  setSteerVisual(steer: number, dt: number): void {
    this.steerVis = THREE.MathUtils.lerp(this.steerVis, steer, 1 - Math.exp(-8 * dt));
  }

  /* ------------------------------------------------------------------ */
  /* Dégâts                                                              */
  /* ------------------------------------------------------------------ */

  /** Encaisse un choc : bosse à l'endroit touché, phare cassé, usure, petit « écrasement ». */
  hit(strength: number, local: THREE.Vector3): void {
    if (this.impact && this.impact.strength >= strength) return;
    this.impact = { strength, local: local.clone() };
    this.damage = Math.min(1, this.damage + strength * 0.018);
    this.squash = Math.min(1, strength / 10);
    this.dent(local, strength);
    if (local.x > HALF.x * 0.7 && strength > 6) {
      const lamp = this.parts.lamps[local.z < 0 ? 0 : 1];
      lamp.visible = false;
    }
  }

  /** Lu (et effacé) par le gestionnaire pour les sons et les vibrations. */
  consumeImpact(): Impact | null {
    const i = this.impact;
    this.impact = null;
    return i;
  }

  /**
   * Cabosse la carrosserie : les sommets proches du point d'impact sont repoussés vers
   * l'intérieur, et leurs normales froissées (la tôle « accroche » la lumière autrement).
   */
  private dent(point: THREE.Vector3, strength: number): void {
    const geo = this.parts.body.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const radius = 0.75 + Math.min(0.5, strength * 0.03);
    const depth = Math.min(0.2, 0.025 * strength);
    // Direction de l'enfoncement : du point touché vers le centre de la voiture (à plat).
    const inward = new THREE.Vector3(-point.x, 0, -point.z).normalize();
    const seed = strength * 13.37;
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < 0.3) continue; // les roues ne bougent pas
      const d = Math.hypot(x - point.x, (y - point.y) * 1.4, z - point.z);
      if (d >= radius) continue;
      const f = (1 - d / radius) ** 2;
      let nx = x + inward.x * depth * f;
      let nz = z + inward.z * depth * f;
      // On ne s'enfonce jamais de plus de 30 cm par rapport à la forme d'origine.
      const ox = this.original[i * 3];
      const oz = this.original[i * 3 + 2];
      const dx = nx - ox;
      const dz = nz - oz;
      const len = Math.hypot(dx, dz);
      if (len > 0.3) {
        nx = ox + (dx / len) * 0.3;
        nz = oz + (dz / len) * 0.3;
      }
      pos.setXYZ(i, nx, y - depth * f * 0.25, nz);
      // Normales froissées (pseudo-aléatoire, mais stable pour un même sommet).
      const h = Math.sin(i * 12.9898 + seed) * 43758.5453;
      const jitter = (h - Math.floor(h) - 0.5) * 0.9 * f;
      const n = new THREE.Vector3(nor.getX(i) + jitter, nor.getY(i) - jitter * 0.5, nor.getZ(i) - jitter).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
      moved = true;
    }
    if (moved) {
      pos.needsUpdate = true;
      nor.needsUpdate = true;
    }
  }

  /** Remise à neuf (garage du QG, jalon 16) : plus de bosses, phares réparés, moteur comme neuf. */
  repair(): void {
    const geo = this.parts.body.geometry;
    (geo.attributes.position.array as Float32Array).set(this.original);
    (geo.attributes.normal.array as Float32Array).set(this.originalNormals);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    this.damage = 0;
    for (const l of this.parts.lamps) l.visible = true;
  }

  /** Repeint la carrosserie : les sommets de l'ancienne couleur prennent la nouvelle. */
  repaint(color: THREE.ColorRepresentation): void {
    const next = new THREE.Color(color);
    const col = this.parts.body.geometry.attributes.color as THREE.BufferAttribute;
    const p = this.paint;
    for (let i = 0; i < col.count; i++) {
      if (Math.abs(col.getX(i) - p.r) + Math.abs(col.getY(i) - p.g) + Math.abs(col.getZ(i) - p.b) < 1e-3) {
        col.setXYZ(i, next.r, next.g, next.b);
      }
    }
    col.needsUpdate = true;
    this.paint = next;
  }

  /* ------------------------------------------------------------------ */
  /* Affichage                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Interpolation entre deux pas de physique, petite suspension cartoon (roulis dans les
   * virages, plongée au freinage), roues qui braquent, montée sur les trottoirs.
   * `onSidewalk` : vrai si le centre de la voiture est sur un trottoir (+15 cm).
   */
  update(dt: number, alpha: number, onSidewalk: boolean): void {
    this.renderPos.lerpVectors(this.prevPos, this.currPos, alpha);
    this.renderYaw = this.prevYaw + wrap(this.currYaw - this.prevYaw) * alpha;
    this.lift = THREE.MathUtils.lerp(this.lift, onSidewalk ? 0.15 : 0, 1 - Math.exp(-10 * dt));

    // Accélérations (filtrées) → inclinaison de la caisse.
    if (dt > 0) {
      const accel = (this.forwardSpeed - this.lastSpeed) / dt;
      const yawRate = this.mode === 'traffic' ? 0 : this.body.angvel().y;
      const lateral = this.forwardSpeed * yawRate;
      this.lastSpeed = this.forwardSpeed;
      this.lastLateral = THREE.MathUtils.lerp(this.lastLateral, lateral, 1 - Math.exp(-6 * dt));
      this.pitch = THREE.MathUtils.lerp(this.pitch, THREE.MathUtils.clamp(accel * 0.006, -0.06, 0.06), 1 - Math.exp(-6 * dt));
    }
    this.roll = THREE.MathUtils.clamp(this.lastLateral * 0.0045, -0.09, 0.09);
    this.squash = Math.max(0, this.squash - dt * 3.5);
    this.syncModel();
  }

  private syncModel(): void {
    const { root, tilt, frontWheels } = this.parts;
    root.position.set(this.renderPos.x, this.lift, this.renderPos.z);
    root.rotation.y = this.renderYaw;
    tilt.rotation.set(this.roll, 0, this.pitch);
    // « Écrasement » élastique au moment d'un choc.
    const s = Math.sin(this.squash * Math.PI) * this.squash;
    tilt.scale.set(1 - s * 0.08, 1 + s * 0.1, 1 + s * 0.06);
    for (const w of frontWheels) w.rotation.y = -this.steerVis * 0.5;
  }
}
