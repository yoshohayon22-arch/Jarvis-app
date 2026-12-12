import * as THREE from 'three/webgpu';
import { cameraPosition, distance, float, mix, normalWorldGeometry, normalize, positionWorld, smoothstep, texture, transformNormalToView, vec3 } from 'three/tsl';
import { WORLD, type Island } from './island';

const TEX = `${import.meta.env.BASE_URL}assets/textures/`;

export function loadTexture(name: string, srgb: boolean): THREE.Texture {
  const t = new THREE.TextureLoader().load(TEX + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface TerrainTextures { height: THREE.DataTexture; biome: THREE.DataTexture }

/** Textures de données partagées avec l'océan (profondeur) et le sol (biomes). */
export function buildDataTextures(island: Island): TerrainTextures {
  const n = WORLD.grid;
  const half = new Uint16Array(n * n);
  for (let i = 0; i < n * n; i++) half[i] = THREE.DataUtils.toHalfFloat(island.heights[i]);
  const height = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
  height.minFilter = height.magFilter = THREE.LinearFilter;
  height.needsUpdate = true;
  const biome = new THREE.DataTexture(island.biome, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  biome.minFilter = biome.magFilter = THREE.LinearFilter;
  biome.needsUpdate = true;
  return { height, biome };
}

/** Coordonnées de texture « monde » : le centre d'un texel correspond exactement à un sommet de la grille. */
export const worldToDataUV = (xz: ReturnType<typeof vec3>['xz'] | any) => xz.add(WORLD.half).div(WORLD.cell).add(0.5).div(WORLD.grid);

export function buildTerrain(island: Island, data: TerrainTextures): THREE.Group {
  const sand = loadTexture('sand_01_diff.jpg', true), sandN = loadTexture('sand_01_nor.jpg', false);
  const litter = loadTexture('brown_mud_leaves_01_diff.jpg', true), litterN = loadTexture('brown_mud_leaves_01_nor.jpg', false);
  const grass = loadTexture('leafy_grass_diff.jpg', true), grassN = loadTexture('leafy_grass_nor.jpg', false);
  const rock = loadTexture('rock_face_diff.jpg', true), rockN = loadTexture('rock_face_nor.jpg', false);
  const volc = loadTexture('burned_ground_01_diff.jpg', true), volcN = loadTexture('burned_ground_01_nor.jpg', false);

  const wp = positionWorld;
  const uvNear = wp.xz.mul(1 / 4.5), uvFar = wp.xz.mul(1 / 41);
  const dist = distance(cameraPosition, wp);
  const farMix = smoothstep(18, 110, dist);
  // Deux échelles mélangées selon la distance : casse la répétition visible au loin
  const two = (t: THREE.Texture, tint: [number, number, number] = [1, 1, 1]) =>
    mix(texture(t, uvNear).rgb, texture(t, uvFar).rgb, farMix).mul(vec3(...tint));

  const b = texture(data.biome, worldToDataUV(wp.xz));
  const ny = normalWorldGeometry.y;
  const h = wp.y;
  const steep = smoothstep(0.84, 0.66, ny).mul(float(1).sub(b.r.mul(0.6)));
  const high = smoothstep(190, 245, h).mul(float(1).sub(b.b));
  const rockW = steep.max(high).clamp(0, 1);

  let col: any = two(grass, [0.82, 0.95, 0.7]);
  col = mix(col, two(litter, [0.8, 0.82, 0.72]), b.g);
  col = mix(col, two(volc, [0.55, 0.5, 0.5]), b.b);
  col = mix(col, two(sand, [1.5, 1.46, 1.38]).mul(0.62).add(vec3(0.3, 0.29, 0.26)), b.r);
  col = mix(col, two(rock, [0.78, 0.74, 0.72]), rockW);
  // Grandes taches claires et sombres pour éviter l'aplat uniforme
  const macro = texture(rock, wp.xz.mul(1 / 370)).g.mul(0.5).add(0.72);
  // Sable mouillé au bord de l'eau, berges humides, fond marin teinté
  const wetShore = smoothstep(0.9, 0.05, h).mul(smoothstep(-1.0, -0.05, h)).mul(b.r);
  const wet = wetShore.max(b.a.mul(0.8)).clamp(0, 1);
  col = col.mul(macro).mul(mix(float(1), float(0.6), wet));
  col = mix(col, col.mul(vec3(0.75, 1.0, 0.95)), smoothstep(0, -1.5, h));

  const nrm = (t: THREE.Texture) => texture(t, uvNear).xyz.mul(2).sub(1);
  let n: any = nrm(grassN);
  n = mix(n, nrm(litterN), b.g);
  n = mix(n, nrm(volcN), b.b);
  n = mix(n, nrm(sandN), b.r);
  n = mix(n, nrm(rockN).mul(vec3(1.6, 1.6, 1)), rockW);
  const bump = float(1).sub(smoothstep(30, 140, dist)).mul(0.9);
  const worldN = normalize(normalWorldGeometry.add(vec3(n.x, 0, n.y.negate()).mul(bump)));

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.colorNode = col;
  mat.normalNode = transformNormalToView(worldN);
  mat.roughnessNode = mix(float(0.94), float(0.42), wet);
  mat.metalness = 0;

  // Découpage en 8×8 morceaux pour que le moteur n'affiche que ce qui est dans le champ
  const group = new THREE.Group();
  const CH = 64, n1 = WORLD.grid, perSide = (n1 - 1) / CH;
  const normal = { x: 0, y: 0, z: 0 };
  const index: number[] = [];
  for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
    const a = j * (CH + 1) + i, c = a + CH + 1;
    index.push(a, c, a + 1, a + 1, c, c + 1);
  }
  for (let cj = 0; cj < perSide; cj++) for (let ci = 0; ci < perSide; ci++) {
    const pos = new Float32Array((CH + 1) * (CH + 1) * 3), nor = new Float32Array(pos.length);
    let k = 0, land = false;
    for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) {
      const gi = ci * CH + i, gj = cj * CH + j;
      const x = gi * WORLD.cell - WORLD.half, z = gj * WORLD.cell - WORLD.half, y = island.heights[gj * n1 + gi];
      if (y > -30) land = true;
      island.normalAt(x, z, normal);
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      nor[k] = normal.x; nor[k + 1] = normal.y; nor[k + 2] = normal.z;
      k += 3;
    }
    if (!land) continue; // fonds trop profonds : jamais visibles
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}
