import * as THREE from 'three';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { box, clearGlass, makeSign, shopGlass, type BuildContext, type BuildingDef, type SignDef } from './Buildings';
import { createBulbGlows, createLightPools } from './NightLights';

/**
 * Les casinos et les hôtels du Strip (jalon 9). Ils partagent la base de tous les bâtiments
 * (`Buildings.ts` : le volume, la corniche, les fenêtres des côtés) et ajoutent ici :
 * - une entrée vitrée dorée sous une marquise à colonnes, bordée d'ampoules en chenillard ;
 * - l'enseigne géante de la façade, elle aussi entourée d'ampoules ;
 * - une tour en retrait, avec ses fenêtres et deux tubes de néon verticaux ;
 * - un pylône au bord du trottoir (l'enseigne vue de la route, des deux côtés) ;
 * - une figure animée au sommet du pylône (comète, cactus, flamant…).
 *
 * Tout est fait en code : aucune texture externe.
 */

export type Topper = 'star' | 'comet' | 'cactus' | 'flamingo' | 'club' | 'planet';

export interface StripDef {
  /** Couleur des néons et de la marquise. */
  accent: string;
  /** Dorures : colonnes, cadre de l'entrée. */
  gold?: string;
  /** Hauteur totale de la tour (0 : pas de tour). */
  tower: number;
  towerColor?: string;
  /** Enseigne du pylône (deux faces, vue de la route). */
  pylon: SignDef;
  /** Le pylône est à gauche (-1) ou à droite (+1) de la façade, vu de la rue. */
  pylonSide: 1 | -1;
  topper: Topper;
}

const BULB_ON = new THREE.Color('#fff4c4');
const BULB_OFF = new THREE.Color('#b8862e');

/**
 * Ampoules des marquises : toutes les ampoules de la ville dans un seul maillage instancié
 * (un seul appel de dessin). Elles s'allument en chenillard, une sur quatre éteinte, et le motif
 * avance huit fois par seconde.
 */
export class BulbChaser {
  private readonly points: THREE.Vector3[] = [];
  private readonly pools: THREE.Vector3[] = [];

  /** Une rangée d'ampoules de `a` à `b` (repère local de `parent`, déjà placé dans le monde). */
  line(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, spacing: number): void {
    const n = Math.max(1, Math.round(a.distanceTo(b) / spacing));
    for (let i = 0; i <= n; i++) this.points.push(a.clone().lerp(b, i / n).applyMatrix4(parent.matrixWorld));
  }

  /** Cadre d'ampoules autour d'un rectangle centré en `c` (plan XY local de `parent`). */
  frame(parent: THREE.Object3D, c: THREE.Vector3, w: number, h: number, spacing: number): void {
    const p = (x: number, y: number) => new THREE.Vector3(c.x + x, c.y + y, c.z);
    this.line(parent, p(-w / 2, h / 2), p(w / 2, h / 2), spacing);
    this.line(parent, p(w / 2, h / 2 - spacing), p(w / 2, -h / 2), spacing);
    this.line(parent, p(w / 2 - spacing, -h / 2), p(-w / 2, -h / 2), spacing);
    this.line(parent, p(-w / 2, -h / 2 + spacing), p(-w / 2, h / 2 - spacing), spacing);
  }

  /** Flaque de lumière chaude au sol (sous les marquises), visible la nuit. */
  pool(parent: THREE.Object3D, local: THREE.Vector3): void {
    this.pools.push(local.clone().applyMatrix4(parent.matrixWorld));
  }

  build(scene: THREE.Scene, animated: ((dt: number, time: number) => void)[]): void {
    if (this.points.length === 0) return;
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), this.points.length);
    this.points.forEach((p, i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      mesh.setColorAt(i, BULB_ON);
    });
    mesh.computeBoundingSphere();
    mesh.userData.noShadow = true;
    scene.add(mesh);
    createBulbGlows(scene, this.points.filter((_, i) => i % 2 === 0), '#ffe2a0', 0.9);
    createLightPools(scene, this.pools, '#ffd890', 5.5);
    let last = -1;
    animated.push((_dt, t) => {
      const step = Math.floor(t * 8);
      if (step === last) return;
      last = step;
      for (let i = 0; i < this.points.length; i++) mesh.setColorAt(i, (i + step) % 4 === 0 ? BULB_OFF : BULB_ON);
      mesh.instanceColor!.needsUpdate = true;
    });
  }
}

let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Le rez-de-chaussée, la marquise, l'enseigne, la tour et le pylône d'un casino ou d'un hôtel. */
/** Largeur de la porte d'un casino visitable (même valeur que `CASINO.door.width`). */
export const STRIP_DOOR_WIDTH = 3.2;

export function addStripFront(g: THREE.Group, def: BuildingDef, W: number, H: number, D: number, front: number, ctx: BuildContext): void {
  const s = def.strip!;
  const gold = s.gold ?? PALETTE.mustard;
  const accent = s.accent;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // --- 1. Entrée : une grande baie vitrée chaude, encadrée d'or ------------------------
  const ew = Math.min(W * 0.55, 20);
  if (def.interior) {
    // Casino visitable (jalon 10) : vraie vitre, et une grande porte ouverte au milieu.
    const dw = STRIP_DOOR_WIDTH;
    g.add(box(ew + 0.8, 0.6, 0.1, gold, 0, 4.1, front + 0.03));
    for (const s of [-1, 1]) {
      const a = dw / 2;
      const b = ew / 2;
      g.add(box(0.4, 4.4, 0.12, gold, s * (b + 0.2), 2.2, front + 0.03));
      const pane = new THREE.Mesh(new THREE.BoxGeometry(b - a, 3.8, 0.06), clearGlass());
      pane.position.set((s * (a + b)) / 2, 1.9, front + 0.07);
      g.add(pane);
      g.add(box(0.2, 4.0, 0.2, gold, s * (a + 0.1), 2.0, front + 0.1));
      const n = Math.floor((b - a) / 2.4);
      for (let i = 1; i <= n; i++) g.add(box(0.12, 3.8, 0.14, gold, s * (a + ((b - a) * i) / (n + 1)), 1.9, front + 0.1));
      g.add(box(b - a, 0.25, 0.14, gold, (s * (a + b)) / 2, 0.12, front + 0.08));
    }
  } else {
    g.add(box(ew + 0.8, 4.4, 0.1, gold, 0, 2.2, front + 0.03));
    const pane = new THREE.Mesh(new THREE.BoxGeometry(ew, 3.8, 0.1), shopGlass('warm'));
    pane.position.set(0, 2.0, front + 0.07);
    g.add(pane);
    const n = Math.floor(ew / 2.4);
    for (let i = 1; i <= n; i++) g.add(box(0.14, 3.8, 0.16, gold, -ew / 2 + (ew * i) / (n + 1), 2.0, front + 0.1));
  }
  // Tapis rouge jusqu'au bord du trottoir.
  g.add(box(3.2, 0.03, 3.6, '#b3243b', 0, 0.165, front + 1.8));

  // --- 2. Marquise à colonnes, bordée d'ampoules ----------------------------------------
  const cw = ew + 3;
  const cd = 3.3;
  const cy = 4.9;
  g.add(box(cw, 0.55, cd, def.trim, 0, cy, front + cd / 2));
  g.add(box(cw + 0.3, 1.0, 0.25, toon(accent), 0, cy, front + cd + 0.05));
  for (const sx of [-1, 1]) {
    g.add(box(0.25, 1.0, cd, toon(accent), sx * (cw / 2 + 0.02), cy, front + cd / 2));
    const colH = cy - 0.3;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, colH, 12), toon(gold));
    const cx = sx * (cw / 2 - 0.6);
    const cz = front + cd - 0.5;
    col.position.set(cx, colH / 2, cz);
    g.add(col);
    const w = v(cx, 0, cz).applyMatrix4(g.matrixWorld);
    ctx.physics.addStaticCylinder({ x: w.x, y: colH / 2, z: w.z }, colH / 2, 0.32);
  }
  for (const y of [cy + 0.32, cy - 0.32]) ctx.bulbs.line(g, v(-cw / 2, y, front + cd + 0.2), v(cw / 2, y, front + cd + 0.2), 0.5);
  for (const sx of [-1, 1]) ctx.bulbs.line(g, v(sx * (cw / 2 + 0.17), cy - 0.32, front + 0.3), v(sx * (cw / 2 + 0.17), cy - 0.32, front + cd), 0.5);
  ctx.bulbs.pool(g, v(0, 0.18, front + cd * 0.6));

  // --- 3. L'enseigne géante de la façade ------------------------------------------------
  if (def.sign) {
    const sw = Math.min(W * 0.82, 30);
    const sh = Math.min(sw * 0.17, H - cy - 2.4);
    const sy = cy + 1.4 + sh / 2;
    const sign = makeSign(def.sign, sw, sh, PALETTE.darkMetal, ctx);
    sign.position.set(0, sy, front + 0.25);
    g.add(sign);
    ctx.bulbs.frame(g, v(0, sy, front + 0.42), sw + 0.9, sh + 0.9, 0.55);
  }
  // Néon sous la corniche, sur toute la largeur.
  ctx.neon.tube(g, W - 1, 0.13, 0, H - 0.75, front + 0.1, accent);

  // --- 4. La tour, en retrait --------------------------------------------------------------
  if (s.tower > H + 4) {
    const tw = W * 0.5;
    const td = D * 0.45;
    const th = s.tower;
    const tz = -D * 0.12;
    const color = s.towerColor ?? def.color;
    g.add(box(tw, th - H, td, color, 0, H + (th - H) / 2, tz));
    g.add(box(tw + 0.5, 0.45, td + 0.5, def.trim, 0, th, tz));
    g.add(box(tw * 0.6, 2.2, td * 0.6, color, 0, th + 1.3, tz));
    g.add(box(tw * 0.62, 0.3, td * 0.62, def.trim, 0, th + 2.45, tz));
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 5, 8), toon(gold));
    spire.position.set(0, th + 5.1, tz);
    g.add(spire);
    for (const sx of [-1, 1]) ctx.neon.tube(g, 0.16, th - H - 1.2, sx * (tw / 2 - 0.45), H + (th - H) / 2, tz + td / 2 + 0.07, accent);
    ctx.neon.tube(g, tw - 1.4, 0.16, 0, th - 1.0, tz + td / 2 + 0.07, accent);
    addTowerWindows(g, def, tw, td, tz, H, th, ctx);
    const c = v(0, 0, tz).applyMatrix4(g.matrixWorld);
    const sideways = def.facing === 'E' || def.facing === 'W';
    ctx.physics.addStaticBox({ x: c.x, y: H + (th - H) / 2, z: c.z }, sideways ? { x: td / 2, y: (th - H) / 2, z: tw / 2 } : { x: tw / 2, y: (th - H) / 2, z: td / 2 });
  }

  // --- 5. Le pylône, sur le trottoir de côté ----------------------------------------------
  // Il se dresse à l'angle du bâtiment, son enseigne perpendiculaire à la façade : on la lit
  // en remontant le boulevard dans un sens comme dans l'autre.
  const px = s.pylonSide * (W / 2 + 3.0);
  const pz = front - 1.2;
  const pw = 5.2;
  const ph = 4.2;
  const signY = H + 5;
  const mastH = signY - ph / 2;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, mastH, 10), toon(PALETTE.darkMetal));
  mast.position.set(px, mastH / 2, pz);
  g.add(mast);
  const mw = v(px, 0, pz).applyMatrix4(g.matrixWorld);
  ctx.physics.addStaticCylinder({ x: mw.x, y: mastH / 2, z: mw.z }, mastH / 2, 0.42);
  const holder = new THREE.Group();
  holder.position.set(px, signY, pz);
  holder.rotation.y = Math.PI / 2;
  g.add(holder);
  holder.add(box(pw + 0.5, ph + 0.5, 0.35, toon(accent), 0, 0, 0));
  for (const side of [0, Math.PI]) {
    const face = new THREE.Group();
    face.rotation.y = side;
    holder.add(face);
    const sign = makeSign(s.pylon, pw, ph, PALETTE.darkMetal, ctx);
    sign.position.z = 0.28;
    face.add(sign);
    g.updateMatrixWorld(true);
    ctx.bulbs.frame(face, v(0, 0, 0.45), pw + 0.7, ph + 0.7, 0.5);
  }

  // --- 6. La figure animée au sommet du pylône -------------------------------------------
  const topper = makeTopper(s.topper, accent);
  topper.position.copy(v(px, signY + ph / 2 + 2.4, pz).applyMatrix4(g.matrixWorld));
  topper.rotation.y = g.rotation.y;
  ctx.scene.add(topper);
  const y0 = topper.position.y;
  const phase = rnd() * 6;
  ctx.animated.push((dt, t) => {
    topper.rotation.y += dt * 0.7;
    topper.position.y = y0 + Math.sin(t * 1.4 + phase) * 0.18;
  });
}

/** Fenêtres de la tour (façade avant et côtés). */
function addTowerWindows(g: THREE.Group, def: BuildingDef, tw: number, td: number, tz: number, H: number, th: number, ctx: BuildContext): void {
  const faces = [
    { center: new THREE.Vector3(0, 0, tz + td / 2), angle: 0, width: tw },
    { center: new THREE.Vector3(tw / 2, 0, tz), angle: Math.PI / 2, width: td },
    { center: new THREE.Vector3(-tw / 2, 0, tz), angle: -Math.PI / 2, width: td },
  ];
  for (const f of faces) {
    const normal = new THREE.Vector3(Math.sin(f.angle), 0, Math.cos(f.angle));
    const tangent = new THREE.Vector3(Math.cos(f.angle), 0, -Math.sin(f.angle));
    const cols = Math.floor((f.width - 2.2) / 2.5);
    for (let y = H + 2.4; y + 1 <= th - 2; y += 3.4) {
      for (let c = 0; c < cols; c++) {
        const t = (c - (cols - 1) / 2) * 2.5;
        const world = f.center.clone().addScaledVector(tangent, t).addScaledVector(normal, 0.06).setY(y).applyMatrix4(g.matrixWorld);
        const r = rnd();
        const glass = r < 0.2 ? PALETTE.glassLit : r < 0.45 ? PALETTE.glassSky : PALETTE.glass;
        // Les hôtels du Strip ne dorment jamais : plus de fenêtres allumées qu'en ville.
        const lit = r < 0.2 ? rnd() * 0.3 : rnd() < 0.7 ? 0.15 + rnd() * 0.6 : 5;
        ctx.windows.add(world, g.rotation.y + f.angle, 1.15, 1.65, glass, def.trim, lit);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Les figures au sommet des pylônes                                    */
/* ------------------------------------------------------------------ */

function glow(color: string, k = 0.3): THREE.MeshToonMaterial {
  return toon(color, { emissive: color, emissiveIntensity: k });
}

function makeTopper(kind: Topper, accent: string): THREE.Group {
  const t = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    t.add(m);
    return m;
  };
  switch (kind) {
    case 'star':
      add(starGeometry(1.7, 0.75, 0.45), glow(PALETTE.mustard, 0.45));
      break;
    case 'comet': {
      add(new THREE.SphereGeometry(0.95, 16, 12), glow('#ffe066', 0.5));
      const tail = add(new THREE.ConeGeometry(0.85, 3.6, 12), glow(accent, 0.4), 2.2, 0.35, 0);
      tail.rotation.z = Math.PI / 2 + 0.2;
      const tail2 = add(new THREE.ConeGeometry(0.4, 2.4, 10), glow(PALETTE.neonPink, 0.4), 1.7, -0.55, 0);
      tail2.rotation.z = Math.PI / 2 - 0.25;
      break;
    }
    case 'cactus': {
      const green = glow('#3fae6a', 0.2);
      add(new THREE.CylinderGeometry(0.5, 0.55, 4.2, 12), green);
      add(new THREE.SphereGeometry(0.5, 12, 8), green, 0, 2.1, 0);
      for (const [sx, h, y] of [[-1, 1.6, 0.2], [1, 1.2, -0.4]] as const) {
        const arm = add(new THREE.CylinderGeometry(0.32, 0.32, 1.1, 10), green, sx * 0.95, y, 0);
        arm.rotation.z = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.32, 0.32, h, 10), green, sx * 1.45, y + h / 2, 0);
        add(new THREE.SphereGeometry(0.32, 10, 8), green, sx * 1.45, y + h, 0);
      }
      add(new THREE.CylinderGeometry(0.9, 0.7, 0.8, 12), glow('#c7604a', 0.15), 0, -2.3, 0);
      break;
    }
    case 'flamingo': {
      const pink = glow(PALETTE.flamingo, 0.4);
      add(new THREE.SphereGeometry(1, 16, 12).scale(1.45, 0.85, 0.8), pink, 0, 0, 0);
      const neck = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.9, 0.3, 0), new THREE.Vector3(1.5, 1.3, 0), new THREE.Vector3(1.0, 2.3, 0), new THREE.Vector3(1.5, 3.0, 0),
      ]);
      add(new THREE.TubeGeometry(neck, 16, 0.22, 8), pink);
      add(new THREE.SphereGeometry(0.45, 12, 10), pink, 1.6, 3.1, 0);
      const beak = add(new THREE.ConeGeometry(0.17, 0.75, 8), glow('#2c3a46', 0.1), 2.15, 2.95, 0);
      beak.rotation.z = -Math.PI / 2 - 0.5;
      const tailM = add(new THREE.ConeGeometry(0.4, 1.0, 8), pink, -1.6, 0.25, 0);
      tailM.rotation.z = Math.PI / 2 + 0.4;
      add(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 6), glow(PALETTE.neonPink, 0.2), 0, -2.0, 0);
      break;
    }
    case 'club': {
      const black = glow('#1c1630', 0.05);
      const disc = add(new THREE.CylinderGeometry(2.0, 2.0, 0.3, 24), glow('#e63946', 0.35));
      disc.rotation.x = Math.PI / 2;
      for (const [x, y] of [[-0.62, -0.1], [0.62, -0.1], [0, 0.65]]) add(new THREE.SphereGeometry(0.62, 14, 10).scale(1, 1, 0.55), black, x, y, 0);
      add(new THREE.ConeGeometry(0.45, 1.2, 10).scale(1, 1, 0.5), black, 0, -0.75, 0);
      break;
    }
    case 'planet': {
      add(new THREE.SphereGeometry(1.5, 18, 14), glow(PALETTE.peach, 0.3));
      const ring = add(new THREE.TorusGeometry(2.4, 0.16, 8, 32), glow(accent, 0.5));
      ring.rotation.x = Math.PI / 2 - 0.45;
      break;
    }
  }
  return t;
}

/** Étoile à cinq branches, extrudée et centrée. */
function starGeometry(outer: number, inner: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/**
 * Le panneau « Bienvenue sur le Strip », planté au bout du boulevard : trois enseignes empilées
 * sur un mât, cerclées d'ampoules, et une étoile qui tourne au sommet.
 */
export function buildWelcomeSign(ctx: BuildContext, x: number, z: number, rotY: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.updateMatrixWorld();
  const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
  // Mât et socle.
  g.add(box(1.6, 0.6, 1.6, PALETTE.cream, 0, 0.45, 0));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6, 10), toon(PALETTE.darkMetal));
  mast.position.set(0, 3.15, 0);
  g.add(mast);
  ctx.physics.addStaticCylinder({ x, y: 3, z }, 3, 0.8);
  // Le panneau : une plaque en losange étiré, et trois lignes de texte.
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 4).rotateX(Math.PI / 2).scale(5.2, 2.6, 1), toon(PALETTE.cream));
  plate.position.set(0, 8.3, 0);
  g.add(plate);
  const rows: [SignDef, number, number, number][] = [
    [{ text: 'BIENVENUE SUR LE', fg: PALETTE.neonPink, bg: PALETTE.cream }, 5.0, 0.7, 9.6],
    [{ text: 'STRIP', fg: '#2d2366', bg: PALETTE.cream, border: PALETTE.neonPink }, 4.8, 1.5, 8.35],
    [{ text: 'DE SUNSET CITY', fg: PALETTE.turquoise, bg: PALETTE.cream }, 4.4, 0.6, 7.2],
  ];
  for (const side of [0, Math.PI]) {
    const face = new THREE.Group();
    face.rotation.y = side;
    g.add(face);
    for (const [def, w, h, y] of rows) {
      const s = ctx.signs.createFace(def, w, h);
      s.position.set(0, y, 0.17);
      face.add(s);
    }
    g.updateMatrixWorld(true);
    // Ampoules sur le pourtour du losange.
    const pts = [v(0, 10.9, 0.2), v(5.2, 8.3, 0.2), v(0, 5.7, 0.2), v(-5.2, 8.3, 0.2)];
    for (let i = 0; i < 4; i++) ctx.bulbs.line(face, pts[i], pts[(i + 1) % 4], 0.5);
  }
  ctx.neon.tube(g, 0.12, 5.2, 0, 3.2, 0.36, PALETTE.neonPink);
  // Le halo rose suit le panneau, des deux côtés.
  for (const side of [0, Math.PI]) {
    const h = new THREE.Group();
    h.position.set(0, 8.3, 0);
    h.rotation.y = side;
    g.add(h);
    ctx.halos.add(h, 9, 4.6, 0.2, PALETTE.neonPink);
  }
  ctx.batcher.add(g);
  // L'étoile au sommet.
  const star = makeTopper('star', PALETTE.mustard);
  star.position.copy(v(0, 12.4, 0).applyMatrix4(g.matrixWorld));
  ctx.scene.add(star);
  ctx.animated.push((dt) => (star.rotation.y += dt * 0.9));
}
