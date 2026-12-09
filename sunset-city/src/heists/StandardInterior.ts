import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { BUILDINGS } from '../data/downtown';
import { storefrontLayout, type BuildingDef } from '../world/Buildings';
import type { FloorStyle, MissionDef, MissionInterior, ShellDef } from '../missions/types';

/** Une mission « boutique » : elle a forcément un rez-de-chaussée et un boîtier d'alarme. */
type ShopMission = MissionDef & { shell: ShellDef; alarm: NonNullable<MissionDef['alarm']> };
import { Builder, Door, checkerTexture, glassBox, parquetTexture, textTexture } from './InteriorKit';
import { Furnishing } from './Furnishing';

/**
 * L'intérieur standard d'une mission (jalon 8), construit uniquement à partir des données :
 *  - la coque : façade percée derrière la vitrine du bâtiment, mur arrière avec la porte de
 *    service, murs latéraux, cloison avec le passage du personnel, sols, plafond, plafonniers ;
 *  - le butin : coffres, vitrines, socles sous cloche, bacs à vider (voir `LootDef`) ;
 *  - le décor : un petit catalogue de meubles (voir `PropDef`) ;
 *  - le boîtier d'alarme, sur le mur extérieur.
 *
 * Façade au nord ou au sud seulement (comme toutes les boutiques du centre-ville).
 */


export class StandardInterior implements MissionInterior {
  readonly serviceDoor: Door;
  private readonly frontDoor: Door;
  private readonly b: Builder;
  /** Le butin, le boîtier d'alarme et les meubles (partagés avec les intérieurs sur mesure). */
  private readonly f: Furnishing;
  private readonly bld: BuildingDef;

  /** Façade (rue) et mur arrière, en z ; `dir` = +1 si la façade est au sud. */
  private readonly front: number;
  private readonly back: number;
  private readonly dir: 1 | -1;

  private readonly m: ShopMission;

  constructor(scene: THREE.Scene, physics: Physics, mission: MissionDef) {
    if (!mission.shell || !mission.alarm) throw new Error(`Mission ${mission.id} : l'intérieur standard demande « shell » et « alarm ».`);
    const m = (this.m = mission as ShopMission);
    const bld = BUILDINGS.find((b) => b.id === m.building);
    if (!bld || !bld.interior || (bld.facing !== 'N' && bld.facing !== 'S')) {
      throw new Error(`Mission ${m.id} : le bâtiment « ${m.building} » doit exister, avoir « interior » et une façade au nord ou au sud.`);
    }
    this.bld = bld;
    this.dir = bld.facing === 'S' ? 1 : -1;
    this.front = bld.facing === 'S' ? bld.z1 : bld.z0;
    this.back = bld.facing === 'S' ? bld.z0 : bld.z1;
    this.b = new Builder(scene, physics, `interieur-${m.id}`);

    const doors = this.buildShell();
    this.frontDoor = doors.front;
    this.serviceDoor = doors.service;
    this.buildFloors();
    this.f = new Furnishing(this.b, m.shell.floor);
    for (const p of m.props ?? []) this.f.prop(p);
    for (const l of m.loot) this.f.add(l);
    // La face avant du boîtier regarde la ruelle, à l'opposé de la façade.
    this.f.alarmBox(m.alarm, this.dir > 0 ? Math.PI : 0);

    this.b.finish();
    this.frontDoor.set(false, true);
    this.serviceDoor.set(false, true);
    this.setOpen(false);
  }

  /* ------------------------------------------------------------------ */
  /* Coque                                                               */
  /* ------------------------------------------------------------------ */

  private get colors(): { shop: string; back: string; trim: string } {
    return this.m.shell.colors ?? { shop: '#5d4a8a', back: '#8d9483', trim: PALETTE.mustard };
  }

  private buildShell(): { front: Door; service: Door } {
    const { b, bld, m, dir } = this;
    const { wall: t, ceiling: ceil } = m.shell;
    const top = bld.interior!;
    const x0 = bld.x0;
    const x1 = bld.x1;
    const outer = toon(bld.color);
    const shop = b.mat(this.colors.shop, 0.3);
    const backMat = b.mat(this.colors.back, 0.3);
    const trim = b.mat(this.colors.trim, 0.35);
    const skin = 0.06;
    // Tranche de mur [za, zb] à `depth` de la façade (vers l'intérieur) ou du mur arrière.
    const slab = (plane: number, inward: number, d0: number, d1: number): [number, number] => {
      const a = plane + inward * d0;
      const c = plane + inward * d1;
      return [Math.min(a, c), Math.max(a, c)];
    };

    // --- Façade : percée derrière la porte et les baies de la vitrine -------------------------
    const sf = storefrontLayout(bld);
    const doorH = 2.7;
    const dl = sf.door.at - sf.door.width / 2;
    const dr = sf.door.at + sf.door.width / 2;
    const inward = -dir;
    for (const [mat, d0, d1] of [[outer, 0, skin], [shop, skin, t]] as const) {
      const [za, zb] = slab(this.front, inward, d0, d1);
      // Le mur entre les ouvertures, colonne par colonne le long de x.
      const cuts = [...sf.windows.map(([a, c]) => ({ a, c, y0: sf.y0, y1: sf.y1 })), { a: dl, c: dr, y0: 0, y1: doorH }]
        .sort((p, q) => p.a - q.a);
      let x = x0;
      for (const cut of cuts) {
        if (cut.a > x) b.block(x, cut.a, 0, top, za, zb, mat, false);
        b.block(cut.a, cut.c, 0, cut.y0, za, zb, mat, false);
        b.block(cut.a, cut.c, cut.y1, top, za, zb, mat, false);
        x = cut.c;
      }
      if (x < x1) b.block(x, x1, 0, top, za, zb, mat, false);
    }
    const [fza, fzb] = slab(this.front, inward, 0, t);
    const fzc = (fza + fzb) / 2;
    b.physics.addStaticBox({ x: (x0 + dl) / 2, y: top / 2, z: fzc }, { x: (dl - x0) / 2, y: top / 2, z: t / 2 });
    b.physics.addStaticBox({ x: (dr + x1) / 2, y: top / 2, z: fzc }, { x: (x1 - dr) / 2, y: top / 2, z: t / 2 });
    b.physics.addStaticBox({ x: sf.door.at, y: (doorH + top) / 2, z: fzc }, { x: sf.door.width / 2, y: (top - doorH) / 2, z: t / 2 });
    // Rebord de vitrine côté intérieur (on y pose des disques, des plantes…).
    for (const [a, c] of sf.windows) {
      const [za, zb] = slab(this.front, inward, t, t + 0.45);
      b.block(a, c, 0, sf.y0, za, zb, b.mat('#5b3a29', 0.25));
    }
    const floor = m.shell.floor;
    const front = new Door(
      b.root, new THREE.Vector3(dl, floor, fzc), sf.door.width, doorH - floor, dir * (Math.PI / 2) * 0.92,
      this.doorLeaf(sf.door.width, doorH - floor, '#2d2366', true),
      b.physics.addStaticBox({ x: sf.door.at, y: doorH / 2, z: fzc }, { x: sf.door.width / 2, y: doorH / 2, z: 0.1 }),
    );

    // --- Mur arrière, avec la porte de service ------------------------------------------------
    const sd = m.shell.serviceDoor;
    const bl = sd.at - sd.width / 2;
    const br = sd.at + sd.width / 2;
    const backIn = dir;
    for (const [mat, d0, d1] of [[outer, 0, skin], [backMat, skin, t]] as const) {
      const [za, zb] = slab(this.back, backIn, d0, d1);
      b.block(x0, bl, 0, top, za, zb, mat, false);
      b.block(br, x1, 0, top, za, zb, mat, false);
      b.block(bl, br, sd.height, top, za, zb, mat, false);
    }
    const [bza, bzb] = slab(this.back, backIn, 0, t);
    const bzc = (bza + bzb) / 2;
    b.physics.addStaticBox({ x: (x0 + bl) / 2, y: top / 2, z: bzc }, { x: (bl - x0) / 2, y: top / 2, z: t / 2 });
    b.physics.addStaticBox({ x: (br + x1) / 2, y: top / 2, z: bzc }, { x: (x1 - br) / 2, y: top / 2, z: t / 2 });
    b.physics.addStaticBox({ x: sd.at, y: (sd.height + top) / 2, z: bzc }, { x: sd.width / 2, y: (top - sd.height) / 2, z: t / 2 });
    // Encadrement sombre côté ruelle, et soubassement.
    const dark = toon('#6b5a4a');
    const [oza, ozb] = slab(this.back, -backIn, 0, 0.05);
    b.block(bl - 0.12, bl, 0, sd.height + 0.12, oza, ozb, dark, false);
    b.block(br, br + 0.12, 0, sd.height + 0.12, oza, ozb, dark, false);
    b.block(bl - 0.12, br + 0.12, sd.height, sd.height + 0.12, oza, ozb, dark, false);
    b.block(x0, bl - 0.12, 0, 0.5, oza, ozb, dark, false);
    b.block(br + 0.12, x1, 0, 0.5, oza, ozb, dark, false);
    const service = new Door(
      b.root, new THREE.Vector3(bl, floor, bzc), sd.width, sd.height - floor, -dir * (Math.PI / 2) * 0.92,
      this.doorLeaf(sd.width, sd.height - floor, '#6f7e74', false),
      b.physics.addStaticBox({ x: sd.at, y: sd.height / 2, z: bzc }, { x: sd.width / 2, y: sd.height / 2, z: 0.1 }),
    );

    // --- Murs latéraux (mitoyens) -----------------------------------------------------------
    const zIn0 = Math.min(this.front, this.back) + t;
    const zIn1 = Math.max(this.front, this.back) - t;
    const pz = m.shell.partition?.at;
    for (const [xa, xb] of [[x0, x0 + t], [x1 - t, x1]]) {
      if (pz === undefined) {
        b.block(xa, xb, 0, top, zIn0, zIn1, shop, false);
      } else {
        // Côté boutique (vers la façade) et côté arrière-boutique.
        const [s0, s1] = dir > 0 ? [pz, zIn1] : [zIn0, pz];
        const [k0, k1] = dir > 0 ? [zIn0, pz] : [pz, zIn1];
        b.block(xa, xb, 0, top, s0, s1, shop, false);
        b.block(xa, xb, 0, top, k0, k1, backMat, false);
      }
      b.physics.addStaticBox({ x: (xa + xb) / 2, y: top / 2, z: (bld.z0 + bld.z1) / 2 }, { x: (xb - xa) / 2, y: top / 2, z: (bld.z1 - bld.z0) / 2 });
    }

    // --- Cloison, avec le passage du personnel ------------------------------------------------
    const part = m.shell.partition;
    if (part) {
      const sl = part.door.at - part.door.width / 2;
      const sr = part.door.at + part.door.width / 2;
      const h = part.door.height;
      for (const [mat, za, zb] of [[backMat, pz! - dir * 0.1, pz!], [shop, pz!, pz! + dir * 0.1]] as const) {
        const [a, c] = [Math.min(za, zb), Math.max(za, zb)];
        b.block(x0 + t, sl, 0, ceil, a, c, mat, false);
        b.block(sr, x1 - t, 0, ceil, a, c, mat, false);
        b.block(sl, sr, h, ceil, a, c, mat, false);
      }
      b.physics.addStaticBox({ x: (x0 + t + sl) / 2, y: ceil / 2, z: pz! }, { x: (sl - x0 - t) / 2, y: ceil / 2, z: 0.1 });
      b.physics.addStaticBox({ x: (sr + x1 - t) / 2, y: ceil / 2, z: pz! }, { x: (x1 - t - sr) / 2, y: ceil / 2, z: 0.1 });
      // Chambranle et panneau côté boutique.
      const [ca, cc] = slab(pz!, dir, 0.1, 0.14);
      b.block(sl - 0.08, sl, 0, h + 0.08, ca, cc, trim, false);
      b.block(sr, sr + 0.08, 0, h + 0.08, ca, cc, trim, false);
      b.block(sl - 0.08, sr + 0.08, h, h + 0.08, ca, cc, trim, false);
      if (part.sign) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.38), new THREE.MeshBasicMaterial({ map: textTexture(part.sign, '#ffe9a8', '#2d2366', 512, 128) }));
        sign.rotation.y = dir > 0 ? 0 : Math.PI;
        b.add(sign, part.door.at, h + 0.45, pz! + dir * 0.12);
      }
    }

    // --- Plafond et plafonniers -------------------------------------------------------------
    b.block(x0 + t, x1 - t, ceil, ceil + 0.05, zIn0, zIn1, b.mat('#f3e6cc', 0.35), false);
    const disc = new THREE.CircleGeometry(0.32, 20).rotateX(Math.PI / 2);
    const lamps = m.shell.lamps ?? this.defaultLamps(zIn0, zIn1);
    for (const [x, z] of lamps) {
      b.add(new THREE.Mesh(disc, b.lampMat), x, ceil - 0.01, z);
      b.block(x - 0.38, x + 0.38, ceil - 0.06, ceil, z - 0.38, z + 0.38, trim, false);
    }
    return { front, service };
  }

  /** Une rangée de plafonniers au milieu, un tous les 4 m environ. */
  private defaultLamps(z0: number, z1: number): [number, number][] {
    const cx = (this.bld.x0 + this.bld.x1) / 2;
    const n = Math.max(2, Math.round((z1 - z0) / 4));
    return Array.from({ length: n }, (_, i) => [cx, z0 + ((i + 0.5) * (z1 - z0)) / n] as [number, number]);
  }

  private buildFloors(): void {
    const { b, bld, m, dir } = this;
    const t = m.shell.wall;
    const f = m.shell.floor;
    const zIn0 = Math.min(this.front, this.back) + t;
    const zIn1 = Math.max(this.front, this.back) - t;
    const styles = m.shell.floors ?? { shop: 'parquet', back: 'beton' };
    const pz = m.shell.partition?.at;
    const areas: [FloorStyle, number, number][] = pz === undefined
      ? [[styles.shop, zIn0, zIn1]]
      : dir > 0 ? [[styles.back, zIn0, pz], [styles.shop, pz, zIn1]] : [[styles.shop, zIn0, pz], [styles.back, pz, zIn1]];
    const w = bld.x1 - bld.x0 - 2 * t;
    for (const [style, za, zb] of areas) {
      const plane = new THREE.PlaneGeometry(w, zb - za).rotateX(-Math.PI / 2);
      let mat: THREE.Material;
      if (style === 'damier' || style === 'parquet') {
        const tex = style === 'damier' ? checkerTexture() : parquetTexture();
        tex.repeat.set(w / (style === 'damier' ? 1.2 : 2), (zb - za) / (style === 'damier' ? 1.2 : 2));
        mat = b.mat('#ffffff', 0.22, tex);
      } else {
        mat = b.mat(style === 'moquette' ? '#7a2b44' : '#a49c8e', 0.22);
      }
      b.add(new THREE.Mesh(plane, mat), (bld.x0 + bld.x1) / 2, f + 0.006, (za + zb) / 2);
    }
  }

  /** Vantail de porte (le gond est ajouté par `Door`) : vitré en haut pour l'entrée. */
  private doorLeaf(width: number, height: number, color: string, glazed: boolean): THREE.Group {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.02, 0.08), this.b.mat(color, 0.3)));
    if (glazed) {
      const pane = glassBox(width - 0.4, height * 0.4, 0.1);
      pane.position.y = height * 0.18;
      g.add(pane);
    } else {
      for (const y of [-height * 0.3, height * 0.3]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.06, 0.1), toon('#59675e'));
        rib.position.y = y;
        g.add(rib);
      }
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), toon('#d9dde6'));
    bar.position.set(width / 2 - 0.22, 0, 0);
    g.add(bar);
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  setOpen(open: boolean): void {
    this.frontDoor.set(open, true);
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
  }

  update(dt: number): void {
    this.frontDoor.update(dt);
    this.serviceDoor.update(dt);
    this.f.update(dt);
  }
}
