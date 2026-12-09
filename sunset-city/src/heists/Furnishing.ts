import * as THREE from 'three';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import type { ItemKind, LootDef, PropDef } from '../missions/types';
import { Builder, glassBox, textTexture } from './InteriorKit';

/**
 * L'ameublement des intérieurs de mission (jalon 12, sorti de `StandardInterior`) : le butin
 * (coffres, vitrines, socles, bacs, tableaux), le boîtier d'alarme, et le catalogue de meubles.
 * L'intérieur standard (les boutiques) et les intérieurs sur mesure (la villa) s'en servent tous
 * les deux : un même `LootDef` ou `PropDef` donne le même objet partout.
 *
 * Tout est construit dans le repère du monde, posé sur le sol `floor`.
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

export class Furnishing {
  private readonly states = new Map<string, LootState>();
  private readonly leds: THREE.Mesh[] = [];
  private time = 0;

  constructor(readonly b: Builder, readonly floor: number) {}

  /* ------------------------------------------------------------------ */
  /* Butin                                                               */
  /* ------------------------------------------------------------------ */

  /** Construit un butin (coffre, vitrine, socle, à ramasser, tableau). */
  add(l: LootDef): void {
    const { b } = this;
    const f = this.floor;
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
    } else if (l.kind === 'painting') {
      // Tableau accroché au mur (face vers `facing`) : cadre doré, toile peinte. On découpe la
      // toile : le cadre vide reste au mur.
      const [w, h] = l.size ?? [1.2, 1.5];
      const g = new THREE.Group();
      g.position.set(l.x, f + (l.size ? 1.25 + h / 2 : 2.0), l.z);
      g.rotation.y = l.facing ?? 0;
      const frame = b.mat('#c9a227', 0.45);
      for (const [fw, fh, px, py] of [[w + 0.24, 0.12, 0, h / 2 + 0.06], [w + 0.24, 0.12, 0, -h / 2 - 0.06], [0.12, h, -w / 2 - 0.06, 0], [0.12, h, w / 2 + 0.06, 0]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.1), frame);
        m.position.set(px, py, 0.05);
        g.add(m);
      }
      const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), b.mat('#3a2a20', 0.2));
      back.position.z = 0.01;
      g.add(back);
      const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: paintingTexture(l.item ?? 'portrait') }));
      canvas.position.z = 0.03;
      g.add(canvas);
      // Petit cartel doré sous le cadre.
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.02), frame);
      tag.position.set(0, -h / 2 - 0.3, 0.01);
      g.add(tag);
      b.root.add(g);
      st.item = canvas;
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
    this.states.set(l.id, st);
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
      case 'egg': {
        // Œuf d'or émaillé sur un petit pied, ceinture de perles.
        const egg = add(new THREE.SphereGeometry(0.13, 18, 14), new THREE.MeshBasicMaterial({ color: '#d63a6b' }), 0, 0.3, 0);
        egg.scale.set(1, 1.3, 1);
        add(new THREE.TorusGeometry(0.13, 0.018, 6, 20), gold, 0, 0.3, 0, Math.PI / 2);
        add(new THREE.TorusGeometry(0.1, 0.014, 6, 18), gold, 0, 0.42, 0, Math.PI / 2);
        add(new THREE.CylinderGeometry(0.05, 0.08, 0.12, 12), gold, 0, 0.08, 0);
        add(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#7ff0ff' }), 0, 0.48, 0);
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

  /**
   * Boîtier d'alarme sur un mur extérieur, sonnerie rouge au-dessus. `rot` oriente sa face
   * avant (+Z local) vers l'extérieur.
   */
  alarmBox(pos: { x: number; y: number; z: number }, rot: number): void {
    const { x, y, z } = pos;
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
    g.rotation.y = rot;
    this.b.root.add(g);
    this.leds.push(led);
  }
  /* ------------------------------------------------------------------ */
  /* Décor : le catalogue                                                */
  /* ------------------------------------------------------------------ */

  /** Pose un meuble du catalogue (avec ses collisions). */
  prop(p: PropDef): void {
    const { b } = this;
    const f = this.floor;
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
      // --- Meubles de la villa (jalon 12) ---------------------------------------------------
      case 'piano': {
        // Piano à queue noir, couvercle relevé, clavier vers +Z.
        const black = '#1c1630';
        box(1.5, 0.32, 1.9, black, 0, 0.86, -0.15);
        box(1.5, 0.1, 0.3, '#f6eedc', 0, 0.78, 0.86, 0.4);
        box(1.5, 0.12, 0.08, black, 0, 0.9, 1.02);
        for (const [x, z] of [[-0.65, 0.7], [0.65, 0.7], [0, -0.95]]) box(0.1, 0.7, 0.1, black, x, 0.35, z);
        const lid = box(1.45, 0.04, 1.8, black, -0.3, 1.45, -0.15);
        lid.rotation.z = 0.55;
        box(0.03, 0.6, 0.03, '#c9a227', 0.5, 1.25, -0.15);
        box(0.8, 0.5, 0.35, black, 0, 0.25, 1.45);
        solid(1.5, 1.05, 2.3, 0, 0.05);
        break;
      }
      case 'bookcase': {
        // Bibliothèque haute, garnie de livres reliés.
        const l = L ?? 2.4;
        const wood = p.color ?? '#5b3a29';
        const books = ['#7a2b44', '#2d2366', '#2b5f4a', '#c9a227', '#8a5a3c', '#3e7f86', '#a33b3b'];
        box(l, 2.9, 0.06, wood, 0, 1.45, -0.2);
        for (const y of [0.05, 0.75, 1.45, 2.15, 2.85]) box(l, 0.06, 0.44, wood, 0, y, 0);
        for (const sx of [-l / 2, l / 2]) box(0.06, 2.9, 0.44, wood, sx, 1.45, 0);
        for (let row = 0; row < 4; row++) {
          for (let i = 0; i < Math.floor(l / 0.08); i++) {
            if ((i * 5 + row * 7) % 13 === 0) continue;
            const hgt = 0.42 + ((i * 7 + row) % 4) * 0.05;
            box(0.06, hgt, 0.32, books[(i * 3 + row * 2) % books.length], -l / 2 + 0.08 + i * 0.08, 0.08 + row * 0.7 + hgt / 2, 0, 0.3);
          }
        }
        solid(l, 2.9, 0.46);
        break;
      }
      case 'armchair': {
        const c = p.color ?? '#2b5f4a';
        box(0.9, 0.42, 0.85, c, 0, 0.21, 0);
        box(0.9, 0.7, 0.18, c, 0, 0.75, -0.34);
        for (const sx of [-0.4, 0.4]) box(0.14, 0.62, 0.85, c, sx, 0.4, 0);
        box(0.7, 0.1, 0.62, '#f6eedc', 0, 0.47, 0.05, 0.3);
        solid(0.9, 0.9, 0.85);
        break;
      }
      case 'table': {
        // Table (salle à manger ou bureau) : plateau, quatre pieds, chandelier au milieu.
        const l = L ?? 2.0;
        const c = p.color ?? '#5b3a29';
        box(l, 0.07, 1.0, c, 0, 0.76, 0);
        for (const [x, z] of [[-l / 2 + 0.1, -0.4], [l / 2 - 0.1, -0.4], [-l / 2 + 0.1, 0.4], [l / 2 - 0.1, 0.4]]) box(0.08, 0.74, 0.08, '#3a2a20', x, 0.37, z);
        box(0.12, 0.05, 0.12, PALETTE.mustard, 0, 0.82, 0, 0.4);
        box(0.03, 0.3, 0.03, PALETTE.mustard, 0, 0.97, 0, 0.4);
        box(0.05, 0.12, 0.05, '#fff6e0', 0, 1.18, 0, 0.9);
        solid(l, 0.8, 1.0);
        break;
      }
      case 'lowTable': {
        const l = L ?? 1.2;
        box(l, 0.06, 0.7, p.color ?? '#3a2a20', 0, 0.42, 0);
        box(l - 0.2, 0.39, 0.5, '#2b2440', 0, 0.2, 0);
        box(0.18, 0.2, 0.18, '#7ff0ff', 0.2, 0.55, 0, 0.5);
        solid(l, 0.45, 0.7);
        break;
      }
      case 'statue': {
        // Buste de marbre sur sa colonne.
        const marble = '#f3efe6';
        box(0.55, 1.1, 0.55, '#d9d2c3', 0, 0.55, 0);
        box(0.65, 0.08, 0.65, marble, 0, 1.14, 0, 0.35);
        const bust = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.32, 14), b.mat(marble, 0.35));
        bust.position.y = 1.34;
        g.add(bust);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), b.mat(marble, 0.35));
        head.position.y = 1.62;
        head.scale.set(0.9, 1.1, 1);
        g.add(head);
        solid(0.55, 1.8, 0.55);
        break;
      }
      case 'fireplace': {
        // Cheminée de marbre contre le mur (dos vers -Z), feu qui couve, chandeliers.
        const stone = '#e8e0d0';
        box(2.2, 1.3, 0.5, stone, 0, 0.65, 0);
        box(2.5, 0.12, 0.62, '#f6f0e4', 0, 1.36, 0.02, 0.35);
        const hearth = box(1.2, 0.8, 0.06, '#1c1630', 0, 0.45, 0.23);
        hearth.renderOrder = 1;
        box(0.9, 0.26, 0.04, '#ff8c42', 0, 0.2, 0.25, 1.2);
        box(0.5, 0.16, 0.04, '#ffe08a', 0, 0.16, 0.27, 1.4);
        box(1.4, 0.1, 0.6, '#3a3346', 0, 0.05, 0.5);
        for (const sx of [-0.85, 0.85]) {
          box(0.08, 0.32, 0.08, PALETTE.mustard, sx, 1.58, 0, 0.4);
          box(0.05, 0.1, 0.05, '#fff6e0', sx, 1.79, 0, 0.9);
        }
        solid(2.2, 1.4, 0.5);
        break;
      }
      case 'stove': {
        box(1.0, 0.9, 0.65, '#f6f0e4', 0, 0.45, 0, 0.3);
        box(1.0, 0.04, 0.65, '#2b2440', 0, 0.92, 0);
        for (const x of [-0.3, 0.3]) for (const z of [-0.15, 0.15]) box(0.2, 0.02, 0.2, '#6b6380', x, 0.95, z);
        box(0.7, 0.4, 0.02, '#2b2440', 0, 0.45, 0.33, 0.2);
        box(1.0, 0.3, 0.1, '#f6f0e4', 0, 1.1, -0.28, 0.3);
        solid(1.0, 1.0, 0.65);
        break;
      }
      case 'fridge':
        box(0.8, 1.8, 0.7, p.color ?? '#bfe6d6', 0, 0.9, 0, 0.3);
        box(0.04, 0.5, 0.06, '#d9dde6', 0.3, 1.2, 0.37, 0.4);
        box(0.76, 0.02, 0.02, '#8d9483', 0, 1.25, 0.36);
        solid(0.8, 1.8, 0.7);
        break;
      case 'cabinet': {
        // Placards de cuisine bas, plan de travail clair.
        const l = L ?? 2.4;
        box(l, 0.88, 0.62, p.color ?? '#bfe6d6', 0, 0.44, 0, 0.3);
        box(l + 0.04, 0.05, 0.66, '#f6f0e4', 0, 0.9, 0, 0.35);
        for (let i = 0; i < Math.floor(l / 0.6); i++) box(0.04, 0.16, 0.04, '#d9dde6', -l / 2 + 0.3 + i * 0.6, 0.7, 0.32, 0.4);
        solid(l, 0.92, 0.66);
        break;
      }
      case 'stairs': {
        // Grand escalier qui monte vers l'étage (on ne monte pas : la rampe ferme le passage).
        const l = L ?? 2.2;
        const n = 12;
        const rise = 0.34;
        const run = 0.36;
        const wood = p.color ?? '#7a2b44';
        for (let i = 0; i < n; i++) {
          box(l, rise * (i + 1), run, '#efe6d2', 0, (rise * (i + 1)) / 2, -i * run, 0.3);
          box(l - 0.5, 0.02, run, wood, 0, rise * (i + 1) + 0.01, -i * run, 0.3);
        }
        for (const sx of [-l / 2 + 0.06, l / 2 - 0.06]) {
          const rail = box(0.08, 0.08, n * run * 1.12, PALETTE.mustard, sx, rise * n * 0.5 + 0.95, -(n - 1) * run * 0.5, 0.4);
          rail.rotation.x = Math.atan2(rise, run);
          box(0.14, 1.1, 0.14, '#efe6d2', sx, 0.55, 0.25, 0.3);
        }
        solid(l, 1.2, n * run, 0, -(n - 1) * run * 0.5);
        break;
      }
      case 'chandelier': {
        // Lustre suspendu (y = hauteur du plafond donnée par `length`).
        const top = L ?? 4.0;
        box(0.03, 0.8, 0.03, PALETTE.mustard, 0, top - 0.4, 0, 0.4);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 24).rotateX(Math.PI / 2), b.mat(PALETTE.mustard, 0.5));
        ring.position.y = top - 0.85;
        g.add(ring);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), b.lampMat);
          bulb.position.set(Math.cos(a) * 0.55, top - 0.76, Math.sin(a) * 0.55);
          g.add(bulb);
        }
        const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), b.mat('#cdeeff', 0.6));
        drop.position.y = top - 1.05;
        g.add(drop);
        break;
      }
      case 'frame': {
        // Tableau de décor (on ne peut pas l'emporter) : `text` choisit la toile.
        const w = L ?? 1.0;
        const h = w * 1.25;
        for (const [fw, fh, px, py] of [[w + 0.2, 0.1, 0, h / 2 + 0.05], [w + 0.2, 0.1, 0, -h / 2 - 0.05], [0.1, h, -w / 2 - 0.05, 0], [0.1, h, w / 2 + 0.05, 0]]) box(fw, fh, 0.08, '#c9a227', px, 2.05 + py, 0.04, 0.4);
        const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: paintingTexture(p.text ?? 'landscape') }));
        canvas.position.set(0, 2.05, 0.03);
        g.add(canvas);
        break;
      }
      case 'window': {
        // Fenêtre vue de l'intérieur : nuit bleue derrière les carreaux, rideaux, lambrequin.
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.1), new THREE.MeshBasicMaterial({ color: '#1d3557' }));
        glass.position.set(0, 2.25, 0.02);
        g.add(glass);
        for (const y of [1.55, 2.25, 2.95]) box(1.2, 0.04, 0.03, '#f6f0e4', 0, y, 0.03, 0.35);
        box(0.04, 2.1, 0.03, '#f6f0e4', 0, 2.25, 0.03, 0.35);
        const c = p.color ?? '#7a2b44';
        for (const sx of [-0.72, 0.72]) box(0.36, 2.5, 0.08, c, sx, 2.1, 0.08);
        box(1.9, 0.3, 0.12, c, 0, 3.4, 0.08);
        break;
      }
      case 'console': {
        // Console de hall : plateau doré, vase de fleurs.
        box(1.4, 0.05, 0.45, '#f6f0e4', 0, 0.86, 0, 0.35);
        for (const sx of [-0.62, 0.62]) box(0.06, 0.84, 0.06, PALETTE.mustard, sx, 0.42, 0.12, 0.4);
        box(0.18, 0.3, 0.18, '#3e7f86', 0, 1.04, 0, 0.3);
        for (const [x, y, z, col] of [[0, 1.32, 0, '#ff4f9a'], [0.1, 1.28, 0.05, '#ffe08a'], [-0.1, 1.3, -0.04, '#ff8c42']] as const) {
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), b.mat(col, 0.4));
          fl.position.set(x, y, z);
          g.add(fl);
        }
        solid(1.4, 0.9, 0.45);
        break;
      }
    }
    b.static(g);
  }

  /* ------------------------------------------------------------------ */
  /* État du butin                                                       */
  /* ------------------------------------------------------------------ */

  isTaken(id: string): boolean {
    return this.states.get(id)?.taken ?? true;
  }

  take(id: string): void {
    const s = this.states.get(id);
    if (!s) return;
    s.taken = true;
    s.item.visible = false;
    if (s.glass) s.glass.visible = false;
  }

  isUnlocked(id: string): boolean {
    const s = this.states.get(id);
    return !s?.door || s.target !== 0;
  }

  unlock(id: string): void {
    const s = this.states.get(id);
    if (s?.door) s.target = -Math.PI * 0.62;
  }

  /** Voyant des boîtiers d'alarme : rouge branché, éteint coupé. */
  setAlarmCut(cut: boolean): void {
    for (const led of this.leds) (led.material as THREE.MeshBasicMaterial).color.set(cut ? '#3a2a2e' : '#ff2a3d');
  }

  /** Tout le butin remis en place, alarme rebranchée. */
  reset(): void {
    for (const s of this.states.values()) {
      s.taken = false;
      s.item.visible = true;
      if (s.glass) s.glass.visible = true;
      s.angle = s.target = 0;
      if (s.door) s.door.rotation.y = 0;
    }
    this.setAlarmCut(false);
  }

  update(dt: number): void {
    this.time += dt;
    for (const s of this.states.values()) {
      if (s.door) {
        s.angle += (s.target - s.angle) * (1 - Math.exp(-3 * dt));
        s.door.rotation.y = s.angle;
      }
      if (s.spin) s.spin.rotation.y = this.time * 0.8;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Les toiles (peintes au canevas, aucune image externe)                */
/* ------------------------------------------------------------------ */

const paintings = new Map<string, THREE.CanvasTexture>();

/**
 * Une toile peinte par le code. `portrait` : « La Dame au flamant » (Aurelio Monti, peintre
 * inventé), la cible de la villa ; `seascape` : une marine ; `ancestor` : l'aïeul Montclair ;
 * `abstract` : une toile moderne ; sinon un paysage de palmiers.
 */
export function paintingTexture(kind: ItemKind | string): THREE.CanvasTexture {
  const cached = paintings.get(kind);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d')!;
  const W = 256;
  const H = 320;
  const sky = (top: string, bottom: string, y1 = H) => {
    const grad = g.createLinearGradient(0, 0, 0, y1);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, y1);
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, color: string, rot = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  };
  switch (kind) {
    case 'portrait': {
      // Coucher de soleil, une dame en robe turquoise, un flamant rose à son côté.
      sky('#ff8c42', '#ff4f9a', 200);
      ellipse(190, 150, 46, 46, '#ffe08a');
      g.fillStyle = '#2d2366';
      g.fillRect(0, 200, W, H - 200);
      // La dame : robe en cloche, buste, cou, tête, chignon, perles.
      g.fillStyle = '#2ec4b6';
      g.beginPath();
      g.moveTo(70, 300);
      g.lineTo(150, 300);
      g.lineTo(125, 170);
      g.lineTo(95, 170);
      g.closePath();
      g.fill();
      ellipse(110, 160, 22, 26, '#2ec4b6');
      g.fillStyle = '#f2c5a0';
      g.fillRect(104, 118, 12, 24);
      ellipse(110, 104, 18, 22, '#f2c5a0');
      ellipse(110, 82, 20, 12, '#1c1630');
      ellipse(122, 74, 10, 10, '#1c1630');
      for (let i = 0; i < 7; i++) ellipse(99 + i * 3.7, 142 + Math.sin(i / 2) * 2, 2.4, 2.4, '#fff6e0');
      ellipse(104, 104, 2, 2, '#1c1630');
      ellipse(116, 104, 2, 2, '#1c1630');
      g.fillStyle = '#c8243a';
      g.fillRect(106, 114, 8, 3);
      // Le flamant : corps, cou en S, tête, bec noir, patte.
      ellipse(195, 210, 30, 18, '#ff9ad5', -0.2);
      g.strokeStyle = '#ff9ad5';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(215, 200);
      g.bezierCurveTo(240, 170, 185, 150, 205, 120);
      g.stroke();
      ellipse(208, 116, 9, 8, '#ff9ad5');
      g.fillStyle = '#1c1630';
      g.beginPath();
      g.moveTo(214, 114);
      g.lineTo(226, 124);
      g.lineTo(212, 121);
      g.fill();
      g.strokeStyle = '#ff7ac0';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(195, 226);
      g.lineTo(197, 300);
      g.stroke();
      break;
    }
    case 'seascape':
      sky('#7ff0ff', '#cdeeff', 170);
      g.fillStyle = '#1d6fa3';
      g.fillRect(0, 170, W, H - 170);
      for (let i = 0; i < 9; i++) ellipse(20 + i * 30, 200 + (i % 3) * 30, 18, 3, '#cdeeff');
      // Un voilier.
      g.fillStyle = '#5b3a29';
      g.fillRect(90, 180, 80, 16);
      g.fillStyle = '#fff6e0';
      g.beginPath();
      g.moveTo(128, 70);
      g.lineTo(128, 176);
      g.lineTo(80, 176);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(134, 90);
      g.lineTo(134, 176);
      g.lineTo(170, 176);
      g.closePath();
      g.fill();
      break;
    case 'ancestor':
      // L'aïeul Montclair : fond sombre, habit noir, favoris blancs, médaille.
      sky('#3a2a20', '#1c1630');
      ellipse(128, 300, 90, 120, '#1c1630');
      g.fillStyle = '#f6eedc';
      g.fillRect(116, 178, 24, 40);
      ellipse(128, 130, 42, 52, '#e0b48c');
      ellipse(96, 140, 10, 26, '#f6eedc');
      ellipse(160, 140, 10, 26, '#f6eedc');
      ellipse(128, 86, 40, 16, '#f6eedc');
      ellipse(112, 126, 4, 4, '#1c1630');
      ellipse(144, 126, 4, 4, '#1c1630');
      g.fillStyle = '#f6eedc';
      g.fillRect(110, 150, 36, 6);
      ellipse(160, 250, 10, 10, '#c9a227');
      break;
    case 'abstract':
      sky('#f6eedc', '#f6eedc');
      g.fillStyle = '#c8243a';
      g.fillRect(30, 40, 110, 130);
      g.fillStyle = '#2d2366';
      g.fillRect(150, 30, 70, 70);
      g.fillStyle = '#ffcc3d';
      g.fillRect(120, 190, 110, 100);
      ellipse(70, 240, 40, 40, '#2ec4b6');
      g.fillStyle = '#1c1630';
      g.fillRect(140, 30, 6, 270);
      g.fillRect(20, 176, 220, 6);
      break;
    default:
      // Paysage : dunes, palmiers, soleil couchant.
      sky('#ffb37a', '#ffe08a', 220);
      ellipse(128, 210, 60, 60, '#ff8c42');
      g.fillStyle = '#c8a36a';
      g.fillRect(0, 220, W, H - 220);
      for (const [x, h] of [[60, 140], [200, 110]]) {
        g.strokeStyle = '#5b3a29';
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(x, 230);
        g.quadraticCurveTo(x + 10, 230 - h / 2, x, 230 - h);
        g.stroke();
        for (let i = 0; i < 6; i++) ellipse(x + Math.cos(i) * 22, 230 - h + Math.sin(i * 2) * 6, 26, 7, '#2b5f4a', i);
      }
  }
  // Craquelure légère et vernis : un fin cadre sombre peint.
  g.strokeStyle = 'rgba(28,22,48,0.35)';
  g.lineWidth = 6;
  g.strokeRect(3, 3, W - 6, H - 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  paintings.set(kind, tex);
  return tex;
}
