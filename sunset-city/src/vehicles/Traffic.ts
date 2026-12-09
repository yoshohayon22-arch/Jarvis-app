import * as THREE from 'three';
import type { CityPlan } from '../world/CityPlan';
import { LAYOUT } from '../data/downtown';
import type { Vehicle } from './Vehicle';
import type { TrafficBlocker } from '../missions/types';

/**
 * Trafic simple : des voitures qui roulent à droite sur les rues du centre-ville.
 *
 * Le réseau, c'est la grille du plan : chaque carrefour (CityPlan.intersections) est relié à
 * ses voisins par les rues qui en partent. Une voiture suit une suite de courbes de Bézier :
 * une ligne droite d'un carrefour au suivant, puis un virage (ou la traversée) dans le carrefour.
 * À chaque carrefour, elle choisit au hasard tout droit, à gauche ou à droite (jamais demi-tour).
 *
 * Règles de conduite, volontairement simples :
 *  - on ralentit dans les virages ;
 *  - on s'arrête derrière ce qui barre la voie (voiture, Johnny, piéton sur la chaussée) ;
 *  - on n'entre dans un carrefour que s'il est libre (ou occupé par quelqu'un qui va dans le
 *    même sens) — avec une patience limitée pour ne jamais rester bloqué ;
 *  - on klaxonne quand Johnny bloque le passage ou nous rentre dedans.
 */

type Dir = 0 | 1 | 2 | 3; // 0 = est (+X), 1 = sud (+Z), 2 = ouest (-X), 3 = nord (-Z)
const DX = [1, 0, -1, 0];
const DZ = [0, 1, 0, -1];

/** Distance entre l'axe de la rue et le centre de la voie (on roule à droite). */
const LANE = 2.4;
const HALF_ROAD = LAYOUT.roadWidth / 2;
const ACCEL = 4.5;
const DECEL = 10;
const TURN_SPEED = 6.5;

interface Curve {
  p0: THREE.Vector2;
  p1: THREE.Vector2;
  p2: THREE.Vector2;
  length: number;
}

interface Driver {
  car: Vehicle;
  curve: Curve;
  s: number;
  speed: number;
  cruise: number;
  /** Ligne droite (vers le carrefour `node`) ou virage dans le carrefour `node`. */
  inTurn: boolean;
  node: number;
  dir: Dir;
  nextDir: Dir;
  /** Temps passé à attendre (pour la patience et les coups de klaxon). */
  waited: number;
  /** Secondes pendant lesquelles on ignore les autres voitures du trafic (anti-blocage). */
  ghost: number;
  honkCooldown: number;
  heading: number;
}

/** Ce que le trafic doit savoir du reste du monde, à chaque pas. */
export interface TrafficContext {
  /** Johnny à pied (null s'il est en voiture). */
  johnny: THREE.Vector3 | null;
  /** Toutes les autres voitures (garées, conduite par Johnny). */
  cars: Vehicle[];
  /** Positions des piétons visibles. */
  pedestrians: (fn: (x: number, z: number) => void) => void;
  /** Le trafic klaxonne (position du klaxon). */
  honk: (x: number, z: number) => void;
}

const bezier = (c: Curve, t: number, out: THREE.Vector2) => {
  const u = 1 - t;
  return out.set(
    u * u * c.p0.x + 2 * u * t * c.p1.x + t * t * c.p2.x,
    u * u * c.p0.y + 2 * u * t * c.p1.y + t * t * c.p2.y,
  );
};

function makeCurve(p0: THREE.Vector2, p1: THREE.Vector2, p2: THREE.Vector2): Curve {
  const c: Curve = { p0, p1, p2, length: 0 };
  const a = new THREE.Vector2();
  const b = new THREE.Vector2();
  bezier(c, 0, a);
  for (let i = 1; i <= 10; i++) {
    bezier(c, i / 10, b);
    c.length += a.distanceTo(b);
    a.copy(b);
  }
  return c;
}

export class Traffic {
  readonly drivers: Driver[] = [];
  /** Obstacles en plus des voitures (jalon 13 : le fourgon blindé, qui roule hors du trafic). */
  readonly blockers: TrafficBlocker[] = [];
  private grid: number[][];
  private xs: number[];
  private zs: number[];
  /** Occupants de chaque carrefour : direction d'arrivée de chaque voiture engagée. */
  private occupied = new Map<number, Map<Driver, Dir>>();
  private tmp = new THREE.Vector2();
  private tmp2 = new THREE.Vector2();
  private seed = 4242;

  constructor(private readonly plan: CityPlan) {
    this.xs = plan.roadXs;
    this.zs = plan.roadZs;
    // grid[i][j] = index du carrefour à (xs[i], zs[j]).
    this.grid = this.xs.map((x) => this.zs.map((z) => plan.intersections.findIndex((c) => c.x === x && c.z === z)));
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Carrefour voisin dans une direction (ou -1 s'il n'y a pas de rue). */
  private neighbor(node: number, dir: Dir): number {
    const c = this.plan.intersections[node];
    const arm = [c.arms.e, c.arms.s, c.arms.w, c.arms.n][dir];
    if (!arm) return -1;
    const i = this.xs.indexOf(c.x) + DX[dir];
    const j = this.zs.indexOf(c.z) + DZ[dir];
    return this.grid[i]?.[j] ?? -1;
  }

  private exits(node: number, from: Dir): Dir[] {
    const back = ((from + 2) % 4) as Dir;
    const out = ([0, 1, 2, 3] as Dir[]).filter((d) => d !== back && this.neighbor(node, d) >= 0);
    return out.length ? out : [back];
  }

  /** Point de la voie de droite, à `along` mètres du carrefour `node` dans la direction `dir`. */
  private lanePoint(node: number, dir: Dir, along: number): THREE.Vector2 {
    const c = this.plan.intersections[node];
    // Droite de la direction (dx, dz) = (-dz, dx).
    return new THREE.Vector2(c.x + DX[dir] * along - DZ[dir] * LANE, c.z + DZ[dir] * along + DX[dir] * LANE);
  }

  /** Ligne droite : de la sortie du carrefour `from` à l'entrée du carrefour suivant. */
  private straight(from: number, dir: Dir): { curve: Curve; to: number } {
    const to = this.neighbor(from, dir);
    const a = this.lanePoint(from, dir, HALF_ROAD);
    const b = this.lanePoint(to, dir, -HALF_ROAD);
    return { curve: makeCurve(a, a.clone().lerp(b, 0.5), b), to };
  }

  /** Virage (ou traversée) dans le carrefour `node`, de la direction `d1` vers `d2`. */
  private turn(node: number, d1: Dir, d2: Dir): Curve {
    const a = this.lanePoint(node, d1, -HALF_ROAD);
    const b = this.lanePoint(node, d2, HALF_ROAD);
    let ctrl: THREE.Vector2;
    if (d1 === d2) ctrl = a.clone().lerp(b, 0.5);
    else if ((d1 + 2) % 4 === d2) {
      // Demi-tour (impasse) : large boucle.
      const c = this.plan.intersections[node];
      ctrl = new THREE.Vector2(c.x + DX[d1] * HALF_ROAD * 1.6, c.z + DZ[d1] * HALF_ROAD * 1.6);
    } else {
      // Le point de contrôle est le croisement des deux voies.
      const c = this.plan.intersections[node];
      ctrl = new THREE.Vector2(
        c.x - DZ[d1] * LANE - DZ[d2] * LANE,
        c.z + DX[d1] * LANE + DX[d2] * LANE,
      );
    }
    return makeCurve(a, ctrl, b);
  }

  /**
   * Ajoute une voiture au trafic, posée sur un tronçon au hasard, à au moins `minDist` mètres
   * des points `avoid`. Renvoie faux si aucune place n'a été trouvée.
   */
  spawn(car: Vehicle, avoid: THREE.Vector3[], minDist = 14): boolean {
    for (let attempt = 0; attempt < 60; attempt++) {
      const node = Math.floor(this.rnd() * this.plan.intersections.length);
      const dir = Math.floor(this.rnd() * 4) as Dir;
      if (this.neighbor(node, dir) < 0) continue;
      const { curve, to } = this.straight(node, dir);
      if (curve.length < 12) continue;
      const s = 3 + this.rnd() * (curve.length - 6);
      const p = bezier(curve, s / curve.length, new THREE.Vector2());
      const tooClose = avoid.some((a) => Math.hypot(a.x - p.x, a.z - p.y) < minDist)
        || this.drivers.some((d) => d.car.renderPos.distanceTo(new THREE.Vector3(p.x, 0, p.y)) < 14);
      if (tooClose) continue;
      const cruise = 9 + this.rnd() * 3.5;
      const driver: Driver = {
        car, curve, s, speed: cruise * 0.6, cruise, inTurn: false, node: to, dir,
        nextDir: dir, waited: 0, ghost: 0, honkCooldown: 0, heading: Math.atan2(-DZ[dir], DX[dir]),
      };
      driver.nextDir = this.pick(this.exits(to, dir), dir);
      this.drivers.push(driver);
      this.place(driver, 0);
      car.snap(p.x, p.y, driver.heading);
      return true;
    }
    return false;
  }

  private pick(options: Dir[], current: Dir): Dir {
    // Tout droit un peu plus souvent que les virages.
    const weights = options.map((d) => (d === current ? 1.3 : 1));
    let r = this.rnd() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) return options[i];
    }
    return options[0];
  }

  /** Johnny vole une voiture du trafic : elle quitte le réseau. */
  remove(car: Vehicle): void {
    const i = this.drivers.findIndex((d) => d.car === car);
    if (i < 0) return;
    const d = this.drivers[i];
    this.occupied.get(d.node)?.delete(d);
    this.drivers.splice(i, 1);
  }

  /* ------------------------------------------------------------------ */

  fixedUpdate(dt: number, ctx: TrafficContext): void {
    for (const d of this.drivers) this.drive(d, dt, ctx);
  }

  private drive(d: Driver, dt: number, ctx: TrafficContext): void {
    const car = d.car;
    d.honkCooldown = Math.max(0, d.honkCooldown - dt);
    d.ghost = Math.max(0, d.ghost - dt);
    if (car.stunned > 0) {
      // Sonné par un choc : on s'arrête net et on klaxonne.
      car.stunned -= dt;
      d.speed = Math.max(0, d.speed - DECEL * 1.5 * dt);
      if (d.honkCooldown <= 0) this.honk(d, ctx);
      this.place(d, dt);
      return;
    }

    // --- Vitesse voulue -----------------------------------------------------
    let target = d.cruise;
    const remaining = d.curve.length - d.s;
    const turning = d.nextDir !== d.dir;
    if (d.inTurn && d.dir !== d.nextDir) target = TURN_SPEED;
    // Ralentir avant un virage : v² = v_virage² + 2·a·distance.
    if (!d.inTurn && turning) target = Math.min(target, Math.sqrt(TURN_SPEED ** 2 + 2 * 5 * Math.max(0, remaining - 1)));

    // Carrefour occupé par une voiture qui vient d'ailleurs : on attend avant d'entrer.
    if (!d.inTurn && remaining < 9 && d.ghost <= 0 && !this.canEnter(d)) {
      const stop = Math.max(0, remaining - 1.5);
      target = Math.min(target, Math.sqrt(2 * DECEL * 0.6 * stop));
    }

    // Obstacle devant ?
    const block = this.obstacleAhead(d, ctx);
    if (block) {
      const stop = Math.max(0, block.gap - 2);
      target = Math.min(target, Math.sqrt(2 * DECEL * 0.6 * stop));
    }

    if (d.speed < 0.3 && target < 0.5) {
      d.waited += dt;
      // Johnny nous bloque : coup de klaxon (pas trop souvent).
      if (block?.johnny && d.waited > 1.2 && d.honkCooldown <= 0) this.honk(d, ctx);
      // Patience épuisée face au trafic : on se faufile (les voitures se frôlent un instant).
      if (block?.traffic && d.waited > 4) d.ghost = 2;
      if (!block && d.waited > 5) this.forceEnter(d);
    } else if (d.speed > 1) {
      d.waited = 0;
    }

    const rate = target > d.speed ? ACCEL : DECEL;
    d.speed += THREE.MathUtils.clamp(target - d.speed, -rate * dt, rate * dt);
    this.place(d, dt);
  }

  /** Avance le long de la courbe et pose la voiture. */
  private place(d: Driver, dt: number): void {
    d.s += d.speed * dt;
    while (d.s >= d.curve.length) {
      d.s -= d.curve.length;
      this.advance(d);
    }
    const t = d.s / d.curve.length;
    const p = bezier(d.curve, t, this.tmp);
    const q = bezier(d.curve, Math.min(1, t + 0.02), this.tmp2);
    let heading = d.heading;
    if (q.distanceToSquared(p) > 1e-6) heading = Math.atan2(-(q.y - p.y), q.x - p.x);
    const turnRate = dt > 0 ? Math.atan2(Math.sin(heading - d.heading), Math.cos(heading - d.heading)) / dt : 0;
    d.heading = heading;
    d.car.setKinematic(p.x, p.y, heading, d.speed);
    d.car.setSteerVisual(THREE.MathUtils.clamp(-turnRate / 1.1, -1, 1), dt);
  }

  /** Passe à la courbe suivante (virage dans le carrefour, puis ligne droite, etc.). */
  private advance(d: Driver): void {
    if (!d.inTurn) {
      d.inTurn = true;
      d.curve = this.turn(d.node, d.dir, d.nextDir);
      this.occupy(d);
    } else {
      this.occupied.get(d.node)?.delete(d);
      d.inTurn = false;
      d.dir = d.nextDir;
      const { curve, to } = this.straight(d.node, d.dir);
      d.curve = curve;
      d.node = to;
      d.nextDir = this.pick(this.exits(to, d.dir), d.dir);
    }
  }

  private occupy(d: Driver): void {
    let m = this.occupied.get(d.node);
    if (!m) this.occupied.set(d.node, (m = new Map()));
    m.set(d, d.dir);
  }

  private canEnter(d: Driver): boolean {
    const m = this.occupied.get(d.node);
    if (!m || m.size === 0) return true;
    for (const [other, from] of m) if (other !== d && from !== d.dir) return false;
    return true;
  }

  private forceEnter(d: Driver): void {
    d.waited = 0;
    d.ghost = 2;
  }

  /**
   * Cherche ce qui barre la voie devant : un couloir de 2,4 m de large dans l'axe de la voiture,
   * long de 6 m + la distance de freinage. Renvoie la distance libre.
   */
  private obstacleAhead(d: Driver, ctx: TrafficContext): { gap: number; johnny: boolean; traffic: boolean } | null {
    const car = d.car;
    const fx = Math.cos(d.heading);
    const fz = -Math.sin(d.heading);
    const px = car.renderPos.x;
    const pz = car.renderPos.z;
    const reach = 7 + (d.speed * d.speed) / (2 * DECEL * 0.6) + 4;
    let best: { gap: number; johnny: boolean; traffic: boolean } | null = null;
    const test = (x: number, z: number, halfLen: number, halfWidth: number, johnny: boolean, traffic: boolean) => {
      const rx = x - px;
      const rz = z - pz;
      const ahead = rx * fx + rz * fz;
      if (ahead <= 0 || ahead > reach + halfLen) return;
      const side = Math.abs(-rx * fz + rz * fx);
      if (side > 1.2 + halfWidth) return;
      const gap = ahead - 2.45 - halfLen;
      if (!best || gap < best.gap) best = { gap, johnny, traffic };
    };
    if (ctx.johnny) test(ctx.johnny.x, ctx.johnny.z, 0.3, 0.3, true, false);
    for (const other of ctx.cars) {
      // Une voiture garée qui déborde (ou une voiture de police arrêtée en travers) : on la
      // pousse doucement au bout d'un moment.
      if ((other.mode === 'parked' || other.mode === 'police') && d.waited > 2.5) continue;
      test(other.renderPos.x, other.renderPos.z, 1.4, 1.0, other.mode === 'driven', false);
    }
    // Le fourgon : on attend derrière lui… avec une patience limitée (il peut caler en travers).
    if (d.waited < 4) {
      for (const b of this.blockers) {
        if (!b.enabled) continue;
        // Trois cercles le long de la caisse : l'avant, le milieu et l'arrière.
        const l = b.halfLength - b.halfWidth;
        for (const k of [-1, 0, 1]) test(b.pos.x + Math.cos(b.yaw) * l * k, b.pos.z - Math.sin(b.yaw) * l * k, b.halfWidth, b.halfWidth, false, false);
      }
    }
    if (d.ghost <= 0) {
      for (const o of this.drivers) {
        if (o === d) continue;
        test(o.car.renderPos.x, o.car.renderPos.z, 1.6, 1.0, false, true);
      }
    }
    ctx.pedestrians((x, z) => {
      if (this.plan.isRoad(x, z)) test(x, z, 0.3, 0.3, false, false);
    });
    return best;
  }

  private honk(d: Driver, ctx: TrafficContext): void {
    d.honkCooldown = 3.5 + this.rnd() * 2;
    ctx.honk(d.car.renderPos.x, d.car.renderPos.z);
  }
}
