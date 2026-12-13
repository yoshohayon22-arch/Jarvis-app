// Constructeur d'architecture : sols, murs avec ouvertures (portes, fenêtres, baies),
// plafonds, toits. Toute la géométrie statique est construite en coordonnées monde,
// avec des UV « monde » (motif à l'échelle réelle), puis fusionnée par
// (matériau, zone) : quelques dizaines d'appels de dessin pour toute la villa.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Physics } from '../core/Physics';
import { MaterialLib, tileOf } from './Materials';

export type V3 = [number, number, number];

export interface Opening {
  /** Position du centre le long du mur (coordonnée x ou z selon le mur). */
  c: number;
  /** Largeur de l'ouverture. */
  w: number;
  /** Bas (allège) et haut (linteau), en hauteur absolue. */
  y0: number;
  y1: number;
  kind: 'door' | 'window' | 'glazing' | 'void';
  /** Pour les vitrages : nombre de panneaux. */
  panes?: number;
  /** Porte : angle d'ouverture du battant (radians), null = pas de battant. */
  leaf?: number | null;
}

export interface WallOpts {
  y0: number;
  y1: number;
  t?: number;
  /** Matériau et zone côté « moins » (x ou z plus petit). */
  neg: [string, string];
  /** Matériau et zone côté « plus ». */
  pos: [string, string];
  openings?: Opening[];
  collide?: boolean;
}

interface Batch {
  mat: string;
  zone: string;
  geos: THREE.BufferGeometry[];
  cast: boolean;
  receive: boolean;
}

export class Builder {
  private batches = new Map<string, Batch>();
  readonly group = new THREE.Group();
  /** Rectangles des zones intérieures (pour savoir dans quelle pièce on est). */
  readonly zones: { id: string; min: V3; max: V3 }[] = [];

  constructor(readonly lib: MaterialLib, readonly physics: Physics) {
    this.group.name = 'architecture';
  }

  zone(id: string, min: V3, max: V3): void {
    this.zones.push({ id, min, max });
  }

  zoneAt(p: THREE.Vector3): string {
    for (const z of this.zones) {
      if (p.x >= z.min[0] && p.x <= z.max[0] && p.y >= z.min[1] && p.y <= z.max[1] && p.z >= z.min[2] && p.z <= z.max[2]) return z.id;
    }
    return 'outside';
  }

  /** Ajoute une géométrie déjà en coordonnées monde au lot (matériau, zone). */
  add(mat: string, zone: string, geo: THREE.BufferGeometry, cast = true, receive = true): void {
    const k = `${mat}|${zone}|${cast ? 1 : 0}`;
    let b = this.batches.get(k);
    if (!b) this.batches.set(k, (b = { mat, zone, geos: [], cast, receive }));
    // On normalise les attributs pour permettre la fusion.
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    b.geos.push(g);
  }

  /** Boîte alignée sur les axes, avec UV monde. */
  box(mat: string, zone: string, min: V3, max: V3, opts: { collide?: boolean; cast?: boolean; tile?: number; faces?: string } = {}): void {
    const sx = max[0] - min[0], sy = max[1] - min[1], sz = max[2] - min[2];
    if (sx <= 0 || sy <= 0 || sz <= 0) return;
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    worldUV(g, opts.tile ?? tileOf(mat));
    if (opts.faces) keepFaces(g, opts.faces);
    this.add(mat, zone, g, opts.cast ?? true);
    if (opts.collide ?? true) this.physics.addBox(min, max);
  }

  /** Mur aligné sur X (court le long de X, à z fixe), centré sur z. */
  wallX(z: number, x0: number, x1: number, o: WallOpts): void {
    this.wall('x', z, x0, x1, o);
  }

  /** Mur aligné sur Z (court le long de Z, à x fixe), centré sur x. */
  wallZ(x: number, z0: number, z1: number, o: WallOpts): void {
    this.wall('z', x, z0, z1, o);
  }

  private wall(axis: 'x' | 'z', at: number, a0: number, a1: number, o: WallOpts): void {
    const t = o.t ?? 0.2;
    const ops = [...(o.openings ?? [])].sort((p, q) => p.c - q.c);
    // Fabrique une portion de mur [s0,s1] x [y0,y1] avec ses deux faces.
    const piece = (s0: number, s1: number, y0: number, y1: number, collide = true) => {
      if (s1 - s0 < 1e-3 || y1 - y0 < 1e-3) return;
      for (const side of [-1, 1] as const) {
        const [mat, zone] = side < 0 ? o.neg : o.pos;
        const d0 = side < 0 ? at - t / 2 : at;
        const d1 = side < 0 ? at : at + t / 2;
        const min: V3 = axis === 'x' ? [s0, y0, d0] : [d0, y0, s0];
        const max: V3 = axis === 'x' ? [s1, y1, d1] : [d1, y1, s1];
        this.box(mat, zone, min, max, { collide: false });
      }
      if (collide && (o.collide ?? true)) {
        const min: V3 = axis === 'x' ? [s0, y0, at - t / 2] : [at - t / 2, y0, s0];
        const max: V3 = axis === 'x' ? [s1, y1, at + t / 2] : [at + t / 2, y1, s1];
        this.physics.addBox(min, max);
      }
    };
    let cursor = a0;
    for (const op of ops) {
      const s0 = op.c - op.w / 2, s1 = op.c + op.w / 2;
      piece(cursor, s0, o.y0, o.y1);
      piece(s0, s1, o.y0, op.y0, op.kind !== 'door' && op.kind !== 'void'); // allège
      piece(s0, s1, op.y1, o.y1); // linteau
      this.fillOpening(axis, at, t, op, o);
      cursor = s1;
    }
    piece(cursor, a1, o.y0, o.y1);
  }

  /** Menuiseries : cadres, vitrages, battants de porte. */
  private fillOpening(axis: 'x' | 'z', at: number, t: number, op: Opening, o: WallOpts): void {
    const s0 = op.c - op.w / 2, s1 = op.c + op.w / 2;
    const zoneIn = o.neg[1] !== 'outside' ? o.neg[1] : o.pos[1];
    const mk = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number): [V3, V3] =>
      axis === 'x' ? [[a0, y0, at + d0], [a1, y1, at + d1]] : [[at + d0, y0, a0], [at + d1, y1, a1]];
    const fr = 0.05; // épaisseur visible du cadre
    if (op.kind === 'window' || op.kind === 'glazing') {
      const panes = op.panes ?? Math.max(1, Math.round(op.w / 1.5));
      const depth = 0.07;
      // Cadre périphérique en aluminium bronze (typique des années 60).
      const frame = (min: V3, max: V3) => this.box('frameMetal', zoneIn, min, max, { collide: false });
      frame(...mk(s0, s1, op.y0, op.y0 + fr, -depth, depth));
      frame(...mk(s0, s1, op.y1 - fr, op.y1, -depth, depth));
      frame(...mk(s0, s0 + fr, op.y0, op.y1, -depth, depth));
      frame(...mk(s1 - fr, s1, op.y0, op.y1, -depth, depth));
      for (let i = 1; i < panes; i++) {
        const c = s0 + (op.w * i) / panes;
        frame(...mk(c - fr / 2, c + fr / 2, op.y0, op.y1, -depth, depth));
      }
      // Tablette de fenêtre côté intérieur.
      if (op.kind === 'window' && op.y0 > o.y0 + 0.3) {
        this.box('teak', zoneIn, ...mk(s0 - 0.03, s1 + 0.03, op.y0 - 0.03, op.y0, -t / 2 - 0.04, t / 2 + 0.04), { collide: false });
      }
      // Vitre (une seule plaque, sans ombre portée).
      const [gmin, gmax] = mk(s0 + fr, s1 - fr, op.y0 + fr, op.y1 - fr, -0.006, 0.006);
      const g = new THREE.BoxGeometry(gmax[0] - gmin[0], gmax[1] - gmin[1], gmax[2] - gmin[2]);
      g.translate((gmin[0] + gmax[0]) / 2, (gmin[1] + gmax[1]) / 2, (gmin[2] + gmax[2]) / 2);
      worldUV(g, 1);
      this.add('glass', 'outside', g, false, false);
      this.physics.addBox(...mk(s0, s1, op.y0, op.y1, -0.05, 0.05));
    } else if (op.kind === 'door') {
      const zone = zoneIn;
      const trim = 0.07;
      // Chambranle en teck des deux côtés.
      for (const d of [-1, 1]) {
        const d0 = d < 0 ? -t / 2 - 0.02 : t / 2;
        const d1 = d < 0 ? -t / 2 : t / 2 + 0.02;
        this.box('teak', zone, ...mk(s0 - trim, s0, op.y0, op.y1 + trim, d0, d1), { collide: false });
        this.box('teak', zone, ...mk(s1, s1 + trim, op.y0, op.y1 + trim, d0, d1), { collide: false });
        this.box('teak', zone, ...mk(s0 - trim, s1 + trim, op.y1, op.y1 + trim, d0, d1), { collide: false });
      }
      // Ébrasement (épaisseur du mur dans l'ouverture).
      this.box('teak', zone, ...mk(s0, s0 + 0.02, op.y0, op.y1, -t / 2, t / 2), { collide: false });
      this.box('teak', zone, ...mk(s1 - 0.02, s1, op.y0, op.y1, -t / 2, t / 2), { collide: false });
      this.box('teak', zone, ...mk(s0, s1, op.y1 - 0.02, op.y1, -t / 2, t / 2), { collide: false });
      if (op.leaf !== null && op.leaf !== undefined) this.doorLeaf(axis, at, op, zone);
    }
  }

  /** Battant de porte en teck, ouvert d'un angle donné (pivot sur le bord s0). */
  private doorLeaf(axis: 'x' | 'z', at: number, op: Opening, zone: string): void {
    const w = op.w - 0.04, h = op.y1 - op.y0 - 0.02, th = 0.045;
    const g = new THREE.BoxGeometry(w, h, th);
    g.translate(w / 2, h / 2, 0);
    const ang = op.leaf ?? 0;
    const m = new THREE.Matrix4().makeRotationY(axis === 'x' ? -ang : -ang + Math.PI / 2);
    g.applyMatrix4(m);
    const hinge = axis === 'x' ? new THREE.Vector3(op.c - op.w / 2 + 0.02, op.y0 + 0.01, at) : new THREE.Vector3(at, op.y0 + 0.01, op.c - op.w / 2 + 0.02);
    g.translate(hinge.x, hinge.y, hinge.z);
    worldUV(g, tileOf('teak'));
    this.add('teak', zone, g);
    // Poignée en laiton.
    const k = new THREE.SphereGeometry(0.03, 12, 8);
    const local = new THREE.Vector3(w - 0.08, 1.0, th / 2 + 0.03).applyMatrix4(m).add(hinge);
    k.translate(local.x, local.y, local.z);
    worldUV(k, 1);
    this.add('brass', zone, k);
    const bb = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
    this.physics.addBox(bb.min.toArray() as V3, bb.max.toArray() as V3);
  }

  /** Fusionne tous les lots en maillages. */
  finalize(): THREE.Group {
    for (const b of this.batches.values()) {
      const merged = mergeGeometries(b.geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mat = this.lib.forZone(this.lib.get(b.mat), b.zone);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = b.cast;
      mesh.receiveShadow = b.receive;
      mesh.name = `${b.mat}@${b.zone}`;
      mesh.userData.zone = b.zone;
      mesh.matrixAutoUpdate = false;
      if (b.mat === 'glass' || b.mat === 'water') mesh.renderOrder = 2;
      this.group.add(mesh);
      for (const g of b.geos) g.dispose();
    }
    this.batches.clear();
    return this.group;
  }
}

/** Calcule des UV « monde » : projection planaire selon l'axe dominant de la normale. */
export function worldUV(g: THREE.BufferGeometry, tile: number): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = x; v = -z; }
    else if (ax >= az) { u = z * Math.sign(nor.getX(i) || 1) * -1; v = y; }
    else { u = x * Math.sign(nor.getZ(i) || 1); v = y; }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Supprime des faces d'une BoxGeometry (lettres : px nx py ny pz nz). */
function keepFaces(g: THREE.BufferGeometry, faces: string): void {
  // Ordre des groupes de BoxGeometry : +x, -x, +y, -y, +z, -z
  const names = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  const keep = names.map((n) => faces.includes(n));
  const idx = g.index!;
  const out: number[] = [];
  g.groups.forEach((gr, i) => {
    if (!keep[i]) return;
    for (let j = gr.start; j < gr.start + gr.count; j++) out.push(idx.getX(j));
  });
  g.setIndex(out);
  g.clearGroups();
}
