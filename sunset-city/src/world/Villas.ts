import * as THREE from 'three';
import { toon, toonTextured } from '../core/Toon';
import { stripeTexture } from '../core/CanvasTextures';
import { PALETTE } from '../data/palette';
import { LAYOUT } from '../data/downtown';
import {
  HEIGHTS_EDGE, HEIGHTS_SIGNS, LUXURY_CAR_COLORS, MANSION, MONTCLAIR, VILLA_LOOKS, type VillaStyle,
} from '../data/heights';
import { box, darken, type BuildContext, type Facing } from './Buildings';
import { HEIGHTS_FRAME_X, type CityPlan, type Rect } from './CityPlan';
import { addPalms, createMailbox, type Placement } from './Props';
import { createBulbGlows, createLightPools, registerNightBrightness, registerNightEmissive } from './NightLights';

/**
 * Palm Heights, les beaux quartiers (jalon 11) : villas avec pelouse rayée, haies taillées,
 * allée, piscine et voiture de luxe, en trois styles (moderniste, hacienda, néo-coloniale),
 * plus le domaine Montclair, ceint de murs, cible du casse n° 2.
 *
 * Chaque parcelle est construite dans un repère local où la rue est devant (+Z), puis tournée
 * vers sa rue. Le sol local (y = 0) est le dessus du trottoir. Tout ce qui ne bouge pas passe
 * par le StaticBatcher ; palmiers et lumières de nuit sont instanciés une fois pour tout le quartier.
 */

const FACING_ROT: Record<Facing, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
const GROUND = LAYOUT.curbHeight;

const HEDGE = '#3f8f4e';
const STONE = '#e3d4b4';
const STONE_DARK = '#b9a58a';
const CONCRETE = '#ece3d0';
const GRAVEL = '#e8d6ac';
const DECK = '#f6ead2';
const WOOD = '#7a4a2e';
const IRON = '#2a2833';
const CYPRESS = '#2f6e45';

let seed = 1961;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

/** Une parcelle : emprise monde, rue de façade, et décor seul (au-delà des limites) ou non. */
interface Lot extends Rect {
  facing: Facing;
  frame: boolean;
}

/** Rectangle dessiné sur la carte (pelouses, maisons, piscines). */
export interface MapShape extends Rect {
  color: string;
}

/** Facettes nettes : chaque face garde sa normale (le cel-shading ne bave pas sur les arêtes). */
function flat(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

/** Toit en croupe (quatre pans) de `w` × `d`, haut de `h`, posé sur y = 0. */
function hipRoof(w: number, d: number, h: number, color: string): THREE.Mesh {
  const k = 1 / Math.SQRT2;
  const geo = new THREE.CylinderGeometry(0.22, 1, h, 4, 1).rotateY(Math.PI / 4).scale(w / 2 / k, 1, d / 2 / k).translate(0, h / 2, 0);
  return new THREE.Mesh(flat(geo), toon(color));
}

/** Toit à deux pans : faîtage le long de X (longueur `len`), largeur `span` en Z, haut de `h`. */
function gableRoof(len: number, span: number, h: number, color: string): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-span / 2, 0);
  s.lineTo(span / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2);
  return new THREE.Mesh(flat(geo), toon(color));
}

/** Fronton triangulaire face à +Z (largeur `w`, haut de `h`, épaisseur `t`). */
function pediment(w: number, h: number, t: number, color: string): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new THREE.Mesh(flat(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2)), toon(color));
}

/** Mur percé d'arcades (galerie d'une hacienda), long de `len`, haut de `h`, épais de `t`. */
function arcade(len: number, h: number, t: number, n: number, color: string): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0);
  s.lineTo(len / 2, 0);
  s.lineTo(len / 2, h);
  s.lineTo(-len / 2, h);
  s.closePath();
  const pitch = len / n;
  const r = pitch * 0.36;
  const spring = h * 0.55;
  for (let i = 0; i < n; i++) {
    const cx = -len / 2 + pitch * (i + 0.5);
    const hole = new THREE.Path();
    hole.moveTo(cx - r, 0.02);
    hole.lineTo(cx + r, 0.02);
    hole.lineTo(cx + r, spring);
    hole.absarc(cx, spring, r, 0, Math.PI, false);
    hole.lineTo(cx - r, 0.02);
    s.holes.push(hole);
  }
  return new THREE.Mesh(flat(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2)), toon(color));
}

function cylinder(rTop: number, rBottom: number, h: number, color: string | THREE.Material, x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), typeof color === 'string' ? toon(color) : color);
  m.position.set(x, y, z);
  return m;
}

function sphere(r: number, color: string, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), toon(color));
  m.position.set(x, y, z);
  return m;
}

/** Eau de piscine : bleu clair et reflets ondulés (texture dessinée, qui glisse doucement). */
function waterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4cc9f0';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  g.lineWidth = 3;
  for (let row = 0; row < 6; row++) {
    g.beginPath();
    for (let x = 0; x <= 128; x += 4) {
      const y = row * 22 + 8 + Math.sin((x / 128) * Math.PI * 4 + row * 1.7) * 4;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class Villas {
  /** Formes du quartier pour la carte. */
  readonly map: MapShape[] = [];
  /** Voitures de luxe garées dans les allées (on peut les voler). */
  readonly parking: { x: number; z: number; rot: number; colors: [string, string] }[] = [];
  /** Endroits du trottoir à laisser libres (entrées d'allée). */
  readonly clear: { x: number; z: number; r: number }[] = [];

  private readonly palms: Placement[] = [];
  private readonly glows: THREE.Vector3[] = [];
  private readonly pools: THREE.Vector3[] = [];
  private readonly lawnMat: THREE.MeshToonMaterial;
  private readonly waterMat: THREE.MeshToonMaterial;
  private readonly lanternMat = new THREE.MeshBasicMaterial({ color: '#ffe6a6' });

  // Repère de la parcelle en cours de construction.
  private g = new THREE.Group();
  private rot = 0;
  private solid = true;

  constructor(private readonly ctx: BuildContext, plan: CityPlan) {
    const lawn = stripeTexture('#93d672', '#84c865', 10);
    this.lawnMat = toonTextured(lawn);
    const water = waterTexture();
    this.waterMat = toonTextured(water);
    // La nuit, les piscines sont éclairées par le fond.
    registerNightEmissive(this.waterMat, '#3fd0ff', 0.75);
    ctx.animated.push((_dt, t) => water.offset.set(t * 0.04, Math.sin(t * 0.5) * 0.05));

    let style = 0;
    for (const lot of this.lots(plan)) this.buildVilla(lot, (['modern', 'hacienda', 'colonial'] as VillaStyle[])[style++ % 3]);
    this.buildEstate();
    for (const s of HEIGHTS_SIGNS) this.buildEntranceSign(s.x, s.z);

    addPalms(ctx.scene, ctx.physics, this.palms);
    createBulbGlows(ctx.scene, this.glows, '#ffe2a0', 1.3);
    createLightPools(ctx.scene, this.pools, '#ffd28a', 2.6);
    registerNightBrightness(this.lanternMat, 0.75, 1.6);
  }

  /* ------------------------------------------------------------------ */
  /* Découpage en parcelles                                              */
  /* ------------------------------------------------------------------ */

  private lots(plan: CityPlan): Lot[] {
    const out: Lot[] = [];
    const sw = LAYOUT.sidewalk;
    const m = MONTCLAIR;
    // Les pâtés : deux villas dos à dos, l'une tournée vers l'ouest, l'autre vers l'est.
    for (const b of plan.blocks) {
      if (b.kind !== 'block' || b.x1 > HEIGHTS_EDGE) continue;
      const z = { x0: b.x0 + sw, x1: b.x1 - sw, z0: b.z0 + sw, z1: b.z1 - sw };
      if (z.x0 < m.x1 && z.x1 > m.x0 && z.z0 < m.z1 && z.z1 > m.z0) continue; // le domaine Montclair
      const mx = (z.x0 + z.x1) / 2;
      out.push({ ...z, x1: mx, facing: 'W', frame: false }, { ...z, x0: mx, facing: 'E', frame: false });
    }
    // Au-delà du boulevard : une rangée de villas tournées vers la ville (décor).
    const B = LAYOUT.bound;
    const d = 20;
    const split = (a0: number, a1: number, n: number) => Array.from({ length: n }, (_, i) => [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n]);
    for (const [x0, x1] of split(B.x0, HEIGHTS_FRAME_X, 3)) {
      out.push({ x0, x1, z0: B.z0 - d, z1: B.z0, facing: 'S', frame: true });
      out.push({ x0, x1, z0: B.z1, z1: B.z1 + d, facing: 'N', frame: true });
    }
    for (const [z0, z1] of split(B.z0, B.z1, 6)) out.push({ x0: B.x0 - d, x1: B.x0, z0, z1, facing: 'E', frame: true });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Outils du repère local                                              */
  /* ------------------------------------------------------------------ */

  /** Ouvre le repère d'une parcelle : origine au centre, rue vers +Z. */
  private begin(lot: Rect, facing: Facing, solid: boolean): { W: number; D: number } {
    this.rot = FACING_ROT[facing];
    this.solid = solid;
    this.g = new THREE.Group();
    this.g.position.set((lot.x0 + lot.x1) / 2, GROUND, (lot.z0 + lot.z1) / 2);
    this.g.rotation.y = this.rot;
    this.g.updateMatrixWorld();
    const side = facing === 'E' || facing === 'W';
    return { W: side ? lot.z1 - lot.z0 : lot.x1 - lot.x0, D: side ? lot.x1 - lot.x0 : lot.z1 - lot.z0 };
  }

  private end(): void {
    this.ctx.batcher.add(this.g);
  }

  private world(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.g.matrixWorld);
  }

  /** Ajoute un objet au repère local. */
  private put<T extends THREE.Object3D>(o: T): T {
    this.g.add(o);
    return o;
  }

  /** Boîte visible + collision (sauf pour les parcelles de décor). */
  private solidBox(w: number, h: number, d: number, color: string, x: number, y: number, z: number): THREE.Mesh {
    const m = this.put(box(w, h, d, color, x, y, z));
    this.collide(x, y, z, w / 2, h / 2, d / 2);
    return m;
  }

  private collide(x: number, y: number, z: number, hx: number, hy: number, hz: number): void {
    if (!this.solid) return;
    this.ctx.physics.addStaticBox(this.world(x, y, z), { x: hx, y: hy, z: hz }, this.rot);
  }

  /** Rectangle local → rectangle monde, pour la carte. */
  private mapRect(x0: number, x1: number, z0: number, z1: number, color: string): void {
    const a = this.world(x0, 0, z0);
    const b = this.world(x1, 0, z1);
    this.map.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), color });
  }

  /** Fenêtre (vitre + cadre, allumée la nuit) sur une façade qui regarde dans la direction `angle`. */
  private window(x: number, y: number, z: number, w: number, h: number, frame: string, angle = 0): void {
    const r = rnd();
    const glass = r < 0.22 ? PALETTE.glassLit : r < 0.55 ? PALETTE.glassSky : PALETTE.glass;
    // Les villas sont bien éclairées le soir : peu de fenêtres restent noires.
    const lit = r < 0.22 ? rnd() * 0.25 : rnd() < 0.7 ? 0.2 + rnd() * 0.6 : rnd() < 0.5 ? 1.3 + rnd() * 0.5 : 5;
    this.ctx.windows.add(this.world(x, y, z), this.rot + angle, w, h, glass, frame, lit);
  }

  /** Petite lanterne qui brille la nuit (halo instancié). */
  private lantern(x: number, y: number, z: number, size = 0.22): void {
    const m = this.put(new THREE.Mesh(new THREE.BoxGeometry(size, size * 1.3, size), this.lanternMat));
    m.position.set(x, y, z);
    m.userData.noShadow = true;
    this.glows.push(this.world(x, y, z));
  }

  private palm(x: number, z: number): void {
    const p = this.world(x, 0, z);
    this.palms.push({ x: p.x, z: p.z, y: GROUND + 0.05 });
  }

  private cypress(x: number, z: number, h = 5): void {
    this.put(cylinder(0.12, 0.16, 0.6, WOOD, x, 0.3, z, 6));
    const cone = this.put(new THREE.Mesh(flat(new THREE.ConeGeometry(0.75, h, 8)), toon(CYPRESS)));
    cone.position.set(x, 0.5 + h / 2, z);
    this.collide(x, 1.5, z, 0.45, 1.5, 0.45);
  }

  private shrub(x: number, z: number, r = 0.6): void {
    this.put(sphere(r, '#4f9a55', x, r * 0.8, z));
  }

  /** Haie taillée de x0 à x1 (le long de X) ou de z0 à z1 (le long de Z). */
  private hedgeX(x0: number, x1: number, z: number, h = 1.3): void {
    if (x1 - x0 < 0.3) return;
    this.solidBox(x1 - x0, h, 0.8, HEDGE, (x0 + x1) / 2, h / 2, z);
  }

  private hedgeZ(z0: number, z1: number, x: number, h = 1.3): void {
    if (z1 - z0 < 0.3) return;
    this.solidBox(0.8, h, z1 - z0, HEDGE, x, h / 2, (z0 + z1) / 2);
  }

  /** Mur de pierre avec chaperon (domaine Montclair). */
  private wallX(x0: number, x1: number, z: number, h: number): void {
    if (x1 - x0 < 0.3) return;
    this.solidBox(x1 - x0, h, 0.6, STONE, (x0 + x1) / 2, h / 2, z);
    this.put(box(x1 - x0 + 0.1, 0.18, 0.8, STONE_DARK, (x0 + x1) / 2, h + 0.09, z));
  }

  private wallZ(z0: number, z1: number, x: number, h: number): void {
    if (z1 - z0 < 0.3) return;
    this.solidBox(0.6, h, z1 - z0, STONE, x, h / 2, (z0 + z1) / 2);
    this.put(box(0.8, 0.18, z1 - z0 + 0.1, STONE_DARK, x, h + 0.09, (z0 + z1) / 2));
  }

  /* ------------------------------------------------------------------ */
  /* Une villa                                                           */
  /* ------------------------------------------------------------------ */

  private buildVilla(lot: Lot, style: VillaStyle): void {
    const { W, D } = this.begin(lot, lot.facing, !lot.frame);
    const look = VILLA_LOOKS[style];
    const walls = pick(look.walls);
    const accent = pick(look.accent);
    const roof = pick(look.roof);
    const f = D / 2;
    const hw = W / 2;
    const big = !lot.frame;
    const yard = big ? 8 : 5; // pelouse de devant
    const hd = big ? 11 : 9; // profondeur de la maison
    const zf = f - yard; // façade
    const zb = zf - hd; // arrière
    const dx = hw - 5.5; // axe de l'allée
    const xa = -hw + 2.5;
    const xb = dx - 2.6;
    const px = (xa + xb) / 2 + (style === 'modern' ? 2 : 0); // la porte d'entrée

    // Pelouse rayée, allée qui traverse le trottoir, chemin jusqu'à la porte.
    const lawn = this.put(new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.05, D - 0.02), this.lawnMat));
    lawn.position.set(0, 0.025, 0);
    lawn.userData.noShadow = true;
    this.mapRect(-hw, hw, -f, f, '#7cc25e');
    const drive = this.put(box(3.6, 0.04, f + 3.9 - zf, CONCRETE, dx, 0.06, (f + 3.9 + zf) / 2));
    drive.userData.noShadow = true;
    this.mapRect(dx - 1.8, dx + 1.8, zf, f, CONCRETE);
    const path = this.put(box(1.6, 0.04, yard, CONCRETE, px, 0.06, zf + yard / 2));
    path.userData.noShadow = true;

    // Haies : devant (ouvertes sur l'allée et le chemin), sur les côtés et au fond.
    const fz = f - 0.4;
    const gaps = [[px - 1.1, px + 1.1], [dx - 2.3, dx + 2.3]].sort((a, b) => a[0] - b[0]);
    let x = -hw;
    for (const [a, b] of gaps) {
      this.hedgeX(x, a, fz);
      x = b;
    }
    this.hedgeX(x, hw, fz);
    this.hedgeZ(-f, f - 0.8, -hw + 0.4);
    this.hedgeZ(-f, f - 0.8, hw - 0.4);
    this.hedgeX(-hw + 0.8, hw - 0.8, -f + 0.4);
    // Piliers du portail, coiffés d'une lanterne.
    for (const s of [-1, 1]) {
      const gx = dx + s * 2.6;
      this.solidBox(0.8, 1.9, 0.8, STONE, gx, 0.95, fz);
      this.put(box(1.0, 0.2, 1.0, STONE_DARK, gx, 2.0, fz));
      this.lantern(gx, 2.28, fz);
    }
    // Bornes lumineuses le long du chemin.
    for (const t of [0.3, 0.75]) {
      const z = zf + yard * t;
      this.put(cylinder(0.1, 0.12, 0.6, IRON, px + 1.2, 0.3, z, 8));
      this.lantern(px + 1.2, 0.68, z, 0.16);
      if (big) this.pools.push(this.world(px + 0.6, 0.08, z));
    }

    if (style === 'modern') this.modernHouse(xa, xb, zf, zb, hw, px, walls, accent, roof);
    else if (style === 'hacienda') this.haciendaHouse(xa, xb, zf, zb, hw, px, walls, accent, roof);
    else this.colonialHouse(xa, xb, zf, zb, hw, px, walls, accent, roof);
    this.mapRect(xa, hw - 2.5, zb, zf, darken(walls, 0.85));

    // Arbres et massifs.
    this.palm(-hw + 3, f - 3);
    if (rnd() < 0.7) this.palm(xb - 3.5, f - 2.6);
    this.shrub(px - 1.8, zf + 0.9);
    this.shrub(px + 2.2, zf + 0.9, 0.5);

    if (big) {
      this.pool(xa + 1, Math.min(13, xb - xa - 2), zb, -f + 0.8, accent);
      this.palm(hw - 3, -f + 3);
      const mb = createMailbox();
      mb.position.set(dx - 3.3, 0, f - 1.4);
      this.put(mb);
      this.collide(dx - 3.3, 0.6, f - 1.4, 0.3, 0.6, 0.3);
      // La voiture de luxe dans l'allée, le nez vers la rue (sur six villas sur dix).
      if (rnd() < 0.6) {
        const p = this.world(dx, 0, zf + yard / 2);
        this.parking.push({ x: p.x, z: p.z, rot: this.rot - Math.PI / 2, colors: pick(LUXURY_CAR_COLORS) });
      }
      const mouth = this.world(dx, 0, f + 2);
      this.clear.push({ x: mouth.x, z: mouth.z, r: 2.8 });
      const walk = this.world(px, 0, f + 2);
      this.clear.push({ x: walk.x, z: walk.z, r: 1.6 });
    }
    this.end();
  }

  /** Moderniste : toit plat qui déborde, baies vitrées, mur de pierre, parfois un étage. */
  private modernHouse(xa: number, xb: number, zf: number, zb: number, hw: number, px: number, walls: string, accent: string, roof: string): void {
    const H = 3.6;
    const mid = (zf + zb) / 2;
    const hd = zf - zb;
    const cx = (xa + xb) / 2;
    const gx0 = xb;
    const gx1 = hw - 2.5;
    this.solidBox(xb - xa, H, hd, walls, cx, H / 2, mid);
    this.put(box(xb - xa + 2.4, 0.32, hd + 2.4, roof, cx, H + 0.16, mid));
    this.put(box(xb - xa + 2.45, 0.1, hd + 2.45, accent, cx, H - 0.02, mid));
    // Garage.
    this.solidBox(gx1 - gx0, 3.0, 7, walls, (gx0 + gx1) / 2, 1.5, zf - 3.5);
    this.put(box(gx1 - gx0 + 1.0, 0.28, 8.0, roof, (gx0 + gx1) / 2, 3.14, zf - 3.3));
    this.put(box(gx1 - gx0 - 1.2, 2.3, 0.1, '#f2ead8', (gx0 + gx1) / 2, 1.15, zf + 0.06));
    for (const y of [0.6, 1.2, 1.8]) this.put(box(gx1 - gx0 - 1.25, 0.05, 0.13, darken('#f2ead8', 0.8), (gx0 + gx1) / 2, y, zf + 0.07));
    // Mur de pierre qui traverse la façade.
    const sx = xa + (xb - xa) * 0.3;
    this.solidBox(0.7, 4.4, hd + 1.8, STONE_DARK, sx, 2.2, mid + 0.6);
    // Grandes baies et porte de couleur.
    this.put(box(1.3, 2.5, 0.12, accent, px, 1.25, zf + 0.07));
    for (let x = xa + 1.4; x < xb - 1; x += 2.5) {
      if (Math.abs(x - px) < 1.6 || Math.abs(x - sx) < 1.3) continue;
      this.window(x, 1.6, zf + 0.06, 2.1, 2.5, '#ffffff');
    }
    for (let x = xa + 1.4; x < xb - 1; x += 2.5) this.window(x, 1.6, zb - 0.06, 2.1, 2.5, '#ffffff', Math.PI);
    // Un étage en retrait, une fois sur deux.
    if (rnd() < 0.5) {
      const ux0 = xa + 1;
      const ux1 = xa + (xb - xa) * 0.6;
      this.solidBox(ux1 - ux0, 2.8, hd - 2.5, walls, (ux0 + ux1) / 2, H + 0.32 + 1.4, mid - 0.6);
      this.put(box(ux1 - ux0 + 1.6, 0.28, hd - 1, roof, (ux0 + ux1) / 2, H + 3.26, mid - 0.6));
      const uf = mid - 0.6 + (hd - 2.5) / 2;
      for (let x = ux0 + 1.3; x < ux1 - 0.8; x += 2.2) this.window(x, H + 1.8, uf + 0.06, 1.8, 1.6, accent);
    }
    // Bacs à plantes devant la façade.
    for (const s of [-1, 1]) this.put(box(1.6, 0.5, 0.7, STONE_DARK, px + s * 3, 0.25, zf + 1.2));
  }

  /** Hacienda : stuc, tuiles en croupe, galerie à arcades. */
  private haciendaHouse(xa: number, xb: number, zf: number, zb: number, hw: number, px: number, walls: string, accent: string, roof: string): void {
    const H = 3.4;
    const mid = (zf + zb) / 2;
    const hd = zf - zb;
    const cx = (xa + xb) / 2;
    const gx0 = xb;
    const gx1 = hw - 2.5;
    this.solidBox(xb - xa, H, hd, walls, cx, H / 2, mid);
    const r = this.put(hipRoof(xb - xa + 1.2, hd + 1.2, 2.2, roof));
    r.position.set(cx, H, mid);
    this.solidBox(gx1 - gx0, 3.0, 7, walls, (gx0 + gx1) / 2, 1.5, zf - 3.5);
    const gr = this.put(hipRoof(gx1 - gx0 + 0.8, 7.8, 1.5, roof));
    gr.position.set((gx0 + gx1) / 2, 3.0, zf - 3.5);
    this.put(box(gx1 - gx0 - 1.2, 2.3, 0.1, WOOD, (gx0 + gx1) / 2, 1.15, zf + 0.06));
    // Galerie à arcades devant la façade, sous un auvent de tuiles.
    const len = xb - xa - 2;
    // Nombre impair d'arches : celle du milieu s'ouvre devant la porte.
    let arches = Math.max(3, Math.floor(len / 2.8));
    if (arches % 2 === 0) arches -= 1;
    const gal = this.put(arcade(len, 3.0, 0.45, arches, walls));
    gal.position.set(cx, 0, zf + 2.4);
    this.collideArcade(cx, len, zf + 2.4, arches);
    this.put(box(len + 0.6, 0.22, 2.9, roof, cx, 3.11, zf + 1.3));
    // Fenêtres et porte derrière la galerie.
    this.put(box(1.4, 2.5, 0.12, WOOD, px, 1.25, zf + 0.07));
    for (let x = xa + 1.5; x < xb - 1; x += 2.6) {
      if (Math.abs(x - px) < 1.5) continue;
      this.window(x, 1.7, zf + 0.06, 1.2, 1.5, accent);
    }
    for (let x = xa + 1.5; x < xb - 1; x += 2.6) this.window(x, 1.7, zb - 0.06, 1.2, 1.5, accent, Math.PI);
    // Cheminée et jarres de terre cuite.
    this.put(box(0.9, 1.6, 0.9, walls, xa + 3, H + 1.6, mid - 1.5));
    for (const s of [-1, 1]) {
      this.put(cylinder(0.32, 0.24, 0.6, '#c7604a', px + s * 1.8, 0.3, zf + 3.4, 10));
      this.put(sphere(0.38, '#4f9a55', px + s * 1.8, 0.85, zf + 3.4));
    }
  }

  /** Les piliers de la galerie arrêtent Johnny ; il passe sous les arches. */
  private collideArcade(cx: number, len: number, z: number, n: number): void {
    const pitch = len / n;
    const pier = pitch * 0.28;
    for (let i = 0; i <= n; i++) this.collide(cx - len / 2 + i * pitch, 1.5, z, pier / 2 + 0.05, 1.5, 0.25);
  }

  /** Néo-coloniale : deux étages, portique à colonnes et fronton, volets, toit d'ardoise. */
  private colonialHouse(xa: number, xb: number, zf: number, zb: number, hw: number, px: number, walls: string, accent: string, roof: string): void {
    const H = 6.4;
    const mid = (zf + zb) / 2;
    const hd = zf - zb;
    const cx = (xa + xb) / 2;
    const gx0 = xb + 0.4;
    const gx1 = hw - 2.5;
    this.solidBox(xb - xa, H, hd, walls, cx, H / 2, mid);
    this.put(box(xb - xa + 0.4, 0.3, hd + 0.4, '#ffffff', cx, H + 0.15, mid));
    const r = this.put(gableRoof(xb - xa + 0.8, hd + 1.0, 2.6, roof));
    r.position.set(cx, H + 0.3, mid);
    for (const s of [-1, 1]) {
      const cap = this.put(pediment(hd + 1.0, 2.6, 0.2, '#ffffff'));
      cap.rotation.y = Math.PI / 2;
      cap.position.set(cx + s * (xb - xa + 0.8) / 2, H + 0.3, mid);
    }
    // Garage à toit-terrasse.
    this.solidBox(gx1 - gx0, 3.2, 7, walls, (gx0 + gx1) / 2, 1.6, zf - 3.5);
    this.put(box(gx1 - gx0 + 0.3, 0.4, 7.3, '#ffffff', (gx0 + gx1) / 2, 3.4, zf - 3.5));
    this.put(box(gx1 - gx0 - 1.2, 2.4, 0.1, '#ffffff', (gx0 + gx1) / 2, 1.2, zf + 0.06));
    // Portique : quatre colonnes, entablement, fronton.
    for (const ox of [-2.9, -1.1, 1.1, 2.9]) {
      this.put(cylinder(0.24, 0.28, 5.9, '#ffffff', px + ox, 2.95, zf + 2.3, 14));
      this.collide(px + ox, 1.5, zf + 2.3, 0.28, 1.5, 0.28);
    }
    this.put(box(7, 0.55, 2.9, '#ffffff', px, 6.18, zf + 1.25));
    const ped = this.put(pediment(7, 1.5, 0.4, '#ffffff'));
    ped.position.set(px, 6.45, zf + 2.5);
    this.put(box(4.2, 0.22, 2.6, '#ffffff', px, 0.11, zf + 1.3));
    this.put(box(1.4, 2.7, 0.12, accent, px, 1.35, zf + 0.07));
    this.lantern(px - 1, 2.6, zf + 0.25);
    this.lantern(px + 1, 2.6, zf + 0.25);
    // Fenêtres à volets sur deux étages.
    for (const y of [1.8, 4.8]) {
      for (let x = xa + 1.5; x < xb - 1; x += 2.6) {
        if (y < 3 && Math.abs(x - px) < 1.6) continue;
        this.window(x, y, zf + 0.06, 1.1, 1.6, '#ffffff');
        for (const s of [-1, 1]) this.put(box(0.42, 1.7, 0.08, accent, x + s * 0.85, y, zf + 0.06));
      }
      for (let x = xa + 1.5; x < xb - 1; x += 2.6) this.window(x, y, zb - 0.06, 1.1, 1.6, '#ffffff', Math.PI);
    }
    this.put(box(0.9, 2, 0.9, '#c7604a', xa + 2, H + 1.6, mid));
  }

  /** Piscine derrière la maison : plage, margelle, plongeoir, transats et parasol. */
  private pool(x0: number, len: number, zb: number, zBack: number, accent: string): void {
    const pw = 5;
    const cx = x0 + len / 2;
    const cz = (zb + zBack) / 2;
    const deck = this.put(box(len + 3, 0.05, pw + 3, DECK, cx, 0.075, cz));
    deck.userData.noShadow = true;
    const geo = new THREE.BoxGeometry(len, 0.06, pw);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / 4), uv.getY(i) * (pw / 4));
    const water = this.put(new THREE.Mesh(geo, this.waterMat));
    water.position.set(cx, 0.08, cz);
    water.userData.noShadow = true;
    for (const s of [-1, 1]) {
      this.put(box(len + 0.5, 0.16, 0.25, '#ffffff', cx, 0.14, cz + s * (pw / 2 + 0.12)));
      this.put(box(0.25, 0.16, pw, '#ffffff', cx + s * (len / 2 + 0.12), 0.14, cz));
    }
    // On ne tombe pas dans la piscine : un garde-fou invisible à hauteur de genou.
    this.collide(cx, 0.6, cz, len / 2, 0.6, pw / 2);
    this.mapRect(x0, x0 + len, cz - pw / 2, cz + pw / 2, '#4cc9f0');
    // Plongeoir et échelle.
    this.put(box(0.6, 0.1, 2.2, '#ffffff', x0 + len - 0.6, 0.55, cz - pw / 2 + 0.6));
    this.put(box(0.6, 0.45, 0.6, accent, x0 + len - 0.6, 0.28, cz - pw / 2 - 0.4));
    this.put(cylinder(0.04, 0.04, 1, PALETTE.chrome, x0 + 0.6, 0.5, cz + pw / 2 + 0.1, 6));
    this.put(cylinder(0.04, 0.04, 1, PALETTE.chrome, x0 + 1.2, 0.5, cz + pw / 2 + 0.1, 6));
    // Deux transats et un parasol rayé.
    for (const o of [2.2, 3.6]) {
      this.put(box(0.8, 0.3, 2, '#ffffff', x0 + o, 0.25, cz + pw / 2 + 1.3));
      const back = this.put(box(0.8, 0.12, 0.9, accent, x0 + o, 0.55, cz + pw / 2 + 0.55));
      back.rotation.x = -0.6;
    }
    this.put(cylinder(0.04, 0.04, 2.3, '#ffffff', x0 + 5.2, 1.15, cz + pw / 2 + 1.3, 6));
    const shade = this.put(new THREE.Mesh(flat(new THREE.ConeGeometry(1.4, 0.6, 8)), toon(accent)));
    shade.position.set(x0 + 5.2, 2.4, cz + pw / 2 + 1.3);
  }

  /* ------------------------------------------------------------------ */
  /* Le domaine Montclair (cible du casse n° 2)                          */
  /* ------------------------------------------------------------------ */

  private buildEstate(): void {
    const m = MONTCLAIR;
    const { W, D } = this.begin(m, m.facing, true);
    const f = D / 2;
    const hw = W / 2;
    const lawn = this.put(new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.05, D - 0.02), this.lawnMat));
    lawn.position.set(0, 0.025, 0);
    lawn.userData.noShadow = true;
    this.mapRect(-hw, hw, -f, f, '#6fb556');

    // Mur d'enceinte, portail en fer forgé fermé, caméra.
    const wh = 2.6;
    this.wallX(-hw, -3.3, f - 0.3, wh);
    this.wallX(3.3, hw, f - 0.3, wh);
    this.wallX(-hw, hw, -f + 0.3, wh);
    // Mur sud (côté rue), percé de la grille des jardiniers (jalon 12) : la grille elle-même
    // est animée par l'intérieur de la mission.
    const pz = MANSION.postern.x - m.x0 - D / 2;
    const ph = MANSION.postern.width / 2;
    this.wallZ(-f + 0.6, pz - ph, -hw + 0.3, wh);
    this.wallZ(pz + ph, f - 0.6, -hw + 0.3, wh);
    for (const s of [-1, 1]) {
      this.solidBox(0.75, wh + 0.4, 0.75, STONE, -hw + 0.3, (wh + 0.4) / 2, pz + s * (ph + 0.37));
      this.put(sphere(0.25, STONE_DARK, -hw + 0.3, wh + 0.6, pz + s * (ph + 0.37)));
    }
    this.wallZ(-f + 0.6, f - 0.6, hw - 0.3, wh);
    this.mapRect(-hw, hw, f - 0.6, f, STONE);
    for (const s of [-1, 1]) {
      const x = s * 3.3;
      this.solidBox(1.1, 3.4, 1.1, STONE, x, 1.7, f - 0.3);
      this.put(box(1.3, 0.25, 1.3, STONE_DARK, x, 3.5, f - 0.3));
      this.put(cylinder(0.25, 0.35, 0.5, STONE_DARK, x, 3.85, f - 0.3, 10));
      this.put(sphere(0.38, STONE, x, 4.35, f - 0.3));
      this.lantern(x, 2.6, f + 0.35, 0.28);
    }
    for (let x = -2.65; x <= 2.66; x += 0.26) {
      const h = 2.7 + Math.cos((x / 2.75) * (Math.PI / 2)) * 0.5;
      this.put(box(0.06, h, 0.06, IRON, x, h / 2, f - 0.3));
    }
    for (const y of [0.4, 1.4, 2.5]) this.put(box(5.5, 0.08, 0.08, IRON, 0, y, f - 0.3));
    this.put(sphere(0.22, '#e8b931', 0, 3.3, f - 0.3));
    this.collide(0, 1.6, f - 0.3, 2.75, 1.6, 0.15);
    // Une caméra surveille le portail (le repérage du jalon 12 commencera ici).
    this.put(box(0.25, 0.22, 0.5, '#e9e2d2', 3.3, 3.15, f + 0.25));
    const lens = this.put(cylinder(0.08, 0.08, 0.1, IRON, 3.3, 3.15, f + 0.55, 8));
    lens.rotation.x = Math.PI / 2;
    // Plaque « VILLA MONTCLAIR » sur le mur, à gauche du portail.
    const plaque = new THREE.Group();
    plaque.position.set(-7.5, 1.7, f + 0.02);
    this.put(plaque);
    plaque.add(box(4, 0.8, 0.1, '#1f3d33', 0, 0, 0));
    const face = this.ctx.signs.createFace({ text: m.name, fg: '#e8b931', bg: '#1f3d33', border: '#e8b931' }, 3.7, 0.6);
    face.position.z = 0.06;
    plaque.add(face);
    this.ctx.halos.add(plaque, 3.6, 0.6, 0.08, '#e8b931');

    // Allée de gravier, cour ronde et fontaine.
    const drive = this.put(box(5, 0.04, 11.5, GRAVEL, 0, 0.06, f - 5.9));
    drive.userData.noShadow = true;
    const court = this.put(cylinder(9, 9, 0.04, GRAVEL, 0, 0.06, 12, 32));
    court.userData.noShadow = true;
    this.mapRect(-2.5, 2.5, 12, f, GRAVEL);
    this.put(cylinder(2.9, 3.1, 0.6, STONE, 0, 0.3, 12, 24));
    const pond = this.put(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.05, 24), this.waterMat));
    pond.position.set(0, 0.6, 12);
    pond.userData.noShadow = true;
    this.put(cylinder(0.35, 0.5, 1.6, STONE, 0, 1.3, 12, 12));
    this.put(cylinder(1.1, 0.4, 0.35, STONE, 0, 2.2, 12, 16));
    this.put(cylinder(0.2, 0.3, 0.7, STONE, 0, 2.7, 12, 10));
    this.ctx.physics.addStaticCylinder(this.world(0, 0.6, 12), 0.6, 3.1);
    this.fountainJet(this.world(0, 3.05, 12));

    // La demeure : corps central à deux étages, deux ailes, portique à six colonnes. Le
    // rez-de-chaussée est creux (murs et pièces : `missions/villa.decor.ts`) ; ici, l'étage.
    const H = 8;
    const up = MANSION.upper - GROUND;
    this.solidBox(20, H - up, 12, '#fbf6ec', 0, (H + up) / 2, -4);
    this.put(box(20.6, 0.4, 12.6, '#ffffff', 0, H + 0.2, -4));
    const roof = this.put(hipRoof(21.4, 13.4, 3.2, '#4a4f6a'));
    roof.position.set(0, H + 0.4, -4);
    for (const s of [-1, 1]) {
      this.solidBox(5.5, 5 - up, 8.5, '#f3ead8', s * 12.75, (5 + up) / 2, -3.75);
      this.put(box(5.9, 0.6, 8.9, '#ffffff', s * 12.75, 5.3, -3.75));
      this.window(s * 12.75, 2.4, 0.56, 1.4, 2.4, '#ffffff');
      this.put(chimney(s * 7, H + 2.2, -6));
    }
    for (const ox of [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5]) {
      this.put(cylinder(0.3, 0.34, 7.2, '#ffffff', ox, 3.6 + 0.45, 4.3, 16));
      this.collide(ox, 1.5, 4.3, 0.34, 1.5, 0.34);
    }
    this.put(box(10.6, 0.75, 2.9, '#ffffff', 0, 8, 3.4));
    const ped = this.put(pediment(10.6, 2.1, 0.5, '#ffffff'));
    ped.position.set(0, 8.37, 4.6);
    for (let i = 0; i < 3; i++) this.put(box(8 - i * 0.6, 0.15, 3.2 - i * 0.7, '#f6f0e4', 0, 0.075 + i * 0.15, 3.6 - i * 0.35 + 0.4));
    this.put(box(2.4, 3.6, 0.14, WOOD, 0, 1.8 + 0.45, 2.08));
    const fan = this.put(new THREE.Mesh(new THREE.CircleGeometry(1.2, 16, 0, Math.PI), this.lanternMat));
    fan.position.set(0, 4.05 + 0.45, 2.08);
    for (const s of [-1, 1]) this.lantern(s * 1.8, 3.2, 2.3, 0.3);
    for (const y of [2.4, 5.8]) {
      for (let x = -8.6; x <= 8.7; x += 2.45) {
        if (y < 4 && Math.abs(x) < 1.8) continue;
        this.window(x, y, 2.06, 1.2, 2.1, '#ffffff');
        this.window(x, y, -10.06, 1.2, 2.1, '#ffffff', Math.PI);
      }
    }
    this.mapRect(-15.5, 15.5, -10, 2, '#f3ead8');
    // Ifs taillés de part et d'autre des marches et du portail.
    for (const s of [-1, 1]) {
      this.cypress(s * 6.2, 3.8, 2.6);
      this.cypress(s * 4.6, f - 1.6, 2.4);
    }

    // Derrière : grande piscine, pavillon, allées de cyprès le long des murs.
    this.pool(-8, 16, -12, -27, '#2b5f4a');
    this.solidBox(5, 3.2, 6, '#fbf6ec', 13.2, 1.6, -22.5);
    const pr = this.put(hipRoof(5.8, 6.8, 1.6, '#4a4f6a'));
    pr.position.set(13.2, 3.2, -22.5);
    this.window(10.64, 1.7, -22.5, 1.3, 1.6, '#ffffff', -Math.PI / 2);
    this.mapRect(10.7, 15.7, -25.5, -19.5, '#fbf6ec');
    for (let z = -26; z <= 22; z += 5.5) {
      if (z > -9 && z < 1.5) continue;
      // Côté sud, l'allée de service (de la grille à la cuisine) reste dégagée.
      if (z < -17 || z > -9) this.cypress(-hw + 1.8, z);
      if (z < -19 || z > -18) this.cypress(hw - 1.8, z);
    }
    this.palm(-11, 14);
    this.palm(11, 14);
    this.palm(-12, -15);
    this.end();
  }

  /** Le jet de la fontaine : un cône d'eau translucide qui palpite. */
  private fountainJet(p: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.6, depthWrite: false });
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 10, 1, true), mat);
    jet.position.copy(p).add(new THREE.Vector3(0, 0.6, 0));
    jet.rotation.x = Math.PI;
    this.ctx.scene.add(jet);
    this.ctx.animated.push((_dt, t) => {
      const k = 1 + Math.sin(t * 6) * 0.08;
      jet.scale.set(1 / k, k, 1 / k);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Panneaux d'entrée « Palm Heights »                                   */
  /* ------------------------------------------------------------------ */

  private buildEntranceSign(x: number, z: number): void {
    this.begin({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 }, 'E', true);
    this.g.position.set(x, GROUND, z);
    this.g.updateMatrixWorld();
    this.solidBox(4.6, 1.3, 0.7, STONE, 0, 0.65, 0);
    this.put(box(4.9, 0.18, 0.9, STONE_DARK, 0, 1.39, 0));
    for (const s of [-1, 1]) {
      this.put(box(0.7, 1.8, 0.9, STONE_DARK, s * 2.6, 0.9, 0));
      this.put(sphere(0.3, STONE, s * 2.6, 2.05, 0));
    }
    for (const side of [0, Math.PI]) {
      const panel = new THREE.Group();
      panel.rotation.y = side;
      this.put(panel);
      const face = this.ctx.signs.createFace({ text: 'PALM HEIGHTS', fg: '#e8b931', bg: '#1f3d33', border: '#e8b931' }, 4, 0.85);
      face.position.set(0, 0.72, 0.36);
      panel.add(face);
      this.ctx.halos.add(panel, 4, 0.9, 0.4, '#e8b931');
      this.panelLight(panel);
    }
    this.end();
  }

  /** Spot au sol qui éclaire un panneau la nuit. */
  private panelLight(panel: THREE.Group): void {
    panel.updateMatrixWorld(true);
    this.pools.push(new THREE.Vector3(0, -GROUND + 0.08, 1.1).applyMatrix4(panel.matrixWorld));
  }
}

/** Souche de cheminée en briques (posée sur le toit). */
function chimney(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1, 2.2, 1, '#c7604a', 0, 0, 0));
  g.add(box(1.2, 0.2, 1.2, '#f6ead2', 0, 1.1, 0));
  g.position.set(x, y, z);
  return g;
}
