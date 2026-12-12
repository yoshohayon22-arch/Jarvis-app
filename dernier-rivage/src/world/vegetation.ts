import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, dot, float, max, normalize, positionLocal, positionWorld, pow, sin, texture, time, triplanarTexture, vec3 } from 'three/tsl';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WorldItemId } from '../core/config';
import { makeNoise2D, makeRng, smoothstep } from '../core/rng';
import { makeBanana, makeBush, makeFern, makeFoliageTextures, makeGrass, makePalm, makeRock, makeTree, type PlantGeo } from './foliage';
import { LANDMARKS, WORLD, type Island } from './island';
import { ENV } from './sky';
import { loadTexture } from './terrain';

export interface Collider { x: number; y: number; z: number; r: number; h: number; ball: boolean; kind: string }
export interface ItemSpot { id: string; type: WorldItemId; x: number; y: number; z: number; rot: number }

const CELL = 128;

/** Balancement au vent. À ce stade le sommet est déjà placé dans le monde : les rafales traversent donc toute la forêt. */
function windPosition(amp: number) {
  const w = attribute('wind', 'float'), p = positionLocal;
  const gust = sin(time.mul(0.8).add(p.x.mul(0.05)).add(p.z.mul(0.07))).mul(0.6).add(sin(time.mul(2.1).add(p.x.mul(0.31)).add(p.z.mul(0.23))).mul(0.4));
  const flutter = sin(time.mul(6.5).add(p.x.mul(3.1)).add(p.y.mul(2.3)).add(p.z.mul(2.7)));
  const s = ENV.wind.mul(amp).mul(w);
  return p.add(vec3(gust.mul(0.8).add(0.35), flutter.mul(0.12), gust.mul(0.4).add(flutter.mul(0.1))).mul(s));
}

function leafMaterial(map: THREE.Texture, amp: number, tint: [number, number, number]): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.72, metalness: 0 });
  const t = texture(map);
  m.colorNode = t.rgb.mul(vec3(...tint));
  m.opacityNode = t.a;
  // Feuilles traversées par le soleil quand on regarde à contre-jour
  const back = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), ENV.sunDir), 0), 3);
  m.emissiveNode = t.rgb.mul(vec3(0.9, 1.0, 0.45)).mul(ENV.sunColor).mul(back.mul(0.55).add(0.04));
  m.positionNode = windPosition(amp);
  return m;
}

function woodMaterial(base: string, amp: number, tint: [number, number, number]): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  m.colorNode = texture(loadTexture(`${base}_diff.jpg`, true)).rgb.mul(vec3(...tint));
  m.normalMap = loadTexture(`${base}_nor.jpg`, false);
  m.positionNode = windPosition(amp);
  return m;
}

interface Species { geo: PlantGeo; wood?: THREE.Material; leaves?: THREE.Material; near: boolean; shadow: boolean }
interface Cell { cx: number; cz: number; far: THREE.Group; near: THREE.Group; nearMeshes: { mesh: THREE.InstancedMesh; full: number }[] }

export class Vegetation {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly items: ItemSpot[] = [];
  private cells: Cell[] = [];
  private treeDist = 900; private underDist = 220;
  private trees: (Collider & { index: number })[] = [];
  private treeGrid = new Map<number, (Collider & { index: number })[]>();
  private obstacleGrid = new Map<number, Collider[]>();

  constructor(island: Island) {
    const tex = makeFoliageTextures();
    const palmWood = woodMaterial('palm_tree_bark', 0.9, [0.85, 0.8, 0.72]);
    const treeWood = woodMaterial('bark_brown_02', 0.5, [0.7, 0.66, 0.6]);
    const palmLeaf = leafMaterial(tex.palm, 0.9, [1.0, 1.05, 0.9]);
    const treeLeaf = leafMaterial(tex.cluster, 0.55, [0.92, 1.0, 0.85]);
    const fernLeaf = leafMaterial(tex.fern, 0.35, [1, 1, 1]);
    const grassLeaf = leafMaterial(tex.grass, 0.4, [1.05, 1.05, 0.9]);
    const bananaLeaf = leafMaterial(tex.banana, 0.6, [1, 1, 1]);
    const rockMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
    rockMat.colorNode = triplanarTexture(texture(loadTexture('mossy_rock_diff.jpg', true)), null, null, float(0.45)).rgb.mul(vec3(0.75, 0.75, 0.72));

    const rockGeo = (seed: number): PlantGeo => {
      const g = makeRock(seed); g.deleteAttribute('uv');
      const merged = mergeVertices(g); merged.computeVertexNormals(); merged.computeBoundingSphere();
      return { wood: merged, height: 1, trunkRadius: 1 };
    };
    const S: Record<string, Species[]> = {
      palm: [1, 2, 3].map((s) => ({ geo: makePalm(s * 17), wood: palmWood, leaves: palmLeaf, near: false, shadow: true })),
      treeA: [1, 2].map((s) => ({ geo: makeTree(s * 31, true), wood: treeWood, leaves: treeLeaf, near: false, shadow: true })),
      treeB: [1, 2].map((s) => ({ geo: makeTree(s * 53, false), wood: treeWood, leaves: treeLeaf, near: false, shadow: true })),
      banana: [{ geo: makeBanana(5), leaves: bananaLeaf, near: true, shadow: true }],
      fern: [{ geo: makeFern(6), leaves: fernLeaf, near: true, shadow: false }],
      bush: [{ geo: makeBush(7), leaves: treeLeaf, near: true, shadow: false }],
      grass: [{ geo: makeGrass(), leaves: grassLeaf, near: true, shadow: false }],
      rock: [3, 9].map((s) => ({ geo: rockGeo(s), wood: rockMat, near: false, shadow: true })),
    };

    const clump = makeNoise2D(555);
    const nrm = { x: 0, y: 0, z: 0 };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
    const reserved = (x: number, z: number, pad: number) => {
      if (Math.hypot(x - island.camp.x, z - island.camp.z) < 15 + pad || Math.hypot(x - island.spawn.x, z - island.spawn.z) < 7 + pad) return true;
      for (const l of Object.values(LANDMARKS)) if (Math.hypot(x - l.x, z - l.z) < l.rayon + pad) return true;
      return false;
    };
    let itemN = 0;
    const addItem = (type: WorldItemId, x: number, z: number, dy: number, r: () => number) => {
      const y = island.heightAt(x, z);
      if (y < 0.5) return;
      this.items.push({ id: `${type}${itemN++}`, type, x, y: y + dy, z, rot: r() * 6.283 });
    };

    const cellsPerSide = WORLD.size / CELL;
    for (let cj = 0; cj < cellsPerSide; cj++) for (let ci = 0; ci < cellsPerSide; ci++) {
      const x0 = ci * CELL - WORLD.half, z0 = cj * CELL - WORLD.half;
      if (island.inlandAt(x0 + CELL / 2, z0 + CELL / 2) < -CELL) continue;
      const cell: Cell = { cx: x0 + CELL / 2, cz: z0 + CELL / 2, far: new THREE.Group(), near: new THREE.Group(), nearMeshes: [] };
      const lists = new Map<Species, { m: number[]; c: number[] }>();
      const rng = makeRng(ci * 7919 + cj * 104729 + 13);

      const place = (kind: string, density: number, rule: (x: number, z: number, h: number, b: ReturnType<Island['biomeAt']>, ny: number, s: number, riverD: number, riverHW: number) => number,
        opt: { scale: [number, number]; tilt: number; sink: number; pad: number; collide?: boolean; tint: [number, number] }) => {
        const variants = S[kind], count = Math.round((CELL * CELL) / density);
        for (let n = 0; n < count; n++) {
          const x = x0 + rng() * CELL, z = z0 + rng() * CELL, roll = rng(), vi = Math.floor(rng() * variants.length), sr = rng(), rot = rng() * 6.283, tr = rng(), cr = rng();
          const h = island.heightAt(x, z);
          if (h < 0.55) continue;
          const b = island.biomeAt(x, z);
          island.normalAt(x, z, nrm);
          const rv = island.riverAt(x, z);
          if (roll > rule(x, z, h, b, nrm.y, island.inlandAt(x, z), rv.d, rv.halfWidth)) continue;
          if (reserved(x, z, opt.pad)) continue;
          const sp = variants[vi], sc = opt.scale[0] + sr * (opt.scale[1] - opt.scale[0]);
          e.set((tr - 0.5) * opt.tilt, rot, (cr - 0.5) * opt.tilt);
          m4.compose(pos.set(x, h - opt.sink * sc, z), q.setFromEuler(e), scl.setScalar(sc));
          let l = lists.get(sp);
          if (!l) lists.set(sp, (l = { m: [], c: [] }));
          for (let k = 0; k < 16; k++) l.m.push(m4.elements[k]);
          const tint = opt.tint[0] + cr * (opt.tint[1] - opt.tint[0]);
          col.setRGB(tint * (0.94 + sr * 0.12), tint, tint * (0.9 + tr * 0.15));
          l.c.push(col.r, col.g, col.b);
          if (opt.collide) this.colliders.push({ x, y: h, z, r: sp.geo.trunkRadius * sc, h: Math.min(4, sp.geo.height * sc), ball: kind === 'rock', kind });
          // Ce que la plante laisse à ramasser
          if (kind === 'palm' && sr < 0.3) for (let k = 0; k < (tr < 0.4 ? 2 : 1); k++) addItem('coco', x + (rng() - 0.5) * 5, z + (rng() - 0.5) * 5, 0.1, rng);
          if (kind === 'banana' && sr < 0.3) addItem('banane', x + 0.25, z + 0.1, 1.25 * sc, rng);
          if (kind === 'treeB' && sr < 0.035) for (let k = 0; k < 2; k++) addItem('mangue', x + (rng() - 0.5) * 3.5, z + (rng() - 0.5) * 3.5, 0.06, rng);
          if (kind === 'palm' && tr > 0.45) addItem('palme', x + (rng() - 0.5) * 6, z + (rng() - 0.5) * 6, 0.03, rng);
          if ((kind === 'treeA' || kind === 'treeB') && cr < 0.16) addItem('liane', x + Math.cos(rot) * (sp.geo.trunkRadius * sc + 0.12), z + Math.sin(rot) * (sp.geo.trunkRadius * sc + 0.12), 1.0, rng);
          if (kind === 'rock' && sc < 1.1 && tr < 0.3) addItem('pierre', x + (rng() - 0.5) * 2.5, z + (rng() - 0.5) * 2.5, 0.04, rng);
          if (kind === 'bush' && sr < 0.05) addItem('baies', x + 0.3, z + 0.2, 0.75 * sc, rng);
        }
      };

      const dry = (d: number, hw: number, m: number) => (d > hw + m ? 1 : 0);
      place('palm', 105, (_x, _z, h, b, ny, s, d, hw) => (h < 16 && ny > 0.86 ? smoothstep(14, 34, s) * (1 - smoothstep(70, 190, s)) * 0.95 + 0.05 * b.jungle : 0) * dry(d, hw, 1.5),
        { scale: [0.85, 1.25], tilt: 0.16, sink: 0.15, pad: 2, collide: true, tint: [0.85, 1.1] });
      place('treeA', 135, (_x, _z, _h, b, ny, _s, d, hw) => (b.jungle > 0.45 && ny > 0.8 ? b.jungle : 0) * dry(d, hw, 3),
        { scale: [0.8, 1.25], tilt: 0.05, sink: 0.2, pad: 4, collide: true, tint: [0.78, 1.05] });
      place('treeB', 80, (_x, _z, _h, b, ny, _s, d, hw) => (b.jungle > 0.3 && ny > 0.74 ? b.jungle * 0.9 : 0) * dry(d, hw, 2),
        { scale: [0.75, 1.3], tilt: 0.1, sink: 0.12, pad: 3, collide: true, tint: [0.8, 1.1] });
      place('banana', 70, (x, z, h, b, ny, _s, d, hw) => (b.jungle > 0.35 && h < 70 && ny > 0.85 && clump(x / 45, z / 45) > 0.35 ? 0.9 : 0) * dry(d, hw, 1),
        { scale: [0.8, 1.3], tilt: 0.12, sink: 0.05, pad: 2, tint: [0.85, 1.1] });
      place('fern', 12, (_x, _z, _h, b, ny, _s, d, hw) => (b.jungle > 0.3 && ny > 0.7 ? b.jungle : 0) * dry(d, hw, 0.3),
        { scale: [0.7, 1.6], tilt: 0.2, sink: 0.02, pad: 0, tint: [0.75, 1.1] });
      place('bush', 48, (_x, _z, h, b, ny, _s, d, hw) => (ny > 0.7 && b.sable < 0.3 && b.volcan < 0.3 && h < 220 ? 0.35 + 0.65 * b.jungle : 0) * dry(d, hw, 0.5),
        { scale: [0.7, 1.7], tilt: 0.15, sink: 0.1, pad: 1, tint: [0.75, 1.05] });
      place('grass', 4.5, (_x, _z, h, b, ny) => (ny > 0.72 && b.volcan < 0.4 && h < 235 && h > 1.4 ? (1 - b.jungle) * (1 - smoothstep(0.55, 0.9, b.sable)) * 0.9 + b.jungle * 0.12 : 0),
        { scale: [0.7, 1.7], tilt: 0.1, sink: 0.03, pad: 0, tint: [0.8, 1.15] });
      place('rock', 190, (_x, _z, h, b, ny, _s, d, hw) => Math.max(ny < 0.82 ? 0.6 : 0.05, b.volcan * 0.8, d < hw + 7 ? 0.9 : 0, h > 180 ? 0.5 : 0),
        { scale: [0.35, 2.4], tilt: 1.2, sink: 0.35, pad: 3, collide: true, tint: [0.8, 1.05] });

      // Bois mort et silex
      for (let n = 0; n < 16; n++) {
        const x = x0 + rng() * CELL, z = z0 + rng() * CELL, roll = rng();
        const h = island.heightAt(x, z);
        if (h < 0.7 || reserved(x, z, -6)) continue;
        const b = island.biomeAt(x, z), rv = island.riverAt(x, z), s = island.inlandAt(x, z);
        if (rv.d < rv.halfWidth) continue;
        const wood = b.jungle > 0.3 ? 0.55 : s > 8 && s < 60 ? 0.5 : 0.08;
        if (roll < wood) addItem('bois', x, z, 0.04, rng);
        else if (roll > 0.999 - (rv.d < rv.halfWidth + 9 ? 0.5 : b.volcan > 0.3 ? 0.12 : 0.012)) addItem('silex', x, z, 0.05, rng);
      }

      // Bambou et taro au bord de l'eau douce, pierres roulées, crabes sur le sable mouillé
      for (let n = 0; n < 60; n++) {
        const x = x0 + rng() * CELL, z = z0 + rng() * CELL, roll = rng();
        const h = island.heightAt(x, z);
        if (h < 0.55 || reserved(x, z, -6)) continue;
        const b = island.biomeAt(x, z), rv = island.riverAt(x, z);
        if (rv.d < rv.halfWidth + 0.6) continue;
        const bank = rv.d - rv.halfWidth;
        if (bank < 16 && rv.surface > 0.05 && h < 120) {
          if (roll < 0.3 && clump(x / 30 + 9, z / 30) > -0.1) addItem('bambou', x, z, 0, rng);
          else if (roll < 0.42 && bank < 7) addItem('taro', x, z, 0, rng);
          else if (roll < 0.52 && bank < 5) addItem('pierre', x, z, 0.04, rng);
        } else if (b.jungle > 0.5 && roll < 0.035 && clump(x / 40 - 4, z / 40 + 7) > 0.45) addItem('bambou', x, z, 0, rng);
        else if (b.sable > 0.7 && h < 1.5 && roll < 0.1) addItem('crabe', x, z, 0.03, rng);
        else if (b.sable > 0.6 && h < 3 && roll > 0.975) addItem('pierre', x, z, 0.04, rng);
      }

      for (const [sp, l] of lists) {
        const count = l.m.length / 16;
        const add = (geo: THREE.BufferGeometry | undefined, mat: THREE.Material | undefined) => {
          if (!geo || !mat) return;
          const mesh = new THREE.InstancedMesh(geo, mat, count);
          (mesh.instanceMatrix.array as Float32Array).set(l.m);
          mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(l.c), 3);
          mesh.castShadow = sp.shadow; mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          mesh.matrixAutoUpdate = false;
          if (sp.near) { cell.near.add(mesh); cell.nearMeshes.push({ mesh, full: count }); } else cell.far.add(mesh);
        };
        add(sp.geo.wood, sp.wood); add(sp.geo.leaves, sp.leaves);
      }
      if (cell.far.children.length || cell.near.children.length) {
        this.group.add(cell.far, cell.near);
        this.cells.push(cell);
      }
    }
    // Quelques bois flottés et noix garantis près du réveil : le joueur ne doit pas chercher longtemps
    const r = makeRng(99);
    for (let i = 0; i < 5; i++) addItem('bois', island.camp.x + (r() - 0.5) * 22, island.camp.z + (r() - 0.5) * 12, 0.04, r);
    for (let i = 0; i < 3; i++) addItem('coco', island.camp.x + (r() - 0.5) * 26, island.camp.z - 6 - r() * 8, 0.1, r);
    for (let i = 0; i < 3; i++) addItem('pierre', island.camp.x + (r() - 0.5) * 40, island.camp.z + 8 + r() * 14, 0.04, r);
    for (let i = 0; i < 5; i++) addItem('palme', island.camp.x + (r() - 0.5) * 44, island.camp.z - 12 - r() * 10, 0.03, r);

    for (const c of this.colliders) { if (c.r < 0.12) continue; const k = Math.floor(c.x / 8) * 4096 + Math.floor(c.z / 8); (this.obstacleGrid.get(k) ?? this.obstacleGrid.set(k, []).get(k)!).push(c); }
    this.trees = this.colliders.map((c, index) => ({ ...c, index })).filter((c) => !c.ball);
    for (const t of this.trees) { const k = Math.floor(t.x / 8) * 4096 + Math.floor(t.z / 8); (this.treeGrid.get(k) ?? this.treeGrid.set(k, []).get(k)!).push(t); }
  }

  /** Arbre ou palmier visé, à portée de bras : c'est lui qu'on entaille. */
  treeAt(eye: THREE.Vector3, fwd: THREE.Vector3, reach: number): (Collider & { index: number }) | null {
    let best: (Collider & { index: number }) | null = null, bd = Infinity;
    const cx = Math.floor(eye.x / 8), cz = Math.floor(eye.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.treeGrid.get((cx + i) * 4096 + cz + j) ?? []) {
      const dx = t.x - eye.x, dz = t.z - eye.z, d = Math.hypot(dx, dz) - t.r;
      if (d > reach || d >= bd) continue;
      const fl = Math.hypot(fwd.x, fwd.z) || 1;
      if ((dx * fwd.x + dz * fwd.z) / ((d + t.r) * fl || 1) < 0.8) continue;
      bd = d; best = t;
    }
    return best;
  }

  /** Tronc ou rocher qui occupe cet endroit (pour les déplacements de Bolt). */
  obstacleAt(x: number, z: number, margin: number): Collider | null {
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.obstacleGrid.get((cx + i) * 4096 + cz + j) ?? []) {
      if (Math.hypot(t.x - x, t.z - z) < t.r + margin) return t;
    }
    return null;
  }

  setQuality(treeDist: number, underDist: number, density: number): void {
    this.treeDist = treeDist; this.underDist = underDist;
    for (const c of this.cells) for (const n of c.nearMeshes) n.mesh.count = Math.max(1, Math.floor(n.full * density));
  }

  update(cam: THREE.Vector3): void {
    for (const c of this.cells) {
      const d = Math.hypot(c.cx - cam.x, c.cz - cam.z);
      c.far.visible = d < this.treeDist + CELL * 0.7;
      c.near.visible = d < this.underDist + CELL * 0.7;
    }
  }
}
