import * as THREE from 'three';
import { toon } from '../core/Toon';
import { MANSION as M } from '../data/heights';
import { LAYOUT } from '../data/downtown';
import { Builder, Door, checkerTexture, glassBox, parquetTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';
import type { ExtraInteraction, InteriorContext, MissionInterior } from './types';

/**
 * L'intérieur sur mesure de la villa Montclair (jalon 12), branché par `buildInterior` dans
 * `villa.ts`. `Villas.ts` construit l'étage, le toit et les façades ; ici, tout le
 * rez-de-chaussée (voir le plan dans `data/heights.ts`) :
 *  - les murs extérieurs (crème côté jardin, la couleur de chaque pièce côté intérieur) ;
 *  - cinq pièces en enfilade : bureau, galerie, hall, salon, cuisine ;
 *  - la porte de service de la cuisine, et la grille des jardiniers dans le mur du domaine ;
 *  - le mobilier (`mission.props`) et le butin (`mission.loot`), par l'ameublement partagé.
 */

/** Niveau du terrain (les murs partent de là) ; le sol des pièces est un peu au-dessus. */
const GROUND = LAYOUT.curbHeight;
const OUTSIDE = '#fbf6ec';

/** Les couleurs des pièces (murs côté intérieur). */
const ROOM = {
  gallery: '#7a2b44',
  hall: '#f3ead8',
  salon: '#3e7f86',
  study: '#2b5f4a',
  kitchen: '#f6f0e4',
};

/** Une ouverture dans un mur : de `a` à `b` le long du mur, haute de `h` au-dessus du sol. */
interface Hole {
  a: number;
  b: number;
  h: number;
}

export class VillaInterior implements MissionInterior {
  readonly serviceDoor: Door;
  /** La grille des jardiniers (mur sud du domaine), fermée par un cadenas. */
  private readonly postern: Door;
  private readonly padlock: THREE.Object3D;
  private readonly b: Builder;
  private readonly f: Furnishing;

  constructor({ scene, physics, mission }: InteriorContext) {
    this.b = new Builder(scene, physics, 'interieur-villa');
    this.f = new Furnishing(this.b, M.floor);
    this.buildWalls();
    this.buildFloors();
    this.serviceDoor = this.buildKitchenDoor();
    const gate = this.buildPostern();
    this.postern = gate.door;
    this.padlock = gate.padlock;
    this.buildGalleryDetails();
    this.buildFrontDoor();
    for (const p of mission.props ?? []) this.f.prop(p);
    for (const l of mission.loot) this.f.add(l);
    // Le boîtier d'alarme, sur le mur de la cuisine, côté allée de service (face au sud).
    this.f.alarmBox(mission.alarm!, 0);
    this.b.finish();
    this.serviceDoor.set(false, true);
    this.postern.set(false, true);
    this.setOpen(false);
  }

  /* ------------------------------------------------------------------ */
  /* Murs                                                                */
  /* ------------------------------------------------------------------ */

  private mat(color: string): THREE.Material {
    return color === OUTSIDE ? toon(OUTSIDE) : this.b.mat(color, 0.3);
  }

  /**
   * Mur le long de X (épaisseur en z de z0 à z1, longueur de x0 à x1) : face nord `north`,
   * face sud `south`, avec ses ouvertures (portes). Les collisions suivent.
   */
  private wallX(z0: number, z1: number, x0: number, x1: number, north: string, south: string, holes: Hole[] = []): void {
    const zm = (z0 + z1) / 2;
    this.slabs(x0, x1, holes, (a, c, y0, y1) => {
      this.b.block(a, c, y0, y1, z0, zm, this.mat(north), false);
      this.b.block(a, c, y0, y1, zm, z1, this.mat(south), false);
      this.b.physics.addStaticBox({ x: (a + c) / 2, y: (y0 + y1) / 2, z: zm }, { x: (c - a) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 });
    });
  }

  /** Mur le long de Z (épaisseur en x de x0 à x1) : face ouest `west`, face est `east`. */
  private wallZ(x0: number, x1: number, z0: number, z1: number, west: string, east: string, holes: Hole[] = []): void {
    const xm = (x0 + x1) / 2;
    this.slabs(z0, z1, holes, (a, c, y0, y1) => {
      this.b.block(x0, xm, y0, y1, a, c, this.mat(west), false);
      this.b.block(xm, x1, y0, y1, a, c, this.mat(east), false);
      this.b.physics.addStaticBox({ x: xm, y: (y0 + y1) / 2, z: (a + c) / 2 }, { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (c - a) / 2 });
    });
  }

  /** Découpe un mur de `from` à `to` en pans pleins et en linteaux au-dessus des ouvertures. */
  private slabs(from: number, to: number, holes: Hole[], put: (a: number, c: number, y0: number, y1: number) => void): void {
    let at = from;
    for (const h of [...holes].sort((p, q) => p.a - q.a)) {
      if (h.a > at) put(at, h.a, GROUND, M.upper);
      put(h.a, h.b, M.floor + h.h, M.upper);
      at = h.b;
    }
    if (at < to) put(at, to, GROUND, M.upper);
  }

  private buildWalls(): void {
    const t = M.wall;
    const [pA, pB] = M.partitions;
    const door = (h = M.innerDoor.height): Hole => ({ a: M.enfilade - M.innerDoor.width / 2, b: M.enfilade + M.innerDoor.width / 2, h });
    // Corps central : murs ouest (jardin) et est (façade), une couleur par pièce.
    for (const [za, zb, room] of [[M.z0, pA, ROOM.gallery], [pA, pB, ROOM.hall], [pB, M.z1, ROOM.salon]] as const) {
      this.wallZ(M.x0, M.x0 + t, za, zb, OUTSIDE, room);
      this.wallZ(M.x1 - t, M.x1, za, zb, room, OUTSIDE);
    }
    // Mur nord du corps central : galerie au sud, bureau (ou le jardin) au nord.
    this.wallX(M.z0, M.z0 + t, M.x0, M.wingX0, OUTSIDE, ROOM.gallery);
    this.wallX(M.z0, M.z0 + t, M.wingX0, M.wingX1, ROOM.study, ROOM.gallery, [door()]);
    this.wallX(M.z0, M.z0 + t, M.wingX1, M.x1, OUTSIDE, ROOM.gallery);
    // Mur sud du corps central : salon au nord, cuisine (ou le jardin) au sud.
    this.wallX(M.z1 - t, M.z1, M.x0, M.wingX0, ROOM.salon, OUTSIDE);
    this.wallX(M.z1 - t, M.z1, M.wingX0, M.wingX1, ROOM.salon, ROOM.kitchen, [door()]);
    this.wallX(M.z1 - t, M.z1, M.wingX1, M.x1, ROOM.salon, OUTSIDE);
    // Les deux cloisons : galerie | hall | salon.
    this.wallX(pA - 0.1, pA + 0.1, M.x0 + t, M.x1 - t, ROOM.gallery, ROOM.hall, [door()]);
    this.wallX(pB - 0.1, pB + 0.1, M.x0 + t, M.x1 - t, ROOM.hall, ROOM.salon, [door()]);
    // L'aile nord (le bureau).
    this.wallZ(M.wingX0, M.wingX0 + t, -M.wingZ, M.z0, OUTSIDE, ROOM.study);
    this.wallZ(M.wingX1 - t, M.wingX1, -M.wingZ, M.z0, ROOM.study, OUTSIDE);
    this.wallX(-M.wingZ, -M.wingZ + t, M.wingX0, M.wingX1, OUTSIDE, ROOM.study);
    // L'aile sud (la cuisine), avec la porte de service.
    const kd = M.kitchenDoor;
    this.wallZ(M.wingX0, M.wingX0 + t, M.z1, M.wingZ, OUTSIDE, ROOM.kitchen);
    this.wallZ(M.wingX1 - t, M.wingX1, M.z1, M.wingZ, ROOM.kitchen, OUTSIDE);
    this.wallX(M.wingZ - t, M.wingZ, M.wingX0, M.wingX1, ROOM.kitchen, OUTSIDE, [{ a: kd.x - kd.width / 2, b: kd.x + kd.width / 2, h: kd.height }]);
    // Encadrement sombre de la porte de service, côté allée.
    const dark = toon('#6b5a4a');
    const zo = M.wingZ + 0.04;
    const l = kd.x - kd.width / 2;
    const r = kd.x + kd.width / 2;
    this.b.block(l - 0.12, l, GROUND, M.floor + kd.height + 0.12, M.wingZ, zo, dark, false);
    this.b.block(r, r + 0.12, GROUND, M.floor + kd.height + 0.12, M.wingZ, zo, dark, false);
    this.b.block(l - 0.12, r + 0.12, M.floor + kd.height, M.floor + kd.height + 0.12, M.wingZ, zo, dark, false);
    // Chambranles dorés des portes de l'enfilade.
    const trim = this.b.mat('#c9a227', 0.35);
    for (const z of [M.z0 + t / 2, pA, pB, M.z1 - t / 2]) {
      const a = M.enfilade - M.innerDoor.width / 2;
      const c = M.enfilade + M.innerDoor.width / 2;
      const h = M.floor + M.innerDoor.height;
      for (const s of [-1, 1]) {
        const zz = z + s * (z === pA || z === pB ? 0.12 : t / 2 + 0.02);
        this.b.block(a - 0.1, a, M.floor, h + 0.1, zz - 0.02, zz + 0.02, trim, false);
        this.b.block(c, c + 0.1, M.floor, h + 0.1, zz - 0.02, zz + 0.02, trim, false);
        this.b.block(a - 0.1, c + 0.1, h, h + 0.1, zz - 0.02, zz + 0.02, trim, false);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Sols et plafonds                                                    */
  /* ------------------------------------------------------------------ */

  private buildFloors(): void {
    const t = M.wall;
    const [pA, pB] = M.partitions;
    const parquet = parquetTexture();
    const marble = checkerTexture('#f6f0e4', '#1c1630');
    const tiles = checkerTexture('#f6f0e4', '#3e7f86');
    const rooms: [number, number, number, number, THREE.Texture | string, number][] = [
      [M.x0 + t, M.x1 - t, M.z0 + t, pA - 0.1, parquet, 2],
      [M.x0 + t, M.x1 - t, pA + 0.1, pB - 0.1, marble, 1.4],
      [M.x0 + t, M.x1 - t, pB + 0.1, M.z1 - t, parquet, 2],
      [M.wingX0 + t, M.wingX1 - t, -M.wingZ + t, M.z0, '#7a2b44', 0],
      [M.wingX0 + t, M.wingX1 - t, M.z1, M.wingZ - t, tiles, 1],
    ];
    for (const [x0, x1, z0, z1, look, tile] of rooms) {
      let mat: THREE.Material;
      if (typeof look === 'string') {
        mat = this.b.mat(look, 0.22);
      } else {
        const tex = look.clone();
        tex.needsUpdate = true;
        tex.repeat.set((x1 - x0) / tile, (z1 - z0) / tile);
        mat = this.b.mat('#ffffff', 0.22, tex);
      }
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), mat);
      this.b.add(plane, (x0 + x1) / 2, M.floor + 0.003, (z0 + z1) / 2);
      // Plafond crème.
      this.b.block(x0, x1, M.ceiling, M.ceiling + 0.05, z0, z1, this.b.mat('#f6f0e4', 0.35), false);
    }
    // Le plancher (une dalle sous toute la maison) et les seuils de marbre sous les portes.
    for (const [x0, x1, z0, z1] of [[M.x0, M.x1, M.z0, M.z1], [M.wingX0, M.wingX1, -M.wingZ, M.z0], [M.wingX0, M.wingX1, M.z1, M.wingZ]]) {
      this.b.physics.addStaticBox({ x: (x0 + x1) / 2, y: (GROUND + M.floor) / 2, z: (z0 + z1) / 2 }, { x: (x1 - x0) / 2, y: (M.floor - GROUND) / 2, z: (z1 - z0) / 2 });
    }
    const sill = this.b.mat('#e8e0d0', 0.3);
    const a = M.enfilade - M.innerDoor.width / 2;
    const c = M.enfilade + M.innerDoor.width / 2;
    for (const [z0, z1] of [[M.z0, M.z0 + t], [pA - 0.1, pA + 0.1], [pB - 0.1, pB + 0.1], [M.z1 - t, M.z1]]) {
      this.b.block(a, c, GROUND, M.floor + 0.004, z0, z1, sill, false);
    }
    const kd = M.kitchenDoor;
    this.b.block(kd.x - kd.width / 2, kd.x + kd.width / 2, GROUND, M.floor + 0.004, M.wingZ - t, M.wingZ + 0.25, sill, false);
    // Plafonniers du bureau et de la cuisine (les autres pièces ont un lustre).
    const disc = new THREE.CircleGeometry(0.3, 20).rotateX(Math.PI / 2);
    for (const [x, z] of [[-167.7, -12.7], [-167.7, 12.6]]) {
      this.b.add(new THREE.Mesh(disc, this.b.lampMat), x, M.ceiling - 0.01, z);
      this.b.block(x - 0.36, x + 0.36, M.ceiling - 0.06, M.ceiling, z - 0.36, z + 0.36, this.b.mat('#c9a227', 0.35), false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Portes                                                              */
  /* ------------------------------------------------------------------ */

  /** Porte de service de la cuisine : vert anglais, petite vitre, s'ouvre vers l'intérieur. */
  private buildKitchenDoor(): Door {
    const kd = M.kitchenDoor;
    const h = kd.height;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(kd.width - 0.04, h - 0.02, 0.08), this.b.mat('#2b5f4a', 0.3)));
    const pane = glassBox(kd.width - 0.5, h * 0.3, 0.1);
    pane.position.y = h * 0.22;
    leaf.add(pane);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), this.b.mat('#c9a227', 0.4));
    knob.position.set(kd.width / 2 - 0.2, -0.1, 0.07);
    leaf.add(knob);
    const zc = M.wingZ - M.wall / 2;
    return new Door(
      this.b.root, new THREE.Vector3(kd.x - kd.width / 2, M.floor, zc), kd.width, h, (Math.PI / 2) * 0.92, leaf,
      this.b.physics.addStaticBox({ x: kd.x, y: M.floor + h / 2, z: zc }, { x: kd.width / 2, y: h / 2, z: 0.1 }),
    );
  }

  /** La grille des jardiniers : barreaux de fer forgé, cadenas côté rue. Elle s'ouvre vers le jardin. */
  private buildPostern(): { door: Door; padlock: THREE.Object3D } {
    const p = M.postern;
    const h = 2.5;
    const iron = toon('#2b2440');
    const leaf = new THREE.Group();
    for (let x = -p.width / 2 + 0.1; x <= p.width / 2 - 0.09; x += 0.16) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), iron);
      bar.position.x = x;
      leaf.add(bar);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), iron);
      tip.position.set(x, h / 2 + 0.08, 0);
      leaf.add(tip);
    }
    for (const y of [-h / 2 + 0.25, 0, h / 2 - 0.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(p.width - 0.06, 0.07, 0.07), iron);
      rail.position.y = y;
      leaf.add(rail);
    }
    // Chaîne et vieux cadenas, côté rue (+Z).
    const lock = new THREE.Group();
    lock.position.set(p.width / 2 - 0.12, 0.05, 0.09);
    lock.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), toon('#c9a227')));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 12, Math.PI), toon('#9aa3a8'));
    shackle.position.y = 0.08;
    lock.add(shackle);
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.04), toon('#9aa3a8'));
    chain.position.set(0.04, 0.22, -0.02);
    lock.add(chain);
    leaf.add(lock);
    const door = new Door(
      this.b.root, new THREE.Vector3(p.x - p.width / 2, GROUND, p.z), p.width, h, (Math.PI / 2) * 0.85, leaf,
      this.b.physics.addStaticBox({ x: p.x, y: GROUND + h / 2, z: p.z }, { x: p.width / 2, y: h / 2, z: 0.12 }),
    );
    return { door, padlock: lock };
  }

  /** La porte d'entrée, vue du hall (fermée à double tour : on n'entre pas par là). */
  private buildFrontDoor(): void {
    const { b } = this;
    const x = M.x1 - M.wall;
    const wood = b.mat('#5b3a29', 0.3);
    b.block(x - 0.06, x, M.floor, M.floor + 3.5, -1.15, 1.15, wood, false);
    b.block(x - 0.08, x - 0.06, M.floor + 0.2, M.floor + 3.3, -0.03, 0.03, b.mat('#3a2a20', 0.3), false);
    const trim = b.mat('#c9a227', 0.4);
    b.block(x - 0.1, x, M.floor, M.floor + 3.65, -1.3, -1.15, trim, false);
    b.block(x - 0.1, x, M.floor, M.floor + 3.65, 1.15, 1.3, trim, false);
    b.block(x - 0.1, x, M.floor + 3.5, M.floor + 3.65, -1.3, 1.3, trim, false);
    for (const z of [-0.25, 0.25]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), trim);
      knob.position.set(x - 0.1, M.floor + 1.2, z);
      b.static(knob);
    }
  }

  /* ------------------------------------------------------------------ */
  /* La galerie : cordon et spots devant « La Dame au flamant »            */
  /* ------------------------------------------------------------------ */

  private buildGalleryDetails(): void {
    const { b } = this;
    const brass = b.mat('#c9a227', 0.45);
    const velvet = b.mat('#c8243a', 0.35);
    const x = -172.35;
    const posts = [-7.75, -5.05];
    for (const z of posts) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 10), brass);
      post.position.set(x, M.floor + 0.48, z);
      b.static(post);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 14), brass);
      foot.position.set(x, M.floor + 0.03, z);
      b.static(foot);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), brass);
      knob.position.set(x, M.floor + 0.98, z);
      b.static(knob);
      b.physics.addStaticCylinder({ x, y: M.floor + 0.5, z }, 0.5, 0.12);
    }
    // Le cordon de velours qui pend entre les deux poteaux.
    const rope = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x, M.floor + 0.92, posts[0]),
        new THREE.Vector3(x, M.floor + 0.6, (posts[0] + posts[1]) / 2),
        new THREE.Vector3(x, M.floor + 0.92, posts[1]),
      ), 12, 0.03, 6, false),
      velvet,
    );
    b.static(rope);
    // Deux spots de laiton au-dessus du tableau.
    for (const z of [-7.0, -5.8]) {
      b.block(-173.7, -173.45, 3.75, 3.85, z - 0.06, z + 0.06, brass, false);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.22, 10), brass);
      lamp.position.set(-173.38, 3.72, z);
      lamp.rotation.z = -0.9;
      b.static(lamp);
      const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), b.lampMat);
      bulb.position.set(-173.32, 3.64, z);
      bulb.rotation.y = -Math.PI / 2;
      bulb.rotation.x = 0.6;
      b.add(bulb, bulb.position.x, bulb.position.y, bulb.position.z);
    }
    // Le cartel du tableau, sur un petit lutrin derrière le cordon.
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.05), brass);
    stand.position.set(-172.7, M.floor + 0.5, -4.6);
    b.static(stand);
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.42), b.mat('#f6eedc', 0.5));
    card.position.set(-172.7, M.floor + 1.05, -4.6);
    card.rotation.z = 0.5;
    b.static(card);
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  /** La villa n'ouvre jamais au public : veilleuses, toujours. */
  setOpen(open: boolean): void {
    this.b.setLevel(open);
  }

  isTaken(id: string): boolean {
    return this.f.isTaken(id);
  }

  take(id: string): void {
    this.f.take(id);
  }

  isUnlocked(id: string): boolean {
    return this.f.isUnlocked(id);
  }

  unlock(id: string): void {
    this.f.unlock(id);
  }

  setAlarmCut(cut: boolean): void {
    this.f.setAlarmCut(cut);
  }

  reset(): void {
    this.f.reset();
    this.serviceDoor.set(false, true);
    this.postern.set(false, true);
    this.padlock.visible = true;
  }

  update(dt: number): void {
    this.serviceDoor.update(dt);
    this.postern.update(dt);
    this.f.update(dt);
  }

  /** La grille des jardiniers : on coupe le cadenas depuis la rue, ou on l'ouvre du jardin. */
  interaction(p: THREE.Vector3): ExtraInteraction | null {
    if (this.postern.isOpen) return null;
    const g = M.postern;
    if (Math.abs(p.x - g.x) > 1.0) return null;
    const open = () => {
      this.padlock.visible = false;
      this.postern.set(true);
    };
    if (p.z > g.z && p.z - g.z < 2.2) return { id: 'postern', label: 'Couper le <b>cadenas</b> de la grille', hold: 1.8, run: open };
    if (p.z < g.z && g.z - p.z < 2.2) return { id: 'postern-in', label: 'Ouvrir la <b>grille</b>', hold: 0, run: open };
    return null;
  }
}

/** Le hook `buildInterior` de la mission. */
export function buildVillaInterior(ctx: InteriorContext): MissionInterior {
  return new VillaInterior(ctx);
}
