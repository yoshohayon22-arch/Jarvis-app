import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { STEALTH, STEALTH_ZONES, type StealthZoneDef } from '../data/stealth';
import { createBulbGlows, createLightPools, NIGHT } from '../world/NightLights';
import { Guard } from './Guard';
import { SecurityCamera } from './SecurityCamera';
import { SIGHT_GROUPS } from './VisionCone';
import { TORCH_LENS } from './GuardModel';
import { Bubble } from './Indicators';

/**
 * Système de discrétion (jalon 4) : zones privées, gardes, caméras, détection, alarme et
 * marquage à l'appareil photo.
 *
 * Règle simple et lisible : les gardes et les caméras ne s'occupent de Johnny que lorsqu'il
 * est DANS une zone privée (panneaux « PRIVÉ », ligne jaune au sol). Dehors, il est un passant.
 * Jalon 5 : une partie d'une zone peut être publique (la boutique de jour, `isPrivate`). Là, on
 * le voit sans s'inquiéter… sauf s'il commet un délit sous leurs yeux (`crime` : flagrant délit).
 *
 * Visibilité de Johnny pour un observateur (de 0 à ~2,5) :
 *   dans le cône et la portée, et pas caché derrière un obstacle (rayons Rapier vers ses
 *   épaules et sa tête — accroupi, il est plus bas : une caisse suffit à le cacher)
 *   × distance (de près, ça va vite) × lumière (la nuit, loin des lampes : 0,32)
 *   × posture (accroupi 0,45, immobile 0,7, en courant 1,6, en voiture 2,5).
 * La jauge se remplit de (vitesse de l'observateur × visibilité) par seconde.
 */

/** Ce que le système sait de Johnny à chaque pas. */
export interface JohnnyState {
  feet: THREE.Vector3;
  crouching: boolean;
  running: boolean;
  /** Semelles de crêpe (gadget de Tony, jalon 16) : une course ne s'entend pas plus que la marche. */
  quietFeet?: boolean;
  speed: number;
  driving: boolean;
  grounded: boolean;
  /** Ses colliders (capsule à pied, voiture en conduite) : ignorés par les rayons de vue. */
  colliders: RAPIER.Collider[];
}

/** Ce qui se passe, pour le jeu (sons, messages, vibrations). */
export interface StealthEvents {
  onSuspicious: (x: number, z: number) => void;
  onSpotted: (x: number, z: number, byCamera: boolean) => void;
  onAlarm: (on: boolean, zone: StealthZoneDef | null) => void;
  onCaught: (exit: { x: number; z: number; facing: number }) => void;
  onEnterZone: (zone: StealthZoneDef, entered: boolean) => void;
}

type Observer = Guard | SecurityCamera;

/** Objet marquable à l'appareil photo (jalon 5) : coffre, sorties, boîtier d'alarme… */
export interface Markable {
  id: string;
  name: string;
  pos: THREE.Vector3;
  marked: boolean;
  markBubble: Bubble;
  /** Rayon de visée (gros objet = plus facile à viser). */
  size: number;
}

export type Aimable = Observer | Markable;

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Stealth {
  readonly guards: Guard[] = [];
  readonly cameras: SecurityCamera[] = [];
  /** Zone où se trouve Johnny (ou null). */
  zone: StealthZoneDef | null = null;
  /** L'alarme sonne. */
  alarm = false;
  private alarmTimer = 0;
  /** Visibilité actuelle de Johnny (0 = invisible / hors zone), pour l'interface. */
  exposure = 0;
  /** Johnny est dans l'ombre (la nuit, loin des lampes). */
  inShadow = false;
  /** Plus haute jauge parmi les observateurs (pour l'interface). */
  maxAwareness = 0;
  /** Johnny est dans une partie publique d'une zone (la boutique ouverte, déguisé). */
  publicHere = false;
  /** Zone qui a déclenché l'alarme en cours. */
  alarmZone: StealthZoneDef | null = null;
  /** Objets marquables (ajoutés par les missions). */
  readonly markables: Markable[] = [];
  /**
   * La mission peut rendre publique une partie d'une zone (boutique ouverte). Par défaut,
   * toute zone est privée.
   */
  isPrivate: (zone: StealthZoneDef, p: THREE.Vector3) => boolean = () => true;
  private readonly lamps: THREE.Vector3[] = [];
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  private exclude = new Set<number>();
  private readonly fillCalm = new THREE.Color('#ffd23f');
  private readonly fillAlert = new THREE.Color('#ff3b4f');

  constructor(private readonly scene: THREE.Scene, private readonly physics: Physics, private readonly events: StealthEvents) {
    for (const zone of STEALTH_ZONES) {
      this.buildZoneProps(zone);
      zone.guards.forEach((g, i) => this.guards.push(new Guard(scene, physics, g, zone, i)));
      for (const c of zone.cameras) this.cameras.push(new SecurityCamera(scene, physics, c, zone));
    }
  }

  get observers(): Observer[] {
    return [...this.guards, ...this.cameras];
  }

  /* ------------------------------------------------------------------ */
  /* Décor de la zone : panneaux, lignes au sol, lampes murales          */
  /* ------------------------------------------------------------------ */

  private buildZoneProps(zone: StealthZoneDef): void {
    const y = zone.floor;
    const signTex = privateSignTexture();
    const signMat = new THREE.MeshToonMaterial({ map: signTex, gradientMap: toon('#ffffff').gradientMap });
    const post = toon('#3a3442');
    const tape = stripeTexture();
    for (const l of zone.lights ?? []) this.lamps.push(new THREE.Vector3(l.x, y + 0.02, l.z));
    if (zone.lights?.length) createLightPools(this.scene, zone.lights.map((l) => new THREE.Vector3(l.x, y + 0.02, l.z)), '#ffd98a', 2.2);
    for (const e of zone.signs === false ? [] : zone.entrances) {
      // Ligne jaune et noire au sol, en travers de l'entrée.
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(e.width, 0.35).rotateX(-Math.PI / 2),
        new THREE.MeshToonMaterial({ map: tape, gradientMap: toon('#ffffff').gradientMap }),
      );
      line.position.set(e.x, y + 0.012, e.z);
      line.rotation.y = Math.atan2(e.outX, e.outZ) + Math.PI / 2;
      line.receiveShadow = true;
      this.scene.add(line);
      // Panneau « PRIVÉ » sur un poteau, d'un côté de l'entrée, lisible de l'extérieur.
      const side = { x: -e.outZ, z: e.outX };
      const px = e.x + side.x * (e.width / 2 - 0.35) + e.outX * 0.3;
      const pz = e.z + side.z * (e.width / 2 - 0.35) + e.outZ * 0.3;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), post);
      pole.position.set(px, y + 1.1, pz);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.05), [post, post, post, post, signMat, signMat]);
      sign.position.set(px, y + 2.0, pz);
      sign.rotation.y = Math.atan2(e.outX, e.outZ);
      for (const m of [pole, sign]) {
        m.castShadow = true;
        this.scene.add(m);
      }
      this.physics.addStaticCylinder({ x: px, y: y + 1.1, z: pz }, 1.1, 0.06);
    }
    // Lampes murales au-dessus des portes de service : c'est là que la ruelle est éclairée la nuit.
    const glows: THREE.Vector3[] = [];
    const pools: THREE.Vector3[] = [];
    const lampMat = toon('#2e2838');
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe1a0' });
    for (const l of zone.lamps) {
      const g = new THREE.Group();
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 14, 1, true), lampMat);
      shade.position.y = 0.05;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.4), lampMat);
      arm.position.set(0, 0.16, -0.2);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat);
      bulb.position.y = -0.03;
      g.add(shade, arm, bulb);
      g.position.set(l.x + l.nx * 0.42, y + 3.3, l.z + l.nz * 0.42);
      g.rotation.y = Math.atan2(l.nx, l.nz);
      this.scene.add(g);
      glows.push(new THREE.Vector3(l.x + l.nx * 0.42, y + 3.25, l.z + l.nz * 0.42));
      const pool = new THREE.Vector3(l.x + l.nx * 1.6, y + 0.02, l.z + l.nz * 1.6);
      pools.push(pool);
      this.lamps.push(pool);
    }
    createBulbGlows(this.scene, glows, '#ffd98a', 2.0);
    createLightPools(this.scene, pools, '#ffc46b', STEALTH.lampRadius);
  }

  /* ------------------------------------------------------------------ */
  /* Perception                                                          */
  /* ------------------------------------------------------------------ */

  private inZone(z: StealthZoneDef, p: THREE.Vector3): boolean {
    return p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1;
  }

  /** Éclairage de Johnny (1 = en pleine lumière). */
  private lightAt(p: THREE.Vector3, guardNear: boolean): number {
    const night = NIGHT.value;
    if (night < 0.01) return 1;
    let lit = guardNear; // la lampe torche d'un garde tout proche l'éclaire
    for (const l of this.lamps) if (Math.hypot(p.x - l.x, p.z - l.z) < STEALTH.lampRadius) lit = true;
    return THREE.MathUtils.lerp(1, lit ? 1 : STEALTH.shadow, THREE.MathUtils.smoothstep(night, 0.3, 0.7));
  }

  /** Vrai si le segment de `from` à `to` n'est coupé par aucun obstacle. */
  private clear(from: THREE.Vector3, to: THREE.Vector3, self?: RAPIER.Collider, margin = 0.15): boolean {
    const d = tmpB.subVectors(to, from);
    const len = d.length();
    if (len < 0.01) return true;
    d.divideScalar(len);
    this.ray.origin = { x: from.x, y: from.y, z: from.z };
    this.ray.dir = { x: d.x, y: d.y, z: d.z };
    const hit = this.physics.world.castRay(this.ray, len - margin, true, undefined, SIGHT_GROUPS, self, undefined,
      (c) => !this.exclude.has(c.handle));
    return hit === null;
  }

  /**
   * Visibilité de Johnny pour un observateur (0 = pas vu). Cône, portée, obstacles, lumière,
   * posture.
   */
  private visibility(o: Observer, j: JohnnyState): number {
    const isGuard = o instanceof Guard;
    if (!o.active || (!isGuard && o.disabled)) return 0;
    const eye = o.eye(tmpA).clone();
    const dx = j.feet.x - eye.x;
    const dz = j.feet.z - eye.z;
    const dist = Math.hypot(dx, dz);
    const night = THREE.MathUtils.smoothstep(NIGHT.value, 0.3, 0.7);
    const range = isGuard ? THREE.MathUtils.lerp(STEALTH.guard.rangeDay, STEALTH.guard.rangeNight, night) : STEALTH.camera.range;
    if (dist > range) return 0;
    const halfFov = isGuard ? STEALTH.guard.halfFov : STEALTH.camera.halfFov;
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - o.facing), Math.cos(Math.atan2(dx, dz) - o.facing)));
    // Un garde « sent » quelqu'un collé à lui, même dans son dos.
    if (ang > halfFov && !(isGuard && dist < 1.1)) return 0;
    // Points visés : épaules et tête (plus bas s'il est accroupi, centre de la voiture en conduite).
    const heights = j.driving ? [0.9, 1.4] : j.crouching ? [0.5, 0.85] : [1.0, 1.55];
    const self = isGuard ? (o as Guard).collider : undefined;
    let seen = false;
    for (const h of heights) {
      if (this.clear(eye, tmpA.set(j.feet.x, j.feet.y + h, j.feet.z), self)) {
        seen = true;
        break;
      }
    }
    if (!seen) return 0;
    const near = 1 - 0.65 * (dist / range);
    const light = this.lightAt(j.feet, isGuard && dist < 6.5);
    const posture = j.driving ? STEALTH.car : j.crouching ? STEALTH.crouch : j.running ? STEALTH.run : j.speed < 0.3 ? STEALTH.still : 1;
    return near * light * posture;
  }

  /* ------------------------------------------------------------------ */
  /* Pas fixe                                                            */
  /* ------------------------------------------------------------------ */

  fixedUpdate(dt: number, j: JohnnyState): void {
    this.exclude.clear();
    for (const c of j.colliders) this.exclude.add(c.handle);

    // Entrée / sortie de zone.
    const zone = STEALTH_ZONES.find((z) => this.inZone(z, j.feet)) ?? null;
    if (zone !== this.zone) {
      const left = this.zone;
      this.zone = zone;
      if (zone) this.events.onEnterZone(zone, true);
      else if (left) this.events.onEnterZone(left, false);
    }
    this.exposure = 0;
    this.inShadow = !!zone && this.lightAt(j.feet, false) < 0.6;
    this.maxAwareness = 0;
    const priv = !!zone && this.isPrivate(zone, j.feet);
    this.publicHere = !!zone && !priv;

    for (const o of this.observers) {
      const isGuard = o instanceof Guard;
      const seen = o.zone === zone ? this.visibility(o, j) : 0;
      o.seesJohnny = seen > 0;
      // Dans un lieu public, on le voit… mais ça n'inquiète personne.
      const v = priv ? seen : 0;
      this.exposure = Math.max(this.exposure, v);
      const rate = isGuard ? STEALTH.guard.rate : STEALTH.camera.rate;
      const before = o.awareness;
      if (v > 0) {
        o.awareness = Math.min(1, o.awareness + rate * v * dt);
      } else if (o.unseen > 1.2 && !(isGuard && (o as Guard).state === 'alert')) {
        o.awareness = Math.max(0, o.awareness - STEALTH.decay * dt);
      }

      if (isGuard) {
        const g = o as Guard;
        // L'ouïe : des pas de course résonnent dans la ruelle (même dans son dos).
        if (priv && g.active && o.zone === zone && !j.driving && j.grounded && g.state !== 'alert') {
          const d = Math.hypot(j.feet.x - g.pos.x, j.feet.z - g.pos.z);
          const loud = j.running && !j.quietFeet ? STEALTH.guard.hearRun : !j.crouching && j.speed > 0.5 ? STEALTH.guard.hearWalk : 0;
          if (d < loud) {
            g.awareness = Math.max(g.awareness, STEALTH.suspicious + 0.05);
            if (g.state !== 'suspicious') this.events.onSuspicious(g.pos.x, g.pos.z);
            g.investigate(j.feet.x, j.feet.z);
          }
        }
        if (g.awareness >= 1 && g.state !== 'alert' && v > 0) {
          this.raiseAlarm(j.feet.x, j.feet.z, g.zone);
          this.events.onSpotted(g.pos.x, g.pos.z, false);
        } else if (before < STEALTH.suspicious && g.awareness >= STEALTH.suspicious && g.state === 'patrol') {
          g.investigate(j.feet.x, j.feet.z);
          this.events.onSuspicious(g.pos.x, g.pos.z);
        } else if (g.state === 'suspicious' && v > 0) {
          g.interest.set(j.feet.x, g.zone.floor, j.feet.z);
        }
        // Rattrapé !
        if (g.state === 'alert' && !g.isVendor && zone === g.zone && !j.driving
          && Math.hypot(j.feet.x - g.pos.x, j.feet.z - g.pos.z) < STEALTH.guard.catchDistance) {
          this.caught(g.zone, j.feet);
          return;
        }
      } else {
        const c = o as SecurityCamera;
        if (c.awareness >= 1 && before < 1) {
          c.alertTimer = STEALTH.alarmMin;
          this.raiseAlarm(j.feet.x, j.feet.z, c.zone);
          this.events.onSpotted(c.pos.x, c.pos.z, true);
        }
      }
      this.maxAwareness = Math.max(this.maxAwareness, o.awareness);
    }

    for (const g of this.guards) g.fixedUpdate(dt, j.feet);
    for (const c of this.cameras) c.fixedUpdate(dt, j.feet);

    // Alarme : elle sonne au moins `alarmMin` secondes, et tant qu'un garde poursuit Johnny.
    if (this.alarm) {
      this.alarmTimer -= dt;
      const chasing = this.guards.some((g) => g.state === 'alert');
      if (this.alarmTimer <= 0 && !chasing) {
        this.alarm = false;
        for (const c of this.cameras) if (c.awareness >= 1) c.awareness = 0.4;
        const was = this.alarmZone;
        this.alarmZone = null;
        this.events.onAlarm(false, was);
      }
    }
  }

  /** Alarme : tous les gardes de la zone accourent vers l'endroit où Johnny a été vu. */
  private raiseAlarm(x: number, z: number, zone: StealthZoneDef): void {
    for (const g of this.guards) if (g.zone === zone && g.active) g.alert(x, z);
    this.alarmTimer = Math.max(this.alarmTimer, STEALTH.alarmMin);
    if (!this.alarm) {
      this.alarm = true;
      this.alarmZone = zone;
      this.events.onAlarm(true, zone);
    }
  }

  /** Un garde a attrapé Johnny : il le raccompagne à la sortie la plus proche. */
  private caught(zone: StealthZoneDef, p: THREE.Vector3): void {
    let best = zone.entrances[0];
    for (const e of zone.entrances) if (Math.hypot(e.x - p.x, e.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z)) best = e;
    this.calmAll();
    this.zone = null;
    this.events.onCaught({ x: best.x + best.outX * 3.2, z: best.z + best.outZ * 3.2, facing: Math.atan2(best.outX, best.outZ) });
  }

  /** Tout le monde se calme (et l'alarme s'arrête). */
  calmAll(): void {
    for (const g of this.guards) g.calm();
    for (const c of this.cameras) {
      c.awareness = 0;
      c.alertTimer = 0;
    }
    if (this.alarm) {
      this.alarm = false;
      const was = this.alarmZone;
      this.alarmZone = null;
      this.events.onAlarm(false, was);
    }
    this.alarmTimer = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Jalon 5 : délits, ordres de Tony, horaires                           */
  /* ------------------------------------------------------------------ */

  /** Quelqu'un (garde, vendeur, caméra allumée) voit-il Johnny en ce moment ? */
  witnessed(): Observer | null {
    return this.observers.find((o) => o.active && o.seesJohnny && !(o instanceof SecurityCamera && o.disabled)) ?? null;
  }

  /**
   * Johnny commet un délit en `x, z` (vitrine découpée, porte forcée…). Vu par quelqu'un :
   * flagrant délit, alarme immédiate. Renvoie vrai s'il a été vu.
   */
  crime(x: number, z: number): boolean {
    const w = this.witnessed();
    if (!w) return false;
    w.awareness = 1;
    if (w instanceof SecurityCamera) w.alertTimer = STEALTH.alarmMin;
    const pos = w instanceof Guard ? w.pos : w.pos;
    this.events.onSpotted(pos.x, pos.z, w instanceof SecurityCamera);
    this.raiseAlarm(x, z, w.zone);
    return true;
  }

  /** Déclenche l'alarme d'une zone (capteurs, mauvais fil coupé…) sans témoin. */
  triggerAlarm(zoneId: string, x: number, z: number): void {
    const zone = STEALTH_ZONES.find((zz) => zz.id === zoneId);
    if (zone) this.raiseAlarm(x, z, zone);
  }

  /** Tony coupe les caméras situées à moins de `radius` m de `center`. Renvoie leur nombre. */
  disableCameras(center: THREE.Vector3, radius: number, seconds: number): number {
    let n = 0;
    for (const c of this.cameras) {
      if (Math.hypot(c.pos.x - center.x, c.pos.z - center.z) > radius) continue;
      c.disabledTimer = seconds;
      n++;
    }
    return n;
  }

  /** Diversion : les gardes présents d'une zone vont en `x, z` et regardent vers `look`. */
  distract(zoneId: string, x: number, z: number, look: number, seconds: number): number {
    let n = 0;
    for (const g of this.guards) {
      if (g.zone.id !== zoneId || !g.active || g.state === 'alert') continue;
      // Chacun se place un peu à côté de l'autre.
      g.distract(x + n * 1.1, z, look, seconds);
      n++;
    }
    return n;
  }

  /** Repérage : tous les gardes visibles à travers les murs pendant `seconds` secondes. */
  reveal(seconds: number): void {
    for (const g of this.guards) if (g.active) g.revealTimer = seconds;
  }

  /**
   * Boutique ouverte ou fermée : le vendeur est là ou non, le garde change de ronde. Tout le
   * monde reprend sa position de départ, calme.
   */
  setOpen(zoneId: string, open: boolean): void {
    for (const g of this.guards) {
      if (g.zone.id !== zoneId) continue;
      const present = !g.def.when || g.def.when === (open ? 'open' : 'closed');
      g.setActive(present);
      g.setRoute(open ? g.def.route : g.def.routeClosed ?? g.def.route);
    }
  }

  /** Ajoute un objet marquable à l'appareil photo. */
  addMarkable(id: string, name: string, pos: THREE.Vector3, size = 0.8): Markable {
    const m: Markable = { id, name, pos, marked: false, markBubble: new Bubble(this.scene, 'mark', 0.34), size };
    this.markables.push(m);
    return m;
  }

  /** Nom affiché dans le viseur et au marquage. */
  nameOf(a: Aimable): string {
    if (a instanceof Guard) return a.isVendor ? 'Vendeur' : `Garde ${a.def.name}`;
    if (a instanceof SecurityCamera) return 'Caméra';
    return a.name;
  }

  /* ------------------------------------------------------------------ */
  /* Appareil photo : viser et marquer                                   */
  /* ------------------------------------------------------------------ */

  /** Point visé sur un observateur (tête du garde, boîtier de la caméra). */
  private aimPoint(o: Aimable, out: THREE.Vector3): THREE.Vector3 {
    return o instanceof Guard ? out.set(o.renderPos.x, o.renderPos.y + 1.45, o.renderPos.z) : out.copy(o.pos);
  }

  /**
   * Ce qui est au centre du viseur (garde ou caméra), ou null. Tolérance angulaire
   * généreuse (c'est un jeu cartoon, pas un jeu de tir) mais il faut une vue dégagée.
   */
  aimed(origin: THREE.Vector3, dir: THREE.Vector3): Aimable | null {
    let best: Aimable | null = null;
    let bestScore = Infinity;
    const p = new THREE.Vector3();
    const all: Aimable[] = [...this.observers.filter((o) => o.active), ...this.markables];
    for (const o of all) {
      this.aimPoint(o, p);
      const to = p.clone().sub(origin);
      const dist = to.length();
      if (dist > 60 || dist < 0.5) continue;
      const ang = to.angleTo(dir);
      const tolerance = Math.atan2('size' in o ? o.size : 0.9, dist) + 0.02;
      if (ang > tolerance) continue;
      const self = o instanceof Guard ? o.collider : undefined;
      if (!this.clear(origin, p, self, 'size' in o ? o.size : 0.15)) continue;
      const score = ang / tolerance + dist * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return best;
  }

  /** Photo : marque ce qui est visé. Renvoie le nom de ce qui vient d'être marqué. */
  photo(origin: THREE.Vector3, dir: THREE.Vector3): { name: string; already: boolean } | null {
    const o = this.aimed(origin, dir);
    if (!o) return null;
    const already = o.marked;
    o.marked = true;
    return { name: this.nameOf(o), already };
  }

  /* ------------------------------------------------------------------ */
  /* Affichage                                                           */
  /* ------------------------------------------------------------------ */

  /** `johnny` = position de Johnny (pour afficher les cônes quand il s'approche d'une zone). */
  update(dt: number, alpha: number, johnny: THREE.Vector3): void {
    const night = THREE.MathUtils.smoothstep(NIGHT.value, 0.3, 0.7);
    // Verre de la lampe torche : gris le jour, lumineux la nuit.
    TORCH_LENS.color.setRGB(0.55 + 0.45 * night, 0.55 + 0.42 * night, 0.5 + 0.25 * night);
    const p = new THREE.Vector3();
    for (const o of this.observers) {
      const z = o.zone;
      const near = johnny.x > z.x0 - 18 && johnny.x < z.x1 + 18 && johnny.z > z.z0 - 18 && johnny.z < z.z1 + 18;
      const isGuard = o instanceof Guard;
      const off = !o.active || (!isGuard && o.disabled);
      const revealed = isGuard && o.revealTimer > 0;
      // Cônes : visibles près de la zone ; partout pour ce qui a été marqué ou révélé.
      o.cone.target = !off && (near || o.marked || revealed) ? 1 : 0;
      if (isGuard) o.update(dt, alpha);
      else o.update();
      const state = isGuard
        ? (o.state === 'alert' ? 'alert' : o.state === 'patrol' && o.awareness < STEALTH.suspicious ? 'calm' : 'suspicious')
        : o.state;
      const range = isGuard ? THREE.MathUtils.lerp(STEALTH.guard.rangeDay, STEALTH.guard.rangeNight, night) : STEALTH.camera.range;
      const halfFov = isGuard ? STEALTH.guard.halfFov : STEALTH.camera.halfFov;
      const ox = isGuard ? o.renderPos.x : o.pos.x;
      const oz = isGuard ? o.renderPos.z : o.pos.z;
      const facing = isGuard ? o.renderFacing : o.facing;
      // Une caméra en hauteur regarde vers le bas : son cône commence un peu devant le mur.
      const start = isGuard ? 0 : 0.6;
      o.cone.update(dt, ox + Math.sin(facing) * start, oz + Math.cos(facing) * start, facing, halfFov, range - start,
        state, isGuard ? 0.7 : 1.05, isGuard ? o.collider : undefined);

      // Bulle « ? » / « ! » et losange de marquage.
      const alerted = isGuard ? o.state === 'alert' : o.state === 'alert';
      o.bubble.setKind(alerted ? 'bang' : 'question');
      const head = isGuard ? p.set(o.renderPos.x, o.renderPos.y + 2.35, o.renderPos.z) : p.copy(o.pos).addScaledVector(UP, 0.75);
      const show = alerted || o.awareness > STEALTH.show || (isGuard && o.state !== 'patrol');
      o.bubble.update(dt, head, !off && show && (near || o.marked || revealed), alerted ? 1 : o.awareness, alerted ? this.fillAlert : this.fillCalm);
      head.y += show ? 0.62 : 0.15;
      o.markBubble.update(dt, head, !off && (o.marked || revealed) && !show, 0, this.fillCalm);
    }
    for (const m of this.markables) m.markBubble.update(dt, p.copy(m.pos).setY(m.pos.y + 0.55), m.marked, 0, this.fillCalm);
  }

  /** Points à afficher sur la mini-carte : gardes et caméras marqués. */
  markedOnMap(): { x: number; z: number; kind: 'guard' | 'camera' | 'item'; alert: boolean }[] {
    const out: { x: number; z: number; kind: 'guard' | 'camera' | 'item'; alert: boolean }[] = [];
    for (const g of this.guards) {
      if (g.active && (g.marked || g.revealTimer > 0)) out.push({ x: g.renderPos.x, z: g.renderPos.z, kind: 'guard', alert: g.state === 'alert' });
    }
    for (const c of this.cameras) if (c.marked && !c.disabled) out.push({ x: c.pos.x, z: c.pos.z, kind: 'camera', alert: c.state === 'alert' });
    for (const m of this.markables) if (m.marked) out.push({ x: m.pos.x, z: m.pos.z, kind: 'item', alert: false });
    return out;
  }
}

/* ------------------------------------------------------------------ */
/* Textures dessinées dans un canvas                                   */
/* ------------------------------------------------------------------ */

function privateSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffd23f';
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#1c1630';
  g.lineWidth = 12;
  g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#1c1630';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '64px Bungee, system-ui, sans-serif';
  g.fillText('PRIVÉ', 128, 70);
  g.font = '24px Righteous, system-ui, sans-serif';
  g.fillText('Livraisons uniquement', 128, 122);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function stripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffd23f';
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#1c1630';
  for (let x = -32; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 32, 0);
    g.lineTo(x + 16, 0);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
}
