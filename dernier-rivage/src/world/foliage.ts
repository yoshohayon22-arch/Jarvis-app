import * as THREE from 'three/webgpu';
import { makeNoise2D, makeRng } from '../core/rng';

/**
 * Feuillages et formes des plantes, fabriqués par le code : il n'existe pas de palmier
 * ni de plante tropicale légère en CC0. Les écorces et les roches, elles, viennent de Poly Haven.
 */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void, seed: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  draw(c, w, h, makeRng(seed));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Feuille effilée entre deux points. */
function leaf(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, half: number, fill: string, rib?: string) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * half, ny = (dx / l) * half;
  const mx = x0 + dx * 0.45, my = y0 + dy * 0.45;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(mx + nx, my + ny, x1, y1);
  c.quadraticCurveTo(mx - nx, my - ny, x0, y0);
  c.fillStyle = fill;
  c.fill();
  if (rib) { c.strokeStyle = rib; c.lineWidth = Math.max(1, half * 0.12); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
}

export function makeFoliageTextures() {
  const palm = canvasTexture(256, 512, (c, W, H, r) => {
    const cx = W / 2, n = 64;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = H * (1 - 0.04 - t * 0.94);
      const len = W * 0.5 * Math.pow(Math.sin(Math.PI * (0.08 + 0.86 * t)), 0.65);
      const ang = (62 - 38 * t) * (Math.PI / 180);
      for (const side of [-1, 1]) {
        const jit = (r() - 0.5) * 0.16;
        const fill = `hsl(${88 + r() * 22}, ${42 + r() * 16}%, ${17 + r() * 15}%)`;
        leaf(c, cx, y, cx + side * len * Math.sin(ang + jit), y - len * Math.cos(ang + jit), 5.5, fill);
      }
    }
    const g = c.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, '#8a8a45'); g.addColorStop(1, '#6f8a35');
    c.strokeStyle = g; c.lineCap = 'round';
    for (let i = 0; i < 20; i++) { c.lineWidth = 7 - i * 0.25; c.beginPath(); c.moveTo(cx, H - (i * H) / 20); c.lineTo(cx, H - ((i + 1) * H) / 20); c.stroke(); }
  }, 11);

  const cluster = canvasTexture(512, 512, (c, W, H, r) => {
    for (let i = 0; i < 150; i++) {
      const t = i / 150;
      const a = r() * 6.283, rad = Math.sqrt(r()) * W * 0.43;
      const x = W / 2 + Math.cos(a) * rad, y = H / 2 + Math.sin(a) * rad;
      const len = 30 + r() * 34, dir = r() * 6.283;
      const light = 13 + t * 20 + r() * 6;
      leaf(c, x - Math.cos(dir) * len * 0.5, y - Math.sin(dir) * len * 0.5, x + Math.cos(dir) * len * 0.5, y + Math.sin(dir) * len * 0.5, len * 0.36,
        `hsl(${92 + r() * 30}, ${40 + r() * 18}%, ${light}%)`, `hsla(85, 45%, ${light + 12}%, 0.6)`);
    }
  }, 22);

  const fern = canvasTexture(256, 512, (c, W, H, r) => {
    const cx = W / 2, n = 30;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = H * (1 - 0.06 - t * 0.92);
      const len = W * 0.47 * Math.pow(Math.sin(Math.PI * (0.12 + 0.84 * t)), 0.8);
      for (const side of [-1, 1]) {
        const fill = `hsl(${98 + r() * 20}, ${45 + r() * 15}%, ${20 + r() * 14}%)`;
        leaf(c, cx, y, cx + side * len, y - len * 0.28, 7.5, fill);
      }
    }
    c.strokeStyle = '#5c7030'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(cx, H); c.lineTo(cx, H * 0.03); c.stroke();
  }, 33);

  const grass = canvasTexture(256, 256, (c, W, H, r) => {
    for (let i = 0; i < 60; i++) {
      const x = W * (0.5 + (r() + r() - 1) * 0.36), hgt = H * (0.45 + r() * 0.52), lean = (r() - 0.5) * W * 0.4;
      const dry = r() < 0.22;
      const fill = dry ? `hsl(${48 + r() * 14}, ${40 + r() * 15}%, ${38 + r() * 14}%)` : `hsl(${76 + r() * 30}, ${42 + r() * 18}%, ${20 + r() * 20}%)`;
      leaf(c, x, H, x + lean, H - hgt, 3.5 + r() * 2.5, fill);
    }
  }, 44);

  const banana = canvasTexture(256, 512, (c, W, H, r) => {
    // Bande de gauche : couleur unie pour le tronc
    const sg = c.createLinearGradient(0, H, 0, 0);
    sg.addColorStop(0, '#5a5a2c'); sg.addColorStop(1, '#6f8a35');
    c.fillStyle = sg; c.fillRect(0, 0, W * 0.09, H);
    const cx = W * 0.56, hw = W * 0.4;
    const g = c.createLinearGradient(cx - hw, 0, cx + hw, 0);
    g.addColorStop(0, '#3c7420'); g.addColorStop(0.5, '#5f9a2c'); g.addColorStop(1, '#3f7a22');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(cx, H * 0.99);
    c.bezierCurveTo(cx - hw * 1.25, H * 0.8, cx - hw * 1.1, H * 0.15, cx, H * 0.01);
    c.bezierCurveTo(cx + hw * 1.1, H * 0.15, cx + hw * 1.25, H * 0.8, cx, H * 0.99);
    c.fill();
    c.strokeStyle = 'rgba(30,70,15,0.35)'; c.lineWidth = 1;
    for (let i = 0; i < 70; i++) { const y = H * (0.05 + (i / 70) * 0.9); c.beginPath(); c.moveTo(cx, y); c.lineTo(cx - hw, y - 14); c.moveTo(cx, y); c.lineTo(cx + hw, y - 14); c.stroke(); }
    // Déchirures typiques des feuilles de bananier
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1, y = H * (0.12 + r() * 0.78), d = hw * (0.3 + r() * 0.5);
      c.beginPath(); c.moveTo(cx + side * hw * 1.1, y - 8 - r() * 8); c.lineTo(cx + side * (hw - d), y - 4); c.lineTo(cx + side * hw * 1.1, y + 2); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = '#a9b860'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, H); c.lineTo(cx, H * 0.02); c.stroke();
  }, 55);

  return { palm, cluster, fern, grass, banana };
}

/** Petit assembleur de géométrie : position, normale, uv, et poids de vent par sommet. */
class GB {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; wind: number[] = []; idx: number[] = [];
  v(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, w: number): number {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.wind.push(w);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('wind', new THREE.Float32BufferAttribute(this.wind, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function tube(gb: GB, path: THREE.Vector3[], radius: (t: number) => number, radial: number, vScale: number, wind: (t: number) => number) {
  const rings: number[][] = [];
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const tan = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const side = V().crossVectors(tan, Math.abs(tan.y) > 0.95 ? V(1, 0, 0) : UP).normalize();
    const fwd = V().crossVectors(side, tan).normalize();
    const ring: number[] = [];
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
      ring.push(gb.v(path[i].clone().addScaledVector(n, radius(t)), n, (k / radial) * 2, t * vScale, wind(t)));
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < radial; k++) gb.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
}

/** Ruban le long d'une courbe : palmes, feuilles de bananier, frondes de fougère. */
function ribbon(gb: GB, path: THREE.Vector3[], width: number, fold: number, u0: number, u1: number, wind: (t: number) => number) {
  const rows: number[][] = [];
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const tan = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const side = V().crossVectors(tan, UP);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const n = V().crossVectors(side, tan).normalize();
    const soft = n.clone().lerp(UP, 0.45).normalize();
    const w = wind(t);
    const l = path[i].clone().addScaledVector(side, -width / 2).addScaledVector(n, -fold);
    const r = path[i].clone().addScaledVector(side, width / 2).addScaledVector(n, -fold);
    rows.push(fold > 0
      ? [gb.v(l, soft, u0, t, w), gb.v(path[i], soft, (u0 + u1) / 2, t, w), gb.v(r, soft, u1, t, w)]
      : [gb.v(l, soft, u0, t, w), gb.v(r, soft, u1, t, w)]);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < rows[i].length - 1; k++) gb.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
}

/** Carte de feuillage tournée au hasard ; normales « sphériques » pour un éclairage doux de la couronne. */
function card(gb: GB, center: THREE.Vector3, size: number, crown: THREE.Vector3, r: () => number, wind: number) {
  const dir = V(r() * 2 - 1, r() * 1.2 - 0.3, r() * 2 - 1).normalize();
  const a = V().crossVectors(dir, UP).normalize(), b = V().crossVectors(a, dir).normalize();
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y], i) => {
    const p = center.clone().addScaledVector(a, (x * size) / 2).addScaledVector(b, (y * size) / 2);
    const n = p.clone().sub(crown).normalize().lerp(UP, 0.25).normalize();
    return gb.v(p, n, i === 0 || i === 3 ? 0 : 1, i < 2 ? 0 : 1, wind);
  });
  gb.quad(corners[0], corners[1], corners[2], corners[3]);
}

export interface PlantGeo { wood?: THREE.BufferGeometry; leaves?: THREE.BufferGeometry; height: number; trunkRadius: number }

export function makePalm(seed: number): PlantGeo {
  const r = makeRng(seed), H = 7.5 + r() * 2.5, lean = 0.9 + r() * 1.6, la = r() * 6.283;
  const wood = new GB(), leaves = new GB();
  const path = Array.from({ length: 10 }, (_, i) => { const t = i / 9; return V(Math.cos(la) * lean * t * t, H * t, Math.sin(la) * lean * t * t); });
  tube(wood, path, (t) => 0.21 * (1 + 0.5 * Math.exp(-t * 14)) * (1 - 0.38 * t), 8, H / 1.4, (t) => 0.35 * t * t);
  const crown = path[9];
  // Noix accrochées sous la couronne
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + r(), c = crown.clone().add(V(Math.cos(a) * 0.22, -0.22 - r() * 0.1, Math.sin(a) * 0.22));
    const ico = new THREE.IcosahedronGeometry(0.13, 1), p = ico.getAttribute('position');
    for (let k = 0; k < p.count; k += 3) {
      const ids = [0, 1, 2].map((m) => { const q = V(p.getX(k + m), p.getY(k + m), p.getZ(k + m)); return wood.v(q.clone().add(c), q.clone().normalize(), 0.5, 0.5, 0.35); });
      wood.idx.push(ids[0], ids[1], ids[2]);
    }
  }
  const n = 16;
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + r() * 0.3, elev = (62 - (i / n) * 78) * (Math.PI / 180), L = 3.1 + r() * 0.9, droop = 0.55 + r() * 0.35 + (i / n) * 0.3;
    const dh = V(Math.cos(az), 0, Math.sin(az));
    const pts = Array.from({ length: 7 }, (_, k) => { const s = k / 6; return crown.clone().addScaledVector(dh, L * s * Math.cos(elev * (1 - s * 0.5))).addScaledVector(UP, L * (Math.sin(elev) * s - droop * s * s)); });
    ribbon(leaves, pts, 1.25, 0.16, 0, 1, (s) => 0.4 + 0.6 * s);
  }
  return { wood: wood.build(), leaves: leaves.build(), height: H, trunkRadius: 0.24 };
}

export function makeTree(seed: number, big: boolean): PlantGeo {
  const r = makeRng(seed), H = big ? 14 + r() * 5 : 5.5 + r() * 2, R0 = big ? 0.5 : 0.17;
  const wood = new GB(), leaves = new GB();
  const wob = big ? 0.5 : 0.35;
  const path = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return V(Math.sin(t * 3 + seed) * wob * t, H * t, Math.cos(t * 2.3 + seed) * wob * t); });
  tube(wood, path, (t) => R0 * (1 + (big ? 1.5 : 0.6) * Math.exp(-t * 16)) * (1 - 0.6 * t), big ? 9 : 6, H / 2, (t) => 0.15 * t * t);
  const crown = V(path[8].x, H * (big ? 0.92 : 0.9), path[8].z);
  const RX = big ? 5.2 : 2.5, RY = big ? 3.4 : 1.8;
  const branches = big ? 6 : 3;
  for (let i = 0; i < branches; i++) {
    const a = i * 2.39996 + r(), t0 = 0.55 + r() * 0.3, start = path[Math.round(t0 * 8)];
    const end = crown.clone().add(V(Math.cos(a) * RX * 0.75, (r() - 0.3) * RY * 0.6, Math.sin(a) * RX * 0.75));
    const mid = start.clone().lerp(end, 0.5).add(V(0, big ? 0.8 : 0.3, 0));
    tube(wood, [start, mid, end], (t) => R0 * 0.36 * (1 - 0.75 * t), 5, 2, (t) => 0.2 + 0.4 * t);
  }
  const cards = big ? 46 : 22, size = big ? 3.3 : 2.1;
  for (let i = 0; i < cards; i++) {
    const a = r() * 6.283, e = Math.acos(1 - r() * 1.35), rad = 0.55 + r() * 0.5;
    const p = crown.clone().add(V(Math.sin(e) * Math.cos(a) * RX * rad, Math.cos(e) * RY * rad, Math.sin(e) * Math.sin(a) * RX * rad));
    card(leaves, p, size * (0.8 + r() * 0.4), crown, r, 0.6 + 0.4 * r());
  }
  return { wood: wood.build(), leaves: leaves.build(), height: H, trunkRadius: R0 * 1.1 };
}

export function makeBanana(seed: number): PlantGeo {
  const r = makeRng(seed), H = 1.9 + r() * 0.6, g = new GB();
  tube(g, [V(0, 0, 0), V(0.03, H * 0.5, 0), V(0, H, 0.03)], (t) => 0.13 * (1 - 0.35 * t), 6, 0.04, (t) => 0.2 * t);
  // le tronc n'utilise que la bande unie de la texture
  for (let i = 0; i < g.uv.length; i += 2) g.uv[i] = 0.02 + (g.uv[i] / 2) * 0.05;
  for (let i = 0; i < 8; i++) {
    const az = i * 2.39996 + r() * 0.4, elev = (75 - i * 9) * (Math.PI / 180), L = 1.7 + r() * 0.7, droop = 0.35 + r() * 0.5;
    const dh = V(Math.cos(az), 0, Math.sin(az)), top = V(0, H, 0);
    const pts = Array.from({ length: 6 }, (_, k) => { const s = k / 5; return top.clone().addScaledVector(dh, L * s * Math.cos(elev * (1 - s * 0.6))).addScaledVector(UP, L * (Math.sin(elev) * s - droop * s * s)); });
    ribbon(g, pts, 0.62, 0.05, 0.12, 1, (s) => 0.3 + 0.7 * s);
  }
  return { leaves: g.build(), height: H + 1.5, trunkRadius: 0.14 };
}

export function makeFern(seed: number): PlantGeo {
  const r = makeRng(seed), g = new GB();
  for (let i = 0; i < 6; i++) {
    const az = i * 1.047 + r() * 0.5, L = 0.85 + r() * 0.45, dh = V(Math.cos(az), 0, Math.sin(az));
    const pts = Array.from({ length: 5 }, (_, k) => { const s = k / 4; return V(0, 0.03, 0).addScaledVector(dh, L * s).addScaledVector(UP, L * (0.95 * s - 0.75 * s * s)); });
    ribbon(g, pts, 0.36, 0, 0, 1, (s) => s);
  }
  return { leaves: g.build(), height: 0.7, trunkRadius: 0 };
}

export function makeBush(seed: number): PlantGeo {
  const r = makeRng(seed), g = new GB(), c = V(0, 0.55, 0);
  for (let i = 0; i < 12; i++) {
    const a = r() * 6.283, e = Math.acos(1 - r() * 1.2);
    card(g, c.clone().add(V(Math.sin(e) * Math.cos(a) * 0.55, Math.cos(e) * 0.45, Math.sin(e) * Math.sin(a) * 0.55)), 1.0 + r() * 0.4, c, r, 0.5 + 0.5 * r());
  }
  return { leaves: g.build(), height: 1.2, trunkRadius: 0 };
}

export function makeGrass(): PlantGeo {
  const g = new GB();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI, d = V(Math.cos(a), 0, Math.sin(a)), w = 0.42, h = 0.62;
    const ids = [g.v(d.clone().multiplyScalar(-w), UP, 0, 0, 0), g.v(d.clone().multiplyScalar(w), UP, 1, 0, 0),
      g.v(d.clone().multiplyScalar(w).setY(h), UP, 1, 1, 1), g.v(d.clone().multiplyScalar(-w).setY(h), UP, 0, 1, 1)];
    g.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  return { leaves: g.build(), height: 0.62, trunkRadius: 0 };
}

export function makeRock(seed: number): THREE.BufferGeometry {
  const n = makeNoise2D(seed);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const p = geo.getAttribute('position'), v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + 0.28 * n(v.x * 1.3 + v.z, v.y * 1.3) + 0.12 * n(v.x * 3.1, v.y * 3.1 + v.z * 3.1);
    v.multiplyScalar(d); v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
