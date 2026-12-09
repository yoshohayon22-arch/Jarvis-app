import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER, type Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { LAYOUT } from '../data/downtown';
import type { CityPlan, WalkNode } from './CityPlan';

/**
 * Piétons simples qui se promènent sur les trottoirs.
 *
 * Style « Formes fortes » comme Johnny : messieurs en triangle inversé (épaules larges, chapeau),
 * dames en robe trapèze (coiffure choucroute des années 60), et quelques silhouettes rondes.
 *
 * Rendu : chaque partie du corps (jambes, torses, têtes, bras…) est un seul maillage instancié
 * pour tous les piétons → une dizaine d'appels de dessin pour toute la foule.
 * Déplacement : ils suivent le réseau des trottoirs (CityPlan.walk), marchent à droite, traversent
 * aux passages piétons, s'arrêtent devant les vitrines, s'écartent de Johnny et le regardent passer.
 * Physique : une capsule cinématique chacun, pour que Johnny ne les traverse pas.
 * Voitures (jalon 3) : les voitures ne les percutent jamais ; un passant qui voit une voiture
 * foncer sur lui fait un bond de côté, bras en l'air (cascade cartoon).
 */

/** Une voiture qui roule : position et vitesse au sol. */
export interface MovingCar {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

const COUNT = 48;
/** Groupe de collision des piétons (la caméra les ignore). */
export const PEDESTRIAN_GROUP = 0x0002;

type TorsoKind = 0 | 1 | 2; // 0 = costume (triangle inversé), 1 = robe trapèze, 2 = silhouette ronde

interface Ped {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  speed: number;
  from: number;
  to: number;
  /** Décalage à droite de la ligne de marche (on se croise sans se rentrer dedans). */
  offset: number;
  phase: number;
  headYaw: number;
  /** Pause (vitrine, attente au passage piéton, surprise) : secondes restantes. */
  wait: number;
  waitYaw: number | null;
  startle: number;
  /** Bond de côté pour éviter une voiture : secondes restantes. */
  dodge: number;
  torso: TorsoKind;
  scale: number;
  visible: boolean;
  rank: number;
  body: RAPIER.RigidBody;
  slot: Record<string, number>;
}

let seed = 9001;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

const SKIN = ['#f6d4b8', '#f1c7a5', '#e0ac85', '#c68a62', '#8d5a3b', '#6b4430'];
const SUITS = ['#3a4a7a', '#6b4a3a', '#4a6a5a', '#7a3a4a', '#5d7394', '#c9b48a', '#2c3a46', '#8a6a9a'];
const DRESSES = [PALETTE.neonPink, PALETTE.turquoise, PALETTE.mustard, PALETTE.coral, PALETTE.mint, PALETTE.lavender, PALETTE.sky, '#e8364f'];
const ROUND = [PALETTE.sunsetOrange, PALETTE.mint, PALETTE.sky, '#c9b48a', PALETTE.flamingo];
const HATS = ['#2c3a46', '#6b4a3a', '#c9b48a', '#3a4a7a', '#1c1630'];
const HAIR = ['#2a1a14', '#5b3a29', '#c98a3a', '#f0d090', '#8a2a2a', '#1c1630'];
const PANTS = ['#2c3a46', '#3a3046', '#4a4a5a', '#5b3a29'];

/* ------------------------------------------------------------------ */
/* Géométries des parties du corps                                     */
/* ------------------------------------------------------------------ */

const HIP_Y = 0.9;
const SHOULDER_Y: Record<TorsoKind, number> = { 0: 0.6, 1: 0.5, 2: 0.56 };
const SHOULDER_X: Record<TorsoKind, number> = { 0: 0.27, 1: 0.17, 2: 0.3 };

function geometries() {
  const leg = mergeGeometries([
    new THREE.CylinderGeometry(0.055, 0.045, 0.86, 8).translate(0, -0.43, 0),
    new THREE.ConeGeometry(0.065, 0.26, 8).rotateX(Math.PI / 2).translate(0, -0.86, 0.07),
  ])!;
  const suit = new THREE.CylinderGeometry(0.29, 0.1, 0.66, 12).scale(1, 1, 0.55).translate(0, 0.3, 0);
  const dress = new THREE.CylinderGeometry(0.15, 0.36, 0.86, 14).scale(1, 1, 0.72).translate(0, 0.07, 0);
  const round = new THREE.SphereGeometry(0.33, 14, 10).scale(1, 1.05, 0.82).translate(0, 0.3, 0);
  const head = new THREE.SphereGeometry(0.17, 14, 10).scale(0.95, 1.12, 1).translate(0, 0.17, 0);
  const eyes = mergeGeometries([-0.062, 0.062].map((x) =>
    new THREE.SphereGeometry(0.03, 8, 6).scale(0.9, 1.3, 0.5).translate(x, 0.2, 0.152)))!;
  const hat = mergeGeometries([
    new THREE.CylinderGeometry(0.26, 0.27, 0.03, 16).translate(0, 0.33, 0),
    new THREE.CylinderGeometry(0.13, 0.16, 0.17, 14).translate(0, 0.42, 0),
  ])!;
  const hair = mergeGeometries([
    new THREE.SphereGeometry(0.19, 14, 10).scale(1, 1.35, 1).translate(0, 0.36, -0.03),
    new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.7, 1.05).translate(0, 0.21, -0.02),
  ])!;
  const arm = new THREE.CylinderGeometry(0.05, 0.04, 0.56, 8).translate(0, -0.28, 0);
  const hand = new THREE.SphereGeometry(0.065, 8, 6).translate(0, -0.6, 0);
  return { leg, suit, dress, round, head, eyes, hat, hair, arm, hand };
}

/* ------------------------------------------------------------------ */

export class Pedestrians {
  private peds: Ped[] = [];
  private meshes: Record<string, THREE.InstancedMesh> = {};
  private nodes: WalkNode[];
  // Squelette réutilisé pour calculer les matrices de chaque piéton.
  private rig = {
    root: new THREE.Object3D(),
    hips: new THREE.Object3D(),
    legL: new THREE.Object3D(),
    legR: new THREE.Object3D(),
    torso: new THREE.Object3D(),
    head: new THREE.Object3D(),
    armL: new THREE.Object3D(),
    armR: new THREE.Object3D(),
  };
  private tmp = new THREE.Vector3();
  private cars: MovingCar[] = [];
  private toPlayer = new THREE.Vector3();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene, physics: Physics, private readonly plan: CityPlan) {
    this.nodes = plan.walk;
    const r = this.rig;
    r.root.add(r.hips);
    r.hips.add(r.legL, r.legR, r.torso);
    r.torso.add(r.head, r.armL, r.armR);
    r.legL.position.x = -0.08;
    r.legR.position.x = 0.08;

    // Tirage des silhouettes, puis création des maillages à la bonne taille.
    const kinds: TorsoKind[] = Array.from({ length: COUNT }, () => {
      const k = rnd();
      return k < 0.45 ? 0 : k < 0.85 ? 1 : 2;
    });
    const count = (pred: (k: TorsoKind) => boolean) => kinds.filter(pred).length;
    const g = geometries();
    const mk = (name: string, geo: THREE.BufferGeometry, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, toon('#ffffff'), Math.max(1, n));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes[name] = mesh;
      scene.add(mesh);
    };
    mk('leg', g.leg, COUNT * 2);
    mk('suit', g.suit, count((k) => k === 0));
    mk('dress', g.dress, count((k) => k === 1));
    mk('round', g.round, count((k) => k === 2));
    mk('head', g.head, COUNT);
    mk('eyes', g.eyes, COUNT);
    mk('hat', g.hat, count((k) => k !== 1));
    mk('hair', g.hair, count((k) => k === 1));
    mk('arm', g.arm, COUNT * 2);
    mk('hand', g.hand, COUNT * 2);

    const next: Record<string, number> = {};
    const take = (name: string) => (next[name] = (next[name] ?? -1) + 1);
    const color = (name: string, i: number, c: string) => this.meshes[name].setColorAt(i, new THREE.Color(c));

    for (let i = 0; i < COUNT; i++) {
      const torso = kinds[i];
      const slot: Record<string, number> = {};
      const skin = pick(SKIN);
      const legColor = torso === 1 ? skin : pick(PANTS);
      for (const part of ['legL', 'legR', 'armL', 'armR', 'handL', 'handR']) {
        const mesh = part.startsWith('leg') ? 'leg' : part.startsWith('arm') ? 'arm' : 'hand';
        slot[part] = take(mesh);
      }
      const body = torso === 0 ? 'suit' : torso === 1 ? 'dress' : 'round';
      const bodyColor = torso === 0 ? pick(SUITS) : torso === 1 ? pick(DRESSES) : pick(ROUND);
      slot.body = take(body);
      slot.head = take('head');
      slot.eyes = take('eyes');
      const top = torso === 1 ? 'hair' : 'hat';
      slot.top = take(top);
      color(body, slot.body, bodyColor);
      color('head', slot.head, skin);
      color('eyes', slot.eyes, '#1c1630');
      color(top, slot.top, torso === 1 ? pick(HAIR) : pick(HATS));
      color('leg', slot.legL, legColor);
      color('leg', slot.legR, legColor);
      // Manches de la couleur du vêtement, bras nus pour les robes.
      color('arm', slot.armL, torso === 1 ? skin : bodyColor);
      color('arm', slot.armR, torso === 1 ? skin : bodyColor);
      color('hand', slot.handL, skin);
      color('hand', slot.handR, skin);

      // Position de départ : un tronçon de trottoir au hasard.
      const from = Math.floor(rnd() * this.nodes.length);
      const links = this.nodes[from].links.filter((l) => !l.crossing);
      const to = (links.length ? pick(links) : pick(this.nodes[from].links)).to;
      const a = this.nodes[from];
      const b = this.nodes[to];
      const t = rnd();
      const pos = new THREE.Vector3(a.x + (b.x - a.x) * t, LAYOUT.curbHeight, a.z + (b.z - a.z) * t);
      const rb = physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y + 0.85, pos.z),
      );
      physics.world.createCollider(
        RAPIER.ColliderDesc.capsule(0.5, 0.28).setCollisionGroups((PEDESTRIAN_GROUP << 16) | 0xffff),
        rb,
      );
      this.peds.push({
        pos, vel: new THREE.Vector3(), yaw: Math.atan2(b.x - a.x, b.z - a.z), speed: 1.05 + rnd() * 0.45,
        from, to, offset: 0.35 + rnd() * 0.25, phase: rnd() * 10, headYaw: 0, wait: 0, waitYaw: null, startle: 0, dodge: 0,
        torso, scale: 0.92 + rnd() * 0.16, visible: true, rank: rnd(), body: rb, slot,
      });
    }
    for (const m of Object.values(this.meshes)) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  /** Nombre de piétons dehors (moins nombreux la nuit). */
  get activeCount(): number {
    return this.peds.filter((p) => p.visible).length;
  }

  update(dt: number, player: THREE.Vector3, night: number, cars: MovingCar[] = []): void {
    this.cars = cars;
    // La nuit, une partie des passants rentre chez soi (on ne les fait disparaître que loin de Johnny).
    const density = THREE.MathUtils.lerp(1, 0.4, night);
    for (const p of this.peds) {
      const want = p.rank < density;
      if (want !== p.visible && p.pos.distanceTo(player) > 40) {
        p.visible = want;
        if (!want) p.body.setNextKinematicTranslation({ x: p.pos.x, y: -50, z: p.pos.z });
      }
      if (p.visible) this.step(p, dt, player);
    }
    this.separate(dt);
    this.draw();
  }

  /* ------------------------------------------------------------------ */

  private target(p: Ped): THREE.Vector3 {
    const a = this.nodes[p.from];
    const b = this.nodes[p.to];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    // Côté droit de la direction de marche.
    return this.tmp.set(b.x + (-dz / len) * p.offset, LAYOUT.curbHeight, b.z + (dx / len) * p.offset);
  }

  private chooseNext(p: Ped): void {
    const node = this.nodes[p.to];
    let options = node.links.filter((l) => l.to !== p.from);
    if (options.length === 0) options = node.links;
    // On préfère rester sur le trottoir ; on traverse une fois sur trois environ.
    const weights = options.map((l) => (l.crossing ? 0.5 : 1));
    let r = rnd() * weights.reduce((s, w) => s + w, 0);
    let choice = options[0];
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        choice = options[i];
        break;
      }
    }
    // Avant de traverser, on attend un peu au bord du trottoir.
    if (choice.crossing && rnd() < 0.6) p.wait = 0.8 + rnd() * 2.2;
    p.from = p.to;
    p.to = choice.to;
    p.waitYaw = null;
  }

  private step(p: Ped, dt: number, player: THREE.Vector3): void {
    const toPlayer = this.toPlayer.copy(player).sub(p.pos).setY(0);
    const playerDist = toPlayer.length();
    const playerAngle = Math.atan2(toPlayer.x, toPlayer.z);

    // Surprise quand Johnny arrive tout près.
    if (playerDist < 1.15 && p.startle <= 0) {
      p.startle = 0.7;
      p.wait = Math.max(p.wait, 0.5);
    }
    p.startle = Math.max(0, p.startle - dt);

    // Une voiture fonce droit sur nous ? On saute de côté.
    if (p.dodge <= 0) this.watchCars(p);
    let moving = false;
    if (p.dodge > 0) {
      p.dodge -= dt;
      p.vel.multiplyScalar(Math.exp(-2.5 * dt));
      moving = true;
    } else if (p.wait > 0) {
      p.wait -= dt;
      p.vel.multiplyScalar(Math.exp(-8 * dt));
      if (p.waitYaw !== null) p.yaw = turn(p.yaw, p.waitYaw, 4 * dt);
    } else {
      const target = this.target(p);
      const to = target.sub(p.pos).setY(0);
      const dist = to.length();
      if (dist < 0.45) {
        this.chooseNext(p);
      } else {
        const desired = to.multiplyScalar(p.speed / dist);
        // S'écarter de Johnny : on le contourne par la droite s'il barre le chemin.
        if (playerDist < 2.4) {
          const away = new THREE.Vector3(-toPlayer.x, 0, -toPlayer.z).normalize();
          const push = (2.4 - playerDist) * 1.6;
          desired.addScaledVector(away, push);
          const ahead = (toPlayer.x * desired.x + toPlayer.z * desired.z) / (playerDist * p.speed + 1e-3);
          if (ahead > 0.2) desired.add(new THREE.Vector3(-desired.z, 0, desired.x).normalize().multiplyScalar(-0.9));
        }
        p.vel.lerp(desired, 1 - Math.exp(-5 * dt));
        moving = true;

        // Lèche-vitrine : de temps en temps, on s'arrête devant une boutique.
        const crossing = this.nodes[p.from].links.find((l) => l.to === p.to)?.crossing;
        if (!crossing && rnd() < dt * 0.025) {
          p.wait = 2 + rnd() * 3;
          const right = new THREE.Vector3(-p.vel.z, 0, p.vel.x).normalize();
          const side = this.plan.isRoad(p.pos.x + right.x * 3, p.pos.z + right.z * 3) ? -1 : 1;
          p.waitYaw = Math.atan2(right.x * side, right.z * side);
        }
      }
    }

    p.pos.addScaledVector(p.vel, dt);
    p.pos.y = LAYOUT.curbHeight * (this.plan.isRoad(p.pos.x, p.pos.z) ? 0 : 1);
    // Petit saut pendant l'esquive.
    if (p.dodge > 0) p.pos.y += Math.sin(Math.min(1, (0.75 - p.dodge) / 0.45) * Math.PI) * 0.45 * (p.dodge < 0.75 ? 1 : 0);
    const speed = Math.hypot(p.vel.x, p.vel.z);
    if (moving && speed > 0.2) p.yaw = turn(p.yaw, Math.atan2(p.vel.x, p.vel.z), 6 * dt);
    p.phase += speed * dt * 5.2;

    // Regarder Johnny quand il passe devant (la tête tourne, le corps continue).
    let look = 0;
    if (playerDist < 7) {
      const rel = wrap(playerAngle - p.yaw);
      if (Math.abs(rel) < 1.9) look = THREE.MathUtils.clamp(rel, -1.1, 1.1);
    }
    p.headYaw += (look - p.headYaw) * (1 - Math.exp(-5 * dt));

    p.body.setNextKinematicTranslation({ x: p.pos.x, y: p.pos.y + 0.85, z: p.pos.z });
  }

  /**
   * Regarde les voitures proches : si l'une d'elles va passer à moins de 2 m dans la seconde
   * qui vient, on bondit perpendiculairement à sa trajectoire, du côté où l'on se trouve déjà.
   */
  private watchCars(p: Ped): void {
    for (const c of this.cars) {
      const rx = p.pos.x - c.x;
      const rz = p.pos.z - c.z;
      const v2 = c.vx * c.vx + c.vz * c.vz;
      if (v2 < 9 || rx * rx + rz * rz > 400) continue;
      // Moment où la voiture passera au plus près, et distance à ce moment-là.
      const t = (rx * c.vx + rz * c.vz) / v2;
      if (t < 0 || t > 1.1) continue;
      const cx = rx - c.vx * t;
      const cz = rz - c.vz * t;
      if (cx * cx + cz * cz > 2.4 * 2.4) continue;
      const v = Math.sqrt(v2);
      // Côté de la trajectoire où l'on est (ou un côté au hasard si on est pile dessus).
      let side = Math.sign(-c.vz * rx + c.vx * rz) || (rnd() < 0.5 ? -1 : 1);
      if (Math.abs(-c.vz * rx + c.vx * rz) / v < 0.2) side = rnd() < 0.5 ? -1 : 1;
      p.vel.set((-c.vz / v) * side * 6.5, 0, (c.vx / v) * side * 6.5);
      p.dodge = 0.75;
      p.startle = 0.7;
      p.wait = 0.9;
      p.waitYaw = Math.atan2(-rx, -rz);
      return;
    }
  }

  /** Les passants ne se marchent pas dessus. */
  private separate(dt: number): void {
    const list = this.peds.filter((p) => p.visible);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.64 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = ((0.8 - d) / d) * 0.5 * Math.min(1, dt * 8);
        a.pos.x -= dx * push;
        a.pos.z -= dz * push;
        b.pos.x += dx * push;
        b.pos.z += dz * push;
      }
    }
  }

  private draw(): void {
    const r = this.rig;
    const m = this.meshes;
    for (const p of this.peds) {
      const s = p.slot;
      const body = p.torso === 0 ? 'suit' : p.torso === 1 ? 'dress' : 'round';
      const top = p.torso === 1 ? 'hair' : 'hat';
      if (!p.visible) {
        for (const [name, key] of [['leg', 'legL'], ['leg', 'legR'], ['arm', 'armL'], ['arm', 'armR'], ['hand', 'handL'], ['hand', 'handR'],
          [body, 'body'], ['head', 'head'], ['eyes', 'eyes'], [top, 'top']]) {
          m[name].setMatrixAt(s[key], this.zero);
        }
        continue;
      }
      const speed = Math.hypot(p.vel.x, p.vel.z);
      const walk = Math.min(1, speed / 1.1);
      const swing = Math.sin(p.phase) * 0.55 * walk;
      r.root.position.copy(p.pos);
      r.root.rotation.y = p.yaw;
      r.root.scale.setScalar(p.scale);
      r.hips.position.y = HIP_Y + Math.abs(Math.cos(p.phase)) * 0.035 * walk;
      r.legL.rotation.x = swing;
      r.legR.rotation.x = -swing;
      // Surpris : le buste part en arrière, les bras se lèvent.
      const st = Math.sin(Math.min(1, p.startle / 0.7) * Math.PI);
      r.torso.rotation.set(-0.25 * st + 0.04 * walk, Math.sin(p.phase) * 0.12 * walk, Math.sin(p.phase) * 0.03 * walk);
      const sy = SHOULDER_Y[p.torso];
      const sx = SHOULDER_X[p.torso];
      r.armL.position.set(-sx, sy, 0);
      r.armR.position.set(sx, sy, 0);
      r.armL.rotation.set(-swing * 0.8 - st * 1.2, 0, -0.12 - st * 0.3);
      r.armR.rotation.set(swing * 0.8 - st * 1.2, 0, 0.12 + st * 0.3);
      r.head.position.set(0, sy + 0.04, p.torso === 0 ? 0.02 : 0);
      r.head.rotation.set(0.05, p.headYaw, 0);
      r.root.updateMatrixWorld(true);

      m.leg.setMatrixAt(s.legL, r.legL.matrixWorld);
      m.leg.setMatrixAt(s.legR, r.legR.matrixWorld);
      m.arm.setMatrixAt(s.armL, r.armL.matrixWorld);
      m.arm.setMatrixAt(s.armR, r.armR.matrixWorld);
      m.hand.setMatrixAt(s.handL, r.armL.matrixWorld);
      m.hand.setMatrixAt(s.handR, r.armR.matrixWorld);
      m[body].setMatrixAt(s.body, r.torso.matrixWorld);
      m.head.setMatrixAt(s.head, r.head.matrixWorld);
      m.eyes.setMatrixAt(s.eyes, r.head.matrixWorld);
      m[top].setMatrixAt(s.top, r.head.matrixWorld);
    }
    for (const mesh of Object.values(m)) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Positions des piétons visibles (pour la mini-carte). */
  forEachVisible(fn: (x: number, z: number) => void): void {
    for (const p of this.peds) if (p.visible) fn(p.pos.x, p.pos.z);
  }
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function turn(current: number, target: number, k: number): number {
  return current + wrap(target - current) * Math.min(1, k);
}
