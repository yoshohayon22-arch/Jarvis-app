// Prépare les assets pour une page « artefact » Claude, qui n'accepte ni .ktx2 ni .hdr :
//  - chaque texture KTX2 est emballée telle quelle (même compression GPU) dans un petit .glb ;
//  - chaque ciel HDR est réencodé sans perte en RGBE dans un PNG deux fois plus large
//    (pixel pair = mantisses R,G,B ; pixel impair = exposant), décodé par Assets.ts.
// Usage : node tools/pack-artifact.mjs  → art-pack/ + art-pack/list.json
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';

const SRC = 'public/assets';
const OUT = 'art-pack';
const manifest = JSON.parse(await fs.readFile(path.join(SRC, 'manifest.json'), 'utf8'));
await fs.rm(OUT, { recursive: true, force: true });
const list = []; // { file, local, name, packed? }

const io = new NodeIO().registerExtensions([KHRTextureBasisu]);
async function packKtx(file) {
  const doc = new Document();
  doc.createBuffer();
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  const tex = doc.createTexture(path.basename(file)).setMimeType('image/ktx2').setImage(await fs.readFile(path.join(SRC, file)));
  doc.createMaterial('t').setBaseColorTexture(tex);
  const local = path.join(OUT, file + '.glb');
  await fs.mkdir(path.dirname(local), { recursive: true });
  await io.write(local, doc);
  list.push({ file, local, name: 'texture.glb', packed: 'glb' });
}
for (const t of Object.values(manifest.textures)) for (const f of [t.diff, t.nor, t.arm]) await packKtx(f);

for (const h of Object.values(manifest.hdri)) {
  const buf = await fs.readFile(path.join(SRC, h.file));
  const l = new HDRLoader();
  l.setDataType(THREE.FloatType);
  const d = l.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const { width: w, height: hgt, data } = d;
  const out = Buffer.alloc(w * 2 * hgt * 3);
  for (let i = 0; i < w * hgt; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const m = Math.max(r, g, b);
    let e = 0, mr = 0, mg = 0, mb = 0;
    if (m > 1e-32) {
      const ex = Math.floor(Math.log2(m)) + 1; // m / 2^ex dans [0.5, 1)
      const s = 255 / Math.pow(2, ex);
      mr = Math.min(255, Math.round(r * s)); mg = Math.min(255, Math.round(g * s)); mb = Math.min(255, Math.round(b * s));
      e = ex + 128;
    }
    const o = i * 6;
    out[o] = mr; out[o + 1] = mg; out[o + 2] = mb; out[o + 3] = out[o + 4] = out[o + 5] = e;
  }
  const local = path.join(OUT, h.file + '.png');
  await fs.mkdir(path.dirname(local), { recursive: true });
  await sharp(out, { raw: { width: w * 2, height: hgt, channels: 3 } }).png({ compressionLevel: 9 }).toFile(local);
  list.push({ file: h.file, local, name: 'sky.png', packed: 'rgbe-png' });
}

for (const m of Object.values(manifest.models)) for (const f of [m.file, m.lod]) if (f) list.push({ file: f, local: path.join(SRC, f), name: 'model.glb' });
for (const e of list) e.local = path.resolve(e.local), (e.size = (await fs.stat(e.local)).size);
await fs.writeFile(path.join(OUT, 'list.json'), JSON.stringify(list));
console.log(list.length, 'fichiers', (list.reduce((a, e) => a + e.size, 0) / 1048576).toFixed(1), 'Mo');
