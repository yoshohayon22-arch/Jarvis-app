import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cos, distance, dot, exp, float, max, mix, normalize, positionLocal, positionWorld, pow, reflect, sin, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { makeRng, smoothstep as sstep } from '../core/rng';
import { WORLD, type Island } from './island';
import { ENV } from './sky';
import { worldToDataUV, type TerrainTextures } from './terrain';

/** Houle : direction, longueur d'onde (m), amplitude (m). Même jeu de vagues côté processeur et côté carte graphique. */
const WAVES = [
  { dx: 0.3, dz: -0.954, len: 62, amp: 0.5 },
  { dx: -0.4, dz: -0.917, len: 34, amp: 0.27 },
  { dx: 0.6, dz: -0.8, len: 19, amp: 0.14 },
  { dx: -0.707, dz: -0.707, len: 9.5, amp: 0.06 },
  { dx: 0.1, dz: -0.995, len: 5.2, amp: 0.03 },
].map((w, i) => {
  const k = (2 * Math.PI) / w.len;
  return { ...w, k, omega: Math.sqrt(9.81 * k), phase: i * 1.7 };
});

export const oceanTime = uniform(0);

/** Les vagues s'aplatissent en eau peu profonde : le lagon reste calme. */
const attenuationCPU = (depth: number) => 0.1 + 0.9 * sstep(0.3, 9, depth);

/** Hauteur de la mer en un point, pour la nage et la flottaison. */
export function seaHeightAt(island: Island, x: number, z: number, t: number, storm: number): number {
  const att = attenuationCPU(-island.heightAt(x, z)) * (1 + 2.2 * storm);
  let h = 0;
  for (const w of WAVES) h += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.omega * t + w.phase);
  return h * att;
}

/** Texture répétable : normales de clapot (rg) et bruit d'écume (b). */
export function makeRippleTexture(): THREE.DataTexture {
  const N = 256, rng = makeRng(77);
  const comps = Array.from({ length: 28 }, () => {
    const kx = Math.round((rng() * 2 - 1) * 14), kz = Math.round((rng() * 2 - 1) * 14);
    const m = Math.max(1, Math.hypot(kx, kz));
    return { kx, kz, a: 1 / Math.pow(m, 1.1), p: rng() * 6.283 };
  });
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let s = 0;
    for (const c of comps) s += c.a * Math.sin(((c.kx * i + c.kz * j) / N) * 6.2832 + c.p);
    h[j * N + i] = s;
  }
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (a: number, b: number) => h[((b + N) % N) * N + ((a + N) % N)];
    const dx = (at(i + 1, j) - at(i - 1, j)) * 0.55, dz = (at(i, j + 1) - at(i, j - 1)) * 0.55;
    const k = (j * N + i) * 4;
    data[k] = Math.max(0, Math.min(255, 128 + dx * 127));
    data[k + 1] = Math.max(0, Math.min(255, 128 + dz * 127));
    data[k + 2] = Math.max(0, Math.min(255, 128 + at(i * 3, j * 3) * 46));
    data[k + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export class Ocean {
  readonly mesh: THREE.Mesh;
  private origin = uniform(new THREE.Vector2());

  constructor(data: TerrainTextures, ripple: THREE.DataTexture) {
    // Grille resserrée autour du joueur, étirée jusqu'à l'horizon
    const N = 230, R = 3200, EXT = 11000;
    const pos = new Float32Array((N + 1) * (N + 1) * 3);
    const map = (u: number, edge: boolean) => (edge ? Math.sign(u) * EXT : Math.sign(u) * Math.pow(Math.abs(u), 2.0) * R);
    let k = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
      pos[k++] = map(u, i === 0 || i === N); pos[k++] = 0; pos[k++] = map(v, j === 0 || j === N);
    }
    const idx: number[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, c = a + N + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);

    const t = oceanTime;
    const stormAmp = ENV.storm.mul(2.2).add(1);
    const depthOf = (p: any, lod0: boolean) => {
      const s = texture(data.height, worldToDataUV(p));
      return (lod0 ? s.level(float(0)) : s).r.negate();
    };
    const att = (depth: any) => smoothstep(0.3, 9, depth).mul(0.9).add(0.1).mul(stormAmp);
    const phase = (p: any, w: (typeof WAVES)[number]) => p.x.mul(w.dx).add(p.y.mul(w.dz)).mul(w.k).sub(t.mul(w.omega)).add(w.phase);

    // Sommets : hauteur + léger déplacement horizontal (crêtes plus pointues)
    const pv = positionLocal.xz.add(this.origin);
    const fade = float(1).sub(smoothstep(350, 1100, distance(pv, cameraPosition.xz)));
    const a0 = att(depthOf(pv, true)).mul(fade);
    let hv: any = float(0), ox: any = float(0), oz: any = float(0);
    for (const w of WAVES) {
      const ph = phase(pv, w);
      hv = hv.add(sin(ph).mul(w.amp));
      ox = ox.sub(cos(ph).mul(w.amp * w.dx * 0.7));
      oz = oz.sub(cos(ph).mul(w.amp * w.dz * 0.7));
    }
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
    mat.positionNode = vec3(positionLocal.x.add(ox.mul(a0)), hv.mul(a0), positionLocal.z.add(oz.mul(a0)));

    // Pixels : normale analytique + clapot, reflet du ciel, couleur selon la profondeur, écume
    const p = positionWorld.xz;
    const ground = depthOf(p, false); // profondeur du fond sous le niveau moyen
    const depth = max(ground.add(positionWorld.y), 0);
    const a1 = att(ground);
    let sx: any = float(0), sz: any = float(0), hf: any = float(0);
    for (const w of WAVES) {
      const ph = phase(p, w);
      const c = cos(ph).mul(w.amp * w.k);
      sx = sx.add(c.mul(w.dx)); sz = sz.add(c.mul(w.dz));
      hf = hf.add(sin(ph).mul(w.amp));
    }
    const dist = distance(cameraPosition, positionWorld);
    const r1 = texture(ripple, p.mul(1 / 13).add(vec2(t.mul(0.021), t.mul(0.013))));
    const r2 = texture(ripple, p.mul(1 / 4.1).sub(vec2(t.mul(0.017), t.mul(0.031))));
    const rip = r1.xy.add(r2.xy).sub(1).mul(mix(float(0.55), float(0.16), smoothstep(40, 700, dist))).mul(ENV.wind.add(0.5));
    const slopeFade = mix(float(1), float(0.22), smoothstep(200, 2200, dist));
    const N3 = normalize(vec3(sx.mul(a1).mul(slopeFade).add(rip.x).negate(), 1, sz.mul(a1).mul(slopeFade).add(rip.y).negate()));
    const V = normalize(cameraPosition.sub(positionWorld));
    const ndv = dot(N3, V).abs();
    const fres = pow(float(1).sub(ndv), 5).mul(0.98).add(0.02).min(0.7);
    const Rv = reflect(V.negate(), N3);
    const ry = Rv.y.abs();
    const skyRefl = mix(ENV.horizon, ENV.zenith, pow(ry, 0.3));
    const Rup = normalize(vec3(Rv.x, ry, Rv.z));
    const sunUp = smoothstep(-0.02, 0.08, ENV.sunDir.y);
    const glint = pow(max(dot(Rup, ENV.sunDir), 0), 420).mul(9).add(pow(max(dot(Rup, ENV.sunDir), 0), 40).mul(0.25));
    const spec = ENV.sunColor.mul(glint).mul(sunUp);

    const shallow = vec3(0.08, 0.7, 0.62), deep = vec3(0.008, 0.075, 0.15);
    const kd = float(1).sub(exp(depth.mul(-0.15)));
    const lightAmt = ENV.day.mul(0.9).add(0.06);
    const crest = smoothstep(0.2, 0.95, hf.mul(a1)).mul(0.1);
    const body = mix(shallow, deep, kd).add(shallow.mul(crest)).mul(lightAmt);
    let col: any = mix(body, skyRefl, fres).add(spec);

    const noise = r2.b.mul(0.6).add(r1.b.mul(0.4));
    const shore = smoothstep(0.7, 0.0, depth);
    const bands = sin(depth.mul(7).sub(t.mul(1.4)).add(noise.mul(5))).mul(0.5).add(0.5);
    const shoreFoam = shore.mul(bands.mul(0.55).add(0.45)).mul(smoothstep(0.3, 0.62, noise.add(shore.mul(0.45))));
    const reefFoam = smoothstep(1.4, 0.5, depth).mul(smoothstep(0.52, 0.72, noise)).mul(0.5);
    const capFoam = smoothstep(0.62, 1.25, hf.mul(a1)).mul(smoothstep(0.5, 0.75, noise)).mul(0.7);
    const foam = shoreFoam.max(reefFoam).max(capFoam).clamp(0, 1);
    col = mix(col, vec3(0.92, 0.95, 0.96).mul(lightAmt.add(0.05)), foam.mul(0.9));

    mat.colorNode = col;
    mat.opacityNode = smoothstep(0.0, 0.45, depth).mul(mix(float(0.78), float(1), kd)).max(foam.mul(smoothstep(0, 0.08, depth)));

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(camera: THREE.Camera): void {
    this.mesh.position.set(camera.position.x, 0, camera.position.z);
    (this.origin.value as THREE.Vector2).set(camera.position.x, camera.position.z);
  }
}

/** Rivière : un ruban qui suit le lit creusé, de la source à l'estuaire. */
export function buildRiver(island: Island, ripple: THREE.DataTexture): THREE.Mesh {
  const r = island.river;
  const pos: number[] = [], uvs: number[] = [], steep: number[] = [], idx: number[] = [];
  let len = 0, rows = 0;
  for (let i = 0; i < r.count; i++) {
    const x = r.points[i * 2], z = r.points[i * 2 + 1];
    const surf = r.bed[i] - 0.15;
    if (surf < -0.05) break;
    const a = Math.max(0, i - 1), b = Math.min(r.count - 1, i + 1);
    let tx = r.points[b * 2] - r.points[a * 2], tz = r.points[b * 2 + 1] - r.points[a * 2 + 1];
    const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
    if (i > 0) len += Math.hypot(x - r.points[i * 2 - 2], z - r.points[i * 2 - 1]);
    const w = r.halfWidth[i] * 1.02, y = Math.max(surf, 0.03);
    const s = Math.min(1, Math.abs(r.bed[a] - r.bed[b]) / Math.max(0.5, tl));
    pos.push(x - tz * w, y, z + tx * w, x + tz * w, y, z - tx * w);
    uvs.push(0, len / 5, 1, len / 5);
    steep.push(s, s);
    rows++;
  }
  for (let i = 0; i < rows - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('steep', new THREE.Float32BufferAttribute(steep, 1));

  geo.setIndex(idx);
  const st = attribute('steep', 'float');
  const flow = vec2(uv().x.mul(1.5), uv().y.add(oceanTime.mul(st.mul(1.6).add(0.14))));
  const n1 = texture(ripple, flow), n2 = texture(ripple, flow.mul(2.3).add(0.37));
  const noise = n1.b.mul(0.5).add(n2.b.mul(0.5));
  const V = normalize(cameraPosition.sub(positionWorld));
  const Nn = normalize(vec3(n1.x.add(n2.x).sub(1).mul(0.5), 1, n1.y.add(n2.y).sub(1).mul(0.5)));
  const fres = pow(float(1).sub(dot(Nn, V).abs()), 4).mul(0.85).add(0.04);
  const refl = mix(ENV.horizon, ENV.zenith, pow(reflect(V.negate(), Nn).y.abs(), 0.6));
  const light = ENV.day.mul(0.9).add(0.06);
  const foam = smoothstep(0.5, 0.78, noise.add(st.mul(1.6))).mul(st.mul(5).add(0.12)).clamp(0, 1);
  const edge = smoothstep(0.0, 0.16, uv().x.min(float(1).sub(uv().x)));
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.colorNode = mix(mix(vec3(0.05, 0.2, 0.17).mul(light), refl, fres), vec3(0.9, 0.94, 0.95).mul(light.add(0.05)), foam);
  mat.opacityNode = edge.mul(mix(float(0.78), float(1), foam));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;
  void WORLD;
  return mesh;
}
