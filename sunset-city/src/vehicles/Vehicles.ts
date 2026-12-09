import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { City } from '../world/City';
import { PALETTE } from '../data/palette';
import { PARKED_CAR_COLORS, SPAWN } from '../data/downtown';
import { Vehicle, type DriveInput } from './Vehicle';
import { Traffic } from './Traffic';
import { CarSmoke, addHeadlightBeams, updateHeadlightBeams } from './CarEffects';

/**
 * Toutes les voitures de la ville : celle de Johnny, les voitures garées (que l'on peut voler
 * ou pousser) et le trafic. C'est aussi ici que l'on trouve la voiture la plus proche pour
 * monter dedans, et que l'on gère les chocs (bosses, fumée).
 */

/** Voiture de Johnny : bleu nuit, toit crème, bande dorée (assortie à son fedora). */
const JOHNNY_CAR: [string, string, string] = ['#26305e', PALETTE.cream, PALETTE.mustard];
/** Elle attend Johnny juste en face, de l'autre côté de la rue. */
export const JOHNNY_CAR_SPOT = { x: SPAWN.x + 9, z: 34.65, rot: Math.PI };

const TRAFFIC_COUNT = 24;
const TRAFFIC_COLORS: [string, string][] = [
  ...PARKED_CAR_COLORS,
  [PALETTE.mustard, '#1c1630'], // taxi
  ['#e8364f', '#ffffff'],
  [PALETTE.sunsetOrange, PALETTE.cream],
];
/** Au-delà de cette distance de la caméra, on ne dessine plus les voitures (le brouillard les cache). */
const DRAW_DISTANCE = 170;

/** Distance maximale (au bord de la carrosserie) pour monter dans une voiture. */
const ENTER_DISTANCE = 1.9;

export interface CarImpactEvent {
  strength: number;
  x: number;
  z: number;
  /** Le choc concerne la voiture conduite par Johnny. */
  mine: boolean;
}

export class Vehicles {
  readonly all: Vehicle[] = [];
  readonly traffic: Traffic;
  readonly johnnysCar: Vehicle;
  /** Voiture conduite par Johnny (null à pied). */
  driven: Vehicle | null = null;
  private smoke: CarSmoke;
  private smokeTimer = 0;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, physics: Physics, private readonly city: City) {
    this.smoke = new CarSmoke(scene);
    const spot = JOHNNY_CAR_SPOT;
    this.johnnysCar = this.add(new Vehicle(physics, JOHNNY_CAR, spot.x, spot.z, spot.rot, 'parked', true));

    city.parkingSpots.forEach((s, i) => {
      if (Math.hypot(s.x - spot.x, s.z - spot.z) < 7) return;
      const [body, roof] = s.colors ?? PARKED_CAR_COLORS[i % PARKED_CAR_COLORS.length];
      this.add(new Vehicle(physics, [body, roof], s.x, s.z, s.rot, 'parked'));
    });

    this.traffic = new Traffic(city.plan);
    const avoid = [new THREE.Vector3(SPAWN.x, 0, SPAWN.z), new THREE.Vector3(spot.x, 0, spot.z)];
    for (let i = 0; i < TRAFFIC_COUNT; i++) {
      const [body, roof] = TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];
      const car = new Vehicle(physics, [body, roof], 0, 0, 0, 'traffic');
      if (this.traffic.spawn(car, avoid)) this.add(car);
      else physics.world.removeRigidBody(car.body);
    }
  }

  /** Ajoute une voiture créée ailleurs (renforts de police). */
  addExternal(v: Vehicle): void {
    this.add(v);
  }

  /** Retire une voiture du jeu (renforts repartis). */
  removeExternal(v: Vehicle, physics: Physics): void {
    const i = this.all.indexOf(v);
    if (i < 0 || v === this.driven) return;
    this.all.splice(i, 1);
    if (v.mode === 'traffic') this.traffic.remove(v);
    this.scene.remove(v.root);
    physics.world.removeRigidBody(v.body);
  }

  private add(v: Vehicle): Vehicle {
    addHeadlightBeams(v.parts.lamps);
    this.scene.add(v.root);
    this.all.push(v);
    return v;
  }

  /**
   * Voiture dans laquelle Johnny peut monter : la plus proche, à moins de ENTER_DISTANCE du bord
   * de sa carrosserie. Une voiture du trafic doit rouler doucement (on ne saute pas dans une
   * voiture lancée).
   */
  nearestEnterable(p: THREE.Vector3): Vehicle | null {
    let best: Vehicle | null = null;
    let bestD = ENTER_DISTANCE;
    for (const v of this.all) {
      if (v.mode === 'driven' || v.locked) continue;
      if (v.mode === 'traffic' && Math.abs(v.forwardSpeed) > 4) continue;
      const d = this.distanceToBody(v, p);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  /** Distance d'un point au rectangle de la carrosserie (vu de dessus). */
  private distanceToBody(v: Vehicle, p: THREE.Vector3): number {
    const f = v.forward(this.tmp);
    const rx = p.x - v.renderPos.x;
    const rz = p.z - v.renderPos.z;
    const lx = Math.abs(rx * f.x + rz * f.z) - 2.45;
    const lz = Math.abs(-rx * f.z + rz * f.x) - 1.0;
    return Math.hypot(Math.max(0, lx), Math.max(0, lz));
  }

  /** Johnny prend le volant. */
  enter(v: Vehicle): void {
    if (v.mode === 'traffic') this.traffic.remove(v);
    v.takeControl();
    this.driven = v;
  }

  /** Johnny descend. Renvoie l'endroit où le poser (côté conducteur si possible). */
  exit(isFree: (x: number, z: number) => boolean): { x: number; z: number; facing: number } {
    const v = this.driven!;
    v.release();
    this.driven = null;
    const f = v.forward(this.tmp);
    // Côté conducteur = gauche (−Z local), puis côté passager, puis derrière, puis devant.
    const candidates: [number, number][] = [[-0.3, -2.0], [-0.3, 2.0], [-3.6, 0], [3.6, 0]];
    for (const [ax, az] of candidates) {
      const x = v.renderPos.x + f.x * ax - f.z * az;
      const z = v.renderPos.z + f.z * ax + f.x * az;
      if (isFree(x, z)) return { x, z, facing: Math.atan2(x - v.renderPos.x, z - v.renderPos.z) };
    }
    // Tout est bloqué (garée contre un mur des deux côtés) : sur le toit, façon cascadeur.
    return { x: v.renderPos.x, z: v.renderPos.z, facing: 0 };
  }

  /* ------------------------------------------------------------------ */

  /** Pas fixe : conduite de Johnny, trafic, puis (après la physique) `afterStep`. */
  fixedUpdate(dt: number, input: DriveInput | null, johnnyOnFoot: THREE.Vector3 | null,
    pedestrians: (fn: (x: number, z: number) => void) => void, honk: (x: number, z: number) => void): void {
    for (const v of this.all) if (v.mode !== 'traffic') v.beforeStep(dt, v === this.driven ? input : v.ai);
    this.traffic.fixedUpdate(dt, {
      johnny: johnnyOnFoot,
      cars: this.all.filter((v) => v.mode !== 'traffic'),
      pedestrians,
      honk,
    });
  }

  /** Après le pas de physique : positions, chocs. Renvoie les chocs de ce pas. */
  afterStep(dt: number): CarImpactEvent[] {
    const events: CarImpactEvent[] = [];
    for (const v of this.all) v.afterStep(dt);
    for (const v of this.all) {
      const impact = v.consumeImpact();
      if (!impact) continue;
      const mine = v === this.driven;
      events.push({ strength: impact.strength, x: v.renderPos.x, z: v.renderPos.z, mine });
      if (mine) this.bumpTraffic(v, impact.strength);
    }
    return events;
  }

  /**
   * Les voitures du trafic sont cinématiques (Rapier ne les fait pas réagir) : quand Johnny en
   * percute une, on la cabosse nous-mêmes et son conducteur reste sonné quelques secondes.
   */
  private bumpTraffic(mine: Vehicle, strength: number): void {
    for (const d of this.traffic.drivers) {
      const o = d.car;
      if (o.renderPos.distanceTo(mine.renderPos) > 5.6) continue;
      const f = o.forward(this.tmp2);
      const rx = mine.renderPos.x - o.renderPos.x;
      const rz = mine.renderPos.z - o.renderPos.z;
      const lx = rx * f.x + rz * f.z;
      const lz = -rx * f.z + rz * f.x;
      const k = 1 / Math.max(Math.abs(lx) / 2.38, Math.abs(lz) / 0.96, 1e-3);
      o.hit(strength * 0.8, new THREE.Vector3(lx * k, 0.75, lz * k));
      o.consumeImpact();
      o.stunned = 2.5;
    }
  }

  /** Affichage : interpolation, distance d'affichage, fumée, phares. */
  update(dt: number, alpha: number, camera: THREE.Vector3): void {
    this.smokeTimer += dt;
    const puff = this.smokeTimer > 0.07;
    if (puff) this.smokeTimer = 0;
    for (const v of this.all) {
      v.update(dt, alpha, !this.city.plan.isRoad(v.renderPos.x, v.renderPos.z));
      const near = v.renderPos.distanceTo(camera) < DRAW_DISTANCE;
      v.root.visible = near || v === this.driven;
      if (!puff || !near) continue;
      const f = v.forward(this.tmp);
      // Moteur abîmé : fumée sous le capot.
      if (v.damage > 0.45 && Math.random() < v.damage) {
        const p = this.tmp2.set(v.renderPos.x + f.x * 1.7, 1.15, v.renderPos.z + f.z * 1.7);
        this.smoke.emit(p, new THREE.Vector3(f.x * v.forwardSpeed * 0.3, 1.2, f.z * v.forwardSpeed * 0.3),
          0.5 + v.damage * 0.4, true);
      }
      // Dérapage : fumée blanche aux roues arrière.
      if (v.slip > 4.5 && Math.abs(v.forwardSpeed) > 3) {
        for (const side of [-1, 1]) {
          const p = this.tmp2.set(
            v.renderPos.x - f.x * 1.45 - f.z * 0.86 * side, 0.35, v.renderPos.z - f.z * 1.45 + f.x * 0.86 * side,
          );
          this.smoke.emit(p, new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5),
            0.26 + Math.min(0.3, v.slip * 0.03), false);
        }
      }
    }
    this.smoke.update(dt);
    updateHeadlightBeams();
  }

  /** Voitures qui roulent (pour que les piétons s'écartent). */
  forEachMoving(fn: (x: number, z: number, vx: number, vz: number) => void): void {
    for (const v of this.all) {
      if (Math.abs(v.forwardSpeed) < 2) continue;
      const f = v.forward(this.tmp);
      fn(v.renderPos.x, v.renderPos.z, f.x * v.forwardSpeed, f.z * v.forwardSpeed);
    }
  }
}
