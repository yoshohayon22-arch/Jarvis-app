// Paysage autour d'un lieu : colline qui descend vers la mer, océan, et la ville
// de Sunset City dans la baie (immeubles instanciés le jour, lumières la nuit).
// Tout est très bon marché : un maillage de terrain, un plan d'eau, 2 appels pour la ville.

import * as THREE from 'three';
import type { MaterialLib } from './Materials';
import { worldUV } from './Builder';

export interface LandscapeOpts {
  /** Marge supplémentaire autour du domaine plat (m). */
  plateau: number;
  /** Rectangle plat du domaine [x0, z0, x1, z1]. */
  lot: [number, number, number, number];
  /** Altitude de la mer sous le plateau. */
  seaLevel: number;
  /** Direction de la mer (azimut en degrés, 180 = +Z). */
  seaAzimuth: number;
  night: boolean;
}

// Bruit de valeur 2D lissé (suffisant pour des collines).
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number): number {
  let f = 0, amp = 0.5, fr = 1;
  for (let i = 0; i < 5; i++) {
    f += amp * noise(x * fr, y * fr);
    fr *= 2.03;
    amp *= 0.5;
  }
  return f;
}

export class Landscape {
  readonly group = new THREE.Group();
  private sea?: THREE.Mesh;
  private seaNormal?: THREE.Texture;

  constructor(private lib: MaterialLib) {
    this.group.name = 'paysage';
  }

  /** Hauteur du terrain à une position (pour placer des objets au loin). */
  height(x: number, z: number, o: LandscapeOpts): number {
    // Distance au terrain plat (rectangle du domaine).
    const [x0, z0, x1, z1] = o.lot;
    const ox = x < x0 ? x - x0 : x > x1 ? x - x1 : 0;
    const oz = z < z0 ? z - z0 : z > z1 ? z - z1 : 0;
    const d = Math.hypot(ox, oz) + o.plateau;
    if (d <= 0.01) return -0.5; // sous la pelouse du domaine
    const seaDir = THREE.MathUtils.degToRad(o.seaAzimuth);
    const ang = Math.atan2(ox, -oz);
    // facing = 1 côté mer, -1 côté terres.
    const facing = Math.cos(ang - seaDir);
    // Côté mer : falaise juste après le parapet, puis pente vers la côte.
    //  - lowMask : 1 dans tout le demi-cercle côté mer (le terrain descend au niveau de l'eau) ;
    //  - seaMask : 1 dans la baie face à la villa (fond marin nettement sous l'eau),
    //    0 sur les côtés (plaine côtière émergée où s'étend la ville).
    const lowMask = THREE.MathUtils.clamp(facing * 1.4 + 0.2, 0, 1);
    const seaMask = THREE.MathUtils.smoothstep(facing, 0.45, 0.75);
    const fall = 1 - Math.exp(-d / 55);
    const drop = (o.seaLevel + 6 * (1 - seaMask) - 45 * seaMask) * fall * lowMask;
    // Côté terres : collines qui montent au loin.
    const rise = 160 * THREE.MathUtils.smoothstep(d, 60, 1800) * THREE.MathUtils.clamp(-facing * 1.2 + 0.25, 0, 1);
    // Relief : collines sur les terres, ondulations positives seulement sur la plaine
    // côtière (pas de lagunes parasites), presque rien sous la mer.
    const f = fbm(x / 260, z / 260);
    const n = ((f - 0.5) * 70 * (1 - lowMask) + f * 45 * lowMask * (1 - seaMask)) * THREE.MathUtils.smoothstep(d, 10, 300);
    const small = (fbm(x / 35, z / 35) - 0.5) * 6 * THREE.MathUtils.smoothstep(d, 2, 40);
    return drop + rise + n + small;
  }

  build(o: LandscapeOpts): THREE.Group {
    this.buildTerrain(o);
    this.buildSea(o);
    this.buildCity(o);
    return this.group;
  }

  private buildTerrain(o: LandscapeOpts): void {
    // Maillage radial : anneaux serrés près du lieu, larges au loin.
    const rings: number[] = [];
    for (let r = 20; r < 5000; r = r < 140 ? r + 3 : r * 1.05) rings.push(r);
    const seg = 160;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < rings.length; i++) {
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const x = Math.sin(a) * rings[i], z = -Math.cos(a) * rings[i];
        pos.push(x, this.height(x, z, o), z);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j, b = a + seg + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    worldUV(g, 90);
    // Fond du terrain : collines herbeuses et rocheuses vues de haut.
    const mesh = new THREE.Mesh(g, this.lib.get('hill'));
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.group.add(mesh);
  }

  private buildSea(o: LandscapeOpts): void {
    this.seaNormal = waterNormalTexture();
    this.seaNormal.repeat.set(900, 900);
    const mat = this.lib.get('sea').clone();
    mat.normalMap = this.seaNormal;
    mat.normalScale.set(0.35, 0.35);
    mat.roughness = o.night ? 0.12 : 0.2;
    mat.envMapIntensity = 1.0;
    const sea = new THREE.Mesh(new THREE.CircleGeometry(9000, 96), mat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = o.seaLevel + 1;
    sea.name = 'mer';
    this.sea = sea;
    this.group.add(sea);
  }

  /** Sunset City dans la baie : immeubles le jour, lumières la nuit. */
  private buildCity(o: LandscapeOpts): void {
    const rnd = mulberry32(1962);
    const seaDir = THREE.MathUtils.degToRad(o.seaAzimuth);
    // La ville s'étend sur la côte, à gauche de la vue mer (baie).
    const center = seaDir - 1.1;
    const count = 1400;
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    // Perspective aérienne renforcée sur la ville seule : à 1-3 km, les immeubles se fondent
    // dans la brume (sinon ils ressortent comme des cubes blancs nets).
    // Couleur de la brume : gris-bleu de l'horizon le jour, nuit sombre la nuit.
    const haze = new THREE.Color(o.night ? '#0b1019' : '#aab4be');
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.hazeColor = { value: haze };
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform vec3 hazeColor;\nvoid main() {')
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
          #ifdef USE_FOG
            float aerial = 1.0 - exp(-vFogDepth * 0.0006);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, aerial * 0.9);
          #endif`,
        );
    };
    const city = new THREE.InstancedMesh(box, mat, count);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const lights: number[] = [];
    const lightCol: number[] = [];
    // Crépis ocre, pierre, terre cuite : une ville méditerranéenne, pas des cubes blancs.
    const palette = ['#c9b597', '#b8a184', '#d2c3a8', '#a89078', '#bfa489', '#9c8f84', '#b07a5c'];
    let n = 0;
    for (let i = 0; i < count; i++) {
      const a = center + (rnd() - 0.5) * 0.9;
      const r = 1300 + Math.pow(rnd(), 0.7) * 1700;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const h = this.height(x, z, o);
      if (h < o.seaLevel + 2) continue; // dans l'eau
      const downtown = Math.exp(-Math.pow((a - center) / 0.18, 2)) * Math.exp(-Math.pow((r - 1700) / 500, 2));
      const w = 10 + rnd() * 22, d = 10 + rnd() * 22;
      const ht = 6 + rnd() * 14 + downtown * rnd() * 90;
      m.compose(new THREE.Vector3(x, h - 1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + (rnd() - 0.5) * 0.3), new THREE.Vector3(w, ht, d));
      city.setMatrixAt(n, m);
      city.setColorAt(n, c.set(palette[Math.floor(rnd() * palette.length)]));
      n++;
      // Fenêtres allumées la nuit.
      const nl = Math.ceil(ht / 8) * (1 + Math.floor(rnd() * 3));
      for (let k = 0; k < nl; k++) {
        if (rnd() > 0.55) continue;
        const ly = h + 2 + rnd() * (ht - 3);
        lights.push(x + (rnd() - 0.5) * w, ly, z + (rnd() - 0.5) * d);
        c.setHSL(0.09 + rnd() * 0.04, 0.6 + rnd() * 0.3, 0.55 + rnd() * 0.3);
        lightCol.push(c.r, c.g, c.b);
      }
    }
    // Éclairage public le long de la côte.
    for (let i = 0; i < 900; i++) {
      const a = center + (rnd() - 0.5) * 1.1;
      const r = 1250 + rnd() * 1900;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const h = this.height(x, z, o);
      if (h < o.seaLevel + 1) continue;
      lights.push(x, h + 4, z);
      c.set('#ffb96b');
      lightCol.push(c.r, c.g, c.b);
    }
    city.count = n;
    city.receiveShadow = false;
    city.castShadow = false;
    city.name = 'ville';
    this.group.add(city);

    if (o.night) {
      mat.color.set('#3a4252');
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
      pg.setAttribute('color', new THREE.Float32BufferAttribute(lightCol.map((v) => v * 4), 3));
      const pts = new THREE.Points(
        pg,
        new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, map: dotTexture() }),
      );
      pts.name = 'lumières de la ville';
      this.group.add(pts);
    }
  }

  update(dt: number): void {
    if (this.seaNormal) {
      this.seaNormal.offset.x += dt * 0.004;
      this.seaNormal.offset.y += dt * 0.0025;
    }
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints) m.geometry.dispose();
    });
    this.seaNormal?.dispose();
    (this.sea?.material as THREE.Material | undefined)?.dispose();
  }
}

/** Carte de normales d'eau (vaguelettes), générée et répétable. */
export function waterNormalTexture(size = 256): THREE.DataTexture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      // Somme de sinusoïdes périodiques : raccord parfait.
      for (let k = 1; k <= 6; k++) {
        const fx = Math.round(Math.cos(k * 1.7) * (2 + k * 1.5));
        const fy = Math.round(Math.sin(k * 2.3) * (2 + k * 1.5));
        v += Math.sin(((x * fx + y * fy) / size) * Math.PI * 2 + k * 1.3) / k;
      }
      h[y * size + x] = v;
    }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const d = h[((y - 1 + size) % size) * size + x], u = h[((y + 1) % size) * size + x];
      const n = new THREE.Vector3((l - r) * 1.5, (d - u) * 1.5, 1).normalize();
      const i = (y * size + x) * 4;
      data[i] = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

let dot: THREE.Texture | null = null;
function dotTexture(): THREE.Texture {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  dot = new THREE.CanvasTexture(c);
  return dot;
}

export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
