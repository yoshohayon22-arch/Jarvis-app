// Pipeline d'assets : télécharge les assets CC0 de Poly Haven et les optimise.
//  - HDRI      : .hdr 2K (ciel + éclairage d'environnement)
//  - Textures  : KTX2 (ETC1S pour couleur/ARM, UASTC pour les normales), retournées en Y
//                pour se comporter comme des images classiques sur nos géométries.
//  - Modèles   : GLB, textures KTX2 1K max, géométrie compressée Meshopt, LOD simplifié.
// Usage : npm run assets   (relancer ne retélécharge que ce qui manque)

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import { HDRIS, TEXTURES, MODELS, LOD_MODELS, LOW_ONLY, MAX_POLYS, MODEL_MAX_POLYS } from './assets.config.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public', 'assets');
const CACHE = path.join(ROOT, '.asset-cache');
const API = 'https://api.polyhaven.com';
const manifest = { hdri: {}, textures: {}, models: {} };

const exists = (p) => fs.access(p).then(() => true, () => false);

async function download(url, dest) {
  if (await exists(dest)) return dest;
  await fs.mkdir(path.dirname(dest), { recursive: true });
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      await fs.writeFile(dest, Buffer.from(await res.arrayBuffer()));
      return dest;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

async function files(id) {
  const res = await fetch(`${API}/files/${id}`);
  if (!res.ok) throw new Error(`API ${id}: ${res.status}`);
  return res.json();
}

const decoder = async (buffer) => {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

// Petit pool de tâches pour ne pas saturer la machine pendant l'encodage.
async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) {
      const it = queue.shift();
      try { await fn(it); } catch (e) { console.error('ÉCHEC', it.id ?? it, e.message); }
    }
  }));
}

async function doHdri({ id, res, as }) {
  const f = await files(id);
  const dest = path.join(OUT, 'hdri', `${as}.hdr`);
  if (!(await exists(dest))) await download(f.hdri[res].hdr.url, dest);
  manifest.hdri[as] = { id, file: `hdri/${as}.hdr` };
  console.log('HDRI', as, id);
}

async function encodeTexture(src, dest, kind) {
  if (await exists(dest)) return;
  const buf = await fs.readFile(src);
  const opts = { imageDecoder: decoder, generateMipmap: true, isYFlip: true, isKTX2File: true };
  if (kind === 'normal') Object.assign(opts, { isUASTC: true, isNormalMap: true, isPerceptual: false, enableRDO: true, rdoQualityLevel: 1.5, needSupercompression: true, uastcLDRQualityLevel: 1 });
  else if (kind === 'color') Object.assign(opts, { isUASTC: false, qualityLevel: 220, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true });
  else Object.assign(opts, { isUASTC: false, qualityLevel: 200, compressionLevel: 2, isPerceptual: false });
  const out = await encodeToKTX2(new Uint8Array(buf), opts);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, out);
}

async function doTexture({ id, res }) {
  const f = await files(id);
  const maps = {
    diff: { url: f.Diffuse[res].jpg.url, kind: 'color' },
    nor: { url: f.nor_gl['1k'].jpg.url, kind: 'normal' },
    arm: { url: (f.arm ?? f.Rough)['1k'].jpg.url, kind: f.arm ? 'linear' : 'rough' },
  };
  const entry = { res };
  for (const [k, m] of Object.entries(maps)) {
    const src = await download(m.url, path.join(CACHE, 'tex', id, path.basename(m.url)));
    const dest = path.join(OUT, 'textures', id, `${k}.ktx2`);
    await encodeTexture(src, dest, m.kind === 'rough' ? 'linear' : m.kind);
    entry[k] = `textures/${id}/${k}.ktx2`;
  }
  entry.armIsRoughOnly = !f.arm;
  manifest.textures[id] = entry;
  console.log('Texture', id);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
});

async function doModel(id) {
  const dest = path.join(OUT, 'models', `${id}.glb`);
  const destLod = path.join(OUT, 'models', `${id}_lod1.glb`);
  const lowOnly = LOW_ONLY.has(id);
  const wantLod = LOD_MODELS.has(id) || lowOnly;
  if (lowOnly && (await exists(dest)) && !(await exists(destLod))) {
    manifest.models[id] = { file: `models/${id}.glb`, lod: null };
    console.log('Modèle (cache)', id);
    return;
  }
  if ((await exists(dest)) && (!wantLod || (await exists(destLod)))) {
    manifest.models[id] = { file: `models/${id}.glb`, lod: wantLod ? `models/${id}_lod1.glb` : null };
    console.log('Modèle (cache)', id);
    return;
  }
  const f = await files(id);
  const g = f.gltf['1k'].gltf;
  const dir = path.join(CACHE, 'models', id);
  const gltfPath = await download(g.url, path.join(dir, path.basename(g.url)));
  for (const [rel, inc] of Object.entries(g.include)) await download(inc.url, path.join(dir, rel));

  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const info = await (await fetch(`${API}/info/${id}`)).json();
  const doc = await io.read(gltfPath);
  // Modèle trop dense : on le simplifie vers ~MAX_POLYS triangles.
  const maxPolys = MODEL_MAX_POLYS[id] ?? MAX_POLYS;
  if (info.polycount > maxPolys) {
    const ratio = Math.max(0.03, maxPolys / info.polycount);
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }));
    console.log(`  ${id}: ${info.polycount} → ~${Math.round(info.polycount * ratio)} polygones`);
  }
  await doc.transform(
    dedup(), prune(), resample(),
    // Normales en UASTC (fidèles), le reste en ETC1S (léger).
    ktx2({ slots: /normalTexture/, isUASTC: true, isNormalMap: true, isPerceptual: false, enableRDO: true, rdoQualityLevel: 2, needSupercompression: true, generateMipmap: true, imageDecoder: decoder }),
    ktx2({ slots: /baseColorTexture|emissiveTexture/, isUASTC: false, qualityLevel: 200, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, generateMipmap: true, imageDecoder: decoder }),
    ktx2({ isUASTC: false, qualityLevel: 180, isPerceptual: false, generateMipmap: true, imageDecoder: decoder }),
  );
  if (wantLod) {
    const lodDoc = await io.read(gltfPath);
    await lodDoc.transform(
      dedup(), prune(), weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(0.25, 8000 / info.polycount), error: 0.03, lockBorder: false }),
      textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [256, 256] }),
    );
    await lodDoc.transform(
      ktx2({ slots: /normalTexture/, isUASTC: false, qualityLevel: 128, isPerceptual: false, generateMipmap: true, imageDecoder: decoder }),
      ktx2({ isUASTC: false, qualityLevel: 128, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, generateMipmap: true, imageDecoder: decoder, slots: /baseColorTexture/ }),
      ktx2({ isUASTC: false, qualityLevel: 128, isPerceptual: false, generateMipmap: true, imageDecoder: decoder }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );
    await fs.mkdir(path.dirname(destLod), { recursive: true });
    await io.write(destLod, lodDoc);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await io.write(dest, doc);
  if (lowOnly) {
    // Feuillage en « cartes » : impossible à simplifier finement, on garde la version légère.
    await fs.rename(destLod, dest);
    manifest.models[id] = { file: `models/${id}.glb`, lod: null };
    console.log('Modèle', id, '(version légère)');
    return;
  }
  manifest.models[id] = { file: `models/${id}.glb`, lod: wantLod ? `models/${id}_lod1.glb` : null };
  console.log('Modèle', id, wantLod ? '(+LOD)' : '');
}

const only = process.argv[2];
const pick = process.argv[3]?.split(",");
if (pick) { TEXTURES.splice(0, TEXTURES.length, ...TEXTURES.filter(t => pick.includes(t.id))); MODELS.splice(0, MODELS.length, ...MODELS.filter(m => pick.includes(m))); }
await fs.mkdir(OUT, { recursive: true });
if (!only || only === 'hdri') await pool(HDRIS, 2, doHdri);
if (!only || only === 'textures') await pool(TEXTURES, 3, doTexture);
if (!only || only === 'models') await pool(MODELS, 3, doModel);

// Le manifeste est fusionné avec l'existant pour permettre des exécutions partielles.
const mfPath = path.join(OUT, 'manifest.json');
let prev = {};
try { prev = JSON.parse(await fs.readFile(mfPath, 'utf8')); } catch {}
const merged = {
  hdri: { ...prev.hdri, ...manifest.hdri },
  textures: { ...prev.textures, ...manifest.textures },
  models: { ...prev.models, ...manifest.models },
};
await fs.writeFile(mfPath, JSON.stringify(merged, null, 2));
console.log('Terminé. Manifeste :', mfPath);
