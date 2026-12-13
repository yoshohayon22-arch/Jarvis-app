// Végétation procédurale légère (les arbres photogrammétriques font des millions de
// polygones, inutilisables ici) : palmiers, cyprès d'Italie et haies taillées.
// Chaque espèce est instanciée : un seul appel de dessin par partie (tronc, palmes).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialLib } from './Materials';
import type { Physics } from '../core/Physics';
import { mulberry32 } from './Landscape';
import { worldUV } from './Builder';

/** Texture d'une palme (folioles sur une nervure), dessinée sur un canvas. */
function frondTexture(): THREE.CanvasTexture {
  const W = 256, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  const rnd = mulberry32(7);
  // Folioles : longues lames fines, de part et d'autre de la nervure.
  for (let i = 0; i < 70; i++) {
    const y = 40 + (i / 70) * (H - 60);
    const t = i / 70;
    const len = (W / 2 - 8) * Math.sin(Math.min(1, t * 1.2 + 0.1) * Math.PI * 0.9) * (0.75 + rnd() * 0.25);
    for (const side of [-1, 1]) {
      const hue = 85 + rnd() * 25;
      const light = 22 + rnd() * 14 + t * 6;
      g.strokeStyle = `hsl(${hue}, ${38 + rnd() * 18}%, ${light}%)`;
      g.lineWidth = 5 + (1 - t) * 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(W / 2, y);
      g.quadraticCurveTo(W / 2 + side * len * 0.5, y + 18 + rnd() * 8, W / 2 + side * len, y + 46 + rnd() * 18);
      g.stroke();
    }
  }
  // Nervure centrale.
  g.strokeStyle = '#6b6a3a';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Palme : bande courbée vers le bas et pliée en V. Base à l'origine, vers +Z. */
function frondGeometry(len: number, width: number, droop: number): THREE.BufferGeometry {
  const sx = 4, sz = 14;
  const g = new THREE.PlaneGeometry(width, len, sx, sz);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, len / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const t = z / len;
    const y = t * len * 0.45 - droop * t * t * len; // monte puis retombe
    const fold = Math.abs(x) * 0.45; // pli en V
    p.setXYZ(i, x * (1 - t * 0.35), y + fold, z);
  }
  g.computeVertexNormals();
  return g;
}

export interface PalmSpot {
  pos: [number, number, number];
  height?: number;
}

export class Vegetation {
  readonly group = new THREE.Group();
  private frondMat: THREE.MeshStandardMaterial;
  private deadMat: THREE.MeshStandardMaterial;

  constructor(private lib: MaterialLib, private physics: Physics) {
    this.group.name = 'végétation';
    const tex = frondTexture();
    this.frondMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.75,
      color: '#aab58a',
    });
    this.deadMat = this.frondMat.clone();
    this.deadMat.color.set('#a08560');
  }

  /** Palmiers (Washingtonia) : tronc fin et haut, couronne de palmes. */
  palms(spots: PalmSpot[], seed = 3): void {
    const rnd = mulberry32(seed);
    const trunks: THREE.BufferGeometry[] = [];
    const fronds: THREE.BufferGeometry[] = [];
    const dead: THREE.BufferGeometry[] = [];
    for (const s of spots) {
      const H = s.height ?? 8 + rnd() * 4;
      const lean = new THREE.Vector3((rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.12);
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        pts.push(new THREE.Vector3(lean.x * H * t * t, H * t, lean.z * H * t * t));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.TubeGeometry(curve, 24, 1, 10, false);
      // Rayon variable : base évasée, tronc fin.
      const pos = tube.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const t = THREE.MathUtils.clamp(v.y / H, 0, 1);
        const center = curve.getPoint(t);
        const r = 0.17 + 0.16 * Math.pow(1 - t, 6) + Math.sin(v.y * 9) * 0.006;
        const d = v.sub(center).normalize().multiplyScalar(r).add(center);
        pos.setXYZ(i, d.x + s.pos[0], d.y + s.pos[1], d.z + s.pos[2]);
      }
      tube.computeVertexNormals();
      // UV : répétition le long du tronc.
      const uv = tube.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * H * 1.1);
      trunks.push(tube);
      const top = curve.getPoint(1).add(new THREE.Vector3(...s.pos));
      // Palmes sèches pendantes sous la couronne (typique des Washingtonia).
      for (let k = 0; k < 9; k++) {
        const g = frondGeometry(1.6 + rnd() * 0.5, 0.75, 0.15);
        g.rotateX(1.25 + rnd() * 0.35);
        g.rotateY((k / 9) * Math.PI * 2 + rnd() * 0.5);
        g.translate(top.x, top.y - 0.25, top.z);
        dead.push(g);
      }
      // Couronne : ~24 palmes vertes réparties en spirale.
      const n = 22 + Math.floor(rnd() * 6);
      for (let k = 0; k < n; k++) {
        const g = frondGeometry(2.4 + rnd() * 1.0, 0.95 + rnd() * 0.25, 0.8 + rnd() * 0.8);
        g.rotateX(-0.55 + (k % 4) * 0.22 - 0.2 * rnd());
        g.rotateY((k / n) * Math.PI * 2 * 1.618 + rnd() * 0.3);
        g.translate(top.x, top.y, top.z);
        fronds.push(g);
      }
      this.physics.addBox([s.pos[0] - 0.25, s.pos[1], s.pos[2] - 0.25], [s.pos[0] + 0.25, s.pos[1] + 3, s.pos[2] + 0.25]);
    }
    const trunk = new THREE.Mesh(mergeGeometries(trunks)!, this.lib.get('palmBark'));
    const crown = new THREE.Mesh(mergeGeometries(fronds)!, this.frondMat);
    const skirts = new THREE.Mesh(mergeGeometries(dead)!, this.deadMat);
    for (const m of [trunk, crown, skirts]) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    trunk.name = 'palmiers-troncs';
    crown.name = 'palmiers-palmes';
  }

  /** Cyprès d'Italie : fuseaux sombres au feuillage dense. */
  cypresses(spots: PalmSpot[], seed = 5): void {
    const rnd = mulberry32(seed);
    const geos: THREE.BufferGeometry[] = [];
    for (const s of spots) {
      const H = s.height ?? 7 + rnd() * 3;
      const prof: THREE.Vector2[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const r = Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.62 + rnd() * 0.06) * (1 - t * 0.25);
        prof.push(new THREE.Vector2(Math.max(0.02, r), t * H));
      }
      const g = new THREE.LatheGeometry(prof, 18);
      // Touffes : déplacement irrégulier de la surface.
      const p = g.getAttribute('position');
      const seedO = rnd() * 100;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const a = Math.atan2(z, x);
        const k = 1 + 0.16 * Math.sin(a * 5 + y * 3.1 + seedO) * Math.sin(y * 4.3 + a * 2) + 0.08 * Math.sin(y * 11 + a * 7);
        p.setXYZ(i, x * k + s.pos[0], y + s.pos[1] - 0.1, z * k + s.pos[2]);
      }
      g.computeVertexNormals();
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * H * 0.9);
      geos.push(g);
      this.physics.addBox([s.pos[0] - 0.4, s.pos[1], s.pos[2] - 0.4], [s.pos[0] + 0.4, s.pos[1] + 3, s.pos[2] + 0.4]);
    }
    const mat = this.lib.get('grass').clone();
    mat.color.set('#4a5a34');
    mat.normalScale.set(2, 2);
    mat.name = 'cypres';
    const m = new THREE.Mesh(mergeGeometries(geos)!, mat);
    m.castShadow = m.receiveShadow = true;
    m.name = 'cyprès';
    this.group.add(m);
  }

  /** Haie taillée (boîte au feuillage dense) entre deux points, hauteur h. */
  hedge(min: [number, number, number], max: [number, number, number]): void {
    const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2], 8, 4, 8);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 0.035 * Math.sin(x * 7.1 + z * 5.3) * Math.sin(y * 6 + x * 3);
      p.setXYZ(i, x + k, y + k * 0.5, z + k);
    }
    g.computeVertexNormals();
    g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    worldUV(g, 1.4);
    let mat = this.hedgeMat;
    if (!mat) {
      mat = this.lib.get('grass').clone();
      mat.color.set('#6f8048');
      mat.normalScale.set(2.2, 2.2);
      mat.name = 'haie';
      this.hedgeMat = mat;
    }
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    this.physics.addBox(min, max);
  }
  private hedgeMat?: THREE.MeshStandardMaterial;
}
