// Télécharge les textures CC0 de Poly Haven dans public/assets/textures.
// Relançable : ne retélécharge pas ce qui existe déjà. Usage : npm run assets
import { mkdir, writeFile, access } from 'node:fs/promises';

const OUT = new URL('../public/assets/textures/', import.meta.url);
const TEXTURES = ['sand_01', 'brown_mud_leaves_01', 'leafy_grass', 'rock_face', 'burned_ground_01', 'palm_tree_bark', 'bark_brown_02', 'mossy_rock'];
const MAPS = { Diffuse: 'diff', nor_gl: 'nor' };

await mkdir(OUT, { recursive: true });
for (const id of TEXTURES) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  for (const [key, suffix] of Object.entries(MAPS)) {
    const dest = new URL(`${id}_${suffix}.jpg`, OUT);
    try { await access(dest); continue; } catch { /* à télécharger */ }
    const url = files[key]['1k'].jpg.url;
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    await writeFile(dest, buf);
    console.log(`${id}_${suffix}.jpg  ${(buf.length / 1024).toFixed(0)} Ko`);
  }
}
