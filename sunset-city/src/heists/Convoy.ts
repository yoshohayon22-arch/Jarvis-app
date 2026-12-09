import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RAPIER } from '../core/Physics';
import { toon } from '../core/Toon';
import { CAR_GROUP } from '../vehicles/Vehicle';
import { PEDESTRIAN_GROUP } from '../world/Pedestrians';
import type { Guard } from '../stealth/Guard';
import type {
  ExtraInteraction, HeistActions, InteriorContext, LootDef, MissionInterior, TrafficBlocker, Waypoint,
} from '../missions/types';

/**
 * Le fourgon blindé (jalon 13) : un « intérieur » de mission qui roule. Il ne sait rien de la
 * mission en particulier : son itinéraire, ses arrêts et ses horaires viennent de `ConvoyDef`.
 *
 * - Il fait sa tournée en boucle sur la grille des rues (voie de droite, virages arrondis),
 *   s'arrête derrière ce qui lui barre la route, et se range le long du trottoir à ses arrêts.
 * - À un arrêt « gardé », les convoyeurs (les gardes de la zone de la mission) descendent :
 *   la zone devient privée. On peut crocheter les portes arrière sans se faire voir.
 * - Percuté en voiture, il prévient la police et file plus vite ; à bout de blindage, il cale.
 *   On pose alors une charge sur les portes : boum.
 * - La nuit, il dort au garage de la banque (invisible).
 *
 * Repère du modèle : l'avant vers +X, comme les voitures. Cap (`yaw`) comme le trafic :
 * 0 = vers +X, π/2 = vers -Z (nord).
 */

/** Un arrêt de la tournée, sur l'axe d'une rue de l'itinéraire. */
export interface ConvoyStop {
  /** Où s'arrête le centre du fourgon (sur sa voie ; il se range ensuite contre le trottoir). */
  x: number;
  z: number;
  /** Durée de l'arrêt, en secondes. */
  wait: number;
  /** Nom du lieu (« l'Hôtel Coral ») pour les objectifs. */
  label: string;
  /** Les convoyeurs descendent (la zone de la mission devient privée). */
  guards?: boolean;
  /** Le garage : la nuit, le fourgon y reste (caché). Un seul arrêt l'a. */
  garage?: boolean;
}

export interface ConvoyDef {
  /** Coins de la boucle, sur l'axe des rues, dans l'ordre de la tournée. */
  route: [number, number][];
  stops: ConvoyStop[];
  /** Heures de la tournée (le reste du temps : au garage). */
  hours: { from: number; to: number };
  /** Vitesse de croisière et de fuite (m/s). */
  cruise: number;
  flee: number;
  /** Points de blindage ; un choc retire `force × 4`. */
  armor: number;
  /** Couleurs de la caisse et des filets, inscription des flancs. */
  color: string;
  trim: string;
  text: [string, string];
}

/** Voie de droite : distance à l'axe de la rue (comme le trafic). */
const LANE = 2.4;
/** Rangé contre le trottoir : de combien il se décale encore vers la droite. */
const PULL = 2.9;
/** Distance sur laquelle il se range (ou repart). */
const PULL_RAMP = 14;
/** Rayon des virages. */
const TURN = 7;
const HALF_LEN = 3.25;
const HALF_WID = 1.22;
const ACCEL = 2.6;
const BRAKE = 6;
const TURN_SPEED = 5;

type State = 'drive' | 'stopped' | 'stalled' | 'garage';

/** Un point échantillonné de l'itinéraire : position sur la voie, normale vers la droite. */
interface Sample {
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Dans un virage (on y roule moins vite). */
  turn: boolean;
}

const smooth = (t: number) => {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

export class Convoy implements MissionInterior {
  readonly root = new THREE.Group();
  private readonly heist: HeistActions;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly blocker: TrafficBlocker;
  private readonly guards: Guard[];
  private readonly loot: LootDef[];

  // Itinéraire échantillonné tous les STEP mètres.
  private readonly samples: Sample[] = [];
  private readonly length: number;
  private static readonly STEP = 0.5;
  /** Abscisse curviligne de chaque arrêt. */
  private readonly stopS: number[];

  // État de la tournée.
  private state: State = 'drive';
  private s = 0;
  private speed = 0;
  private next = 0;
  private wait = 0;
  /** Arrêts desservis pendant ce tour (il s'y range : décalage vers le trottoir). */
  private served = new Set<number>();
  private blockedFor = 0;
  private ghost = 0;
  private honkCooldown = 0;
  /** En fuite, il ne se range plus : le décalage vers le trottoir s'efface doucement. */
  private pullMul = 1;

  // Pose (logique, au pas fixe) et affichage lissé.
  readonly pos = new THREE.Vector3();
  yaw = 0;
  private shake = 0;

  // Mission.
  private armor: number;
  /** Percuté : il a prévenu la police et ne s'arrête plus. */
  private fleeing = false;
  private doorsOpen = false;
  private doorAngle = 0;
  private fuse = -1;
  private beep = 0;
  private taken = new Set<string>();
  private lootMeshes = new Map<string, THREE.Object3D>();
  private readonly doors: THREE.Group[] = [];
  private readonly hazards: THREE.Mesh[] = [];
  private readonly beacon: THREE.Mesh;
  private readonly smoke: { m: THREE.Mesh; life: number; v: THREE.Vector3 }[] = [];
  private smokeTimer = 0;
  private readonly flash: THREE.Mesh;
  private flashLife = 0;
  private time = 0;
  private said = new Set<string>();

  constructor(private readonly ctx: InteriorContext, private readonly def: ConvoyDef) {
    const { scene, physics, mission, stealth } = ctx;
    this.heist = ctx.heist;
    this.armor = def.armor;
    this.loot = mission.loot;
    this.guards = stealth.guards.filter((g) => g.zone.id === mission.zone.id);

    this.length = this.buildPath();
    this.stopS = def.stops.map((st) => this.project(st.x, st.z));

    this.root.name = 'fourgon-blinde';
    const parts = buildTruck(def, this.doors, this.hazards);
    this.beacon = parts.beacon;
    this.root.add(parts.group);
    this.placeLoot();
    scene.add(this.root);

    // Fumée (moteur crevé) et éclair de la charge : quelques formes recyclées.
    const puff = new THREE.SphereGeometry(0.45, 8, 6);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: '#5b5866', transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      this.smoke.push({ m, life: 0, v: new THREE.Vector3() });
    }
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0, depthWrite: false }));
    this.flash.visible = false;
    scene.add(this.flash);

    // Corps cinématique : le fourgon pousse ce qu'il touche, mais rien ne le pousse.
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(HALF_LEN, 1.2, HALF_WID)
        .setTranslation(0, 1.55, 0)
        .setCollisionGroups((CAR_GROUP << 16) | (0xffff & ~PEDESTRIAN_GROUP)),
      this.body,
    );
    this.blocker = { pos: this.pos, yaw: 0, halfLength: HALF_LEN, halfWidth: HALF_WID, enabled: true };
    this.heist.blockTraffic(this.blocker);
    this.reset();
  }

  /* ------------------------------------------------------------------ */
  /* Itinéraire                                                          */
  /* ------------------------------------------------------------------ */

  /** Échantillonne la boucle : lignes droites sur la voie de droite, virages en Bézier. */
  private buildPath(): number {
    const r = this.def.route;
    const n = r.length;
    const dir = (i: number) => {
      const a = r[(i + n) % n];
      const b = r[(i + 1 + n) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x: (b[0] - a[0]) / len, z: (b[1] - a[1]) / len };
    };
    // Droite d'une direction (dx, dz) = (-dz, dx) : on roule à droite.
    const right = (d: { x: number; z: number }) => ({ x: -d.z, z: d.x });
    const corners = r.map((c, i) => {
      const d0 = dir(i - 1);
      const d1 = dir(i);
      const n0 = right(d0);
      const n1 = right(d1);
      // Le croisement des deux voies, puis l'entrée et la sortie du virage.
      const px = c[0] + (n0.x + n1.x) * LANE;
      const pz = c[1] + (n0.z + n1.z) * LANE;
      return {
        a: new THREE.Vector2(px - d0.x * TURN, pz - d0.z * TURN),
        p: new THREE.Vector2(px, pz),
        b: new THREE.Vector2(px + d1.x * TURN, pz + d1.z * TURN),
        n1,
      };
    });
    const pts: { v: THREE.Vector2; turn: boolean }[] = [];
    for (let i = 0; i < n; i++) {
      const c = corners[i];
      for (let k = 0; k < 12; k++) {
        const t = k / 12;
        const u = 1 - t;
        pts.push({
          v: new THREE.Vector2(
            u * u * c.a.x + 2 * u * t * c.p.x + t * t * c.b.x,
            u * u * c.a.y + 2 * u * t * c.p.y + t * t * c.b.y,
          ),
          turn: true,
        });
      }
      const nx = corners[(i + 1) % n].a;
      const steps = Math.max(1, Math.round(c.b.distanceTo(nx) / 2));
      for (let k = 0; k < steps; k++) pts.push({ v: c.b.clone().lerp(nx, k / steps), turn: false });
    }
    // Rééchantillonnage régulier (pas de STEP mètres).
    const cum = [0];
    for (let i = 1; i <= pts.length; i++) cum.push(cum[i - 1] + pts[i - 1].v.distanceTo(pts[i % pts.length].v));
    const total = cum[pts.length];
    let j = 0;
    for (let s = 0; s < total; s += Convoy.STEP) {
      while (cum[j + 1] < s) j++;
      const a = pts[j];
      const b = pts[(j + 1) % pts.length];
      const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      const x = a.v.x + (b.v.x - a.v.x) * t;
      const z = a.v.y + (b.v.y - a.v.y) * t;
      const dx = b.v.x - a.v.x;
      const dz = b.v.y - a.v.y;
      const l = Math.hypot(dx, dz) || 1;
      this.samples.push({ x, z, nx: -dz / l, nz: dx / l, turn: a.turn || b.turn });
    }
    return this.samples.length * Convoy.STEP;
  }

  /** Abscisse du point de l'itinéraire le plus proche de `x, z`. */
  private project(x: number, z: number): number {
    let best = 0;
    let bd = Infinity;
    this.samples.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best * Convoy.STEP;
  }

  private wrap(s: number): number {
    return ((s % this.length) + this.length) % this.length;
  }

  /** Distance à parcourir de `a` jusqu'à `b` (dans le sens de la tournée). */
  private ahead(a: number, b: number): number {
    return this.wrap(b - a);
  }

  private sample(s: number): Sample {
    return this.samples[Math.floor(this.wrap(s) / Convoy.STEP) % this.samples.length];
  }

  /** Décalage vers le trottoir (0 → 1) autour des arrêts desservis pendant ce tour. */
  private pullAt(s: number): number {
    let k = 0;
    for (const i of this.served) {
      const d = this.wrap(s - this.stopS[i] + this.length / 2) - this.length / 2;
      k = Math.max(k, smooth(1 - Math.abs(d) / PULL_RAMP));
    }
    return k;
  }

  /** Position sur la chaussée (avec le décalage vers le trottoir). */
  private pointAt(s: number, out: THREE.Vector3): THREE.Vector3 {
    const a = this.sample(s);
    const b = this.sample(s + Convoy.STEP);
    const t = (this.wrap(s) % Convoy.STEP) / Convoy.STEP;
    const pull = this.pullAt(s) * PULL * this.pullMul;
    return out.set(a.x + (b.x - a.x) * t + a.nx * pull, 0, a.z + (b.z - a.z) * t + a.nz * pull);
  }

  /* ------------------------------------------------------------------ */
  /* Conduite (pas fixe)                                                 */
  /* ------------------------------------------------------------------ */

  fixedUpdate(dt: number): void {
    this.time += dt;
    this.honkCooldown = Math.max(0, this.honkCooldown - dt);
    this.ghost = Math.max(0, this.ghost - dt);
    this.pullMul = THREE.MathUtils.clamp(this.pullMul + (this.fleeing ? -0.6 : 0.6) * dt, 0, 1);
    if (this.state === 'garage') {
      if (this.onDuty()) this.leaveGarage();
      return;
    }
    if (this.state === 'stopped') {
      this.wait -= dt;
      if (this.wait <= 0) this.depart();
      this.speed = 0;
    } else if (this.state === 'stalled') {
      this.speed = Math.max(0, this.speed - BRAKE * dt);
    } else {
      this.speed += THREE.MathUtils.clamp(this.targetSpeed(dt) - this.speed, -BRAKE * dt, ACCEL * dt);
    }
    if (this.speed > 0) {
      const step = this.speed * dt;
      // Arrivé à l'arrêt suivant (ce pas l'atteindrait) : on s'y pose exactement.
      if (this.state === 'drive' && !this.fleeing && this.ahead(this.s, this.stopS[this.next]) <= step + 0.02) {
        this.s = this.stopS[this.next];
        this.arrive();
      } else {
        this.s = this.wrap(this.s + step);
      }
    }
    this.pose();
  }

  /** Vitesse voulue : croisière, virages, arrêt suivant, et ce qui barre la route. */
  private targetSpeed(dt: number): number {
    const cruise = this.fleeing ? this.def.flee : this.def.cruise;
    let v = cruise;
    // Virages à venir (on freine assez tôt pour y entrer à TURN_SPEED).
    for (let d = 0; d < 22; d += 2) {
      if (this.sample(this.s + d).turn) v = Math.min(v, Math.sqrt((this.fleeing ? 7 : TURN_SPEED) ** 2 + 2 * BRAKE * 0.6 * d));
    }
    // L'arrêt suivant (sauf en fuite).
    if (!this.fleeing) {
      const d = this.ahead(this.s, this.stopS[this.next]);
      if (d < 40) v = Math.min(v, Math.max(0.5, Math.sqrt(2 * BRAKE * 0.45 * d)));
    }
    // Obstacles dans le couloir devant.
    const gap = this.obstacleGap();
    if (gap < Infinity) {
      v = Math.min(v, Math.sqrt(2 * BRAKE * 0.6 * Math.max(0, gap - 1.5)));
      if (this.speed < 0.3) {
        this.blockedFor += dt;
        if (this.blockedFor > 1.2 && this.honkCooldown <= 0) this.honk();
        // Patience épuisée face à une voiture : on passe (le trafic finit toujours par céder).
        if (this.blockedFor > (this.fleeing ? 1.5 : 5)) this.ghost = 2.5;
      }
    } else {
      this.blockedFor = 0;
    }
    return v;
  }

  /** Distance libre devant (Johnny, voitures), ou Infinity. */
  private obstacleGap(): number {
    const f = this.forward();
    const reach = 6 + (this.speed * this.speed) / (2 * BRAKE * 0.6) + 4;
    let best = Infinity;
    const test = (p: THREE.Vector3, half: number, always: boolean) => {
      if (!always && this.ghost > 0) return;
      const rx = p.x - this.pos.x;
      const rz = p.z - this.pos.z;
      const along = rx * f.x + rz * f.z;
      if (along <= 0 || along > reach + HALF_LEN + half) return;
      if (Math.abs(-rx * f.z + rz * f.x) > HALF_WID + half + 0.2) return;
      best = Math.min(best, along - HALF_LEN - half);
    };
    const j = this.heist.johnny();
    // Johnny à pied : on ne l'écrase jamais.
    if (!j.driving) test(j.pos, 0.4, true);
    for (const c of this.heist.cars()) test(c, 1.2, false);
    return best;
  }

  private honk(): void {
    this.honkCooldown = 4;
    const j = this.heist.johnny();
    const d = j.pos.distanceTo(this.pos);
    if (d < 60) this.ctx.audio.honk(d, 0);
  }

  /** Pose le fourgon (corps physique, obstacle du trafic). */
  private pose(): void {
    const p = this.pointAt(this.s, this.pos);
    const q = this.pointAt(this.s + 1.5, new THREE.Vector3());
    this.yaw = Math.atan2(-(q.z - p.z), q.x - p.x);
    this.body.setNextKinematicTranslation({ x: p.x, y: 0, z: p.z });
    this.body.setNextKinematicRotation({ x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2) });
    this.blocker.yaw = this.yaw;
  }

  private forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** La tournée a lieu à cette heure-ci ? */
  private onDuty(): boolean {
    const h = this.heist.hours();
    return h >= this.def.hours.from && h < this.def.hours.to;
  }

  private garageIndex(): number {
    return Math.max(0, this.def.stops.findIndex((st) => st.garage));
  }

  private arrive(): void {
    const st = this.def.stops[this.next];
    this.speed = 0;
    // Le soir, il rentre au garage au lieu de repartir.
    if (st.garage && !this.onDuty() && !this.heist.active()) {
      this.toGarage();
      return;
    }
    this.state = 'stopped';
    this.wait = st.wait;
    // Les convoyeurs ne descendent que pendant la mission (hors mission, l'arrêt est tranquille).
    if (st.guards && this.heist.active()) this.setGuards(true);
  }

  private depart(): void {
    const st = this.def.stops[this.next];
    if (st.guards) {
      this.setGuards(false);
      // Ils referment derrière eux (s'il reste quelque chose à prendre).
      if (this.doorsOpen && this.loot.some((l) => !this.taken.has(l.id))) {
        this.doorsOpen = false;
        if (this.heist.active()) this.heist.radio(['Trop tard, ils ont refermé l\'arrière ! On l\'aura au prochain tour.']);
      }
    }
    this.state = 'drive';
    this.next = (this.next + 1) % this.def.stops.length;
    // Nouveau tour : on dessert de nouveau tous les arrêts.
    if (this.next === 0) this.served.clear();
    this.served.add(this.next);
  }

  /** Les convoyeurs descendent (ou remontent). */
  private setGuards(on: boolean): void {
    for (const g of this.guards) {
      // `setRoute` remet le convoyeur à son premier point, calme.
      if (on) g.setRoute(g.def.route);
      g.setActive(on);
    }
  }

  private toGarage(): void {
    this.state = 'garage';
    this.root.visible = false;
    this.collider.setEnabled(false);
    this.blocker.enabled = false;
  }

  private leaveGarage(): void {
    this.root.visible = true;
    this.collider.setEnabled(true);
    this.blocker.enabled = true;
    this.next = this.garageIndex();
    this.s = this.stopS[this.next];
    this.served.clear();
    this.served.add(this.next);
    this.state = 'stopped';
    this.wait = 6;
    this.pose();
    this.body.setTranslation({ x: this.pos.x, y: 0, z: this.pos.z }, true);
  }

  /* ------------------------------------------------------------------ */
  /* Mission                                                             */
  /* ------------------------------------------------------------------ */

  private get stopped(): ConvoyStop | null {
    return this.state === 'stopped' ? this.def.stops[this.next] : null;
  }

  /** Point derrière les portes arrière (là où Johnny se tient). */
  private rear(out = new THREE.Vector3()): THREE.Vector3 {
    return this.forward(out).multiplyScalar(-(HALF_LEN + 0.85)).add(this.pos);
  }

  /** Percuté par la voiture de Johnny ? */
  onCarImpact(strength: number, x: number, z: number): void {
    if (this.state === 'garage' || strength < 2.5) return;
    const f = this.forward();
    const rx = x - this.pos.x;
    const rz = z - this.pos.z;
    if (Math.abs(rx * f.x + rz * f.z) > HALF_LEN + 2.8 || Math.abs(-rx * f.z + rz * f.x) > HALF_WID + 2.8) return;
    this.shake = Math.min(1, this.shake + strength / 10);
    if (!this.heist.active() || this.state === 'stalled') return;
    if (!this.fleeing) {
      // Premier choc : la radio de bord prévient la police, et il ne s'arrête plus.
      this.fleeing = true;
      if (this.stopped) {
        this.setGuards(false);
        this.state = 'drive';
        this.next = (this.next + 1) % this.def.stops.length;
      }
      this.heist.alarm(this.pos.x, this.pos.z);
      this.heist.radio(['Il a appelé les flics par radio ! Continue, cogne-le jusqu\'à ce qu\'il cale !']);
    }
    this.armor = Math.max(0, this.armor - strength * 4);
    const pct = Math.round((this.armor / this.def.armor) * 100);
    this.heist.toast(`🚚 Blindage du fourgon : <b>${pct} %</b>`, 1600);
    if (this.armor <= 0) this.stall();
  }

  private stall(): void {
    this.state = 'stalled';
    this.heist.radio(['Il a calé ! Descends, et pose la charge sur les portes arrière. Vite, les flics arrivent.']);
  }

  interaction(p: THREE.Vector3): ExtraInteraction | null {
    if (this.state === 'garage' || this.fuse >= 0) return null;
    const r = this.rear();
    if (Math.hypot(p.x - r.x, p.z - r.z) > 1.5) return null;
    if (this.doorsOpen) {
      const l = this.loot.find((x) => !this.taken.has(x.id));
      if (!l) return null;
      return { id: `convoy:${l.id}`, label: `Prendre <b>${l.label}</b>`, hold: l.hold ?? 1.0, run: () => this.heist.take(l.id) };
    }
    if (this.state === 'stalled') {
      return { id: 'convoy:charge', label: 'Poser la <b>charge</b> sur les portes', hold: 1.8, run: () => this.armCharge() };
    }
    if (this.stopped && this.speed < 0.1) {
      return { id: 'convoy:lock', label: 'Crocheter la <b>serrure</b> du fourgon', hold: 4.0, run: () => this.pickLock() };
    }
    return null;
  }

  private pickLock(): void {
    // Vu en train de crocheter : flagrant délit (alarme, la police arrive).
    this.heist.crime(this.pos.x, this.pos.z);
    this.ctx.audio.door();
    this.doorsOpen = true;
    this.say('lock', ['C\'est ouvert ! Prends la mallette d\'abord, puis les sacs. Vite et sans bruit.']);
  }

  private armCharge(): void {
    this.fuse = 3;
    this.beep = 0;
    this.heist.radio(['Charge posée ! Éloigne-toi, gamin !']);
  }

  private explode(): void {
    this.fuse = -1;
    const j = this.heist.johnny();
    this.ctx.audio.crash(18, j.pos.distanceTo(this.pos) * 0.4);
    this.doorsOpen = true;
    this.doorAngle = 0.6;
    this.flashLife = 0.45;
    const r = this.rear();
    this.flash.position.set(r.x, 1.5, r.z);
    for (let i = 0; i < 8; i++) this.puff(r, 2.5);
    // Une explosion, ça s'entend : l'alarme (si ce n'était déjà fait).
    this.heist.alarm(r.x, r.z);
  }

  private say(id: string, lines: string[]): void {
    if (this.said.has(id)) return;
    this.said.add(id);
    this.heist.radio(lines);
  }

  /** La zone de la mission n'est privée que pendant un arrêt gardé. */
  isPrivate(): boolean {
    return this.heist.active() && !!this.stopped?.guards;
  }

  center(): THREE.Vector3 {
    return this.pos;
  }

  objective(): string | null {
    const garage = this.def.stops[this.garageIndex()];
    if (this.state === 'garage') {
      return `Le fourgon dort au garage de ${garage.label} : sa tournée, c'est de <b>${this.def.hours.from} h</b> à <b>${this.def.hours.to} h</b> (une sieste à la planque ?)`;
    }
    if (this.doorsOpen) return 'Vide le <b>fourgon</b> : la mallette, puis les sacs';
    if (this.state === 'stalled') return 'Le fourgon a calé : pose la <b>charge</b> sur les portes arrière';
    if (this.fleeing) return `Percute le <b>fourgon</b> jusqu'à ce qu'il cale (blindage ${Math.round((this.armor / this.def.armor) * 100)} %)`;
    const st = this.stopped;
    if (st?.guards) return `Le fourgon est à l'arrêt devant ${st.label} (encore <b>${Math.ceil(this.wait)} s</b>) : ouvre l'arrière sans te faire voir`;
    const guarded = this.def.stops.find((x) => x.guards);
    return `Suis le <b>fourgon</b> : il s'arrête devant ${guarded?.label ?? 'son client'}… ou rentre-lui dedans en voiture`;
  }

  waypoint(): Waypoint | null {
    return { x: this.pos.x, z: this.pos.z, icon: '🚚', label: this.state === 'garage' ? 'Fourgon (au garage)' : 'Fourgon blindé' };
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  setOpen(): void {}
  setAlarmCut(): void {}
  isUnlocked(): boolean {
    return this.doorsOpen;
  }
  unlock(): void {
    this.doorsOpen = true;
  }
  isTaken(id: string): boolean {
    return this.taken.has(id);
  }

  take(id: string): void {
    this.taken.add(id);
    const m = this.lootMeshes.get(id);
    if (m) m.visible = false;
  }

  reset(): void {
    this.armor = this.def.armor;
    this.fleeing = false;
    this.pullMul = 1;
    this.doorsOpen = false;
    this.doorAngle = 0;
    this.fuse = -1;
    this.taken.clear();
    this.said.clear();
    for (const m of this.lootMeshes.values()) m.visible = true;
    this.setGuards(false);
    this.speed = 0;
    this.next = this.garageIndex();
    this.s = this.stopS[this.next];
    this.served.clear();
    this.served.add(this.next);
    if (this.onDuty()) {
      this.state = 'garage';
      this.leaveGarage();
    } else {
      this.pose();
      this.toGarage();
    }
    this.body.setTranslation({ x: this.pos.x, y: 0, z: this.pos.z }, true);
  }

  /** Affichage (une fois par image) : pose lissée, portes, feux, fumée, charge. */
  update(dt: number): void {
    if (this.state !== 'garage') {
      const k = 1 - Math.exp(-18 * dt);
      this.root.position.x += (this.pos.x - this.root.position.x) * k;
      this.root.position.z += (this.pos.z - this.root.position.z) * k;
      let d = this.yaw - this.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.root.rotation.y += d * k;
      // Secousse d'un choc, et petit tangage au freinage.
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.root.rotation.z = Math.sin(this.time * 40) * 0.03 * this.shake;
      this.root.rotation.x = Math.sin(this.time * 33) * 0.02 * this.shake;
    }
    // Portes arrière.
    const target = this.doorsOpen ? 1 : 0;
    this.doorAngle += (target - this.doorAngle) * (1 - Math.exp(-6 * dt));
    this.doors[0].rotation.y = this.doorAngle * Math.PI * 0.88;
    this.doors[1].rotation.y = -this.doorAngle * Math.PI * 0.88;
    // Warnings (calé), gyrophare orange (en fuite ou calé).
    const blink = Math.sin(this.time * 9) > 0;
    for (const h of this.hazards) (h.material as THREE.MeshToonMaterial).emissiveIntensity = this.state === 'stalled' && blink ? 1.4 : 0.05;
    this.beacon.rotation.y += dt * (this.fleeing || this.state === 'stalled' ? 9 : 0);
    (this.beacon.material as THREE.MeshToonMaterial).emissiveIntensity = this.fleeing || this.state === 'stalled' ? 1.3 : 0.1;
    // Charge : bips de plus en plus rapides, puis boum.
    if (this.fuse >= 0) {
      this.fuse -= dt;
      this.beep -= dt;
      if (this.beep <= 0) {
        this.beep = 0.18 + this.fuse * 0.15;
        this.ctx.audio.uiTick(true);
      }
      if (this.fuse <= 0) this.explode();
    }
    if (this.flashLife > 0) {
      this.flashLife -= dt;
      const t = 1 - this.flashLife / 0.45;
      this.flash.visible = this.flashLife > 0;
      this.flash.scale.setScalar(0.5 + t * 3);
      (this.flash.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
    }
    // Fumée du moteur quand le blindage est entamé.
    const hurt = 1 - this.armor / this.def.armor;
    if (this.state !== 'garage' && hurt > 0.45) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = this.state === 'stalled' ? 0.18 : 0.35;
        this.puff(this.forward().multiplyScalar(HALF_LEN - 0.6).add(this.pos), 0.8);
      }
    }
    for (const p of this.smoke) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.scale.multiplyScalar(1 + dt * 0.9);
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life) * 0.45;
      p.m.visible = p.life > 0;
    }
  }

  /** Une bouffée de fumée en `at`. */
  private puff(at: THREE.Vector3, spread: number): void {
    const p = this.smoke.find((x) => x.life <= 0) ?? this.smoke[0];
    p.life = 1.6;
    p.m.visible = true;
    p.m.scale.setScalar(0.6 + Math.random() * 0.5);
    p.m.position.set(at.x + (Math.random() - 0.5) * spread, 2.4 + Math.random() * 0.4, at.z + (Math.random() - 0.5) * spread);
    p.v.set((Math.random() - 0.5) * 0.6, 1.2 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6);
  }

  /** Le butin dans la soute : la cible (une mallette) au fond, les sacs devant. */
  private placeLoot(): void {
    let bag = 0;
    for (const l of this.loot) {
      const m = l.target ? buildCase() : buildBag(bag % 2 === 0 ? '#c9b27a' : '#9c8a5e');
      if (l.target) m.position.set(-1.0, 0.95, 0);
      else {
        m.position.set(-2.5 + Math.floor(bag / 2) * 0.7, 0.95, bag % 2 === 0 ? 0.55 : -0.55);
        bag++;
      }
      this.root.add(m);
      this.lootMeshes.set(l.id, m);
    }
  }
}

/* -------------------------------------------------------------------- */
/* Modèle 3D                                                             */
/* -------------------------------------------------------------------- */

/** Construit le fourgon : caisse blindée, cabine, roues jumelées, portes arrière, gyrophare. */
function buildTruck(def: ConvoyDef, doors: THREE.Group[], hazards: THREE.Mesh[]): { group: THREE.Group; beacon: THREE.Mesh } {
  const g = new THREE.Group();
  const body = toon(def.color);
  const trim = toon(def.trim);
  const dark = toon('#24222c');
  const chrome = toon('#d9dde6');
  const glass = toon('#9fd3e8', { emissive: '#5c8ea3', emissiveIntensity: 0.25 });
  const inside = toon('#3a3542');
  const place = <T extends THREE.Object3D>(m: T, x: number, y: number, z: number): T => {
    m.position.set(x, y, z);
    m.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    g.add(m);
    return m;
  };
  // Soute (creuse vers l'arrière : on voit le butin quand les portes s'ouvrent).
  const L = 4.55; // longueur de la soute, de x = -3.25 à 1.3
  const cx = -3.25 + L / 2;
  place(new THREE.Mesh(new RoundedBoxGeometry(L, 0.12, 2.4, 2, 0.05), body), cx, 2.95, 0); // toit
  place(new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 2.36), inside), cx, 0.82, 0); // plancher
  for (const s of [-1, 1]) place(new THREE.Mesh(new RoundedBoxGeometry(L, 2.2, 0.12, 2, 0.05), body), cx, 1.85, s * 1.16);
  place(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 2.4), body), 1.25, 1.85, 0);
  // Intérieur sombre (parois), pour qu'on lise bien la soute ouverte.
  for (const s of [-1, 1]) place(new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, 2.0, 0.02), inside), cx, 1.85, s * 1.09);
  // Étagère du fond (la mallette).
  place(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 2.2), chrome), -1.0, 0.88, 0);
  // Cabine.
  place(new THREE.Mesh(new RoundedBoxGeometry(1.95, 1.75, 2.35, 3, 0.22), body), 2.25, 1.62, 0);
  place(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.7, 2.3, 3, 0.18), body), 2.85, 0.95, 0); // capot
  const wind = place(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 2.0), glass), 3.18, 2.0, 0);
  wind.rotation.z = -0.22;
  for (const s of [-1, 1]) place(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.04), glass), 2.35, 2.05, s * 1.18);
  // Châssis, pare-chocs, calandre et phares.
  place(new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.32, 2.1), dark), 0, 0.6, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 2.4), chrome), 3.3, 0.62, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 2.4), chrome), -3.32, 0.62, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 1.2), chrome), 3.31, 1.05, 0);
  const lampMat = toon('#fff4c8', { emissive: '#fff1a8', emissiveIntensity: 0.6 });
  for (const s of [-1, 1]) place(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14).rotateZ(Math.PI / 2), lampMat), 3.3, 1.05, s * 0.88);
  // Feux de détresse (avant et arrière) : chacun son matériau, ils clignotent.
  for (const [x, z] of [[3.28, 1.1], [3.28, -1.1], [-3.3, 1.05], [-3.3, -1.05]]) {
    const h = place(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), new THREE.MeshToonMaterial({ color: '#ff9b2f', emissive: '#ff8c1a', emissiveIntensity: 0.05, gradientMap: body.gradientMap })), x, x > 0 ? 1.32 : 1.0, z);
    hazards.push(h);
  }
  // Filet doré tout autour et rivets sur les flancs (l'air blindé).
  place(new THREE.Mesh(new THREE.BoxGeometry(6.42, 0.1, 2.44), trim), 0, 1.0, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, 0.08, 2.44), trim), cx, 2.82, 0);
  const rivet = new THREE.SphereGeometry(0.035, 6, 4);
  for (const s of [-1, 1]) {
    for (let x = -3.1; x < 1.2; x += 0.42) {
      for (const y of [1.15, 2.7]) {
        const r = new THREE.Mesh(rivet, chrome);
        r.position.set(x, y, s * 1.23);
        g.add(r);
      }
    }
  }
  // Inscriptions des flancs.
  const tex = truckTexture(def);
  const sign = new THREE.MeshToonMaterial({ map: tex, gradientMap: body.gradientMap });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.35), sign);
    p.position.set(cx, 1.9, s * 1.235);
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  // Roues (jumelées à l'arrière).
  const wheel = new THREE.CylinderGeometry(0.5, 0.5, 0.34, 18).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12).rotateX(Math.PI / 2);
  for (const [x, w] of [[2.35, 1.03], [-1.9, 1.0], [-2.55, 1.0]] as [number, number][]) {
    for (const s of [-1, 1]) {
      place(new THREE.Mesh(wheel, dark), x, 0.5, s * w);
      place(new THREE.Mesh(hub, chrome), x, 0.5, s * (w + 0.01));
    }
  }
  // Portes arrière : deux battants, charnières sur les côtés.
  for (const s of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(-3.27, 1.85, s * 1.17);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.15, 1.16), body);
    leaf.position.z = -s * 0.58;
    leaf.castShadow = true;
    pivot.add(leaf);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.28), chrome);
    handle.position.set(-0.07, -0.1, -s * 1.0);
    pivot.add(handle);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.7), trim);
    plate.position.set(-0.06, 0.35, -s * 0.58);
    pivot.add(plate);
    g.add(pivot);
    doors.push(pivot);
  }
  // Serrure (au milieu des portes).
  place(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.16), chrome), -3.34, 1.7, 0);
  // Gyrophare orange sur le toit.
  const beacon = place(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.22, 12),
    new THREE.MeshToonMaterial({ color: '#ff9b2f', emissive: '#ff7a00', emissiveIntensity: 0.1, gradientMap: body.gradientMap })), 2.3, 2.62, 0);
  return { group: g, beacon };
}

/** Un sac de billets ficelé, marqué « $ ». */
function buildBag(color: string): THREE.Group {
  const g = new THREE.Group();
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), toon(color));
  sack.scale.set(1, 0.85, 1);
  sack.position.y = 0.27;
  g.add(sack);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.16, 10), toon(color));
  neck.position.y = 0.58;
  g.add(neck);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12), toon('#7a2b2b'));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.55;
  g.add(tie);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: dollarTexture(), transparent: true }));
  label.position.set(0, 0.3, 0.31);
  g.add(label);
  const label2 = label.clone();
  label2.position.z = -0.31;
  label2.rotation.y = Math.PI;
  g.add(label2);
  return g;
}

/** La mallette de la paie : métal, coins dorés. */
function buildCase(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.5, 0.8, 2, 0.04), toon('#c9ced8'));
  box.position.y = 0.3;
  g.add(box);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.07, 0.82), toon('#e8b931', { emissive: '#e8b931', emissiveIntensity: 0.2 }));
  band.position.y = 0.3;
  g.add(band);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), toon('#24222c'));
  handle.position.y = 0.55;
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
  return g;
}

let dollarTex: THREE.CanvasTexture | null = null;
function dollarTexture(): THREE.CanvasTexture {
  if (dollarTex) return dollarTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#2e6b3a';
  x.font = 'bold 52px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('$', 32, 36);
  dollarTex = new THREE.CanvasTexture(c);
  dollarTex.colorSpace = THREE.SRGBColorSpace;
  return dollarTex;
}

/** Le flanc : écusson doré, nom de la banque et « transport de fonds ». */
function truckTexture(def: ConvoyDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const x = c.getContext('2d')!;
  x.fillStyle = def.color;
  x.fillRect(0, 0, 512, 192);
  // Écusson : un bouclier doré avec un « $ ».
  x.fillStyle = def.trim;
  x.beginPath();
  x.moveTo(30, 40);
  x.lineTo(110, 40);
  x.lineTo(110, 110);
  x.quadraticCurveTo(70, 160, 30, 110);
  x.closePath();
  x.fill();
  x.fillStyle = def.color;
  x.font = 'bold 64px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('$', 70, 88);
  x.fillStyle = def.trim;
  x.textAlign = 'left';
  x.font = 'bold 40px Georgia, serif';
  x.fillText(def.text[0], 132, 76, 370);
  x.fillStyle = '#f6eedc';
  x.font = 'bold 26px sans-serif';
  x.fillText(def.text[1], 134, 128, 360);
  x.strokeStyle = def.trim;
  x.lineWidth = 6;
  x.strokeRect(8, 8, 496, 176);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
