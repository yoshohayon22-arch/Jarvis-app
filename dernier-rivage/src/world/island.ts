import { clamp, lerp, makeNoise2D, smoothstep } from '../core/rng';

/**
 * L'île de Dernier Rivage. Toujours la même : chaque relief est posé à la main
 * (volcan, pic de l'ouest, lagon au sud, falaises au nord, rivière vers le sud-est),
 * le bruit à graine fixe n'ajoute que le grain du terrain.
 * Repère : x vers l'est, z vers le sud, y vers le haut, niveau de la mer à y = 0.
 */
export const WORLD = { size: 2048, half: 1024, grid: 513, cell: 4 } as const;
export const VOLCANO = { x: 250, z: -250 };
const WEST_PEAK = { x: -300, z: -120 };

/** Emplacements réservés aux lieux des phases suivantes (rien n'y pousse). */
export const LANDMARKS = {
  epave: { x: -90, z: 800, rayon: 30 },
  bunker: { x: -180, z: -60, rayon: 22 },
  ruines: { x: -80, z: 250, rayon: 30 },
  phare: { x: -560, z: -330, rayon: 20 },
} as const;

const RIVER_CONTROL: [number, number][] = [
  [170, -95], [105, -25], [72, 78], [138, 168], [228, 230], [298, 312], [338, 402], [388, 482], [436, 556], [474, 622],
];

const nA = makeNoise2D(1337), nB = makeNoise2D(4242), nC = makeNoise2D(90210);

function fbm(n: (x: number, y: number) => number, x: number, z: number, oct: number): number {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * n(x * f, z * f); norm += a; a *= 0.5; f *= 2.03; }
  return s / norm;
}
function ridged(n: (x: number, y: number) => number, x: number, z: number, oct: number): number {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(n(x * f, z * f)); s += a * v * v; norm += a; a *= 0.5; f *= 2.1; }
  return s / norm;
}
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function coastRadius(theta: number): number {
  const c = Math.cos(theta), s = Math.sin(theta);
  return 680 + 60 * nA(c * 1.1 + 5, s * 1.1) + 26 * nA(c * 3.1, s * 3.1 + 9) + 9 * nB(c * 7, s * 7);
}

interface Shape { s: number; bw: number; e: number; inl: number; lagoon: number; cliff: number; dV: number }

function shape(x: number, z: number): Shape {
  const th = Math.atan2(z, x);
  const s = coastRadius(th) - Math.hypot(x, z);
  const lagoon = 1 - smoothstep(0.7, 1.05, Math.abs(wrapAngle(th - Math.PI / 2)));
  const cliff = 1 - smoothstep(0.45, 1.0, Math.abs(wrapAngle(th + Math.PI / 2)));
  const c = Math.cos(th), sn = Math.sin(th);
  let bw = lerp(30 + 18 * (nB(c * 4, sn * 4) * 0.5 + 0.5), 6, cliff);
  bw = lerp(bw, 78, lagoon);
  const e = s - bw;
  const inl = smoothstep(0, lerp(200, 45, cliff), e);
  return { s, bw, e, inl, lagoon, cliff, dV: Math.hypot(x - VOLCANO.x, z - VOLCANO.z) };
}

/** Relief avant le creusement de la rivière. */
function naturalHeight(x: number, z: number, sh: Shape = shape(x, z)): number {
  const { s, bw, e, inl, lagoon, cliff, dV } = sh;
  if (s < 0) {
    const g = -s;
    const open = -(0.045 * g + 42 * smoothstep(25, 420, g)) - cliff * 7 * smoothstep(0, 30, g);
    let lag = -(0.25 + 0.035 * Math.min(g, 25) + 2.0 * smoothstep(10, 90, g)) + 0.3 * nB(x / 17, z / 17);
    lag += 2.4 * Math.exp(-(((g - 215) / 24) ** 2)) * (0.75 + 0.25 * nC(x / 9, z / 9));
    lag = lerp(lag, -(7 + 40 * smoothstep(235, 540, g)), smoothstep(238, 300, g));
    return lerp(open, lag, lagoon);
  }
  const beach = 0.05 * Math.min(s, bw) + 0.25 * smoothstep(bw * 0.5, bw, s) * (nB(x / 23, z / 23) * 0.5 + 0.5);
  const hills = 12 + 30 * (fbm(nA, x / 300, z / 300, 4) * 0.5 + 0.5) + 7 * fbm(nB, x / 70, z / 70, 3);
  let cone = 300 * Math.exp(-((dV / 215) ** 2));
  cone -= 78 * Math.exp(-((dV / 42) ** 2));
  const rugged = ridged(nC, x / 140, z / 140, 4) * 58 * smoothstep(480, 100, dV);
  const dW = Math.hypot(x - WEST_PEAK.x, z - WEST_PEAK.z);
  const west = 125 * Math.exp(-((dW / 190) ** 2)) * (0.65 + 0.35 * ridged(nC, x / 90 + 7, z / 90, 3));
  const detail = 1.3 * fbm(nC, x / 19, z / 19, 3) * smoothstep(0, 40, e);
  return beach + inl * (hills + cone + rugged + west) + detail;
}

export interface RiverSample { d: number; index: number; bed: number; halfWidth: number; surface: number; slope: number }

export interface Island {
  heights: Float32Array;
  /** RGBA par sommet : R = sable, V = litière de jungle, B = volcanique, A = humide (rivière). */
  biome: Uint8Array;
  river: { points: Float32Array; bed: Float32Array; halfWidth: Float32Array; count: number };
  spawn: { x: number; y: number; z: number };
  camp: { x: number; y: number; z: number };
  heightAt(x: number, z: number): number;
  normalAt(x: number, z: number, out: { x: number; y: number; z: number }): void;
  biomeAt(x: number, z: number): { sable: number; jungle: number; volcan: number; humide: number };
  /** Distance en mètres à l'intérieur des terres (négative en mer). */
  inlandAt(x: number, z: number): number;
  riverAt(x: number, z: number): RiverSample;
  /** Hauteur de la surface de l'eau à cet endroit (mer ou rivière), ou -Infinity s'il n'y a pas d'eau. */
  waterLevelAt(x: number, z: number): number;
}

function buildRiver() {
  // Spline de Catmull-Rom échantillonnée finement
  const pts: number[] = [];
  const P = RIVER_CONTROL;
  const per = 34;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      for (let a = 0; a < 2; a++) {
        pts.push(0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3));
      }
    }
  }
  pts.push(P[P.length - 1][0], P[P.length - 1][1]);
  const count = pts.length / 2;
  const points = new Float32Array(pts);
  const bed = new Float32Array(count), halfWidth = new Float32Array(count);
  let prev = Infinity;
  for (let i = 0; i < count; i++) {
    const nat = naturalHeight(points[i * 2], points[i * 2 + 1]);
    prev = Math.max(-1.1, Math.min(prev - 0.015, nat - 1.3));
    bed[i] = prev;
    halfWidth[i] = lerp(2.3, 8, Math.pow(i / (count - 1), 1.6));
  }
  // Bassins élargis au pied des chutes
  for (let i = 6; i < count; i++) if (bed[i - 6] - bed[i - 3] > 2.2) halfWidth[i] += 3.5;
  return { points, bed, halfWidth, count };
}

export function generateIsland(): Island {
  const { grid, cell, half } = WORLD;
  const heights = new Float32Array(grid * grid);
  const biome = new Uint8Array(grid * grid * 4);
  const river = buildRiver();

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < river.count; i++) {
    minX = Math.min(minX, river.points[i * 2]); maxX = Math.max(maxX, river.points[i * 2]);
    minZ = Math.min(minZ, river.points[i * 2 + 1]); maxZ = Math.max(maxZ, river.points[i * 2 + 1]);
  }
  const MARGIN = 70;

  const riverAt = (x: number, z: number): RiverSample => {
    if (x < minX - MARGIN || x > maxX + MARGIN || z < minZ - MARGIN || z > maxZ + MARGIN) {
      return { d: Infinity, index: 0, bed: 0, halfWidth: 0, surface: -Infinity, slope: 0 };
    }
    const p = river.points;
    let best = 0, bd = Infinity;
    for (let i = 0; i < river.count; i++) {
      const dx = x - p[i * 2], dz = z - p[i * 2 + 1], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    // Projection précise sur les deux segments voisins
    let d = Math.sqrt(bd), index = best;
    for (const a of [best - 1, best]) {
      if (a < 0 || a + 1 >= river.count) continue;
      const ax = p[a * 2], az = p[a * 2 + 1], bx = p[a * 2 + 2] - ax, bz = p[a * 2 + 3] - az;
      const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1);
      const dd = Math.hypot(x - ax - bx * t, z - az - bz * t);
      if (dd <= d) { d = dd; index = a + t; }
    }
    const i0 = Math.floor(index), i1 = Math.min(river.count - 1, i0 + 1), f = index - i0;
    const bedY = lerp(river.bed[i0], river.bed[i1], f);
    const j = Math.min(river.count - 1, i0 + 3), k = Math.max(0, i0 - 3);
    return {
      d, index, bed: bedY, halfWidth: lerp(river.halfWidth[i0], river.halfWidth[i1], f),
      surface: Math.max(bedY - 0.15, 0.02), slope: (river.bed[k] - river.bed[j]) / Math.max(1, (j - k) * 3),
    };
  };

  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      const x = i * cell - half, z = j * cell - half;
      const sh = shape(x, z);
      let h = naturalHeight(x, z, sh);
      const r = riverAt(x, z);
      let wet = 0;
      if (r.d < MARGIN) {
        if (r.d < r.halfWidth) h = r.bed - 1.0 * (1 - smoothstep(r.halfWidth * 0.35, r.halfWidth, r.d));
        else h = Math.min(h, r.bed + (r.d - r.halfWidth) * 0.42);
        wet = 1 - smoothstep(r.halfWidth, r.halfWidth + 9, r.d);
      }
      const k = j * grid + i;
      heights[k] = h;
      const sand = Math.max(1 - smoothstep(sh.bw * 0.75, sh.bw + 22, sh.s), 1 - smoothstep(0.6, 2.0, h));
      const volc = smoothstep(250, 110, sh.dV) * smoothstep(105, 185, h);
      const clearing = smoothstep(0.38, 0.6, nB(x / 170 + 3, z / 170));
      const jungle = smoothstep(8, 70, sh.e) * (1 - smoothstep(170, 235, h)) * (1 - volc) * (1 - clearing * 0.85);
      biome[k * 4] = Math.round(clamp(sand, 0, 1) * 255);
      biome[k * 4 + 1] = Math.round(clamp(jungle, 0, 1) * 255);
      biome[k * 4 + 2] = Math.round(clamp(volc, 0, 1) * 255);
      biome[k * 4 + 3] = Math.round(wet * 255);
    }
  }

  const heightAt = (x: number, z: number): number => {
    const fx = clamp((x + half) / cell, 0, grid - 1.001), fz = clamp((z + half) / cell, 0, grid - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * grid + i;
    return lerp(lerp(heights[k], heights[k + 1], u), lerp(heights[k + grid], heights[k + grid + 1], u), v);
  };
  const normalAt = (x: number, z: number, out: { x: number; y: number; z: number }) => {
    const e = 2;
    const dx = heightAt(x - e, z) - heightAt(x + e, z), dz = heightAt(x, z - e) - heightAt(x, z + e);
    const l = Math.hypot(dx, 2 * e, dz);
    out.x = dx / l; out.y = (2 * e) / l; out.z = dz / l;
  };
  const biomeAt = (x: number, z: number) => {
    const i = clamp(Math.round((x + half) / cell), 0, grid - 1), j = clamp(Math.round((z + half) / cell), 0, grid - 1);
    const k = (j * grid + i) * 4;
    return { sable: biome[k] / 255, jungle: biome[k + 1] / 255, volcan: biome[k + 2] / 255, humide: biome[k + 3] / 255 };
  };
  const inlandAt = (x: number, z: number) => coastRadius(Math.atan2(z, x)) - Math.hypot(x, z);
  const waterLevelAt = (x: number, z: number) => {
    const r = riverAt(x, z);
    if (r.d < r.halfWidth && r.surface > 0.05) return r.surface;
    return heightAt(x, z) < 0 ? 0 : -Infinity;
  };

  // Plage du naufrage, plein sud, face au lagon
  const R = coastRadius(Math.PI / 2);
  const spawn = { x: 6, y: 0, z: R - 26 };
  spawn.y = heightAt(spawn.x, spawn.z);
  const camp = { x: -8, y: 0, z: R - 58 };
  camp.y = heightAt(camp.x, camp.z);

  return { heights, biome, river, spawn, camp, heightAt, normalAt, biomeAt, inlandAt, riverAt, waterLevelAt };
}
