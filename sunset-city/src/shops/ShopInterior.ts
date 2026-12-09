import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import type { ShopDef } from '../data/shops';
import type { PropDef } from '../missions/types';
import { storefrontLayout, type BuildingDef, type Facing } from '../world/Buildings';
import { Builder, Door, checkerTexture, glassBox, parquetTexture, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';

/**
 * L'intérieur d'une boutique ou d'un hall ouvert au public (jalon 15).
 *
 * Tout est construit dans le repère local du bâtiment, celui de `buildBuilding` : x le long de
 * la façade, z vers la rue (la façade est en z = +D/2). Une seule fonction (`toWorld`) passe au
 * repère monde : les façades au nord, au sud, à l'est ou à l'ouest marchent de la même façon.
 *
 *  - la coque : façade percée derrière la porte et les vitrines du bâtiment, murs, plafond,
 *    plafonniers, sol ;
 *  - la porte d'entrée, qui s'ouvre toute seule devant Johnny (boutique ouverte) ;
 *  - l'aménagement du thème (diner, barbier, laverie, hall d'hôtel…) et son commerçant.
 */

const FACING_ROT: Record<Facing, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

/** Hauteur du sol (le trottoir) et du plafond. */
const FLOOR = 0.15;
const CEIL = 4.45;
const WALL = 0.3;
const DOOR_H = 2.7;

/** Le commerçant : une silhouette simple qui respire et suit Johnny du regard. */
interface Clerk {
  root: THREE.Group;
  head: THREE.Group;
  /** Position monde (pour parler) et orientation de repos. */
  pos: THREE.Vector3;
  rest: number;
}

export class ShopInterior {
  readonly def: ShopDef;
  readonly bld: BuildingDef;
  readonly door: Door;
  /** Milieu de la porte, côté rue (monde), pour l'ouverture automatique et les invites. */
  readonly doorPos: THREE.Vector3;
  readonly clerk: Clerk;

  /** Le maçon en cours : la coque d'abord, puis le mobilier (deux lots séparés). */
  private b: Builder;
  /** Coque (murs, sol, porte) : toujours dessinée, elle cache le vide derrière les vitrines. */
  private readonly shell: Builder;
  /** Mobilier et commerçant : dessinés seulement quand Johnny est dans les parages. */
  private readonly furn: Builder;
  private readonly f: Furnishing;
  private readonly rot: number;
  private readonly cx: number;
  private readonly cz: number;
  /** Largeur (le long de la façade) et profondeur. */
  readonly W: number;
  readonly D: number;
  /** Bords intérieurs (repère local). */
  private readonly L: number;
  private readonly R: number;
  private readonly B: number;
  private readonly F: number;
  private readonly doorX: number;
  private readonly animated: ((dt: number, t: number) => void)[] = [];
  private t = 0;

  constructor(scene: THREE.Scene, physics: Physics, def: ShopDef, bld: BuildingDef) {
    this.def = def;
    this.bld = bld;
    this.rot = FACING_ROT[bld.facing];
    const sideways = bld.facing === 'E' || bld.facing === 'W';
    this.W = sideways ? bld.z1 - bld.z0 : bld.x1 - bld.x0;
    this.D = sideways ? bld.x1 - bld.x0 : bld.z1 - bld.z0;
    this.cx = (bld.x0 + bld.x1) / 2;
    this.cz = (bld.z0 + bld.z1) / 2;
    this.L = -this.W / 2 + WALL;
    this.R = this.W / 2 - WALL;
    this.B = -this.D / 2 + WALL;
    this.F = this.D / 2 - WALL;
    this.doorX = this.W < 11 ? this.W * 0.22 : 0;
    this.shell = new Builder(scene, physics, `boutique-${def.building}`);
    this.furn = new Builder(scene, physics, `boutique-${def.building}-mobilier`);
    this.f = new Furnishing(this.furn, FLOOR);

    this.b = this.shell;
    this.door = this.buildShell();
    this.doorPos = this.toWorld(this.doorX, this.D / 2 + 0.8, 0);
    this.buildFloor();
    this.b = this.furn;
    this.clerk = this.furnish();
    this.shell.finish();
    this.furn.finish();
    this.door.set(false, true);
  }

  /* ------------------------------------------------------------------ */
  /* Repères                                                             */
  /* ------------------------------------------------------------------ */

  /** Point du repère local → monde. */
  toWorld(lx: number, lz: number, y = 0): THREE.Vector3 {
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    return new THREE.Vector3(this.cx + lx * c + lz * s, y, this.cz - lx * s + lz * c);
  }

  /** Monde → repère local (x, z). */
  toLocal(p: THREE.Vector3): { x: number; z: number } {
    const dx = p.x - this.cx;
    const dz = p.z - this.cz;
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }

  /** Johnny est-il dans la salle ? */
  inside(p: THREE.Vector3): boolean {
    const l = this.toLocal(p);
    return l.x > this.L && l.x < this.R && l.z > this.B && l.z < this.F && p.y < CEIL;
  }

  /** Boîte du repère local (alignée sur les axes : le bâtiment est tourné d'un quart de tour). */
  private blk(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material, collide = true): void {
    const a = this.toWorld(x0, z0);
    const c = this.toWorld(x1, z1);
    this.b.block(Math.min(a.x, c.x), Math.max(a.x, c.x), y0, y1, Math.min(a.z, c.z), Math.max(a.z, c.z), mat, collide);
  }

  /** Collision seule, en boîte du repère local. */
  private solid(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    const a = this.toWorld(x0, z0);
    const c = this.toWorld(x1, z1);
    this.b.physics.addStaticBox(
      { x: (a.x + c.x) / 2, y: (y0 + y1) / 2, z: (a.z + c.z) / 2 },
      { x: Math.abs(c.x - a.x) / 2, y: (y1 - y0) / 2, z: Math.abs(c.z - a.z) / 2 },
    );
  }

  /** Pose un objet construit au repère local (rot 0 = tourné vers la rue), fusionné ou animé. */
  private put(obj: THREE.Object3D, x: number, z: number, rot = 0, y = FLOOR, dynamic = false): THREE.Object3D {
    obj.position.copy(this.toWorld(x, z, y));
    obj.rotation.y = this.rot + rot;
    if (dynamic) this.b.root.add(obj);
    else this.b.static(obj);
    return obj;
  }

  /** Un meuble du catalogue partagé (`Furnishing`), au repère local. */
  private prop(kind: PropDef['kind'], x: number, z: number, rot = 0, extra: Partial<PropDef> = {}): void {
    const w = this.toWorld(x, z);
    this.f.prop({ kind, x: w.x, z: w.z, rot: this.rot + rot, ...extra });
  }

  private mat(color: string, glow = 0.28): THREE.MeshToonMaterial {
    return this.b.mat(color, glow);
  }

  /** Petite boîte dans un groupe (repère du groupe). */
  private bx(g: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, glow = 0.28): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(color, glow));
    m.position.set(x, y, z);
    g.add(m);
    return m;
  }

  private cyl(g: THREE.Object3D, r: number, h: number, color: string, x: number, y: number, z: number, glow = 0.28, seg = 12): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), this.mat(color, glow));
    m.position.set(x, y, z);
    g.add(m);
    return m;
  }

  /* ------------------------------------------------------------------ */
  /* Coque                                                               */
  /* ------------------------------------------------------------------ */

  private buildShell(): Door {
    const { bld, def, W, D } = this;
    const top = bld.interior!;
    const outer = toon(bld.color);
    const wall = this.mat(def.walls, 0.3);
    const trim = this.mat(def.trim, 0.35);
    const sf = storefrontLayout(bld);
    // La vitrine en repère local (mêmes calculs que `addStorefront`).
    const dl = this.doorX - sf.door.width / 2;
    const dr = this.doorX + sf.door.width / 2;
    const windows: [number, number][] = [[-W / 2 + 0.5, dl - 0.25], [dr + 0.25, W / 2 - 0.5]];
    const front = D / 2;

    // --- Façade percée (peau extérieure + mur intérieur) --------------------------------------
    for (const [mat, d0, d1] of [[outer, 0, 0.06], [wall, 0.06, WALL]] as const) {
      const za = front - d1;
      const zb = front - d0;
      const cuts = [...windows.filter(([a, c]) => c - a >= 0.8).map(([a, c]) => ({ a, c, y0: sf.y0, y1: sf.y1 })),
        { a: dl, c: dr, y0: 0, y1: DOOR_H }].sort((p, q) => p.a - q.a);
      let x = -W / 2;
      for (const cut of cuts) {
        if (cut.a > x) this.blk(x, cut.a, 0, top, za, zb, mat, false);
        this.blk(cut.a, cut.c, 0, cut.y0, za, zb, mat, false);
        this.blk(cut.a, cut.c, cut.y1, top, za, zb, mat, false);
        x = cut.c;
      }
      if (x < W / 2) this.blk(x, W / 2, 0, top, za, zb, mat, false);
    }
    // Collisions de la façade : tout sauf la porte (les vitres arrêtent Johnny).
    this.solid(-W / 2, dl, 0, top, front - WALL, front);
    this.solid(dr, W / 2, 0, top, front - WALL, front);
    this.solid(dl, dr, DOOR_H, top, front - WALL, front);
    // Rebord intérieur des vitrines.
    for (const [a, c] of windows) if (c - a >= 0.8) this.blk(a, c, 0, sf.y0, front - WALL - 0.4, front - WALL, trim);

    // --- Murs arrière et latéraux, plafond ---------------------------------------------------
    // Peau extérieure à la couleur du bâtiment (vue de la ruelle), mur de la salle dedans.
    const sk = 0.06;
    this.blk(-W / 2, W / 2, 0, top, -D / 2, -D / 2 + sk, outer, false);
    this.blk(-W / 2, -W / 2 + sk, 0, top, -D / 2 + sk, front - WALL, outer, false);
    this.blk(W / 2 - sk, W / 2, 0, top, -D / 2 + sk, front - WALL, outer, false);
    this.blk(-W / 2 + sk, W / 2 - sk, 0, top, -D / 2 + sk, -D / 2 + WALL, wall, false);
    this.blk(-W / 2 + sk, -W / 2 + WALL, 0, top, -D / 2 + WALL, front - WALL, wall, false);
    this.blk(W / 2 - WALL, W / 2 - sk, 0, top, -D / 2 + WALL, front - WALL, wall, false);
    this.solid(-W / 2, W / 2, 0, top, -D / 2, -D / 2 + WALL);
    this.solid(-W / 2, -W / 2 + WALL, 0, top, -D / 2 + WALL, front - WALL);
    this.solid(W / 2 - WALL, W / 2, 0, top, -D / 2 + WALL, front - WALL);
    this.blk(this.L, this.R, CEIL, top, this.B, this.F, this.mat('#f6eedc', 0.35), false);
    // Plinthes et corniche à la couleur des boiseries.
    for (const [x0, x1, z0, z1] of [[this.L, this.R, this.B, this.B + 0.05], [this.L, this.L + 0.05, this.B, this.F], [this.R - 0.05, this.R, this.B, this.F]]) {
      this.blk(x0, x1, FLOOR, FLOOR + 0.18, z0, z1, trim, false);
      this.blk(x0, x1, CEIL - 0.22, CEIL, z0, z1, trim, false);
    }

    // --- Plafonniers ---------------------------------------------------------------------------
    const disc = new THREE.CircleGeometry(0.32, 20).rotateX(Math.PI / 2);
    const nx = Math.max(1, Math.round((this.R - this.L) / 6));
    const nz = Math.max(2, Math.round((this.F - this.B) / 4.5));
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const x = this.L + ((i + 0.5) * (this.R - this.L)) / nx;
        const z = this.B + ((k + 0.5) * (this.F - this.B)) / nz;
        const p = this.toWorld(x, z, CEIL - 0.075);
        const lamp = new THREE.Mesh(disc, this.b.lampMat);
        lamp.position.copy(p);
        this.b.static(lamp);
        this.blk(x - 0.45, x + 0.45, CEIL - 0.07, CEIL, z - 0.45, z + 0.45, trim, false);
      }
    }

    // --- La porte d'entrée : un vantail vitré qui s'ouvre vers l'intérieur ------------------
    const frame = new THREE.Group();
    frame.position.copy(this.toWorld(dl, front - WALL / 2, FLOOR));
    frame.rotation.y = this.rot;
    this.b.root.add(frame);
    const leaf = new THREE.Group();
    const h = DOOR_H - FLOOR;
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(sf.door.width - 0.04, h - 0.02, 0.08), this.mat(def.trim, 0.3)));
    const pane = glassBox(sf.door.width - 0.4, h * 0.5, 0.1);
    pane.position.y = h * 0.12;
    leaf.add(pane);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.2), toon('#d9dde6'));
    bar.position.set(sf.door.width / 2 - 0.22, -0.1, 0);
    leaf.add(bar);
    const dc = this.toWorld(this.doorX, front - WALL / 2);
    const sideways = bld.facing === 'E' || bld.facing === 'W';
    const collider = this.b.physics.addStaticBox({ x: dc.x, y: DOOR_H / 2, z: dc.z },
      sideways ? { x: 0.12, y: DOOR_H / 2, z: sf.door.width / 2 } : { x: sf.door.width / 2, y: DOOR_H / 2, z: 0.12 });
    // Panonceau « OUVERT / FERMÉ » derrière la vitre (texte des heures).
    const hours = def.hours ? `${def.hours[0]} H - ${def.hours[1] % 24} H` : 'JOUR & NUIT';
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3), new THREE.MeshBasicMaterial({ map: textTexture(hours, '#ffffff', def.trim, 256, 128) }));
    plate.position.set(0, h * 0.02, 0.07);
    leaf.add(plate);
    return new Door(frame, new THREE.Vector3(0, 0, 0), sf.door.width, h, (Math.PI / 2) * 0.92, leaf, collider);
  }

  private buildFloor(): void {
    const style = this.def.floor;
    const w = this.R - this.L;
    const d = this.F - this.B;
    let mat: THREE.Material;
    if (style === 'damier' || style === 'parquet') {
      const tex = style === 'damier' ? checkerTexture('#f3e6cc', '#2b2440') : parquetTexture();
      // Les textures sont dans le repère du plan, qu'on tourne avec le bâtiment.
      tex.repeat.set(w / (style === 'damier' ? 1.2 : 1.1), d / (style === 'damier' ? 1.2 : 1.1));
      mat = this.b.mat('#ffffff', 0.22, tex);
    } else {
      mat = this.mat(style === 'moquette' ? (this.def.theme === 'cinema' ? '#5a1f33' : '#7a2b44') : '#a49c8e', 0.22);
    }
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
    this.put(plane, (this.L + this.R) / 2, (this.B + this.F) / 2, 0, FLOOR + 0.006, true);
  }

  /* ------------------------------------------------------------------ */
  /* Le commerçant                                                       */
  /* ------------------------------------------------------------------ */

  private makeClerk(x: number, z: number, rot = 0): Clerk {
    const { suit } = this.def.clerk;
    const g = new THREE.Group();
    const skins = ['#f1c7a5', '#c68a62', '#e0ac85', '#8d5a3b', '#f6d4b8'];
    const skin = skins[this.def.building.length % skins.length];
    const hair = ['#2a1a14', '#5b3a29', '#c98a3a', '#1c1630', '#8a8a8a'][this.def.building.charCodeAt(0) % 5];
    for (const s of [-1, 1]) this.bx(g, 0.18, 0.9, 0.2, '#2c3a46', s * 0.12, 0.45, 0);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.75, 12), this.mat(suit, 0.3));
    body.position.y = 1.27;
    g.add(body);
    // Tablier (blanc) ou chemise, et nœud papillon.
    this.bx(g, 0.4, 0.55, 0.05, suit === '#ffffff' ? '#e8e0cf' : '#f6eedc', 0, 1.25, 0.27);
    this.bx(g, 0.16, 0.07, 0.04, '#1c1630', 0, 1.58, 0.3);
    for (const s of [-1, 1]) {
      const arm = this.bx(g, 0.12, 0.62, 0.14, suit, s * 0.34, 1.25, 0.02);
      arm.rotation.z = s * 0.12;
      this.bx(g, 0.11, 0.11, 0.11, skin, s * 0.37, 0.92, 0.04);
    }
    const head = new THREE.Group();
    head.position.y = 1.86;
    g.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), this.mat(skin, 0.3));
    face.scale.set(1, 1.1, 1);
    head.add(face);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(hair, 0.25));
    hairCap.position.set(0, 0.04, -0.02);
    head.add(hairCap);
    for (const s of [-1, 1]) this.bx(head, 0.04, 0.05, 0.02, '#1c1630', s * 0.07, 0.03, 0.19, 0.1);
    this.bx(head, 0.1, 0.025, 0.02, '#8a3a3a', 0, -0.08, 0.19, 0.1);
    this.put(g, x, z, rot, FLOOR, true);
    // Hauteur de la tête et ses yeux : le regard part de là.
    return { root: g, head, pos: g.position.clone(), rest: g.rotation.y };
  }

  /** Tourne la tête du commerçant vers Johnny (s'il est dans la salle) et le fait respirer. */
  update(dt: number, player: THREE.Vector3 | null): void {
    this.t += dt;
    this.door.update(dt);
    for (const a of this.animated) a(dt, this.t);
    const c = this.clerk;
    c.root.scale.y = 1 + Math.sin(this.t * 2.2 + this.cx) * 0.012;
    let yaw = 0;
    if (player && c.pos.distanceTo(player) < 9) {
      const a = Math.atan2(player.x - c.pos.x, player.z - c.pos.z) - c.rest;
      yaw = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1);
    }
    c.head.rotation.y += (yaw - c.head.rotation.y) * (1 - Math.exp(-5 * dt));
  }

  /** Lumière : salle allumée (ouvert) ou en veilleuse (fermé). */
  setLit(on: boolean): void {
    this.shell.setLevel(on);
    this.furn.setLevel(on);
  }

  /** Montre ou cache le mobilier (de loin, on ne voit que la salle à travers la vitrine). */
  setDetail(on: boolean): void {
    this.furn.root.visible = on;
  }

  /* ------------------------------------------------------------------ */
  /* Mobilier commun                                                     */
  /* ------------------------------------------------------------------ */

  /** Étagère murale garnie : `item` dessine un article (repère de l'étagère, sur une planche). */
  private goods(x: number, z: number, rot: number, len: number, wood: string,
    item: (g: THREE.Group, x: number, y: number, i: number) => void, rows = 4, step = 0.32): void {
    const g = new THREE.Group();
    const H = 0.6 * rows + 0.1;
    this.bx(g, len, H, 0.05, wood, 0, H / 2, -0.2);
    for (let r = 0; r <= rows; r++) this.bx(g, len, 0.05, 0.42, wood, 0, 0.05 + r * 0.6, 0);
    for (const s of [-1, 1]) this.bx(g, 0.05, H, 0.42, wood, s * len / 2, H / 2, 0);
    for (let r = 0; r < rows; r++) {
      const n = Math.floor((len - 0.2) / step);
      for (let i = 0; i < n; i++) item(g, -len / 2 + 0.1 + step / 2 + i * step, 0.075 + r * 0.6, i * 7 + r * 3);
    }
    this.put(g, x, z, rot);
    this.solidRot(x, z, rot, len, 0.46, H);
  }

  /** Collision d'un meuble de longueur `len` posé le long d'un mur (rot multiple de π/2). */
  private solidRot(x: number, z: number, rot: number, len: number, depth: number, h: number): void {
    const along = Math.abs(Math.sin(rot)) > 0.5;
    const hx = along ? depth / 2 : len / 2;
    const hz = along ? len / 2 : depth / 2;
    this.solid(x - hx, x + hx, FLOOR, FLOOR + h, z - hz, z + hz);
  }

  /** Comptoir de service (face vers la rue) avec caisse, et le commerçant derrière. */
  private counter(x: number, z: number, len: number, color: string, register = true): Clerk {
    this.prop('counter', x, z, 0, { length: len, color });
    if (register) this.prop('register', x + len / 2 - 0.5, z);
    return this.makeClerk(x - Math.min(0.8, len / 4), z - 0.85);
  }

  private stool(x: number, z: number, seat: string): void {
    const g = new THREE.Group();
    this.cyl(g, 0.05, 0.72, '#d9dde6', 0, 0.36, 0, 0.35, 8);
    this.cyl(g, 0.22, 0.04, '#d9dde6', 0, 0.02, 0, 0.35, 12);
    this.cyl(g, 0.22, 0.12, seat, 0, 0.76, 0, 0.32, 14);
    this.put(g, x, z);
  }

  /** Table ronde (café, diner) et ses chaises. */
  private roundTable(x: number, z: number, top: string, chairs: number): void {
    const g = new THREE.Group();
    this.cyl(g, 0.45, 0.05, top, 0, 0.76, 0, 0.32, 18);
    this.cyl(g, 0.05, 0.74, '#3a3346', 0, 0.37, 0, 0.3, 8);
    this.cyl(g, 0.25, 0.03, '#3a3346', 0, 0.015, 0, 0.3, 12);
    for (let i = 0; i < chairs; i++) {
      const a = (i / chairs) * Math.PI * 2 + 0.4;
      const c = new THREE.Group();
      this.bx(c, 0.42, 0.05, 0.42, '#5b3a29', 0, 0.46, 0);
      this.bx(c, 0.42, 0.5, 0.05, '#5b3a29', 0, 0.72, -0.2);
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) this.bx(c, 0.04, 0.46, 0.04, '#3a2a20', lx, 0.23, lz);
      c.position.set(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78);
      c.rotation.y = a + Math.PI;
      g.add(c);
    }
    this.put(g, x, z);
    this.solid(x - 0.5, x + 0.5, FLOOR, FLOOR + 0.8, z - 0.5, z + 0.5);
  }

  /** Banc (laverie, cordonnier, salle d'attente). */
  private bench(x: number, z: number, rot: number, len: number, color: string): void {
    const g = new THREE.Group();
    this.bx(g, len, 0.08, 0.45, color, 0, 0.46, 0);
    this.bx(g, len, 0.45, 0.06, color, 0, 0.75, -0.2);
    for (const s of [-1, 1]) this.bx(g, 0.06, 0.44, 0.4, '#3a3346', s * (len / 2 - 0.1), 0.22, 0);
    this.put(g, x, z, rot);
    this.solidRot(x, z, rot, len, 0.5, 0.9);
  }

  /** Affiche au mur (le mur derrière elle), tournée vers la salle. */
  private poster(x: number, z: number, rot: number, text: string, color: string): void {
    this.prop('poster', x, z, rot, { text, color });
  }

  /** Grand miroir mural. */
  private mirror(x: number, z: number, rot: number, w: number, frame: string): void {
    const g = new THREE.Group();
    this.bx(g, w + 0.16, 1.5, 0.05, frame, 0, 1.75, 0);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.34), new THREE.MeshBasicMaterial({ color: '#bfe3ef' }));
    glass.position.set(0, 1.75, 0.03);
    g.add(glass);
    for (let i = 0; i < 3; i++) {
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.9), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
      glint.position.set(-w / 3 + i * 0.16, 1.8, 0.035);
      glint.rotation.z = 0.5;
      g.add(glint);
    }
    this.put(g, x, z, rot);
  }

  /* ------------------------------------------------------------------ */
  /* Les thèmes                                                          */
  /* ------------------------------------------------------------------ */

  private furnish(): Clerk {
    switch (this.def.theme) {
      case 'diner': return this.diner();
      case 'cafe': return this.cafe();
      case 'bakery': return this.bakery();
      case 'barber': return this.barber();
      case 'tailor': return this.tailor();
      case 'laundromat': return this.laundromat();
      case 'pharmacy': return this.pharmacy();
      case 'hardware': return this.hardware();
      case 'shoes': return this.shoes();
      case 'radio': return this.radio();
      case 'hotel': return this.hotel();
      case 'motel': return this.motel();
      case 'gazette': return this.gazette();
      case 'cinema': return this.cinema();
    }
  }

  private diner(): Clerk {
    const { L, R, B, F } = this;
    // Long comptoir chromé au fond, tabourets rouges, banquettes le long du mur gauche.
    const len = R - L - 3.2;
    const cz = B + 2.2;
    const clerk = this.counter(L + 0.6 + len / 2 + 1.6, cz, len, '#2ec4b6');
    for (let x = L + 2.6; x < L + 1.6 + len; x += 1.1) this.stool(x, cz + 0.85, '#e8364f');
    // Vitrine à tartes sur le comptoir, percolateur derrière.
    const pie = new THREE.Group();
    this.bx(pie, 0.9, 0.05, 0.6, '#d9dde6', 0, 0.02, 0, 0.35);
    for (let i = 0; i < 3; i++) {
      this.cyl(pie, 0.18, 0.08, '#e0a45a', -0.28 + i * 0.28, 0.1, 0, 0.35, 14);
      this.cyl(pie, 0.16, 0.02, i === 1 ? '#c7604a' : '#f6eedc', -0.28 + i * 0.28, 0.15, 0, 0.35, 14);
    }
    const dome = glassBox(0.95, 0.4, 0.62);
    dome.position.y = 0.25;
    pie.add(dome);
    this.put(pie, L + 2.4, cz, 0, FLOOR + 1.06, true);
    this.goods(L + 1.6 + len / 2, B + 0.25, 0, Math.min(len, 6), '#2ec4b6', (g, x, y, i) => {
      if (i % 3 === 0) this.cyl(g, 0.07, 0.2, '#f6eedc', x, y + 0.1, 0, 0.3, 8);
      else this.cyl(g, 0.06, 0.14, ['#ff4f9a', '#ffe08a', '#2ec4b6'][i % 3], x, y + 0.07, 0, 0.3, 8);
    }, 2, 0.26);
    // Banquettes : des boxes face à face, table entre les deux.
    for (let z = cz + 2.6; z < F - 1.4; z += 2.6) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        this.bx(g, 1.3, 0.46, 0.55, '#e8364f', 0, 0.23, s * 0.85);
        this.bx(g, 1.3, 0.7, 0.18, '#e8364f', 0, 0.7, s * 1.08);
      }
      this.bx(g, 1.1, 0.05, 0.8, '#f6eedc', 0, 0.76, 0, 0.32);
      this.bx(g, 0.08, 0.74, 0.08, '#d9dde6', 0, 0.37, 0, 0.35);
      this.put(g, L + 0.75, z);
      this.solid(L, L + 1.4, FLOOR, FLOOR + 1, z - 1.2, z + 1.2);
    }
    // Juke-box, enseigne néon.
    const jb = new THREE.Group();
    this.bx(jb, 0.9, 1.2, 0.6, '#c7604a', 0, 0.6, 0);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0), this.mat('#ffe08a', 0.7));
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 1.2;
    jb.add(arch);
    this.bx(jb, 0.6, 0.5, 0.02, '#7ff0ff', 0, 0.85, 0.31, 0.8);
    for (let i = 0; i < 5; i++) this.bx(jb, 0.06, 0.45, 0.02, ['#ff4f9a', '#ffe08a', '#2ec4b6', '#ff8c42', '#7ff0ff'][i], -0.3 + i * 0.15, 0.3, 0.31, 0.9);
    this.put(jb, R - 0.5, F - 2, -Math.PI / 2);
    this.solid(R - 0.8, R, FLOOR, FLOOR + 1.6, F - 2.5, F - 1.5);
    this.poster(R - 0.02, cz + 2.5, -Math.PI / 2, 'PIE & COFFEE 25¢', '#ff4f9a');
    this.prop('plant', R - 0.5, F - 0.6);
    return clerk;
  }

  private cafe(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.0;
    const clerk = this.counter(0, cz, R - L - 2.4, '#5b3a29');
    // Machine à espresso chromée sur le comptoir.
    const esp = new THREE.Group();
    this.bx(esp, 0.8, 0.5, 0.45, '#d9dde6', 0, 0.25, 0, 0.4);
    this.bx(esp, 0.82, 0.08, 0.47, '#c7604a', 0, 0.54, 0, 0.35);
    const eagle = this.cyl(esp, 0.12, 0.3, '#e8b931', 0, 0.72, 0, 0.45, 12);
    eagle.scale.set(1, 1, 1);
    for (const s of [-1, 1]) this.bx(esp, 0.06, 0.12, 0.06, '#3a3346', s * 0.2, 0.1, 0.25, 0.3);
    this.put(esp, -1.2, cz, 0, FLOOR + 1.06, true);
    // Bouteilles et tasses derrière.
    this.goods(0, B + 0.25, 0, R - L - 1.5, '#5b3a29', (g, x, y, i) => {
      if (i % 2) this.cyl(g, 0.05, 0.3, ['#3f8f4e', '#7a2b44', '#c9a227'][i % 3], x, y + 0.15, 0, 0.35, 8);
      else this.cyl(g, 0.06, 0.08, '#f6eedc', x, y + 0.04, 0, 0.3, 10);
    }, 3, 0.22);
    for (const [x, z] of [[L + 1.4, cz + 2.6], [R - 1.4, cz + 2.6], [L + 1.4, cz + 5.2], [R - 1.4, cz + 5.2], [L + 1.4, F - 1.4]]) {
      if (z < F - 1) this.roundTable(x, z, '#f6eedc', 2);
    }
    this.poster(L + 0.02, cz + 3.9, Math.PI / 2, 'NAPOLI', '#3fae6a');
    this.poster(R - 0.02, cz + 3.9, -Math.PI / 2, 'ESPRESSO', '#c7604a');
    this.prop('plant', R - 0.5, F - 0.6);
    this.prop('plant', L + 0.5, B + 1.0);
    return clerk;
  }

  private bakery(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 3.0;
    // Vitrine réfrigérée (verre) en guise de comptoir, garnie de gâteaux.
    const len = R - L - 2;
    const vc = new THREE.Group();
    this.bx(vc, len, 0.8, 0.8, '#f6eedc', 0, 0.4, 0, 0.3);
    this.bx(vc, len, 0.05, 0.8, '#c7604a', 0, 0.82, 0, 0.35);
    const glass = glassBox(len, 0.45, 0.78);
    glass.position.y = 1.07;
    vc.add(glass);
    for (let i = 0; i < Math.floor(len / 0.45); i++) {
      const x = -len / 2 + 0.3 + i * 0.45;
      this.cyl(vc, 0.15, 0.14, ['#f3c6d4', '#8a5a3c', '#ffe08a', '#f6eedc'][i % 4], x, 0.92, (i % 2) * 0.2 - 0.1, 0.35, 14);
    }
    this.put(vc, 0, cz);
    this.solid(-len / 2, len / 2, FLOOR, FLOOR + 1.3, cz - 0.4, cz + 0.4);
    this.prop('register', len / 2 - 0.5, cz);
    const clerk = this.makeClerk(-0.6, cz - 0.9);
    // Paniers de pains et de baguettes au fond.
    this.goods(0, B + 0.25, 0, R - L - 1.4, '#8a5a3c', (g, x, y, i) => {
      if (i % 3 === 0) {
        const bag = this.cyl(g, 0.04, 0.5, '#e0a45a', x, y + 0.18, 0, 0.35, 8);
        bag.rotation.z = 0.25;
      } else {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.mat(i % 2 ? '#c98a3a' : '#e0a45a', 0.35));
        loaf.scale.set(1.4, 0.8, 1);
        loaf.position.set(x, y + 0.08, 0);
        g.add(loaf);
      }
    }, 3, 0.28);
    this.roundTable(L + 1.3, F - 1.5, '#f6eedc', 2);
    this.poster(R - 0.02, F - 2, -Math.PI / 2, 'CROISSANTS', '#c7604a');
    this.prop('crate', R - 0.7, cz + 1.8, 0.2, { color: '#c98a3a' });
    return clerk;
  }

  private barber(): Clerk {
    const { L, R, B, F } = this;
    // Trois fauteuils face au mur de droite (miroirs), banc d'attente à gauche.
    for (let i = 0; i < 3; i++) {
      const z = B + 1.6 + i * 2.2;
      if (z > F - 1.2) break;
      const ch = new THREE.Group();
      this.cyl(ch, 0.3, 0.08, '#d9dde6', 0, 0.04, 0, 0.35, 14);
      this.cyl(ch, 0.07, 0.4, '#d9dde6', 0, 0.28, 0, 0.35, 8);
      this.bx(ch, 0.7, 0.18, 0.65, '#c7604a', 0, 0.55, 0);
      this.bx(ch, 0.7, 0.75, 0.15, '#c7604a', 0, 1.0, -0.3);
      this.bx(ch, 0.4, 0.2, 0.12, '#f6eedc', 0, 1.45, -0.32, 0.3);
      for (const s of [-1, 1]) this.bx(ch, 0.1, 0.12, 0.6, '#d9dde6', s * 0.38, 0.8, 0, 0.35);
      this.bx(ch, 0.5, 0.06, 0.25, '#d9dde6', 0, 0.2, 0.45, 0.35);
      this.put(ch, R - 1.4, z, Math.PI / 2);
      this.solid(R - 1.8, R - 1.0, FLOOR, FLOOR + 1.3, z - 0.4, z + 0.4);
      this.mirror(R - 0.02, z, -Math.PI / 2, 1.0, '#e8b931');
      // Tablette avec flacons sous le miroir.
      const shelf = new THREE.Group();
      this.bx(shelf, 1.2, 0.05, 0.3, '#f6eedc', 0, 0.95, 0, 0.3);
      for (let k = 0; k < 4; k++) this.cyl(shelf, 0.04, 0.2, ['#3fae6a', '#7ff0ff', '#ff4f9a', '#e8b931'][k], -0.4 + k * 0.25, 1.08, 0, 0.4, 8);
      this.put(shelf, R - 0.2, z, -Math.PI / 2);
    }
    this.bench(L + 0.4, (B + F) / 2, Math.PI / 2, Math.min(3, F - B - 3), '#3a6ea5');
    this.poster(L + 0.02, B + 1.2, Math.PI / 2, 'BARBER', '#3a6ea5');
    this.prop('plant', L + 0.5, F - 0.6);
    // Le barbier, debout près du premier fauteuil.
    return this.makeClerk(R - 2.3, B + 1.6, Math.PI / 2);
  }

  private tailor(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(0, cz, Math.min(3.2, R - L - 2), '#2d2366');
    // Rouleaux de tissu au fond.
    this.goods(0, B + 0.25, 0, R - L - 1, '#5b3a29', (g, x, y, i) => {
      const roll = this.cyl(g, 0.11, 0.38, ['#2d2366', '#7a2b44', '#c9b48a', '#2b5f4a', '#8a8a8a', '#1c1630'][i % 6], x, y + 0.11, 0, 0.3, 10);
      roll.rotation.x = Math.PI / 2;
    }, 3, 0.26);
    // Mannequins en costume.
    const suits = ['#1c1630', '#2d2366', '#7a2b44', '#c9b48a'];
    let k = 0;
    for (let z = cz + 2.2; z < F - 1.2 && k < 4; z += 2.2) {
      for (const x of [L + 0.9, R - 0.9]) {
        if (k >= 4) break;
        const m = new THREE.Group();
        this.cyl(m, 0.25, 0.04, '#3a3346', 0, 0.02, 0, 0.3);
        this.cyl(m, 0.03, 0.9, '#3a3346', 0, 0.45, 0, 0.3, 6);
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.75, 12), this.mat(suits[k], 0.3));
        torso.position.y = 1.25;
        m.add(torso);
        this.bx(m, 0.14, 0.4, 0.05, '#f6eedc', 0, 1.35, 0.21, 0.3);
        this.bx(m, 0.08, 0.3, 0.04, '#e8364f', 0, 1.3, 0.24, 0.3);
        this.cyl(m, 0.06, 0.18, '#e9d9c0', 0, 1.7, 0, 0.3, 8);
        this.put(m, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
        this.solid(x - 0.3, x + 0.3, FLOOR, FLOOR + 1.8, z - 0.3, z + 0.3);
        k++;
      }
    }
    this.mirror(L + 0.02, F - 1.6, Math.PI / 2, 0.9, '#c9a227');
    this.prop('rug', 0, cz + 2.6, 0, { length: 2.2, color: '#2d2366' });
    return clerk;
  }

  private laundromat(): Clerk {
    const { L, R, B, F } = this;
    // Rangées de machines à laver le long des deux murs.
    const washer = (x: number, z: number, rot: number, color: string) => {
      const g = new THREE.Group();
      this.bx(g, 0.75, 1.0, 0.7, color, 0, 0.5, 0, 0.32);
      const door = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 18), this.mat('#d9dde6', 0.4));
      door.position.set(0, 0.55, 0.36);
      g.add(door);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), this.mat('#7ab8d6', 0.5));
      glass.position.set(0, 0.55, 0.355);
      g.add(glass);
      this.bx(g, 0.6, 0.12, 0.05, '#3a3346', 0, 0.92, 0.33, 0.3);
      this.put(g, x, z, rot);
      // Le linge qui tourne derrière le hublot.
      const tumble = new THREE.Mesh(new THREE.CircleGeometry(0.16, 6), this.mat(['#ff4f9a', '#ffe08a', '#2ec4b6'][Math.abs(Math.round(z)) % 3], 0.5));
      tumble.position.set(0, 0.55, 0.358);
      const holder = new THREE.Group();
      holder.add(tumble);
      this.put(holder, x, z, rot, FLOOR, true);
      tumble.position.set(0, 0.55, 0.36);
      this.animated.push((dt) => (tumble.rotation.z += dt * 6));
    };
    let i = 0;
    let last = B + 0.8;
    for (let z = B + 1.2; z < F - 1.6; z += 0.85, i++) {
      washer(L + 0.4, z, Math.PI / 2, '#f6f1ea');
      washer(R - 0.4, z, -Math.PI / 2, i % 4 === 3 ? '#e0d6c4' : '#f6f1ea');
      last = z + 0.4;
    }
    this.solid(L, L + 0.8, FLOOR, FLOOR + 1, B + 0.8, last);
    this.solid(R - 0.8, R, FLOOR, FLOOR + 1, B + 0.8, last);
    // Bancs et table à plier au milieu, la gérante au fond.
    this.bench(0, B + 4.2, 0, 2.4, '#2ec4b6');
    this.prop('table', 0, B + 6.2, 0, { length: 2.0, color: '#f6f1ea' });
    this.poster(0, B + 0.02, 0, 'LAVAGE 25¢', '#2ec4b6');
    return this.makeClerk(-1.2, B + 1.6);
  }

  private pharmacy(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(0, cz, R - L - 3, '#f6f1ea');
    const boxes = (g: THREE.Group, x: number, y: number, i: number) => {
      const h = 0.18 + (i % 3) * 0.05;
      this.bx(g, 0.2, h, 0.16, ['#e8364f', '#ffffff', '#2ec4b6', '#ffe08a', '#7ab8d6'][i % 5], x, y + h / 2, 0, 0.32);
    };
    this.goods(0, B + 0.25, 0, R - L - 1, '#f6f1ea', boxes, 4, 0.26);
    for (const side of [-1, 1]) {
      for (let z = cz + 1.8; z < F - 2.4; z += 2.6) this.goods(side * (this.R - 0.25), z + 1.1, side * -Math.PI / 2, 2.4, '#f6f1ea', boxes, 3, 0.26);
    }
    // Comptoir à soda (milk-shakes) : trois tabourets.
    for (let k = 0; k < 3; k++) this.stool(-1 + k * 1.0, cz + 0.85, '#e8364f');
    this.poster(0, F - 0.4, Math.PI, 'SODA FOUNTAIN', '#e8364f');
    return clerk;
  }

  private hardware(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(L + 2.6, cz, 3.2, '#2c3a46');
    const tools = (g: THREE.Group, x: number, y: number, i: number) => {
      if (i % 4 === 0) {
        this.cyl(g, 0.1, 0.18, ['#e8364f', '#3fae6a', '#2b7fa3'][i % 3], x, y + 0.09, 0, 0.32, 10);
      } else if (i % 4 === 1) {
        this.bx(g, 0.22, 0.14, 0.18, '#c9a227', x, y + 0.07, 0, 0.32);
      } else {
        this.bx(g, 0.05, 0.3, 0.05, '#8a5a3c', x, y + 0.15, 0, 0.3);
        this.bx(g, 0.16, 0.06, 0.05, '#8d909a', x, y + 0.3, 0, 0.35);
      }
    };
    this.goods(0, B + 0.25, 0, R - L - 1, '#8a5a3c', tools, 4, 0.3);
    // Deux gondoles au milieu, dos à dos.
    for (const x of [3.2, 6.6]) {
      if (x > R - 1.5) continue;
      for (const s of [-1, 1]) this.goods(x + s * 0.24, (cz + F) / 2 + 0.6, s > 0 ? Math.PI / 2 : -Math.PI / 2, F - cz - 4, '#8a5a3c', tools, 3, 0.3);
    }
    this.prop('crate', L + 0.8, F - 1.2, 0.3);
    this.prop('crate', L + 0.8, F - 2.3, -0.1);
    this.poster(L + 0.02, (cz + F) / 2, Math.PI / 2, 'OUTILS', '#2c3a46');
    // Une échelle contre le mur.
    const ladder = new THREE.Group();
    for (const s of [-1, 1]) this.bx(ladder, 0.06, 3, 0.06, '#c9a227', s * 0.25, 1.5, 0);
    for (let k = 0; k < 8; k++) this.bx(ladder, 0.5, 0.04, 0.05, '#c9a227', 0, 0.3 + k * 0.35, 0);
    ladder.rotation.x = -0.15;
    this.put(ladder, R - 0.4, F - 1.6, -Math.PI / 2);
    return clerk;
  }

  private shoes(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(L + 2.4, cz, 2.8, '#ff4f9a');
    const pair = (g: THREE.Group, x: number, y: number, i: number) => {
      const c = ['#5b3a29', '#1c1630', '#ff4f9a', '#c7604a', '#f6eedc', '#2d2366'][i % 6];
      for (const s of [-1, 1]) this.bx(g, 0.08, 0.09, 0.24, c, x + s * 0.05, y + 0.045, 0.04, 0.32);
    };
    this.goods(0, B + 0.25, 0, R - L - 1, '#f6eedc', pair, 4, 0.3);
    for (const side of [-1, 1]) this.goods(side * (this.R - 0.25), (cz + F) / 2 + 0.4, side * -Math.PI / 2, F - cz - 3.4, '#f6eedc', pair, 3, 0.3);
    // Banquette d'essayage, petit tabouret à miroir incliné.
    this.bench(0, (cz + F) / 2, 0, 2.2, '#ff4f9a');
    this.prop('rug', 0, (cz + F) / 2 + 1.2, 0, { length: 2.4, color: '#ff4f9a' });
    const mirror = new THREE.Group();
    this.bx(mirror, 0.5, 0.5, 0.05, '#c9a227', 0, 0.3, 0);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ color: '#bfe3ef' }));
    gl.position.set(0, 0.3, 0.03);
    mirror.add(gl);
    mirror.rotation.x = -0.4;
    this.put(mirror, 1.6, (cz + F) / 2 + 1.0, Math.PI);
    return clerk;
  }

  private radio(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(L + 2.4, cz, 2.8, '#ff8c42');
    const sets = (g: THREE.Group, x: number, y: number, i: number) => {
      if (i % 2) {
        // Poste de radio : boîtier, grille, cadran.
        this.bx(g, 0.36, 0.26, 0.2, ['#8a5a3c', '#c7604a', '#f6eedc', '#2ec4b6'][i % 4], x, y + 0.13, 0, 0.3);
        this.bx(g, 0.2, 0.14, 0.02, '#e9d9c0', x - 0.05, y + 0.14, 0.1, 0.35);
        this.cyl(g, 0.03, 0.02, '#1c1630', x + 0.12, y + 0.14, 0.1, 0.3, 8).rotation.x = Math.PI / 2;
      } else {
        // Téléviseur : écran gris-bleu qui luit.
        this.bx(g, 0.44, 0.38, 0.34, '#5b3a29', x, y + 0.19, 0, 0.3);
        this.bx(g, 0.32, 0.26, 0.02, '#9fd3e8', x - 0.03, y + 0.2, 0.17, 0.85);
      }
    };
    this.goods(0, B + 0.25, 0, R - L - 1, '#5b3a29', sets, 3, 0.5);
    // Une grande console télé en démonstration, des postes posés sur des tables.
    const tv = new THREE.Group();
    this.bx(tv, 1.3, 0.9, 0.6, '#8a5a3c', 0, 0.45, 0);
    this.bx(tv, 1.1, 0.75, 0.6, '#5b3a29', 0, 1.3, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.58), new THREE.MeshBasicMaterial({ color: '#9fd3e8' }));
    screen.position.set(-0.08, 1.3, 0.31);
    tv.add(screen);
    for (let k = 0; k < 4; k++) this.bx(tv, 0.08, 0.6, 0.02, '#3a2a20', 0.28 + (k % 2) * 0.12, 0.45, 0.31);
    this.put(tv, 0, (cz + F) / 2 + 1, Math.PI);
    this.solid(-0.7, 0.7, FLOOR, FLOOR + 1.7, (cz + F) / 2 + 0.7, (cz + F) / 2 + 1.3);
    // L'écran de démonstration clignote doucement (une émission qui change).
    const screenMat = screen.material as THREE.MeshBasicMaterial;
    this.animated.push((_dt, t) => screenMat.color.setHSL(0.55, 0.35, 0.62 + Math.sin(t * 3) * 0.08 + (Math.sin(t * 17) > 0.9 ? 0.15 : 0)));
    this.prop('speaker', R - 0.5, F - 1.2, -Math.PI / 2, { color: '#5b3a29' });
    this.prop('speaker', L + 0.5, F - 1.2, Math.PI / 2, { color: '#5b3a29' });
    this.poster(R - 0.02, cz + 1.8, -Math.PI / 2, 'HI-FI 1962', '#ff8c42');
    return clerk;
  }

  private hotel(): Clerk {
    const { L, R, B, F } = this;
    // Hall art déco : comptoir de réception, casiers à clés, ascenseur, salon, lustres.
    const cz = B + 2.4;
    const clerk = this.counter(0, cz, 4.2, '#2ec4b6');
    this.keyBoard(0, B + 0.05, 3.0);
    const bell = new THREE.Group();
    this.cyl(bell, 0.1, 0.02, '#3a3346', 0, 0.01, 0, 0.3);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mat('#e8b931', 0.5));
    bell.add(dome);
    this.put(bell, -1.2, cz + 0.15, 0, FLOOR + 1.06, true);
    this.elevator(L + 0.02, B + 2.0, Math.PI / 2);
    this.elevator(L + 0.02, B + 4.6, Math.PI / 2);
    // Le salon : canapés, fauteuils, table basse, palmiers en pot.
    const sz = (cz + F) / 2 + 1;
    this.prop('rug', R - 3.6, sz, 0, { length: 3.4, color: '#2ec4b6' });
    this.prop('sofa', R - 3.6, sz - 1.2, 0, { color: '#ff8fb0' });
    this.prop('armchair', R - 5.4, sz + 0.2, Math.PI / 2, { color: '#2ec4b6' });
    this.prop('armchair', R - 1.8, sz + 0.2, -Math.PI / 2, { color: '#2ec4b6' });
    this.prop('lowTable', R - 3.6, sz + 0.2, 0);
    for (const [x, z] of [[R - 0.6, B + 0.8], [L + 0.6, F - 0.6], [R - 0.6, F - 0.6]]) this.prop('plant', x, z);
    for (const x of [-(R - L) / 4, (R - L) / 4]) this.prop('chandelier', x, (B + F) / 2, 0, { length: CEIL - FLOOR });
    this.poster(R - 0.02, cz, -Math.PI / 2, 'CORAL', '#2ec4b6');
    return clerk;
  }

  private motel(): Clerk {
    const { L, R, B, F } = this;
    const cz = B + 2.2;
    const clerk = this.counter(L + 3.2, cz, 3.4, '#c7604a');
    this.keyBoard(L + 3.2, B + 0.05, 2.2);
    // Distributeur de sodas qui luit, machine à glaçons, canapé fatigué, plante en plastique.
    const vend = new THREE.Group();
    this.bx(vend, 1.0, 1.9, 0.75, '#e8364f', 0, 0.95, 0, 0.35);
    this.bx(vend, 0.7, 0.9, 0.02, '#fff1c8', -0.05, 1.25, 0.38, 0.9);
    for (let k = 0; k < 5; k++) this.cyl(vend, 0.06, 0.18, ['#e8364f', '#ff8c42', '#3fae6a', '#7ff0ff', '#ffe08a'][k], -0.3 + k * 0.13, 1.1, 0.4, 0.6, 8);
    this.bx(vend, 0.5, 0.18, 0.05, '#1c1630', 0, 0.35, 0.38, 0.3);
    this.put(vend, R - 0.6, B + 1.4, -Math.PI / 2);
    this.solid(R - 1, R, FLOOR, FLOOR + 1.9, B + 0.9, B + 1.9);
    this.prop('sofa', R - 2.2, F - 1.4, Math.PI, { color: '#c9b48a' });
    this.prop('lowTable', R - 2.2, F - 2.8, 0);
    this.prop('plant', L + 0.6, F - 0.6);
    this.prop('lamp', R - 0.5, F - 0.6);
    this.poster(L + 0.02, (cz + F) / 2, Math.PI / 2, 'CHAMBRES LIBRES', '#ff8c42');
    this.prop('rug', 0, (cz + F) / 2, 0, { length: 3, color: '#2ec4b6' });
    return clerk;
  }

  private gazette(): Clerk {
    const { L, R, B, F } = this;
    // La salle de rédaction : bureaux à machines à écrire, classeurs, unes encadrées.
    const cz = F - 2.4;
    // L'accueil est près de l'entrée : un guichet tourné vers la porte.
    const clerk = this.counter(L + 2.6, cz, 3, '#1c1630');
    const rows = Math.max(1, Math.floor((cz - 2 - B) / 2.4));
    for (let r = 0; r < rows; r++) {
      const z = B + 1.6 + r * 2.4;
      for (let x = L + 1.6; x < R - 1; x += 2.6) {
        this.prop('desk', x, z, 0, { color: '#5b3a29' });
        // Machine à écrire.
        const tw = new THREE.Group();
        this.bx(tw, 0.42, 0.12, 0.32, '#1c1630', 0, 0.06, 0, 0.3);
        this.bx(tw, 0.42, 0.08, 0.06, '#3a3346', 0, 0.16, -0.14, 0.3);
        this.bx(tw, 0.3, 0.2, 0.01, '#f6eedc', 0, 0.28, -0.13, 0.4);
        this.put(tw, x + 0.2, z + 0.05, 0, FLOOR + 0.79);
        // Chaise.
        const ch = new THREE.Group();
        this.bx(ch, 0.45, 0.05, 0.45, '#2c3a46', 0, 0.46, 0);
        this.bx(ch, 0.45, 0.45, 0.05, '#2c3a46', 0, 0.72, 0.21);
        this.cyl(ch, 0.04, 0.44, '#8d909a', 0, 0.22, 0, 0.3, 6);
        this.put(ch, x, z + 0.8);
      }
    }
    for (let z = B + 1.2; z < cz - 1.5; z += 1.0) {
      const cab = new THREE.Group();
      this.bx(cab, 0.55, 1.4, 0.65, '#8d909a', 0, 0.7, 0, 0.32);
      for (let k = 0; k < 3; k++) this.bx(cab, 0.18, 0.04, 0.03, '#d9dde6', 0, 0.35 + k * 0.42, 0.33, 0.4);
      this.put(cab, R - 0.4, z, -Math.PI / 2);
    }
    this.solid(R - 0.75, R, FLOOR, FLOOR + 1.4, B + 0.8, Math.max(B + 1.2, cz - 1.5));
    const heads = ['LE FANTÔME FRAPPE', 'VAGUE DE CHALEUR', 'LE STRIP BRILLE', 'MYSTÈRE AU PORT'];
    heads.forEach((h, k) => this.poster(L + 3 + k * 2.4, B + 0.02, 0, h, '#1c1630'));
    return clerk;
  }

  private cinema(): Clerk {
    const { L, R, B, F } = this;
    // Le hall : comptoir à confiseries et pop-corn, affiches, cordons, portes des salles.
    const cz = (B + F) / 2 - 0.5;
    const clerk = this.counter(L + 3.4, cz, 4.4, '#b3243b');
    // Machine à pop-corn sur le comptoir.
    const pop = new THREE.Group();
    this.bx(pop, 0.7, 0.08, 0.5, '#b3243b', 0, 0.04, 0, 0.35);
    const cab = glassBox(0.66, 0.7, 0.46, '#fff4c8');
    cab.position.y = 0.45;
    pop.add(cab);
    for (let k = 0; k < 18; k++) {
      const kern = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), this.mat('#fff1c8', 0.7));
      kern.position.set(-0.25 + (k % 6) * 0.1, 0.13 + Math.floor(k / 6) * 0.06, -0.1 + (k % 3) * 0.1);
      pop.add(kern);
    }
    this.bx(pop, 0.72, 0.1, 0.52, '#b3243b', 0, 0.85, 0, 0.35);
    this.put(pop, L + 1.9, cz, 0, FLOOR + 1.06, true);
    // Portes capitonnées des deux salles, au fond, sous leur panneau.
    for (const [x, n] of [[-(R - L) / 4, 'SALLE 1'], [(R - L) / 4, 'SALLE 2']] as [number, string][]) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        this.bx(g, 0.9, 2.4, 0.08, '#7a2b44', s * 0.47, 1.2, 0);
        for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) this.bx(g, 0.05, 0.05, 0.03, '#e8b931', s * 0.47 + (j - 0.5) * 0.4, 0.6 + k * 0.6, 0.05, 0.5);
      }
      this.bx(g, 2.1, 0.15, 0.1, '#e8b931', 0, 2.5, 0, 0.4);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.4), new THREE.MeshBasicMaterial({ map: textTexture(n, '#ffe08a', '#1c1630', 512, 128) }));
      sign.position.set(0, 2.95, 0.03);
      g.add(sign);
      this.put(g, x, B + 0.05);
      // Cordons de velours devant.
      for (const s of [-1, 1]) {
        const post = new THREE.Group();
        this.cyl(post, 0.15, 0.04, '#e8b931', 0, 0.02, 0, 0.45);
        this.cyl(post, 0.04, 0.95, '#e8b931', 0, 0.48, 0, 0.45, 8);
        this.cyl(post, 0.07, 0.06, '#e8b931', 0, 0.97, 0, 0.45);
        this.put(post, x + s * 1.3, B + 1.6);
      }
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6).rotateZ(Math.PI / 2), this.mat('#b3243b', 0.35));
      this.put(rope, x, B + 1.6, 0, FLOOR + 0.82);
      this.solid(x - 1.35, x + 1.35, FLOOR, FLOOR + 1, B + 1.5, B + 1.7);
    }
    // Affiches de films (inventés) sur les murs latéraux.
    const films = ['LE GRAND CASSE', 'NUIT À PALERMO', 'LE FLAMANT NOIR', 'SUNSET BLVD 62'];
    films.forEach((f, k) => {
      const left = k % 2 === 0;
      this.poster(left ? L + 0.02 : R - 0.02, F - 1.6 - Math.floor(k / 2) * 2.4, left ? Math.PI / 2 : -Math.PI / 2, f, ['#2d2366', '#b3243b', '#1c1630', '#ff8c42'][k]);
    });
    this.prop('rug', R - 4, F - 2, 0, { length: 3.4, color: '#b3243b' });
    for (const x of [-(R - L) / 4, (R - L) / 4]) this.prop('chandelier', x, F - 3, 0, { length: CEIL - FLOOR });
    return clerk;
  }

  /** Tableau des clés de l'hôtel (casiers numérotés, clés à pompon), au mur du fond. */
  private keyBoard(x: number, z: number, w: number): void {
    const g = new THREE.Group();
    this.bx(g, w, 1.4, 0.12, '#5b3a29', 0, 2.0, 0.06);
    const cols = Math.floor(w / 0.3);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < cols; c++) {
        this.bx(g, 0.26, 0.28, 0.04, '#3a2a20', -w / 2 + 0.15 + c * 0.3, 1.45 + r * 0.33, 0.13, 0.25);
        if ((r * 7 + c * 3) % 4) this.bx(g, 0.04, 0.12, 0.03, (r + c) % 2 ? '#e8b931' : '#e8364f', -w / 2 + 0.15 + c * 0.3, 1.4 + r * 0.33, 0.16, 0.5);
      }
    }
    this.put(g, x, z);
  }

  /** Porte d'ascenseur en laiton, avec son cadran (décor). */
  private elevator(x: number, z: number, rot: number): void {
    const g = new THREE.Group();
    this.bx(g, 1.6, 2.7, 0.08, '#c9a227', 0, 1.35, 0, 0.45);
    for (const s of [-1, 1]) this.bx(g, 0.7, 2.4, 0.04, '#e8c96a', s * 0.36, 1.25, 0.05, 0.5);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.3, 18, 0, Math.PI), this.mat('#fff1c8', 0.7));
    dial.position.set(0, 2.85, 0.05);
    g.add(dial);
    const needle = this.bx(g, 0.02, 0.25, 0.01, '#1c1630', 0, 2.95, 0.06, 0.3);
    needle.rotation.z = 0.6;
    this.put(g, x, z, rot);
  }
}
