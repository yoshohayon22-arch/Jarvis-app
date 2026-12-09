import * as THREE from 'three';
import { toon } from '../core/Toon';
import { stripeTexture, barberTexture, glassTexture } from '../core/CanvasTextures';
import { PALETTE } from '../data/palette';
import type { Physics } from '../core/Physics';
import type { StaticBatcher } from '../core/StaticBatcher';
import type { WindowCollector } from './Windows';
import type { SignAtlas } from './SignAtlas';
import { registerNightBrightness, registerNightEmissive, type HaloCollector, type NeonCollector } from './NightLights';
import { addStripFront, type BulbChaser, type StripDef } from './StripBuildings';

/**
 * Générateur de bâtiments cartoon à partir d'une simple description (BuildingDef).
 * Chaque bâtiment est construit dans un repère local où la façade principale regarde +Z,
 * puis tourné selon son orientation (« facing ») dans la ville.
 */

export type Facing = 'N' | 'S' | 'E' | 'W';
export type BuildingStyle = 'shop' | 'deco' | 'bank' | 'diner' | 'cinema' | 'police' | 'jewelry' | 'barber' | 'casino' | 'hotel';

export interface SignDef {
  text: string;
  fg: string;
  bg: string;
  border?: string;
}

export interface BuildingDef {
  id: string;
  /** Emprise au sol en coordonnées monde. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height: number;
  color: string;
  trim: string;
  facing: Facing;
  style?: BuildingStyle;
  /** Enseigne au-dessus de la vitrine. */
  sign?: SignDef;
  /** Grande enseigne sur le toit. */
  roofSign?: SignDef;
  /** Couleurs du store banne rayé. */
  awning?: [string, string];
  /** Pas de vitrine au rez-de-chaussée (immeuble de bureaux, arrière). */
  noStorefront?: boolean;
  /**
   * Rez-de-chaussée visitable (jalon 5) : le volume plein ne commence qu'à cette hauteur.
   * Les murs, la porte et l'aménagement du rez-de-chaussée sont construits par la mission
   * qui s'y déroule (jalon 8 : `src/missions/`).
   */
  interior?: number;
  /** Casino ou hôtel du Strip (jalon 9) : tour, marquise, pylône lumineux, figure au sommet. */
  strip?: StripDef;
}

export interface BuildContext {
  scene: THREE.Scene;
  batcher: StaticBatcher;
  physics: Physics;
  windows: WindowCollector;
  /** Atlas partagé des enseignes, tubes de néon et halos lumineux (allumés la nuit). */
  signs: SignAtlas;
  neon: NeonCollector;
  halos: HaloCollector;
  /** Ampoules qui clignotent en chenillard (marquises des casinos du Strip). */
  bulbs: BulbChaser;
  /** Objets animés (enseigne qui tourne, diamant…) : appelés à chaque image. */
  animated: ((dt: number, time: number) => void)[];
  /** Vrai si l'espace devant une façade est dégagé (pas collé à un autre bâtiment). */
  isOpen: (worldPoint: THREE.Vector3) => boolean;
}

const FACING_ROT: Record<Facing, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

let seed = 99;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Multiplie les UV d'une géométrie (textures répétées sans dupliquer la texture). */
function scaleUV(geo: THREE.BufferGeometry, sx: number, sy: number): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  return geo;
}

const glassCache = new Map<string, THREE.MeshToonMaterial>();
/** Matériaux de vitrine partagés : ciel du soir, lumière chaude (diner) ou or (bijouterie). */
export function shopGlass(kind: 'sky' | 'warm' | 'gold'): THREE.MeshToonMaterial {
  let mat = glassCache.get(kind);
  if (!mat) {
    const [top, bottom] = kind === 'gold' ? ['#fff0b8', '#e0a63a'] : kind === 'warm' ? ['#ffe7a8', '#f0a050'] : ['#b9a6ee', '#3b3f7a'];
    mat = toon('#ffffff').clone();
    mat.map = glassTexture(top, bottom);
    // La nuit, la boutique est éclairée de l'intérieur.
    registerNightEmissive(mat, kind === 'sky' ? '#ffd7a0' : '#ffc870', kind === 'sky' ? 0.55 : 0.7);
    glassCache.set(kind, mat);
  }
  return mat;
}

/** Vitre transparente légèrement dorée (vitrines d'un bâtiment visitable). */
let clearGlassMat: THREE.MeshBasicMaterial | null = null;
export function clearGlass(): THREE.MeshBasicMaterial {
  clearGlassMat ??= new THREE.MeshBasicMaterial({ color: '#fff2c8', transparent: true, opacity: 0.16, depthWrite: false });
  return clearGlassMat;
}

const awningCache = new Map<string, THREE.MeshToonMaterial>();
function awningMaterial(c1: string, c2: string): THREE.MeshToonMaterial {
  const key = c1 + c2;
  let mat = awningCache.get(key);
  if (!mat) {
    const tex = stripeTexture(c1, c2, 8);
    tex.wrapS = THREE.RepeatWrapping;
    mat = toon('#ffffff').clone();
    mat.map = tex;
    awningCache.set(key, mat);
  }
  return mat;
}

/**
 * Panneau d'enseigne : plaque de fond + face imprimée (non éclairée, couleurs vives),
 * encadrée d'un tube de néon et d'un halo qui s'allument à la tombée de la nuit.
 */
export function makeSign(def: SignDef, width: number, height: number, backing: string, ctx: BuildContext): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, height + 0.2, 0.18), toon(backing));
  g.add(plate);
  const face = ctx.signs.createFace(def, width, height);
  face.position.z = 0.1;
  g.add(face);
  const glow = def.border ?? def.fg;
  ctx.neon.frame(g, width + 0.2, height + 0.2, 0.13, glow);
  ctx.halos.add(g, width, height, 0.02, glow);
  return g;
}

export function box(w: number, h: number, d: number, color: string | THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mat = typeof color === 'string' ? toon(color) : color;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export function buildBuilding(def: BuildingDef, ctx: BuildContext): void {
  const style = def.style ?? 'shop';
  const rot = FACING_ROT[def.facing];
  const sideways = def.facing === 'E' || def.facing === 'W';
  const W = sideways ? def.z1 - def.z0 : def.x1 - def.x0;
  const D = sideways ? def.x1 - def.x0 : def.z1 - def.z0;
  const H = def.height;
  const cx = (def.x0 + def.x1) / 2;
  const cz = (def.z0 + def.z1) / 2;
  const front = D / 2;

  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = rot;
  g.updateMatrixWorld();

  // --- Volume principal, corniche et soubassement ---------------------------------
  const base = def.interior ?? 0;
  g.add(box(W, H - base, D, def.color, 0, base + (H - base) / 2, 0));
  g.add(box(W + 0.5, 0.45, D + 0.5, def.trim, 0, H - 0.1, 0));
  g.add(box(W + 0.2, 0.3, D + 0.2, def.trim, 0, H + 0.25, 0));
  if (!def.interior) g.add(box(W + 0.12, 0.5, D + 0.12, darken(def.color, 0.75), 0, 0.25, 0));

  // --- Rez-de-chaussée -------------------------------------------------------------
  const onStrip = style === 'casino' || style === 'hotel';
  const hasStorefront = !def.noStorefront && style !== 'bank' && !onStrip;
  if (hasStorefront) addStorefront(g, def, W, front, style, ctx);
  if (style === 'bank') addBankFront(g, def, W, H, front, ctx);
  if (onStrip && def.strip) addStripFront(g, def, W, H, D, front, ctx);
  if (style === 'deco') addDecoDetails(g, def, W, H, D, front);
  if (style === 'diner') {
    for (const y of [0.85, 3.95]) {
      // Bâtiment visitable : des bandes autour des murs (une plaque pleine traverserait la salle).
      if (y < base) {
        for (const s of [-1, 1]) {
          g.add(box(0.1, 0.14, D + 0.08, PALETTE.chrome, s * W / 2, y, 0));
          if (s < 0) g.add(box(W + 0.08, 0.14, 0.1, PALETTE.chrome, 0, y, -D / 2));
        }
        // Façade : la bande s'interrompt devant la porte (au centre, le diner fait 12 m de large).
        for (const s of [-1, 1]) {
          const a = 0.85;
          const b = W / 2 + 0.04;
          g.add(box(b - a, 0.14, 0.1, PALETTE.chrome, s * (a + b) / 2, y, D / 2));
        }
      } else g.add(box(W + 0.08, 0.14, D + 0.08, PALETTE.chrome, 0, y, 0));
    }
  }
  if (style === 'cinema') addCinemaFront(g, def, W, H, front, ctx);
  if (style === 'police') {
    for (const x of [-1.4, 1.4]) {
      g.add(box(0.12, 1.2, 0.12, PALETTE.darkMetal, x, 3.0, front + 0.35));
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: '#5fb4ff' }));
      globe.position.set(x, 3.75, front + 0.35);
      g.add(globe);
    }
  }

  // --- Toit : enseigne géante, réservoir d'eau, climatiseurs --------------------------
  if (def.roofSign) {
    const sw = Math.min(W * 0.85, 16);
    const sh = sw * 0.22;
    const sign = makeSign(def.roofSign, sw, sh, PALETTE.darkMetal, ctx);
    sign.position.set(0, H + 0.6 + sh / 2 + 0.6, front - 1.2);
    g.add(sign);
    for (const x of [-sw * 0.35, sw * 0.35]) g.add(box(0.15, 1.4, 0.15, PALETTE.darkMetal, x, H + 0.9, front - 1.35));
  } else if (style !== 'deco' && !onStrip && rnd() < 0.55) {
    addWaterTank(g, (rnd() - 0.5) * W * 0.5, H + 0.4, -D * 0.2);
  }
  if (rnd() < 0.7) g.add(box(1.4, 0.9, 1.1, '#b9bfcc', (rnd() - 0.5) * W * 0.6, H + 0.85, (rnd() - 0.5) * D * 0.4));

  // --- Spécificités : bijouterie et barbier -------------------------------------------
  if (style === 'jewelry') addDiamond(ctx, g, H, front);
  if (style === 'barber') addBarberPole(ctx, g, W, front);

  // --- Fenêtres sur toutes les façades visibles ----------------------------------------
  addWindows(g, def, W, D, H, ctx, style);

  ctx.batcher.add(g);
  ctx.physics.addStaticBox({ x: cx, y: base + (H - base) / 2, z: cz }, { x: (def.x1 - def.x0) / 2, y: (H - base) / 2, z: (def.z1 - def.z0) / 2 });
}

/**
 * Où sont la porte et les baies vitrées de la vitrine (jalon 8), en coordonnées monde, le long
 * de la façade (x pour une façade au nord ou au sud). Sert à l'intérieur standard des missions,
 * pour percer son mur de façade juste derrière la vitrine. Mêmes calculs que `addStorefront`.
 */
export function storefrontLayout(def: BuildingDef): { door: { at: number; width: number }; windows: [number, number][]; y0: number; y1: number } {
  const W = def.x1 - def.x0;
  const cx = (def.x0 + def.x1) / 2;
  // Façade au nord : le bâtiment est tourné d'un demi-tour, x local = -x monde.
  const sign = def.facing === 'N' ? -1 : 1;
  const doorX = W < 11 ? W * 0.22 : 0;
  const doorW = 1.4;
  const local: [number, number][] = [[-W / 2 + 0.5, doorX - doorW / 2 - 0.25], [doorX + doorW / 2 + 0.25, W / 2 - 0.5]];
  const windows = local
    .filter(([a, b]) => b - a >= 0.8)
    .map(([a, b]) => [cx + sign * a, cx + sign * b].sort((u, v) => u - v) as [number, number]);
  return { door: { at: cx + sign * doorX, width: doorW }, windows, y0: 0.8, y1: 3.4 };
}

export function darken(color: string, k: number): string {
  return '#' + new THREE.Color(color).multiplyScalar(k).getHexString();
}

function addStorefront(g: THREE.Group, def: BuildingDef, W: number, front: number, style: BuildingStyle, ctx: BuildContext): void {
  const z = front;
  // Bandeau au-dessus de la vitrine.
  g.add(box(W, 0.5, 0.35, def.trim, 0, 4.35, z + 0.12));
  // Porte (au centre si étroit, décalée sinon) et vitrines de part et d'autre.
  const doorX = W < 11 ? W * 0.22 : 0;
  const doorW = 1.4;
  const segments: [number, number][] = [[-W / 2 + 0.5, doorX - doorW / 2 - 0.25], [doorX + doorW / 2 + 0.25, W / 2 - 0.5]];
  const glassColor = style === 'jewelry' ? '#ffe6a8' : style === 'diner' ? '#ffd889' : PALETTE.glassSky;
  // Bâtiment visitable : une vraie vitre, à travers laquelle on voit l'intérieur.
  const glass = def.interior ? clearGlass() : shopGlass(style === 'jewelry' ? 'gold' : style === 'diner' ? 'warm' : 'sky');
  for (const [a, b] of segments) {
    const w = b - a;
    if (w < 0.8) continue;
    const mid = (a + b) / 2;
    g.add(box(w + 0.3, 3.0, 0.08, def.trim, mid, 2.05, z + 0.02));
    const pane = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(w, 2.6, 0.1), Math.max(1, Math.round(w / 2.4)), 1), glass);
    pane.position.set(mid, 2.1, z + 0.06);
    g.add(pane);
    g.add(box(w + 0.3, 0.65, 0.18, darken(def.trim, 0.8), mid, 0.33, z + 0.08));
    // Montants verticaux tous les ~2,2 m.
    const n = Math.floor(w / 2.2);
    for (let i = 1; i <= n; i++) g.add(box(0.1, 2.6, 0.14, def.trim, a + (w * i) / (n + 1), 2.1, z + 0.08));
  }
  // Bâtiment visitable : la vraie porte (qui s'ouvre) est construite avec l'intérieur.
  if (!def.interior) {
    g.add(box(doorW + 0.3, 3.0, 0.08, def.trim, doorX, 1.5, z + 0.02));
    g.add(box(doorW, 2.7, 0.12, darken(def.color, 0.45), doorX, 1.35, z + 0.06));
    g.add(box(doorW * 0.6, 1.2, 0.13, glassColor, doorX, 1.9, z + 0.08));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), toon(PALETTE.mustard));
    knob.position.set(doorX + doorW * 0.35, 1.25, z + 0.16);
    g.add(knob);
  }

  // Store banne rayé, incliné.
  if (def.awning) {
    const aw = W - 0.6;
    const mat = awningMaterial(def.awning[0], def.awning[1]);
    const top = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(aw, 0.07, 1.8), aw / 2.6, 1), mat);
    top.position.set(0, 3.62, z + 0.85);
    top.rotation.x = 0.38;
    g.add(top);
    const valance = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(aw, 0.35, 0.05), aw / 2.6, 1), mat);
    valance.position.set(0, 3.12, z + 1.68);
    g.add(valance);
  }
  // Enseigne sur le bandeau.
  if (def.sign) {
    const sw = Math.min(W * 0.78, 11);
    const sign = makeSign(def.sign, sw, 1.0, def.trim, ctx);
    sign.position.set(0, 5.05, z + 0.2);
    g.add(sign);
  }
}

function addBankFront(g: THREE.Group, def: BuildingDef, W: number, H: number, front: number, ctx: BuildContext): void {
  const z = front;
  // Marches.
  for (let i = 0; i < 3; i++) g.add(box(W * 0.6 - i * 0.6, 0.18, 0.5, PALETTE.cream, 0, 0.09 + i * 0.18, z + 1.25 - i * 0.4));
  // Grande porte à double battant.
  g.add(box(3.6, 4.4, 0.1, def.trim, 0, 2.6, z + 0.03));
  g.add(box(3.0, 4.0, 0.14, '#5b3a29', 0, 2.5, z + 0.06));
  g.add(box(0.06, 4.0, 0.16, PALETTE.mustard, 0, 2.5, z + 0.1));
  // Colonnes classiques.
  const colH = H - 3.2;
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x = -W * 0.36 + (W * 0.72 * i) / (n - 1);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, colH, 14), toon(PALETTE.cream));
    col.position.set(x, 0.6 + colH / 2, z + 0.75);
    g.add(col);
    g.add(box(1.2, 0.3, 1.2, PALETTE.cream, x, 0.6 + colH + 0.15, z + 0.75));
    g.add(box(1.2, 0.3, 1.2, PALETTE.cream, x, 0.45, z + 0.75));
    const world = new THREE.Vector3(x, 0, z + 0.75).applyMatrix4(g.matrixWorld);
    ctx.physics.addStaticCylinder({ x: world.x, y: colH / 2, z: world.z }, colH / 2, 0.5);
  }
  // Entablement + fronton triangulaire.
  g.add(box(W * 0.85, 1.0, 1.7, PALETTE.cream, 0, 0.6 + colH + 0.8, z + 0.6));
  const ped = new THREE.CylinderGeometry(1, 1, 1.4, 3).rotateX(-Math.PI / 2);
  ped.scale((W * 0.84) / Math.sqrt(3), 1.7, 1);
  const pediment = new THREE.Mesh(ped, toon(PALETTE.cream));
  pediment.position.set(0, 0.6 + colH + 1.3 + 0.85, z + 0.6);
  g.add(pediment);
  if (def.sign) {
    const sign = makeSign(def.sign, Math.min(W * 0.7, 12), 0.75, PALETTE.cream, ctx);
    sign.position.set(0, 0.6 + colH + 0.8, z + 1.5);
    g.add(sign);
  }
}

function addDecoDetails(g: THREE.Group, def: BuildingDef, W: number, H: number, D: number, front: number): void {
  // Ailettes verticales Art déco aux angles et au centre, qui dépassent du toit.
  for (const x of [-W / 2 + 0.3, 0, W / 2 - 0.3]) {
    const tall = x === 0 ? 3.5 : 1.6;
    g.add(box(0.7, H - 4.6 + tall, 0.5, def.trim, x, 4.6 + (H - 4.6 + tall) / 2, front + 0.2));
  }
  // Gradins au sommet.
  g.add(box(W * 0.62, 2.6, D * 0.62, def.color, 0, H + 1.3, -0.5));
  g.add(box(W * 0.64, 0.3, D * 0.64, def.trim, 0, H + 2.65, -0.5));
  g.add(box(W * 0.32, 2.0, D * 0.32, def.color, 0, H + 3.8, -0.5));
  g.add(box(W * 0.34, 0.25, D * 0.34, def.trim, 0, H + 4.85, -0.5));
  g.add(box(0.15, 3.0, 0.15, PALETTE.darkMetal, 0, H + 6.4, -0.5));
}

function addCinemaFront(g: THREE.Group, def: BuildingDef, W: number, H: number, front: number, ctx: BuildContext): void {
  const mw = W * 0.7;
  // Marquise lumineuse en saillie.
  g.add(box(mw, 1.5, 2.6, def.trim, 0, 5.0, front + 1.3));
  g.add(box(mw + 0.2, 0.2, 2.8, PALETTE.mustard, 0, 4.2, front + 1.3));
  g.add(box(mw + 0.2, 0.2, 2.8, PALETTE.mustard, 0, 5.8, front + 1.3));
  const marquee = makeSign({ text: 'CE SOIR : LE GRAND CASSE', fg: '#2d2366', bg: '#fff3d1', border: '#ff4f9a' }, mw - 0.4, 1.1, def.trim, ctx);
  marquee.position.set(0, 5.0, front + 2.62);
  g.add(marquee);
  // Enseigne verticale « ROYALE ».
  const blade = new THREE.Group();
  blade.add(box(0.5, 7.5, 2.4, PALETTE.darkMetal, 0, 0, 0));
  const letters = new THREE.MeshBasicMaterial({ map: signTextureVertical('ROYALE') });
  registerNightBrightness(letters, 1.0, 1.4);
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 7.2), letters);
    face.position.x = side * 0.27;
    face.rotation.y = side * Math.PI / 2;
    face.userData.noShadow = true;
    blade.add(face);
  }
  blade.position.set(W * 0.3, Math.min(H - 3, 10.5), front + 1.3);
  g.add(blade);
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.27, 0, 0);
    pivot.rotation.y = side * Math.PI / 2;
    blade.add(pivot);
    ctx.halos.add(pivot, 2.1, 7.2, -0.2, '#ff4f9a');
  }
  // Petites ampoules de la marquise qui clignotent en chenillard.
  const bulbGeo = new THREE.SphereGeometry(0.09, 6, 4);
  const on = new THREE.MeshBasicMaterial({ color: '#fff4c4' });
  const off = new THREE.MeshBasicMaterial({ color: '#c79a3a' });
  const bulbs: THREE.Mesh[] = [];
  const group = new THREE.Group();
  group.position.copy(g.position);
  group.rotation.copy(g.rotation);
  for (let i = 0; i < 22; i++) {
    const b = new THREE.Mesh(bulbGeo, on);
    b.position.set(-mw / 2 + (mw * i) / 21, 4.08, front + 2.72);
    group.add(b);
    bulbs.push(b);
  }
  ctx.scene.add(group);
  ctx.animated.push((_dt, t) => {
    const step = Math.floor(t * 6);
    bulbs.forEach((b, i) => (b.material = (i + step) % 3 === 0 ? off : on));
  });
}

/** Lettres empilées verticalement (enseigne de cinéma). */
function signTextureVertical(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 880;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ff4f9a';
  ctx.fillRect(0, 0, 256, 880);
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 856);
  ctx.font = '120px Bungee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6d6';
  ctx.shadowColor = '#fff6d6';
  ctx.shadowBlur = 16;
  [...text].forEach((ch, i) => ctx.fillText(ch, 128, 90 + i * 140));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWaterTank(g: THREE.Group, x: number, y: number, z: number): void {
  for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
    g.add(box(0.15, 1.6, 0.15, PALETTE.darkMetal, x + lx, y + 0.8, z + lz));
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.2, 14), toon('#a86f4a'));
  tank.position.set(x, y + 2.7, z);
  g.add(tank);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.9, 14), toon('#6e4a35'));
  roof.position.set(x, y + 4.25, z);
  g.add(roof);
}

/** Diamant géant qui tourne sur le toit de Diamond Row. */
function addDiamond(ctx: BuildContext, g: THREE.Group, H: number, front: number): void {
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.4, 0).scale(1, 1.3, 1),
    toon('#7ff0ff', { emissive: '#2ec4b6', emissiveIntensity: 0.35 }),
  );
  diamond.castShadow = true;
  const pos = new THREE.Vector3(0, H + 3.4, front - 2).applyMatrix4(g.matrixWorld);
  diamond.position.copy(pos);
  ctx.scene.add(diamond);
  g.add(box(0.3, 2.0, 0.3, PALETTE.darkMetal, 0, H + 1.0, front - 2));
  ctx.animated.push((dt, t) => {
    diamond.rotation.y += dt * 0.8;
    diamond.position.y = pos.y + Math.sin(t * 1.6) * 0.15;
  });
}

/** Enseigne de barbier qui tourne (bande défilante). */
function addBarberPole(ctx: BuildContext, g: THREE.Group, W: number, front: number): void {
  const tex = barberTexture();
  tex.wrapT = THREE.RepeatWrapping;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 14), toonTexturedBasic(tex));
  const world = new THREE.Vector3(-W / 2 + 0.7, 2.6, front + 0.35).applyMatrix4(g.matrixWorld);
  pole.position.copy(world);
  ctx.scene.add(pole);
  g.add(box(0.36, 0.15, 0.36, PALETTE.chrome, -W / 2 + 0.7, 3.4, front + 0.35));
  g.add(box(0.36, 0.15, 0.36, PALETTE.chrome, -W / 2 + 0.7, 1.8, front + 0.35));
  ctx.animated.push((dt) => {
    tex.offset.y = (tex.offset.y + dt * 0.35) % 1;
  });
}

function toonTexturedBasic(map: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map });
}

/** Fenêtres réparties sur chaque façade dégagée. */
function addWindows(g: THREE.Group, def: BuildingDef, W: number, D: number, H: number, ctx: BuildContext, style: BuildingStyle): void {
  // Faces locales : [décalage au centre, angle, largeur de la face].
  const faces: { center: THREE.Vector3; angle: number; width: number }[] = [
    { center: new THREE.Vector3(0, 0, D / 2), angle: 0, width: W },
    { center: new THREE.Vector3(W / 2, 0, 0), angle: Math.PI / 2, width: D },
    { center: new THREE.Vector3(0, 0, -D / 2), angle: Math.PI, width: W },
    { center: new THREE.Vector3(-W / 2, 0, 0), angle: -Math.PI / 2, width: D },
  ];
  const tall = style === 'bank';
  const winW = tall ? 1.3 : 1.15;
  const winH = tall ? 2.5 : 1.65;
  const floorH = tall ? 4.2 : 3.4;
  const spacing = tall ? 3.2 : 2.5;
  const startY = 6.6;
  const topLimit = H - 1.4;

  faces.forEach((face, faceIndex) => {
    const normal = new THREE.Vector3(Math.sin(face.angle), 0, Math.cos(face.angle));
    const probe = face.center.clone().addScaledVector(normal, 1.2).setY(6).applyMatrix4(g.matrixWorld);
    if (!ctx.isOpen(probe)) return;
    // Casinos du Strip : la façade porte l'enseigne géante, pas de fenêtres.
    if ((style === 'casino' || style === 'hotel') && faceIndex === 0) return;
    let cols = Math.floor((face.width - 1.6) / spacing);
    // Les immeubles Art déco ont une ailette au centre de la façade : nombre pair de colonnes.
    if (style === 'deco' && faceIndex === 0 && cols % 2 === 1) cols -= 1;
    if (cols < 1) return;
    // Façade avant de la banque : les fenêtres sont derrière les colonnes, on les garde quand même.
    const tangent = new THREE.Vector3(Math.cos(face.angle), 0, -Math.sin(face.angle));
    for (let y = startY; y + winH / 2 <= topLimit; y += floorH) {
      for (let c = 0; c < cols; c++) {
        const t = (c - (cols - 1) / 2) * spacing;
        if (style === 'deco' && faceIndex === 0 && Math.abs(t) < 0.9) continue;
        const local = face.center.clone().addScaledVector(tangent, t).addScaledVector(normal, 0.06).setY(y);
        const world = local.applyMatrix4(g.matrixWorld);
        const r = rnd();
        const glass = r < 0.14 ? PALETTE.glassLit : r < 0.42 ? PALETTE.glassSky : PALETTE.glass;
        // Seuil d'allumage la nuit : les fenêtres déjà jaunes s'allument les premières,
        // environ une sur deux reste noire ; quelques-unes ont la lueur bleue d'une télé.
        const l = rnd();
        const lit = r < 0.14 ? rnd() * 0.3 : l < 0.45 ? 0.2 + rnd() * 0.75 : l < 0.53 ? 1.3 + rnd() * 0.6 : 5;
        ctx.windows.add(world, g.rotation.y + face.angle, winW, winH, glass, def.trim, lit);
      }
    }
  });
}
