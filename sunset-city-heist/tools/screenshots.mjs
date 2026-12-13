// Captures d'écran automatiques (vérification visuelle de chaque jalon).
// Usage : lancer « npm run dev » dans un autre terminal, puis
//   node tools/screenshots.mjs [--out dossier] [--times day,night] [--cams a,b] [--scale 1] [--quality performance] [--no-hands]
// Les erreurs de la console du navigateur sont affichées : un jalon doit en avoir zéro.

import { chromium } from 'playwright';
import { mkdirSync, existsSync } from 'node:fs';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const base = arg('url', 'http://localhost:5173');
const out = arg('out', 'shots-tmp');
const times = arg('times', 'day,night').split(',');
const cams = arg('cams', 'terrace,salon,fireplace,gallery,bureau,chambre,hall,gate,poolside,ocean').split(',');
const scale = Number(arg('scale', '1'));
const quality = arg('quality', 'quality');
const lamp = process.argv.includes('--lamp');
// --no-hands : masque les mains (image d'écran-titre, captures de décor).
const noHands = process.argv.includes('--no-hands');
const mission = arg('mission', 'villa-castellane');
// SwiftShader (rendu logiciel sans GPU) décode mal les mipmaps BC7 : on force
// le décodage non compressé pour les captures. Sur un vrai GPU, rien à faire.
const rgba = !process.argv.includes('--gpu-textures');
mkdirSync(out, { recursive: true });

// Navigateur préinstallé de l'environnement s'il existe (sinon celui de Playwright).
const exe = process.env.CHROME_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let errors = 0;
for (const time of times) {
  const page = await browser.newPage({ viewport: { width: Number(arg('w', '1600')), height: Number(arg('h', '900')) }, deviceScaleFactor: scale });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning' || m.text().startsWith('[chargement]')) {
      if (m.type() === 'error') errors++;
      console.log(`[${time}] ${m.type()}: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => {
    errors++;
    console.log(`[${time}] exception: ${e.message}`);
  });
  const t0 = Date.now();
  await page.goto(`${base}/?shots${arg('extra','')}&mission=${mission}&time=${time}&quality=${quality}${lamp ? '&lamp' : ''}${rgba ? '&ktx=rgba' : ''}`);
  await page.waitForFunction(() => window.__session, null, { timeout: 15 * 60_000, polling: 1000 });
  if (noHands) await page.evaluate(() => { window.__session.view.camera.visible = false; });
  console.log(`[${time}] mission chargée en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const cam of cams) {
    await page.evaluate((c) => window.__setCam(c), cam);
    // Quelques images pour que les animations et le flou temporel se stabilisent.
    await page.evaluate(() => new Promise((r) => {
      let n = 0;
      const f = () => (++n >= 8 ? r() : requestAnimationFrame(f));
      requestAnimationFrame(f);
    }));
    const file = `${out}/${time}-${cam}.png`;
    await page.screenshot({ path: file });
    console.log('  →', file);
  }
  const stats = await page.evaluate(() => {
    const i = window.__session.gfx?.renderer?.info;
    return i ? { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures } : null;
  });
  if (stats) console.log(`[${time}] dernier rendu :`, stats);
  await page.close();
}
await browser.close();
console.log(errors ? `${errors} erreur(s) dans la console` : 'Aucune erreur dans la console.');
process.exit(errors ? 1 : 0);
