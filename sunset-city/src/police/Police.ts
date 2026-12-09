import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import type { AudioSystem } from '../core/Audio';
import type { Vehicles } from '../vehicles/Vehicles';
import { Vehicle, type DriveInput } from '../vehicles/Vehicle';
import type { CityPlan } from '../world/CityPlan';
import { NIGHT } from '../world/NightLights';
import { LAYOUT } from '../data/downtown';
import { POLICE, POLICE_COLORS, POLICE_LINES } from '../data/police';
import { SIGHT_GROUPS } from '../stealth/VisionCone';
import { buildGuard } from '../stealth/GuardModel';
import { Animator } from '../characters/Animator';
import { CharacterModel } from '../characters/CharacterModel';
import type { PoliceHUD } from '../ui/PoliceHUD';
import { PoliceCarKit } from './PoliceCarKit';
import { Officer, type OfficerBody } from './Officer';

/**
 * La police de Sunset City (jalon 6).
 *
 * Niveau de recherche : chaque délit ajoute de la « chaleur » ; les étoiles en sont la partie
 * entière (1 à 5). Tant que Johnny est recherché :
 *  - des voitures de police (noir et blanc, gyrophares, sirène) le prennent en chasse : d'abord
 *    les patrouilles qui roulent dans le trafic, puis des renforts qui arrivent hors de sa vue ;
 *  - à pied, les agents descendent de voiture et lui courent après ; s'ils le tiennent assez
 *    longtemps, ou si sa voiture est coincée à l'arrêt, il est arrêté ;
 *  - à partir de 3 étoiles, l'inspecteur Harlow arrive dans sa voiture banalisée et l'invective
 *    au mégaphone (bulles de texte, « bla-bla » nasillard).
 *
 * Pour s'en sortir : sortir de leur champ de vision, puis rester caché assez longtemps. Le
 * temps nécessaire grandit avec les étoiles, et file deux fois plus vite hors de la zone de
 * recherche (le cercle rouge de la mini-carte, centré sur le dernier endroit où on l'a vu).
 *
 * Conduite des voitures de police : la ville est une grille de rues, donc un trajet est un
 * « L » de carrefour en carrefour (distance de Manhattan). Quand la cible est en vue et proche,
 * la voiture fonce droit dessus. Coincée contre un mur : marche arrière en braquant.
 */

/** Ce que la police sait de Johnny à chaque pas. */
export interface PoliceTarget {
  /** Pieds de Johnny (ou centre de sa voiture). */
  pos: THREE.Vector3;
  /** Voiture qu'il conduit (null à pied). */
  car: Vehicle | null;
  crouching: boolean;
  /** Johnny est dans l'ombre d'une zone de discrétion (plus dur à voir). */
  inShadow: boolean;
}

/** Ce dont la police a besoin du reste du jeu. */
export interface PoliceHost {
  scene: THREE.Scene;
  physics: Physics;
  vehicles: Vehicles;
  plan: CityPlan;
  audio: AudioSystem;
  ui: PoliceHUD;
  /** Caméra de jeu (apparitions hors de vue, bulles du mégaphone). */
  camera: () => THREE.PerspectiveCamera;
  /** Style actuel (Harlow suit les styles « trio »). */
  styleId: () => string | null;
  /** Réplique radio (Tony). */
  radio: (speaker: string, lines: string[]) => void;
  /** Johnny est arrêté. */
  onBusted: (byHarlow: boolean) => void;
}

type UnitState = 'patrol' | 'pursue' | 'deploy' | 'leave';

interface Unit {
  car: Vehicle;
  kit: PoliceCarKit;
  officer: Officer;
  harlow: boolean;
  /** Patrouille du trafic (repart dans le trafic au lieu de disparaître). */
  patrol: boolean;
  state: UnitState;
  input: DriveInput;
  /** Trajet en cours : points de passage (carrefours puis cible). */
  route: THREE.Vector3[];
  routeTimer: number;
  /** Voit Johnny (dernier contrôle). */
  sees: boolean;
  seeTimer: number;
  stuck: number;
  reverse: number;
  /** Après une marche arrière : on contourne l'obstacle par un côté (puis l'autre). */
  dodge: number;
  dodgeSide: number;
  /** Point visé quand Johnny est perdu de vue (fouille de la zone). */
  wander: THREE.Vector3 | null;
  /** Temps sans voir Johnny, agent descendu. */
  lostFoot: number;
}

const XS_HALF = LAYOUT.roadWidth / 2 + 1;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Forme d'une voiture pour vérifier qu'une place est libre. */
const CAR_SHAPE = new RAPIER.Cuboid(2.6, 0.6, 1.2);
const NO_PEDS = 0xffff0000 | (0xffff & ~0x0002);

export class Police {
  /** Chaleur (étoiles = partie entière, plafonnée à 5). */
  heat = 0;
  /** Un policier voit Johnny. */
  seen = false;
  /** Dernier endroit où Johnny a été vu (centre de la zone de recherche). */
  readonly lastKnown = new THREE.Vector3();
  /** Progression (0 à 1) pour se faire oublier. */
  loseProgress = 0;
  /** Une arrestation est en cours (fondu) : tout est figé jusqu'à `reset`. */
  arresting = false;
  /**
   * Réglages venus de la progression (jalon 7) : patrouilles en plus quand Harlow enquête,
   * Harlow qui arrive plus tôt quand il planque, plaques maquillées (on se fait oublier plus vite).
   */
  readonly tuning = { extraPatrols: 0, harlowStars: POLICE.harlowStars, loseFactor: 1 };
  /** Appelé quand Johnny vole une voiture de police (indice pour Harlow). */
  onPoliceCarStolen: (() => void) | null = null;

  private units: Unit[] = [];
  /** Agents sans voiture (on la leur a volée). */
  private orphans: Officer[] = [];
  /** Habillages de toutes les voitures de police (même volées) : gyrophares à animer. */
  private kits = new Map<Vehicle, PoliceCarKit>();
  private loseTimer = 0;
  private dispatch = 0;
  private arrest = 0;
  private arrestByHarlow = false;
  private everWanted = false;
  private harlowWarned = false;
  private patrolTimer = 20;
  private rammedCooldown = 0;
  private megaTimer = 4;
  private megaIndex = 0;
  private bubbleTime = 0;
  private bubbleText = '';
  private bubbleAnchor = new THREE.Vector3();
  private frustum = new THREE.Frustum();
  private projScreen = new THREE.Matrix4();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private johnny: PoliceTarget | null = null;
  private seed = 9157;

  constructor(private readonly host: PoliceHost, avoid: THREE.Vector3) {
    for (let i = 0; i < POLICE.patrols; i++) this.addPatrol([avoid], 30);
  }

  /** Nombre d'étoiles (0 à 5). */
  get stars(): number {
    return Math.min(5, Math.floor(this.heat));
  }

  /** Modèle de Harlow en service (contours cartoon : le jeu doit le connaître). */
  get harlowModels(): CharacterModel[] {
    const out: CharacterModel[] = [];
    for (const u of this.units) if (u.harlow) out.push((u.officer.look as HarlowBody).model);
    return out;
  }

  /** Voiture de police (pour l'invitation « voler »). */
  isPoliceCar(v: Vehicle): boolean {
    return this.kits.has(v);
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /* ------------------------------------------------------------------ */
  /* Délits                                                              */
  /* ------------------------------------------------------------------ */

  /**
   * Un délit : au moins `minStars` étoiles, et `addHeat` en plus si Johnny était déjà recherché.
   * `x, z` : où ça s'est passé (la police y converge).
   */
  report(minStars: number, addHeat: number, x: number, z: number): void {
    if (this.arresting) return;
    const before = this.stars;
    this.heat = Math.min(5.99, Math.max(this.heat + (before > 0 ? addHeat : 0), minStars));
    if (this.stars <= 0) return;
    if (before === 0) {
      this.lastKnown.set(x, 0, z);
      this.loseTimer = 0;
      this.dispatch = POLICE.dispatchDelay;
      this.host.radio('Tony', this.everWanted ? POLICE_LINES.wantedAgain : POLICE_LINES.wanted);
      this.everWanted = true;
      this.harlowWarned = false;
    } else if (this.stars > before) {
      // Une étoile de plus : les renforts arrivent vite.
      this.dispatch = Math.min(this.dispatch, 1);
    }
    this.loseTimer = 0;
  }

  /** Un témoin en uniforme voit-il Johnny en ce moment ? (vol de voiture, etc.) */
  witnessed(): boolean {
    const j = this.johnny;
    if (!j) return false;
    for (const u of this.units) {
      const eye = u.officer.active ? u.officer.eye(this.tmp) : this.tmp.set(u.car.renderPos.x, 1.5, u.car.renderPos.z);
      if (eye.distanceTo(j.pos) < POLICE.witness && this.lineOfSight(eye, j, u.car)) return true;
    }
    for (const o of this.orphans) {
      if (o.active && o.pos.distanceTo(j.pos) < POLICE.witness && this.lineOfSight(o.eye(this.tmp), j, null)) return true;
    }
    return false;
  }

  /** Johnny monte dans une voiture. Une voiture de police volée = 2 étoiles. */
  onEnterCar(v: Vehicle): void {
    const j = this.johnny;
    const i = this.units.findIndex((u) => u.car === v);
    if (i >= 0) {
      const u = this.units[i];
      this.units.splice(i, 1);
      u.kit.setFlashing(false);
      v.locked = false;
      v.ai = null;
      // L'agent (déjà dehors, ou qui sort en vitesse) reste à pied et court après Johnny.
      if (!u.officer.active) {
        const f = v.forward(this.tmp);
        u.officer.spawn(v.renderPos.x + f.z * 2.2, v.renderPos.z - f.x * 2.2, 0);
      }
      this.orphans.push(u.officer);
      this.report(2, POLICE.heat.stealPolice, v.renderPos.x, v.renderPos.z);
      this.onPoliceCarStolen?.();
      return;
    }
    if (this.kits.has(v)) {
      // Voiture de police déjà volée plus tôt (abandonnée) : ça reste un délit si on le voit.
      if (this.witnessed()) this.report(2, POLICE.heat.stealPolice, v.renderPos.x, v.renderPos.z);
      return;
    }
    if (v.mode === 'traffic' && j && this.witnessed()) this.report(1, POLICE.heat.stealCar, j.pos.x, j.pos.z);
  }

  /** Choc de la voiture de Johnny : percuter une voiture de police = 1 étoile minimum. */
  onJohnnyImpact(strength: number, x: number, z: number): void {
    if (strength < 3 || this.rammedCooldown > 0) return;
    const mine = this.host.vehicles.driven;
    for (const [v] of this.kits) {
      if (v === mine || !this.units.some((u) => u.car === v)) continue;
      if (Math.hypot(v.renderPos.x - x, v.renderPos.z - z) < 5.8) {
        this.rammedCooldown = 1.5;
        this.report(1, POLICE.heat.ram, x, z);
        return;
      }
    }
  }

  /** Remise à zéro (arrestation, fin de mission) : tout le monde rentre, sans témoin. */
  reset(): void {
    this.heat = 0;
    this.seen = false;
    this.arrest = 0;
    this.loseTimer = 0;
    this.loseProgress = 0;
    this.arresting = false;
    this.bubbleTime = 0;
    for (const u of [...this.units]) {
      if (u.patrol) this.toTraffic(u);
      else this.removeUnit(u);
    }
    for (const o of this.orphans) o.dispose(this.host.scene, this.host.physics);
    this.orphans.length = 0;
    this.host.audio.setSiren(0);
    this.host.ui.setArrest(0, false);
  }

  /* ------------------------------------------------------------------ */
  /* Création des voitures                                               */
  /* ------------------------------------------------------------------ */

  private makeOfficer(harlow: boolean): Officer {
    const { scene, physics, plan } = this.host;
    let look: OfficerBody;
    if (harlow) {
      look = new HarlowBody(new CharacterModel('harlow', this.host.styleId()));
    } else {
      const n = this.units.length + this.orphans.length;
      const built = buildGuard({
        skin: ['#e9b48a', '#8d5a3b', '#c58c5c'][n % 3], hair: ['#2b1d14', '#15110e', '#7a4a22'][n % 3],
        mustache: n % 2 === 0, police: true,
      });
      const animator = new Animator(built.rig);
      look = { root: built.rig.root, animate: (dt, s) => animator.update(dt, s) };
    }
    return new Officer(scene, physics, look, harlow, (x, z) => (plan.isRoad(x, z) ? 0 : LAYOUT.curbHeight));
  }

  private makeUnit(car: Vehicle, harlow: boolean, patrol: boolean): Unit {
    const kit = new PoliceCarKit(car.parts, harlow);
    this.kits.set(car, kit);
    const u: Unit = {
      car, kit, officer: this.makeOfficer(harlow), harlow, patrol, state: patrol ? 'patrol' : 'pursue',
      input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
      route: [], routeTimer: 0, sees: false, seeTimer: this.rnd() * 0.25, stuck: 0, reverse: 0, dodge: 0, dodgeSide: 1, wander: null, lostFoot: 0,
    };
    this.units.push(u);
    return u;
  }

  private carColors(harlow: boolean): [string, string] {
    return harlow ? [POLICE_COLORS.harlowBody, POLICE_COLORS.harlowRoof] : [POLICE_COLORS.body, POLICE_COLORS.roof];
  }

  /** Une patrouille de plus dans le trafic, loin des points `avoid`. */
  private addPatrol(avoid: THREE.Vector3[], minDist: number): boolean {
    const { physics, vehicles } = this.host;
    const car = new Vehicle(physics, this.carColors(false), 0, 0, 0, 'traffic');
    if (!vehicles.traffic.spawn(car, avoid, minDist)) {
      physics.world.removeRigidBody(car.body);
      return false;
    }
    vehicles.addExternal(car);
    this.makeUnit(car, false, true);
    return true;
  }

  /** Renfort : une voiture qui arrive par une rue, hors de la vue de Johnny. */
  private spawnReinforcement(harlow: boolean): boolean {
    const j = this.johnny!;
    const spot = this.findSpawn(j.pos);
    if (!spot) return false;
    const { physics, vehicles } = this.host;
    const car = new Vehicle(physics, this.carColors(harlow), spot.x, spot.z, spot.yaw, 'police');
    car.snap(spot.x, spot.z, spot.yaw);
    vehicles.addExternal(car);
    car.locked = true;
    const u = this.makeUnit(car, harlow, false);
    u.kit.setFlashing(true);
    car.startPursuit();
    // Elle arrive lancée.
    const f = car.forward(this.tmp);
    car.body.setLinvel({ x: f.x * 14, y: 0, z: f.z * 14 }, true);
    return true;
  }

  /** Un point de rue à bonne distance de `p`, hors du champ de la caméra, sans voiture dessus. */
  private findSpawn(p: THREE.Vector3): { x: number; z: number; yaw: number } | null {
    const { plan, physics } = this.host;
    const rot = { x: 0, y: 0, z: 0, w: 1 };
    for (let attempt = 0; attempt < 40; attempt++) {
      const alongX = this.rnd() < 0.5;
      let x: number;
      let z: number;
      if (alongX) {
        z = plan.roadZs[Math.floor(this.rnd() * plan.roadZs.length)] + (this.rnd() - 0.5) * 4;
        x = (this.rnd() * 2 - 1) * 120;
      } else {
        x = plan.roadXs[Math.floor(this.rnd() * plan.roadXs.length)] + (this.rnd() - 0.5) * 4;
        z = (this.rnd() * 2 - 1) * 84;
      }
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < POLICE.spawnMin || d > POLICE.spawnMax || !plan.isRoad(x, z)) continue;
      if (this.inView(this.tmp2.set(x, 1, z))) continue;
      if (physics.world.intersectionWithShape({ x, y: 0.9, z }, rot, CAR_SHAPE, undefined, NO_PEDS) !== null) continue;
      // Tournée vers Johnny, dans l'axe de la rue.
      const yaw = alongX ? (p.x > x ? 0 : Math.PI) : (p.z > z ? -Math.PI / 2 : Math.PI / 2);
      return { x, z, yaw };
    }
    return null;
  }

  private inView(p: THREE.Vector3): boolean {
    return this.frustum.containsPoint(p) && p.distanceTo(this.host.camera().position) < 160;
  }

  /** Renfort reparti : la voiture et l'agent disparaissent. */
  private removeUnit(u: Unit): void {
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    this.kits.delete(u.car);
    u.officer.dispose(this.host.scene, this.host.physics);
    this.host.vehicles.removeExternal(u.car, this.host.physics);
  }

  /** Patrouille : retour discret dans le trafic, loin de Johnny. */
  private toTraffic(u: Unit): void {
    const { vehicles } = this.host;
    u.officer.despawn();
    u.kit.setFlashing(false);
    u.car.locked = false;
    u.car.backToTraffic();
    const avoid = this.johnny ? [this.johnny.pos] : [];
    if (!vehicles.traffic.spawn(u.car, avoid, 90)) {
      this.removeUnit(u);
      return;
    }
    u.state = 'patrol';
    u.route.length = 0;
    u.wander = null;
  }

  /* ------------------------------------------------------------------ */
  /* Vue                                                                 */
  /* ------------------------------------------------------------------ */

  /** Rien de solide entre `eye` et Johnny ? (voitures et murs bloquent la vue, pas les piétons) */
  private lineOfSight(eye: THREE.Vector3, j: PoliceTarget, own: Vehicle | null): boolean {
    const tx = j.pos.x;
    const ty = j.car ? 1.1 : j.pos.y + (j.crouching ? 0.7 : 1.2);
    const tz = j.pos.z;
    const dx = tx - eye.x;
    const dy = ty - eye.y;
    const dz = tz - eye.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.5) return true;
    this.ray.origin = { x: eye.x, y: eye.y, z: eye.z };
    this.ray.dir = { x: dx / len, y: dy / len, z: dz / len };
    // On s'arrête juste avant Johnny (ou avant sa carrosserie).
    const stop = len - (j.car ? 2.6 : 0.6);
    if (stop <= 0) return true;
    const hit = this.host.physics.world.castRay(this.ray, stop, true, undefined, SIGHT_GROUPS, undefined, own?.body);
    return hit === null;
  }

  /** Portée de vue selon la nuit, l'ombre, l'accroupissement. */
  private sightRange(base: number, j: PoliceTarget): number {
    let r = base * THREE.MathUtils.lerp(1, POLICE.nightSight, NIGHT.value);
    if (j.car) r *= 1.15;
    else {
      if (j.crouching) r *= 0.6;
      if (j.inShadow) r *= 0.55;
    }
    return r;
  }

  private checkSight(u: Unit, j: PoliceTarget): boolean {
    if (u.officer.active) {
      if (u.officer.knockedOut) return false;
      const eye = u.officer.eye(this.tmp);
      return eye.distanceTo(j.pos) < this.sightRange(POLICE.sightFoot, j) && this.lineOfSight(eye, j, null);
    }
    const eye = this.tmp.set(u.car.renderPos.x, 1.55, u.car.renderPos.z);
    return eye.distanceTo(j.pos) < this.sightRange(POLICE.sightCar, j) && this.lineOfSight(eye, j, u.car);
  }

  /* ------------------------------------------------------------------ */
  /* Pas fixe                                                            */
  /* ------------------------------------------------------------------ */

  fixedUpdate(dt: number, j: PoliceTarget): void {
    this.johnny = j;
    if (this.rammedCooldown > 0) this.rammedCooldown -= dt;
    const cam = this.host.camera();
    this.projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreen);

    if (this.arresting) {
      for (const u of this.units) this.brake(u);
      return;
    }
    const stars = this.stars;

    // --- Qui voit Johnny ? (contrôles étalés dans le temps) ----------------------
    let seen = false;
    for (const u of this.units) {
      if (u.state === 'patrol' || u.state === 'leave') {
        u.sees = false;
        continue;
      }
      u.seeTimer -= dt;
      if (u.seeTimer <= 0) {
        u.seeTimer = 0.25;
        u.sees = this.checkSight(u, j);
      }
      if (u.sees) seen = true;
    }
    for (const o of this.orphans) {
      if (!o.active || o.knockedOut) continue;
      o.sees = o.eye(this.tmp).distanceTo(j.pos) < this.sightRange(POLICE.sightFoot, j) && this.lineOfSight(this.tmp, j, null);
      if (o.sees) seen = true;
    }
    this.seen = stars > 0 && seen;

    // --- Recherche : on oublie Johnny s'il reste caché assez longtemps --------------
    if (stars > 0) {
      if (this.seen) {
        this.lastKnown.set(j.pos.x, 0, j.pos.z);
        this.loseTimer = 0;
        this.heat = Math.max(this.heat, Math.min(POLICE.chaseCap, this.heat + POLICE.heat.chasePerSecond * dt));
      } else {
        const outside = Math.hypot(j.pos.x - this.lastKnown.x, j.pos.z - this.lastKnown.z) > POLICE.searchRadius[stars];
        this.loseTimer += dt * (outside ? 2 : 1);
      }
      const need = (POLICE.loseBase + POLICE.losePerStar * stars) / this.tuning.loseFactor;
      this.loseProgress = Math.min(1, this.loseTimer / need);
      if (this.loseTimer >= need) this.lost();
    } else {
      this.loseProgress = 0;
    }

    // --- Effectifs : patrouilles proches d'abord, puis renforts ---------------------
    if (this.stars > 0) this.staff(dt, j);
    else this.replenishPatrols(dt, j);

    // --- Chaque unité ----------------------------------------------------------------
    for (const u of [...this.units]) this.updateUnit(u, dt, j);
    for (const o of [...this.orphans]) this.updateOrphan(o, dt, j);

    // --- Agents fauchés par une voiture ---------------------------------------------
    this.checkKnockouts(j);

    // --- Arrestation -------------------------------------------------------------------
    this.updateArrest(dt, j);
  }

  /** Johnny a semé la police. */
  private lost(): void {
    this.heat = 0;
    this.seen = false;
    this.loseTimer = 0;
    this.loseProgress = 0;
    this.host.radio('Tony', POLICE_LINES.lost);
    for (const u of this.units) {
      if (u.state !== 'patrol') {
        u.state = 'leave';
        u.kit.setFlashing(false);
        u.route.length = 0;
        u.wander = null;
      }
    }
  }

  /** Fait venir des voitures jusqu'au nombre voulu pour ce niveau d'étoiles. */
  private staff(dt: number, j: PoliceTarget): void {
    const stars = this.stars;
    const active = this.units.filter((u) => u.state === 'pursue' || u.state === 'deploy');
    // Les voitures qui repartaient reviennent.
    for (const u of this.units) {
      if (u.state === 'leave' && active.length < POLICE.units[stars]) {
        u.state = 'pursue';
        u.kit.setFlashing(true);
        active.push(u);
      }
    }
    if (active.length >= POLICE.units[stars]) return;
    // Une patrouille à moins de 160 m rejoint tout de suite.
    let best: Unit | null = null;
    let bestD = 160;
    for (const u of this.units) {
      if (u.state !== 'patrol') continue;
      const d = u.car.renderPos.distanceTo(j.pos);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    if (best) {
      this.host.vehicles.traffic.remove(best.car);
      best.car.startPursuit();
      best.car.locked = true;
      best.state = 'pursue';
      best.kit.setFlashing(true);
      return;
    }
    // Sinon un renfort, un par un (on entend la sirène avant de le voir).
    this.dispatch -= dt;
    if (this.dispatch > 0) return;
    const wantHarlow = stars >= this.tuning.harlowStars && !this.units.some((u) => u.harlow);
    if (this.spawnReinforcement(wantHarlow)) {
      this.dispatch = POLICE.dispatchDelay;
      if (wantHarlow && !this.harlowWarned) {
        this.harlowWarned = true;
        this.host.radio('Tony', POLICE_LINES.harlowComing);
        this.megaTimer = 3;
      }
    } else {
      this.dispatch = 0.5;
    }
  }

  /** Hors poursuite : on garde le bon nombre de patrouilles dans le trafic. */
  private replenishPatrols(dt: number, j: PoliceTarget): void {
    const patrols = this.units.filter((u) => u.patrol).length;
    if (patrols >= POLICE.patrols + this.tuning.extraPatrols) return;
    this.patrolTimer -= dt;
    if (this.patrolTimer > 0) return;
    this.patrolTimer = 20;
    this.addPatrol([j.pos], 90);
  }

  /* ------------------------------------------------------------------ */
  /* Une unité                                                           */
  /* ------------------------------------------------------------------ */

  private updateUnit(u: Unit, dt: number, j: PoliceTarget): void {
    const car = u.car;
    if (u.state === 'patrol') return; // le trafic s'en charge

    if (u.state === 'leave') {
      // Agent dehors : il remonte d'abord.
      if (u.officer.active) {
        this.brake(u);
        if (u.officer.knockedOut || u.officer.fixedUpdate(dt, this.doorOf(car), 1.4)) {
          if (!u.officer.knockedOut) this.board(u);
        }
        return;
      }
      const d = car.renderPos.distanceTo(j.pos);
      if ((d > 70 && !this.inView(this.tmp.set(car.renderPos.x, 1, car.renderPos.z))) || d > 150) {
        if (u.patrol) this.toTraffic(u);
        else this.removeUnit(u);
        return;
      }
      // S'éloigne tranquillement de Johnny.
      if (!u.wander || car.renderPos.distanceTo(u.wander) < 10) u.wander = this.farPoint(j.pos);
      this.drive(u, dt, u.wander, 12, false);
      return;
    }

    // --- Poursuite ------------------------------------------------------------------
    const stars = Math.max(1, this.stars);
    const target = u.sees ? j.pos : this.searchTarget(u);
    const distToJ = car.renderPos.distanceTo(j.pos);

    // Johnny à pied, tout près et en vue : l'agent descend.
    if (u.state === 'pursue' && !j.car && u.sees && distToJ < POLICE.deployDistance) u.state = 'deploy';

    if (u.state === 'deploy') {
      this.brake(u);
      const o = u.officer;
      if (!o.active) {
        if (Math.abs(car.forwardSpeed) < 2.5) {
          const door = this.doorOf(car);
          o.spawn(door.x, door.z, Math.atan2(j.pos.x - door.x, j.pos.z - door.z));
          car.locked = false;
          u.lostFoot = 0;
        }
        return;
      }
      if (o.knockedOut) {
        o.fixedUpdate(dt, null, 0);
        return;
      }
      // Johnny remonte en voiture ou s'éloigne trop : l'agent revient à sa voiture.
      o.sees = u.sees;
      u.lostFoot = u.sees ? 0 : u.lostFoot + dt;
      const giveUp = !!j.car || o.pos.distanceTo(car.renderPos) > 45 || u.lostFoot > 7;
      if (giveUp) {
        o.state = 'return';
        if (o.fixedUpdate(dt, this.doorOf(car), 1.4)) this.board(u);
      } else {
        o.state = 'chase';
        o.fixedUpdate(dt, u.sees ? j.pos : this.lastKnown, 0.9);
      }
      return;
    }

    // En voiture : on percute une voiture lancée, on coince une voiture presque à l'arrêt.
    const max = POLICE.carSpeed[stars] * (u.sees ? 1 : 0.72);
    const arrival = !u.sees ? 'arrive' : j.car && Math.abs(j.car.forwardSpeed) > 6 ? 'ram' : 'stop';
    this.drive(u, dt, target, max, u.sees && distToJ < 45, arrival);
  }

  /** Remonte dans la voiture : elle reprend la poursuite. */
  private board(u: Unit): void {
    u.officer.despawn();
    u.car.locked = true;
    u.state = u.state === 'leave' ? 'leave' : 'pursue';
  }

  /** Point de la portière conducteur (à gauche de la voiture). */
  private doorOf(car: Vehicle): THREE.Vector3 {
    const f = car.forward(this.tmp2);
    return new THREE.Vector3(car.renderPos.x + f.z * 2.0 - f.x * 0.3, 0, car.renderPos.z - f.x * 2.0 - f.z * 0.3);
  }

  /** Johnny perdu de vue : on va au dernier endroit connu, puis on fouille la zone. */
  private searchTarget(u: Unit): THREE.Vector3 {
    if (!u.wander) {
      if (u.car.renderPos.distanceTo(this.lastKnown) > 14) return this.lastKnown;
      u.wander = this.roadPointNear(this.lastKnown, POLICE.searchRadius[Math.max(1, this.stars)]);
    }
    if (u.car.renderPos.distanceTo(u.wander) < 10) u.wander = this.roadPointNear(this.lastKnown, POLICE.searchRadius[Math.max(1, this.stars)]);
    return u.wander;
  }

  private roadPointNear(c: THREE.Vector3, r: number): THREE.Vector3 {
    const { plan } = this.host;
    for (let i = 0; i < 20; i++) {
      const alongX = this.rnd() < 0.5;
      const x = alongX ? c.x + (this.rnd() * 2 - 1) * r : plan.roadXs[Math.floor(this.rnd() * plan.roadXs.length)];
      const z = alongX ? plan.roadZs[Math.floor(this.rnd() * plan.roadZs.length)] : c.z + (this.rnd() * 2 - 1) * r;
      if (plan.isRoad(x, z) && Math.hypot(x - c.x, z - c.z) < r * 1.2) return new THREE.Vector3(x, 0, z);
    }
    return c.clone();
  }

  /** Un carrefour loin de `p` (pour repartir). */
  private farPoint(p: THREE.Vector3): THREE.Vector3 {
    let best = this.host.plan.intersections[0];
    let bestD = -1;
    for (const c of this.host.plan.intersections) {
      const d = Math.hypot(c.x - p.x, c.z - p.z) + this.rnd() * 40;
      if (d > bestD) {
        bestD = d;
        best = c;
      }
    }
    return new THREE.Vector3(best.x, 0, best.z);
  }

  private brake(u: Unit): void {
    const i = u.input;
    i.throttle = 0;
    i.brake = Math.abs(u.car.forwardSpeed) > 0.5 ? 1 : 0;
    i.steer = 0;
    i.handbrake = Math.abs(u.car.forwardSpeed) < 3;
    u.car.ai = i;
  }

  /* ------------------------------------------------------------------ */
  /* Conduite                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * Pilote une voiture vers `target` : tout droit si `direct` (cible en vue, proche), sinon par
   * les carrefours. Freine avant les virages ; marche arrière si elle est coincée.
   */
  private drive(u: Unit, dt: number, target: THREE.Vector3, maxSpeed: number, direct: boolean,
    arrival: 'ram' | 'stop' | 'arrive' = 'arrive'): void {
    const car = u.car;
    const p = car.renderPos;
    u.routeTimer -= dt;
    if (direct) u.route = [target];
    else if (u.routeTimer <= 0 || u.route.length === 0) {
      u.routeTimer = 0.5;
      u.route = this.planRoute(p, car.forward(this.tmp), target);
    }
    // Point de passage atteint : au suivant.
    while (u.route.length > 1 && Math.hypot(u.route[0].x - p.x, u.route[0].z - p.z) < 7) u.route.shift();
    const wp = u.route[0] ?? target;
    const dx = wp.x - p.x;
    const dz = wp.z - p.z;
    const dist = Math.hypot(dx, dz);
    let want = Math.atan2(-dz, dx);
    if (u.dodge > 0) {
      u.dodge -= dt;
      want += u.dodgeSide * 0.55;
    }
    const err = wrap(want - car.yaw);

    // Vitesse voulue : ralentir avant un virage serré et quand on n'est pas dans l'axe.
    let speed = maxSpeed;
    const next = u.route[1];
    if (next) {
      const a1 = Math.atan2(-dz, dx);
      const a2 = Math.atan2(-(next.z - wp.z), next.x - wp.x);
      if (Math.abs(wrap(a2 - a1)) > 0.6) speed = Math.min(speed, THREE.MathUtils.lerp(9, maxSpeed, THREE.MathUtils.clamp((dist - 8) / 30, 0, 1)));
    }
    if (Math.abs(err) > 0.7) speed = Math.min(speed, 10);
    // Tout près de la cible : on percute (Johnny file), on s'arrête contre lui (il est presque
    // arrêté : on le coince), ou on ralentit simplement (point de passage).
    if (u.route.length === 1 && dist < 14) {
      if (arrival === 'stop') speed = Math.min(speed, Math.max(0, (dist - 6.2) * 1.3));
      else if (arrival === 'arrive') speed = Math.min(speed, 4 + dist * 0.8);
    }

    const i = u.input;
    const vf = car.forwardSpeed;
    if (u.reverse > 0) {
      // Marche arrière en braquant (on fait pivoter le nez vers la cible).
      u.reverse -= dt;
      if (u.reverse <= 0) {
        u.dodge = 1.5;
        u.dodgeSide = -u.dodgeSide;
      }
      i.throttle = 0;
      i.brake = 1;
      i.steer = Math.sign(err) || 1;
      i.handbrake = false;
    } else {
      i.steer = THREE.MathUtils.clamp(-err * 2.2, -1, 1);
      i.handbrake = Math.abs(err) > 1.3 && vf > 12;
      if (speed < 0.3) {
        // On s'arrête (sans repartir en marche arrière).
        i.throttle = 0;
        i.brake = vf > 0.6 ? 1 : 0;
        i.handbrake = vf <= 0.6;
      } else if (vf < speed - 1) {
        i.throttle = vf < speed - 5 ? 1 : 0.55;
        i.brake = 0;
      } else if (vf > speed + 2) {
        i.throttle = 0;
        i.brake = 0.7;
      } else {
        i.throttle = 0.25;
        i.brake = 0;
      }
      // Coincée : le moteur pousse mais la voiture n'avance pas.
      if (i.throttle > 0.5 && Math.abs(vf) < 1.2) u.stuck += dt;
      else u.stuck = Math.max(0, u.stuck - dt);
      if (u.stuck > 1.1) {
        u.stuck = 0;
        u.reverse = 1.1;
      }
    }
    car.ai = i;
  }

  /**
   * Trajet en « L » sur la grille des rues : du carrefour d'entrée (au bout de la rue où se
   * trouve la voiture) au carrefour de sortie (au bout de la rue de la cible), puis la cible.
   */
  private planRoute(from: THREE.Vector3, forward: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const { roadXs: XS, roadZs: ZS } = this.host.plan;
    const ins = this.ends(from);
    const outs = this.ends(to);
    let best: THREE.Vector3[] = [to.clone()];
    let bestCost = Infinity;
    for (const a of ins) {
      for (const b of outs) {
        const ax = XS[a.i], az = ZS[a.j], bx = XS[b.i], bz = ZS[b.j];
        // Pénalité si l'entrée est derrière la voiture (demi-tour).
        const behind = (ax - from.x) * forward.x + (az - from.z) * forward.z < -4 ? 25 : 0;
        const cost = a.d + Math.abs(ax - bx) + Math.abs(az - bz) + b.d + behind;
        if (cost >= bestCost) continue;
        bestCost = cost;
        // Coin du « L » : on garde d'abord l'axe de la marche (moins de virages).
        const goingX = Math.abs(forward.x) > Math.abs(forward.z);
        const corner = goingX ? new THREE.Vector3(bx, 0, az) : new THREE.Vector3(ax, 0, bz);
        const path = [new THREE.Vector3(ax, 0, az)];
        if ((corner.x !== ax || corner.z !== az) && (corner.x !== bx || corner.z !== bz)) path.push(corner);
        if (bx !== ax || bz !== az) path.push(new THREE.Vector3(bx, 0, bz));
        path.push(to.clone());
        best = path;
      }
    }
    return best;
  }

  /** Carrefours au bout de la rue où se trouve `p` (avec la distance pour y aller). */
  private ends(p: THREE.Vector3): { i: number; j: number; d: number }[] {
    const { roadXs: XS, roadZs: ZS } = this.host.plan;
    const out: { i: number; j: number; d: number }[] = [];
    const span = (list: number[], v: number) => {
      let k = 0;
      while (k < list.length - 2 && v > list[k + 1]) k++;
      return k;
    };
    // Rue nord-sud la plus proche (et distance pour la rejoindre).
    let bi = 0;
    for (let i = 1; i < XS.length; i++) if (Math.abs(p.x - XS[i]) < Math.abs(p.x - XS[bi])) bi = i;
    let bj = 0;
    for (let j = 1; j < ZS.length; j++) if (Math.abs(p.z - ZS[j]) < Math.abs(p.z - ZS[bj])) bj = j;
    const offX = Math.max(0, Math.abs(p.x - XS[bi]) - XS_HALF);
    const offZ = Math.max(0, Math.abs(p.z - ZS[bj]) - XS_HALF);
    if (offX <= offZ) {
      const k = span(ZS, p.z);
      out.push({ i: bi, j: k, d: offX + Math.abs(p.z - ZS[k]) }, { i: bi, j: k + 1, d: offX + Math.abs(p.z - ZS[k + 1]) });
    }
    if (offZ <= offX) {
      const k = span(XS, p.x);
      out.push({ i: k, j: bj, d: offZ + Math.abs(p.x - XS[k]) }, { i: k + 1, j: bj, d: offZ + Math.abs(p.x - XS[k + 1]) });
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Agents à pied                                                       */
  /* ------------------------------------------------------------------ */

  /** Agent sans voiture : il court après Johnny, puis s'en va quand il n'y a plus rien à faire. */
  private updateOrphan(o: Officer, dt: number, j: PoliceTarget): void {
    if (o.knockedOut) {
      o.fixedUpdate(dt, null, 0);
      return;
    }
    // Il court après Johnny (même en voiture : s'il s'arrête, il l'attrape à la portière).
    const d = o.pos.distanceTo(j.pos);
    const chase = this.stars > 0 && d < 60;
    if (chase) {
      o.state = 'chase';
      o.fixedUpdate(dt, o.sees ? j.pos : this.lastKnown, j.car ? 2.2 : 0.9);
      return;
    }
    // Plus rien à faire : il disparaît quand on ne le voit plus (ou qu'il est loin).
    o.state = 'return';
    o.fixedUpdate(dt, null, 0);
    if ((!this.inView(this.tmp.set(o.pos.x, 1, o.pos.z)) && d > 25) || d > 90) {
      o.dispose(this.host.scene, this.host.physics);
      this.orphans.splice(this.orphans.indexOf(o), 1);
    }
  }

  /**
   * Une voiture lancée fauche les agents (K.O. cartoon) : celle de Johnny (2 étoiles minimum) ou
   * une voiture garée qu'il a poussée. Le trafic et les collègues, eux, freinent à temps.
   */
  private checkKnockouts(j: PoliceTarget): void {
    const officers: Officer[] = [...this.orphans];
    for (const u of this.units) if (u.officer.active) officers.push(u.officer);
    for (const o of officers) {
      if (!o.active || o.knockedOut) continue;
      for (const v of this.host.vehicles.all) {
        const sp = v.forwardSpeed;
        if (Math.abs(sp) < 5 || v.mode === 'traffic' || (v !== j.car && this.kits.has(v))) continue;
        if (Math.abs(v.renderPos.x - o.pos.x) > 4 || Math.abs(v.renderPos.z - o.pos.z) > 4) continue;
        const f = v.forward(this.tmp);
        const rx = o.pos.x - v.renderPos.x;
        const rz = o.pos.z - v.renderPos.z;
        const lx = rx * f.x + rz * f.z;
        const lz = -rx * f.z + rz * f.x;
        if (Math.abs(lx) > 2.75 || Math.abs(lz) > 1.3) continue;
        o.knockOut(f.x * Math.sign(sp) + rx * 0.3, f.z * Math.sign(sp) + rz * 0.3, Math.abs(sp));
        this.host.audio.crash(Math.min(8, Math.abs(sp) * 0.5), v === j.car ? 0 : 20);
        if (v === j.car) this.report(2, POLICE.heat.knockOut, o.pos.x, o.pos.z);
        break;
      }
    }
  }

  /** Arrestation : un agent tient Johnny, ou sa voiture est coincée à l'arrêt. */
  private updateArrest(dt: number, j: PoliceTarget): void {
    let holding = false;
    let byHarlow = false;
    if (this.stars > 0) {
      const officers: Officer[] = [...this.orphans];
      for (const u of this.units) if (u.officer.active) officers.push(u.officer);
      if (!j.car) {
        for (const o of officers) {
          if (o.active && !o.knockedOut && o.pos.distanceTo(j.pos) < POLICE.grabDistance) {
            holding = true;
            byHarlow ||= o.harlow;
          }
        }
      } else if (Math.abs(j.car.forwardSpeed) < POLICE.boxedSpeed) {
        for (const u of this.units) {
          if (u.state !== 'pursue' && u.state !== 'deploy') continue;
          if (u.car.renderPos.distanceTo(j.car.renderPos) < POLICE.boxedDistance && Math.abs(u.car.forwardSpeed) < 4) {
            holding = true;
            byHarlow ||= u.harlow;
          }
        }
        for (const o of officers) {
          if (o.active && !o.knockedOut && o.pos.distanceTo(j.car.renderPos) < 3) holding = true;
        }
      }
    }
    const need = j.car ? POLICE.arrestCar : POLICE.arrestFoot;
    if (holding) this.arrest += dt / need;
    else this.arrest = Math.max(0, this.arrest - dt * 0.8);
    if (holding) this.arrestByHarlow = byHarlow;
    if (this.arrest >= 1) {
      this.arrest = 0;
      this.arresting = true;
      this.host.audio.setSiren(0);
      this.host.onBusted(this.arrestByHarlow || this.units.some((u) => u.harlow));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Affichage                                                           */
  /* ------------------------------------------------------------------ */

  /** Image : agents, gyrophares, sirène, mégaphone, HUD. Renvoie les points de la mini-carte. */
  update(dt: number, alpha: number): void {
    const { ui, audio } = this.host;
    const j = this.johnny;
    for (const u of this.units) u.officer.update(dt, alpha);
    for (const o of this.orphans) o.update(dt, alpha);
    for (const [, kit] of this.kits) kit.update(dt);

    ui.setWanted(this.stars, this.seen, this.loseProgress);
    ui.setArrest(this.arresting ? 0 : this.arrest, !!j?.car);

    // Sirène : d'après la voiture en poursuite la plus proche (et en sourdine avant les renforts).
    let level = 0;
    if (j && this.stars > 0 && !this.arresting) {
      level = 0.18;
      for (const u of this.units) {
        if (u.state !== 'pursue' && u.state !== 'deploy') continue;
        level = Math.max(level, 1 - u.car.renderPos.distanceTo(j.pos) / 130);
      }
    }
    audio.setSiren(level);

    this.updateMegaphone(dt);
  }

  /** Harlow au mégaphone : une réplique de temps en temps, bulle au-dessus de lui. */
  private updateMegaphone(dt: number): void {
    const j = this.johnny;
    const h = this.units.find((u) => u.harlow && (u.state === 'pursue' || u.state === 'deploy'));
    if (h && j && !this.arresting) {
      const o = h.officer;
      const anchor = o.active ? this.bubbleAnchor.set(o.renderPos.x, o.renderPos.y + 2.35, o.renderPos.z)
        : this.bubbleAnchor.set(h.car.renderPos.x, 2.6, h.car.renderPos.z);
      const d = anchor.distanceTo(j.pos);
      this.megaTimer -= dt;
      if (this.megaTimer <= 0 && d < 65) {
        this.megaTimer = 8 + this.rnd() * 5;
        const lines = POLICE_LINES.harlow;
        this.bubbleText = lines[this.megaIndex++ % lines.length];
        this.bubbleTime = 3.4;
        this.host.audio.megaphone(Math.round(this.bubbleText.split(' ').length * 1.4), d);
      }
    } else {
      this.bubbleTime = 0;
    }
    if (this.bubbleTime > 0) {
      this.bubbleTime -= dt;
      const cam = this.host.camera();
      const p = this.tmp.copy(this.bubbleAnchor).project(cam);
      const W = window.innerWidth;
      const H = window.innerHeight;
      const behind = p.z > 1;
      let x = (p.x * 0.5 + 0.5) * W;
      let y = (-p.y * 0.5 + 0.5) * H;
      if (behind) {
        x = W - x;
        y = H * 0.75;
      }
      const m = 140;
      const edge = behind || x < m || x > W - m || y < 90 || y > H - 40;
      x = THREE.MathUtils.clamp(x, m, W - m);
      y = THREE.MathUtils.clamp(y, 90, H - 40);
      this.host.ui.setBubble(this.bubbleText, x, y, edge);
    } else {
      this.host.ui.setBubble('');
    }
  }

  /** Agents à pied (le trafic s'arrête devant eux comme devant un piéton). */
  forEachOfficer(fn: (x: number, z: number) => void): void {
    for (const u of this.units) if (u.officer.active) fn(u.officer.pos.x, u.officer.pos.z);
    for (const o of this.orphans) if (o.active) fn(o.pos.x, o.pos.z);
  }

  /** Points de la mini-carte (voitures en service et agents) et zone de recherche. */
  mapDots(out: { x: number; z: number; foot: boolean }[]): void {
    out.length = 0;
    for (const u of this.units) {
      out.push({ x: u.car.renderPos.x, z: u.car.renderPos.z, foot: false });
      if (u.officer.active) out.push({ x: u.officer.renderPos.x, z: u.officer.renderPos.z, foot: true });
    }
    for (const o of this.orphans) if (o.active) out.push({ x: o.renderPos.x, z: o.renderPos.z, foot: true });
  }

  /** Zone de recherche (null si personne ne cherche Johnny, ou s'il est en vue). */
  searchZone(): { x: number; z: number; r: number } | null {
    if (this.stars <= 0 || this.seen) return null;
    return { x: this.lastKnown.x, z: this.lastKnown.z, r: POLICE.searchRadius[this.stars] };
  }

  /** Voitures de police (à ne pas dessiner comme des voitures ordinaires sur la mini-carte). */
  isUnitCar(v: Vehicle): boolean {
    return this.units.some((u) => u.car === v);
  }
}

/** Harlow à pied : son modèle de personnage habituel. */
class HarlowBody implements OfficerBody {
  constructor(readonly model: CharacterModel) {}
  get root(): THREE.Object3D {
    return this.model.root;
  }
  animate(dt: number, s: Parameters<CharacterModel['animate']>[1]): void {
    this.model.animate(dt, s);
  }
}
