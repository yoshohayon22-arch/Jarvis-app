// Vues rapprochées de la vue FPS (mains + lampe) sous plusieurs angles, sur fond neutre.
// Usage : npm run dev, puis node tools/viewmodel-shots.mjs [--out shots-tmp]
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots-tmp';
mkdirSync(out, { recursive: true });
const exe = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
page.on('pageerror', (e) => console.log('exception', e.message));
await page.goto('http://localhost:5173/?shots&mission=villa-castellane&time=day&ktx=rgba&cam=salon' + (process.argv.includes('--lamp') ? '&lamp' : ''));
await page.waitForFunction(() => window.__session, null, { timeout: 600000, polling: 500 });
await page.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n >= 10 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
const views = {
  joueur: { pos: [0, 0, 0], at: [0, 0, -1], fov: 52 },
  zoom: { pos: [0.06, -0.08, -0.05], at: [0.2, -0.2, -0.4], fov: 26 },
  cote: { pos: [0.62, -0.12, -0.42], at: [0.18, -0.22, -0.42], fov: 34 },
  dessus: { pos: [0.24, 0.25, -0.38], at: [0.2, -0.21, -0.4], fov: 34 },
  dessous: { pos: [0.1, -0.55, -0.3], at: [0.2, -0.21, -0.42], fov: 34 },
};
for (const [name, v] of Object.entries(views)) {
  await page.evaluate((v) => {
    const s = window.__session;
    s.gfx.render = () => {};
    const vm = s.view;
    const cam = vm.camera.clone();
    cam.fov = v.fov;
    cam.aspect = innerWidth / innerHeight;
    // Caméra exprimée dans le repère de la caméra FPS.
    vm.camera.updateMatrixWorld(true);
    cam.position.set(...v.pos).applyMatrix4(vm.camera.matrixWorld);
    cam.up.set(0, 1, 0).transformDirection(vm.camera.matrixWorld);
    const at = vm.camera.localToWorld(vm.camera.position.clone().set(...v.at).sub(vm.camera.position).add(vm.camera.position));
    cam.lookAt(at);
    cam.updateProjectionMatrix();
    const r = s.gfx.renderer;
    r.setClearColor(0x6b6f73, 1);
    r.toneMapping = 6; // AgX, pour juger les valeurs comme en jeu
    r.setRenderTarget(null);
    r.clear();
    r.render(vm.scene, cam);
    r.toneMapping = 0;
  }, v);
  await page.screenshot({ path: `${out}/vm-${name}.png` });
  console.log('→', `${out}/vm-${name}.png`);
}
await browser.close();
