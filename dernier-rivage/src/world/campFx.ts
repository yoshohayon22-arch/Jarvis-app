import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StructureState } from '../core/state';

const UP = new THREE.Vector3(0, 1, 0);
type V = [number, number, number];

/** Perche cylindrique tendue entre deux points. */
function beam(a: V, b: V, r: number, r2 = r): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r, len, 7, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** Pan de toit en palmes : un quadrilatère un peu épais, posé sur quatre coins. */
function panel(a: V, b: V, c: V, d: V): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return g;
}

function prep(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2)); return n; }))!;
}

interface Parts { wood: THREE.BufferGeometry[]; bamboo: THREE.BufferGeometry[]; thatch: THREE.BufferGeometry[]; shell: THREE.BufferGeometry[] }

function leanTo(p: Parts): void {
  const h = 1.75, w = 1.45, front = 1.0, back = -1.5;
  for (const sx of [-1, 1]) { p.wood.push(beam([sx * w, -0.2, front], [sx * w, h + 0.12, front], 0.055, 0.045)); p.wood.push(beam([sx * w, 0.9, front], [sx * w * 0.95, -0.1, front - 0.9], 0.035)); }
  p.wood.push(beam([-w - 0.25, h, front], [w + 0.25, h, front], 0.045));
  for (let i = 0; i <= 6; i++) { const x = -w + (i / 6) * 2 * w; p.wood.push(beam([x, h + 0.03, front + 0.12], [x + (i % 2 ? 0.05 : -0.04), -0.05, back], 0.03, 0.022)); }
  for (let k = 1; k <= 2; k++) { const t = k / 3; p.wood.push(beam([-w - 0.1, h * (1 - t) + 0.05, front + (back - front) * t], [w + 0.1, h * (1 - t) + 0.05, front + (back - front) * t], 0.02)); }
  // Couverture de palmes, en bandes qui se chevauchent
  for (let k = 0; k < 5; k++) {
    const t0 = k / 5 - 0.03, t1 = (k + 1) / 5 + 0.06, y = (t: number) => h * (1 - t) + 0.09 + (k % 2) * 0.015, z = (t: number) => front + 0.16 + (back - front - 0.2) * t;
    p.thatch.push(panel([-w - 0.3, y(t0), z(t0)], [w + 0.3, y(t0), z(t0)], [w + 0.34, y(t1), z(t1)], [-w - 0.34, y(t1), z(t1)]));
  }
  // Litière de palmes au sol
  p.thatch.push(panel([-1.1, 0.06, 0.6], [1.1, 0.06, 0.6], [1.1, 0.06, -1.1], [-1.1, 0.06, -1.1]));
}

function hut(p: Parts): void {
  const w = 1.7, f = 0.4, h = 2.25, ridge = 3.15;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.bamboo.push(beam([sx * w, -0.3, sz * w], [sx * w, h + 0.05, sz * w], 0.065, 0.055));
  // Plancher surélevé
  for (let i = 0; i <= 22; i++) { const x = -w + (i / 22) * 2 * w; p.bamboo.push(beam([x, f, -w], [x, f, w + 0.5], 0.04)); }
  for (const sz of [-w, 0, w]) p.wood.push(beam([-w - 0.1, f - 0.07, sz], [w + 0.1, f - 0.07, sz], 0.05));
  // Murs en cannes de bambou : fond et côtés pleins, façade ouverte au milieu
  const wall = (x0: number, z0: number, x1: number, z1: number, top: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.085));
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; p.bamboo.push(beam([x, f, z], [x, top - (i % 3) * 0.02, z], 0.036)); }
  };
  wall(-w, -w, w, -w, h); wall(-w, -w, -w, w, h); wall(w, -w, w, w, h);
  wall(-w, w, -0.55, w, h); wall(0.55, w, w, w, h);
  for (const y of [f + 0.5, h - 0.25]) { p.wood.push(beam([-w, y, -w - 0.04], [w, y, -w - 0.04], 0.025)); for (const sx of [-1, 1]) p.wood.push(beam([sx * (w + 0.04), y, -w], [sx * (w + 0.04), y, w], 0.025)); }
  p.bamboo.push(beam([-0.6, 2.0, w], [0.6, 2.0, w], 0.045));
  // Charpente et toit à deux pentes
  p.bamboo.push(beam([0, ridge, -w - 0.45], [0, ridge, w + 0.75], 0.055));
  for (const sx of [-1, 1]) {
    for (let i = 0; i <= 5; i++) { const z = -w - 0.3 + (i / 5) * (2 * w + 0.9); p.bamboo.push(beam([0, ridge, z], [sx * (w + 0.55), h - 0.25, z], 0.03)); }
    for (let k = 0; k < 4; k++) {
      const t0 = k / 4 - 0.02, t1 = (k + 1) / 4 + 0.07, x = (t: number) => sx * (w + 0.62) * t, y = (t: number) => ridge + 0.07 - (ridge - h + 0.32) * t + (k % 2) * 0.012;
      p.thatch.push(panel([x(t0), y(t0), -w - 0.5], [x(t0), y(t0), w + 0.8], [x(t1), y(t1), w + 0.8], [x(t1), y(t1), -w - 0.5]));
    }
  }
  // Marche d'entrée et couchette
  p.wood.push(beam([-0.5, 0.15, w + 0.75], [0.5, 0.15, w + 0.75], 0.07));
  p.thatch.push(panel([-1.5, f + 0.12, -1.5], [-0.3, f + 0.12, -1.5], [-0.3, f + 0.12, 0.6], [-1.5, f + 0.12, 0.6]));
}

function collector(p: Parts): void {
  const top: V = [0, 1.55, 0];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; p.bamboo.push(beam([Math.cos(a) * 0.75, -0.2, Math.sin(a) * 0.75], top, 0.035, 0.03)); }
  // Entonnoir de palmes tendu entre les trois perches
  const cone = new THREE.ConeGeometry(0.72, 0.55, 9, 1, true); cone.rotateX(Math.PI); cone.translate(0, 1.0, 0); p.thatch.push(cone);
  // Gouttière en demi-bambou vers les coques
  p.bamboo.push(beam([0, 0.74, 0], [0.42, 0.3, 0.25], 0.045));
  for (const [x, z] of [[0.5, 0.3], [0.2, 0.55]] as const) { const s = new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); s.translate(x, 0.16, z); p.shell.push(s); }
}

/** Les constructions du camp : abri, cabane, collecteur de pluie. */
export class CampFx {
  readonly group = new THREE.Group();
  private visuals = new Map<string, { group: THREE.Group; water: THREE.Mesh[] }>();
  private wood = new THREE.MeshStandardNodeMaterial({ color: 0x5d4630, roughness: 0.92 });
  private bamboo = new THREE.MeshStandardNodeMaterial({ color: 0xa9a35a, roughness: 0.6 });
  private thatch = new THREE.MeshStandardNodeMaterial({ color: 0x8b8748, roughness: 0.95, side: THREE.DoubleSide });
  private shell = new THREE.MeshStandardNodeMaterial({ color: 0x4a3320, roughness: 0.9, side: THREE.DoubleSide });
  private waterMat = new THREE.MeshStandardNodeMaterial({ color: 0x6f9aa5, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 });

  private create(s: StructureState) {
    const p: Parts = { wood: [], bamboo: [], thatch: [], shell: [] };
    if (s.type === 'abri') leanTo(p); else if (s.type === 'cabane') hut(p); else collector(p);
    const group = new THREE.Group();
    for (const [list, mat] of [[p.wood, this.wood], [p.bamboo, this.bamboo], [p.thatch, this.thatch], [p.shell, this.shell]] as const) {
      if (!list.length) continue;
      const m = new THREE.Mesh(prep(list), mat);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
    }
    const water: THREE.Mesh[] = [];
    if (s.type === 'collecteur') for (const [x, z] of [[0.5, 0.3], [0.2, 0.55]] as const) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), this.waterMat);
      w.rotation.x = -Math.PI / 2; w.position.set(x, 0.13, z); w.visible = false;
      water.push(w); group.add(w);
    }
    group.position.set(s.x, s.y, s.z); group.rotation.y = s.rot;
    this.group.add(group);
    return { group, water };
  }

  update(structures: StructureState[]): void {
    const seen = new Set<string>();
    for (const s of structures) {
      const key = `${s.id}:${s.type}`;
      seen.add(key);
      let v = this.visuals.get(key);
      if (!v) this.visuals.set(key, (v = this.create(s)));
      v.water.forEach((w, i) => { w.visible = s.eau >= 1 + i * 2; });
    }
    for (const [key, v] of this.visuals) if (!seen.has(key)) { this.group.remove(v.group); this.visuals.delete(key); }
  }

  clear(): void { for (const v of this.visuals.values()) this.group.remove(v.group); this.visuals.clear(); }
}
