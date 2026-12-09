import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { BUILDINGS } from '../data/downtown';
import { storefrontLayout, type BuildingDef } from '../world/Buildings';
import type { FloorStyle, ItemKind, LootDef, MissionDef, MissionInterior, PropDef } from '../missions/types';
import { Builder, Door, checkerTexture, glassBox, parquetTexture, textTexture } from './InteriorKit';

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

interface LootState {
  def: LootDef;
  /** Ce qui disparaît quand on le prend. */
  item: THREE.Object3D;
  glass: THREE.Object3D | null;
  taken: boolean;
  /** Coffre : porte animée. */
  door: THREE.Group | null;
  angle: number;
  target: number;
  /** Objet qui tourne doucement sur son socle. */
  spin: THREE.Object3D | null;
}

export class StandardInterior implements MissionInterior {
  readonly serviceDoor: Door;
  private readonly frontDoor: Door;
  private readonly b: Builder;
  private readonly loot = new Map<string, LootState>();
  private readonly alarmLed: THREE.Mesh;
  private readonly bld: BuildingDef;
  private time = 0;

  /** Façade (rue) et mur arrière, en z ; `dir` = +1 si la façade est au sud. */
  private readonly front: number;
  private readonly back: number;
  private readonly dir: 1 | -1;

  constructor(scene: THREE.Scene, physics: Physics, private readonly m: MissionDef) {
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
    for (const p of m.props ?? []) this.buildProp(p);
    for (const l of m.loot) this.buildLoot(l);
    this.alarmLed = this.buildAlarmBox();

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
  /* Butin                                                               */
  /* ------------------------------------------------------------------ */

  private buildLoot(l: LootDef): void {
    const { b } = this;
    const f = this.m.shell.floor;
    const st: LootState = { def: l, item: new THREE.Group(), glass: null, taken: false, door: null, angle: 0, target: 0, spin: null };
    if (l.kind === 'safe') {
      const g = new THREE.Group();
      g.position.set(l.x, f, l.z);
      g.rotation.y = l.facing ?? 0;
      const w = 1.0;
      const h = 1.2;
      const d = 0.8;
      const steel = b.mat('#4f5d63', 0.3);
      // Caisson ouvert à l'avant (+Z local), porte à part.
      for (const [sx, sy, sz, px, py, pz] of [
        [w, 0.1, d, 0, 0.05, 0], [w, 0.1, d, 0, h - 0.05, 0], [0.1, h, d, -w / 2 + 0.05, h / 2, 0],
        [0.1, h, d, w / 2 - 0.05, h / 2, 0], [w, h, 0.1, 0, h / 2, -d / 2 + 0.05],
      ]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), steel);
        p.position.set(px, py, pz);
        g.add(p);
      }
      b.root.add(g);
      b.physics.addStaticBox({ x: l.x, y: f + h / 2, z: l.z }, { x: w / 2, y: h / 2, z: d / 2 }, l.facing ?? 0);
      const door = new THREE.Group();
      door.position.set(-w / 2, 0, d / 2);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), steel);
      leaf.position.set(w / 2, h / 2, 0.05);
      door.add(leaf);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 20).rotateX(Math.PI / 2), b.mat('#d9dde6', 0.4));
      dial.position.set(w / 2, h * 0.6, 0.12);
      door.add(dial);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), b.mat(PALETTE.mustard, 0.4));
      handle.position.set(w * 0.82, h * 0.45, 0.12);
      door.add(handle);
      g.add(door);
      st.door = door;
      const item = this.item(l.item ?? 'cash');
      item.position.set(0, 0.35, -0.05);
      g.add(item);
      st.item = item;
    } else if (l.kind === 'showcase') {
      // Meuble bas et vitrine en verre dessus.
      const hw = 0.55;
      const hd = 0.35;
      b.block(l.x - hw, l.x + hw, f, f + 0.85, l.z - hd, l.z + hd, b.mat('#5b3a29', 0.25));
      b.block(l.x - hw, l.x + hw, f + 0.85, f + 0.88, l.z - hd, l.z + hd, b.mat('#3d1830', 0.25), false);
      const glass = glassBox(hw * 2 - 0.06, 0.48, hd * 2 - 0.06);
      b.add(glass, l.x, f + 1.12, l.z);
      st.glass = glass;
      st.item = b.add(this.item(l.item ?? 'jewels'), l.x, f + 0.9, l.z);
    } else if (l.kind === 'pedestal') {
      // Colonne, cloche de verre, et l'objet qui tourne doucement.
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 20), b.mat('#f3e6cc', 0.3));
      col.position.set(l.x, f + 0.5, l.z);
      b.static(col);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), b.mat(PALETTE.mustard, 0.35));
      rim.position.set(l.x, f + 1.03, l.z);
      b.static(rim);
      b.physics.addStaticCylinder({ x: l.x, y: f + 0.5, z: l.z }, 0.5, 0.5);
      const glass = glassBox(0.9, 1.05, 0.9);
      b.add(glass, l.x, f + 1.58, l.z);
      st.glass = glass;
      const item = this.item(l.item ?? 'trophy');
      b.add(item, l.x, f + 1.1, l.z);
      st.item = item;
      st.spin = item;
      // Halo doré au sol : on le voit de la rue.
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 36).rotateX(-Math.PI / 2), b.mat(PALETTE.mustard, 0.5));
      b.add(ring, l.x, f + 0.012, l.z);
    } else {
      // À ramasser : un bac en bois, et ce qu'il contient.
      const bin = new THREE.Group();
      bin.position.set(l.x, f, l.z);
      bin.rotation.y = l.facing ?? 0;
      const wood = b.mat('#8a5a3c', 0.25);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.6), wood);
      box.position.y = 0.35;
      bin.add(box);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.16), new THREE.MeshBasicMaterial({ map: textTexture('RARE', '#ffe08a', '#c8243a', 256, 64) }));
      label.position.set(0, 0.5, 0.301);
      bin.add(label);
      b.static(bin);
      b.physics.addStaticBox({ x: l.x, y: f + 0.35, z: l.z }, { x: 0.45, y: 0.35, z: 0.3 }, l.facing ?? 0);
      const item = this.item(l.item ?? 'records');
      item.position.set(l.x, f + 0.7, l.z);
      item.rotation.y = l.facing ?? 0;
      b.root.add(item);
      st.item = item;
    }
    this.loot.set(l.id, st);
  }

  /** Les objets du butin, en petites formes simples. */
  private item(kind: ItemKind): THREE.Group {
    const g = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: '#ffcc3d' });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, 0, rz);
      g.add(mesh);
      return mesh;
    };
    switch (kind) {
      case 'sax': {
        // Corps incliné, culasse en U, pavillon évasé, bec, et quelques clés.
        add(new THREE.CylinderGeometry(0.045, 0.06, 0.5, 12), gold, 0, 0.42, 0, 0, 0.18);
        add(new THREE.TorusGeometry(0.07, 0.045, 8, 14, Math.PI), gold, 0.06, 0.17, 0, 0, Math.PI);
        add(new THREE.CylinderGeometry(0.055, 0.05, 0.22, 12), gold, 0.13, 0.25, 0, 0, -0.15);
        add(new THREE.CylinderGeometry(0.11, 0.06, 0.12, 16, 1, true), gold, 0.15, 0.4, 0, 0, -0.15);
        add(new THREE.CylinderGeometry(0.015, 0.025, 0.16, 8), gold, -0.08, 0.72, 0, 0, 0.9);
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6), new THREE.MeshBasicMaterial({ color: '#1c1630' }), -0.15, 0.77, 0, 0, 0.9);
        const pearl = new THREE.MeshBasicMaterial({ color: '#fff6e0' });
        for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.018, 6, 4), pearl, -0.02 - i * 0.012, 0.32 + i * 0.07, 0.05);
        break;
      }
      case 'records': {
        const colors = ['#ff4f9a', '#2ec4b6', '#ffe08a', '#ff8c42', '#7ff0ff', '#c9a0ff'];
        for (let i = 0; i < 6; i++) {
          const sleeve = add(new THREE.BoxGeometry(0.31, 0.31, 0.02), new THREE.MeshBasicMaterial({ color: colors[i] }), -0.3 + i * 0.12, 0.0, 0, 0, 0);
          sleeve.rotation.x = -0.25;
        }
        break;
      }
      case 'cash':
        for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.22, 0.08, 0.12), new THREE.MeshBasicMaterial({ color: '#8fd18a' }), -0.18 + (i % 2) * 0.24, 0.04 + Math.floor(i / 2) * 0.09, 0);
        break;
      case 'gold':
        for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.24, 0.09, 0.12), gold, -0.26 + i * 0.26, 0.05, 0);
        break;
      case 'diamond': {
        const d = add(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: '#7ff0ff' }), 0, 0.25, 0);
        d.scale.set(1, 1.3, 1);
        break;
      }
      case 'trophy':
        add(new THREE.CylinderGeometry(0.14, 0.06, 0.22, 16), gold, 0, 0.3, 0);
        add(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 8), gold, 0, 0.14, 0);
        add(new THREE.BoxGeometry(0.16, 0.06, 0.16), gold, 0, 0.04, 0);
        break;
      default:
        for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.035, 0.012, 6, 14), gold, -0.3 + i * 0.15, 0.04, 0, Math.PI / 2);
        add(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff9ad5' }), 0, 0.06, 0);
    }
    return g;
  }

  /** Boîtier d'alarme sur le mur extérieur (côté ruelle), sonnerie rouge au-dessus. Renvoie son voyant. */
  private buildAlarmBox(): THREE.Mesh {
    const { x, y, z } = this.m.alarm;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.14), toon('#9aa3a8')));
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.02), toon('#b8c0c4'));
    lid.position.z = 0.08;
    g.add(lid);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshBasicMaterial({ map: textTexture('ALARME', '#ffffff', '#c8243a', 256, 84) }));
    tag.position.set(0, 0.18, 0.092);
    g.add(tag);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a3d' }));
    led.position.set(0.15, -0.2, 0.095);
    g.add(led);
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), toon('#6b7276'));
    conduit.position.set(0, 0.82, 0);
    g.add(conduit);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d8283f'));
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, 1.45, 0.02);
    g.add(bell);
    g.position.set(x, y, z);
    // La face avant (+Z local) regarde la ruelle, à l'opposé de la façade.
    g.rotation.y = this.dir > 0 ? Math.PI : 0;
    this.b.root.add(g);
    return led;
  }

  /* ------------------------------------------------------------------ */
  /* Décor : le catalogue                                                */
  /* ------------------------------------------------------------------ */

  private buildProp(p: PropDef): void {
    const { b } = this;
    const f = this.m.shell.floor;
    const g = new THREE.Group();
    g.position.set(p.x, f, p.z);
    g.rotation.y = p.rot ?? 0;
    const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, glow = 0.25) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), b.mat(color, glow));
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    /** Collision en boîte (dans le repère du meuble). */
    const solid = (w: number, h: number, d: number, ox = 0, oz = 0) => {
      const r = p.rot ?? 0;
      const c = Math.cos(r);
      const s = Math.sin(r);
      b.physics.addStaticBox({ x: p.x + ox * c + oz * s, y: f + h / 2, z: p.z - ox * s + oz * c }, { x: w / 2, y: h / 2, z: d / 2 }, r);
    };
    const L = p.length;
    const sleeveColors = ['#ff4f9a', '#2ec4b6', '#ffe08a', '#ff8c42', '#7ff0ff', '#c9a0ff', '#f6eedc', '#1c1630'];
    switch (p.kind) {
      case 'counter': {
        const l = L ?? 3;
        box(l, 1.0, 0.56, p.color ?? '#5b3a29', 0, 0.5, 0);
        box(l + 0.1, 0.06, 0.68, '#efe0bd', 0, 1.03, 0, 0.3);
        box(l, 0.06, 0.02, PALETTE.mustard, 0, 0.25, 0.29, 0.35);
        solid(l, 1.06, 0.68);
        break;
      }
      case 'register':
        box(0.44, 0.3, 0.45, '#c9b38a', 0, 1.21, 0, 0.3);
        box(0.36, 0.14, 0.15, '#3a3346', 0, 1.43, -0.12, 0.3);
        break;
      case 'shelf': {
        // Étagère murale garnie de pochettes de disques (dos colorés).
        const l = L ?? 2.4;
        box(l, 2.2, 0.06, p.color ?? '#5b3a29', 0, 1.1, -0.17);
        for (const y of [0.05, 0.75, 1.45, 2.15]) box(l, 0.05, 0.4, p.color ?? '#5b3a29', 0, y, 0);
        for (const sx of [-l / 2, l / 2]) box(0.05, 2.2, 0.4, p.color ?? '#5b3a29', sx, 1.1, 0);
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < Math.floor(l / 0.09); i++) {
            if ((i * 7 + row * 3) % 11 === 0) continue;
            const c = sleeveColors[(i * 5 + row * 3) % sleeveColors.length];
            box(0.06, 0.5, 0.32, c, -l / 2 + 0.08 + i * 0.09, 0.33 + row * 0.7, 0, 0.3);
          }
        }
        solid(l, 2.2, 0.4);
        break;
      }
      case 'recordBin': {
        // Bac à disques : on feuillette les pochettes debout.
        const l = L ?? 1.6;
        box(l, 0.8, 0.8, p.color ?? '#8a5a3c', 0, 0.4, 0);
        for (let i = 0; i < Math.floor(l / 0.11); i++) {
          const c = sleeveColors[(i * 3) % sleeveColors.length];
          const s = box(0.03, 0.34, 0.31, c, -l / 2 + 0.12 + i * 0.11, 0.92, -0.18, 0.3);
          s.rotation.z = 0.25;
          const s2 = box(0.03, 0.34, 0.31, sleeveColors[(i * 3 + 2) % sleeveColors.length], -l / 2 + 0.12 + i * 0.11, 0.92, 0.18, 0.3);
          s2.rotation.z = 0.25;
        }
        solid(l, 0.8, 0.8);
        break;
      }
      case 'crate':
        box(0.9, 0.8, 0.9, p.color ?? '#a2774f', 0, 0.4, 0);
        for (const y of [0.2, 0.6]) box(0.92, 0.08, 0.92, '#7a5536', 0, y, 0);
        solid(0.9, 0.8, 0.9);
        break;
      case 'desk':
        box(1.6, 0.06, 0.8, p.color ?? '#5b3a29', 0, 0.76, 0);
        for (const [x, z] of [[-0.74, -0.34], [0.74, -0.34], [-0.74, 0.34], [0.74, 0.34]]) box(0.06, 0.76, 0.06, '#3a2a20', x, 0.38, z);
        box(0.36, 0.02, 0.26, '#f6eedc', -0.3, 0.8, 0.05, 0.4);
        box(0.08, 0.3, 0.08, PALETTE.mustard, 0.5, 0.94, -0.2, 0.35);
        box(0.26, 0.14, 0.2, '#fff1c8', 0.5, 1.12, -0.2, 0.9);
        solid(1.6, 0.8, 0.8);
        break;
      case 'plant': {
        box(0.42, 0.42, 0.42, p.color ?? '#c8643c', 0, 0.21, 0);
        const leaf = b.mat('#3f8f5a', 0.3);
        for (const [x, y, z, r] of [[0, 0.75, 0, 0.3], [0.15, 0.95, 0.05, 0.22], [-0.14, 0.9, -0.06, 0.24], [0, 1.15, 0, 0.18]]) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), leaf);
          s.position.set(x, y, z);
          g.add(s);
        }
        solid(0.42, 0.9, 0.42);
        break;
      }
      case 'poster': {
        const tex = textTexture(p.text ?? 'JAZZ', '#fff6d6', p.color ?? '#2d2366', 384, 512);
        const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshBasicMaterial({ map: tex }));
        poster.position.y = 2.0;
        g.add(poster);
        break;
      }
      case 'speaker':
        box(0.6, 1.3, 0.5, p.color ?? '#2b2440', 0, 0.65, 0);
        for (const [y, r] of [[0.95, 0.2], [0.45, 0.13]]) {
          const cone = new THREE.Mesh(new THREE.CircleGeometry(r, 18), b.mat('#6b6380', 0.3));
          cone.position.set(0, y, 0.252);
          g.add(cone);
        }
        solid(0.6, 1.3, 0.5);
        break;
      case 'rug': {
        const l = L ?? 2.4;
        const rug = new THREE.Mesh(new THREE.PlaneGeometry(l, l * 0.65).rotateX(-Math.PI / 2), b.mat(p.color ?? '#2d2366', 0.25));
        rug.position.y = 0.01;
        g.add(rug);
        const rim = new THREE.Mesh(new THREE.PlaneGeometry(l + 0.16, l * 0.65 + 0.16).rotateX(-Math.PI / 2), b.mat(PALETTE.mustard, 0.3));
        rim.position.y = 0.008;
        g.add(rim);
        break;
      }
      case 'sofa':
        box(2.0, 0.45, 0.9, p.color ?? '#7a2b44', 0, 0.22, 0);
        box(2.0, 0.5, 0.2, p.color ?? '#7a2b44', 0, 0.7, -0.35);
        for (const sx of [-0.95, 0.95]) box(0.18, 0.6, 0.9, p.color ?? '#7a2b44', sx, 0.4, 0);
        solid(2.0, 0.9, 0.9);
        break;
      case 'lamp':
        box(0.3, 0.04, 0.3, '#2b2440', 0, 0.02, 0);
        box(0.04, 1.5, 0.04, '#2b2440', 0, 0.77, 0);
        box(0.4, 0.3, 0.4, '#fff1c8', 0, 1.6, 0, 0.9);
        solid(0.3, 1.7, 0.3);
        break;
    }
    b.static(g);
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  setOpen(open: boolean): void {
    this.frontDoor.set(open, true);
    this.b.setLevel(open);
  }

  isTaken(id: string): boolean {
    return this.loot.get(id)?.taken ?? true;
  }

  take(id: string): void {
    const s = this.loot.get(id);
    if (!s) return;
    s.taken = true;
    s.item.visible = false;
    if (s.glass) s.glass.visible = false;
  }

  isUnlocked(id: string): boolean {
    const s = this.loot.get(id);
    return !s?.door || s.target !== 0;
  }

  unlock(id: string): void {
    const s = this.loot.get(id);
    if (s?.door) s.target = -Math.PI * 0.62;
  }

  setAlarmCut(cut: boolean): void {
    (this.alarmLed.material as THREE.MeshBasicMaterial).color.set(cut ? '#3a2a2e' : '#ff2a3d');
  }

  reset(): void {
    for (const s of this.loot.values()) {
      s.taken = false;
      s.item.visible = true;
      if (s.glass) s.glass.visible = true;
      s.angle = s.target = 0;
      if (s.door) s.door.rotation.y = 0;
    }
    this.serviceDoor.set(false, true);
    this.setAlarmCut(false);
  }

  update(dt: number): void {
    this.time += dt;
    this.frontDoor.update(dt);
    this.serviceDoor.update(dt);
    for (const s of this.loot.values()) {
      if (s.door) {
        s.angle += (s.target - s.angle) * (1 - Math.exp(-3 * dt));
        s.door.rotation.y = s.angle;
      }
      if (s.spin) s.spin.rotation.y = this.time * 0.8;
    }
  }
}
