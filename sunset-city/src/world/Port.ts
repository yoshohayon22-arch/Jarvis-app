import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, toonTextured } from '../core/Toon';
import { tileTexture } from '../core/CanvasTextures';
import {
  APRON_Y, BOATS, CONTAINER_COLORS, CONTAINER_STACKS, COAST, CRANE_RAILS, CRANES, FENCE_Z, FLOODLIGHTS,
  FORKLIFT, GATES, LIGHTHOUSE, PORT, PORT_PARKING, SHIP, WAREHOUSES, WATER_Y, type WarehouseDef,
} from '../data/port';
import { box, makeSign, type BuildContext } from './Buildings';
import type { MapShape } from './Villas';
import { addStreetLamps, createCrate } from './Props';
import { createBulbGlows, createLightPools, NIGHT, registerNightBrightness, registerNightEmissive } from './NightLights';

/**
 * Le Port de Sunset City (jalon 14) : la mer, le terre-plein, la clôture et ses portails, les
 * hangars, les conteneurs, les grues-portiques, le cargo amarré, les bateaux, le phare, le
 * chariot élévateur et les mouettes. Toutes les positions viennent de `data/port.ts`.
 *
 * Ce qui ne bouge pas passe par le `StaticBatcher` (fusionné par matériau) ; ce qui bouge (eau,
 * grues, cargo, bateaux, chariot, mouettes, faisceau du phare) s'anime par `ctx.animated`.
 */

const CONCRETE = '#cfc6b2';
const QUAY = '#9a9284';
const STEEL = '#4a4e5c';
const RUST = '#8a4f3a';

let seed = 1414;

/** Place un objet et le renvoie (pratique pour construire en une ligne). */
function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Toile canvas → texture répétable, en couleurs sRGB. */
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Tôle ondulée : bandes verticales claires et sombres (en niveaux de gris, teintée par la couleur). */
function corrugated(ridges: number): THREE.CanvasTexture {
  return canvasTexture(128, 32, (g) => {
    const w = 128 / ridges;
    for (let i = 0; i < ridges; i++) {
      g.fillStyle = '#ffffff';
      g.fillRect(i * w, 0, w, 32);
      g.fillStyle = '#c9c9c9';
      g.fillRect(i * w + w * 0.55, 0, w * 0.3, 32);
      g.fillStyle = '#e6e6e6';
      g.fillRect(i * w + w * 0.85, 0, w * 0.15, 32);
    }
  });
}

/** Porte roulante : lames horizontales. */
function rollerTexture(color: string): THREE.CanvasTexture {
  return canvasTexture(64, 128, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 64, 128);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < 128; y += 8) g.fillRect(0, y + 6, 64, 2);
  }, false);
}

/** Grillage en losanges (transparent entre les fils). */
function chainLinkTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = '#b9bcc4';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(64, 64);
    g.moveTo(64, 0);
    g.lineTo(0, 64);
    g.stroke();
  });
}

/** Vaguelettes de la mer : traits clairs sur fond transparent, posés sur la couleur de l'eau. */
function waveTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    let s = 77;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.strokeStyle = '#d7f3f2';
    g.lineCap = 'round';
    for (let i = 0; i < 55; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const w = 10 + r() * 26;
      g.lineWidth = 2 + r() * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y - 4, x + w, y);
      g.stroke();
    }
  });
}

/** Grand numéro peint sur le bardage (cercle blanc). */
function numberTexture(n: string, color: string): THREE.CanvasTexture {
  return canvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#f6eedc';
    g.beginPath();
    g.arc(64, 64, 60, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = color;
    g.font = 'bold 84px Bungee, Georgia, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, 64, 70);
  }, false);
}

/** Texte peint (nom du cargo). */
export function paintedText(text: string, sub: string, color: string): THREE.CanvasTexture {
  return canvasTexture(512, 128, (g) => {
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.font = 'bold 60px Georgia, serif';
    g.fillText(text, 256, sub ? 62 : 82, 500);
    if (sub) {
      g.font = 'bold 34px Georgia, serif';
      g.fillText(sub, 256, 110, 500);
    }
  }, false);
}

/** Une coque vue de dessus : arrière carré, proue en pointe (vers +X), extrudée vers le haut. */
export function hullGeometry(len: number, beam: number, height: number, bow = 0.22): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const L = len / 2;
  const B = beam / 2;
  s.moveTo(-L, -B * 0.92);
  s.lineTo(L - len * bow, -B);
  s.quadraticCurveTo(L - len * bow * 0.25, -B * 0.85, L, 0);
  s.quadraticCurveTo(L - len * bow * 0.25, B * 0.85, L - len * bow, B);
  s.lineTo(-L, B * 0.92);
  s.quadraticCurveTo(-L - beam * 0.06, 0, -L, -B * 0.92);
  const geo = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 10 });
  // L'extrusion part vers le haut (+Y) ; le « y » de la forme devient -Z.
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class Port {
  /** Rectangles pour la carte (terre-plein, hangars, conteneurs, cargo). */
  readonly map: MapShape[] = [];
  /** Voitures garées dans le port. */
  readonly parking = PORT_PARKING;
  /** Le temps (pour les animations). */
  private t = 0;

  constructor(private readonly ctx: BuildContext) {
    this.buildApron();
    this.buildWater();
    this.buildFence();
    for (const w of WAREHOUSES) this.buildWarehouse(w);
    this.buildContainers();
    for (const [i, c] of CRANES.entries()) this.buildCrane(c.x, i);
    this.buildShip();
    for (const b of BOATS) this.buildBoat(b);
    this.buildLighthouse();
    this.buildQuayDetails();
    this.buildLights();
    this.buildForklift();
    this.buildGulls();
    ctx.animated.push((dt) => {
      this.t += dt;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Terre-plein, quai, eau                                              */
  /* ------------------------------------------------------------------ */

  private buildApron(): void {
    const { batcher, physics } = this.ctx;
    const w = PORT.x1 - PORT.x0;
    const d = PORT.z1 - PORT.z0;
    const depth = APRON_Y - (WATER_Y - 0.8);
    // Le corps du terre-plein (mur de quai sur les côtés)… (un matériau par maillage : le batcher fusionne par matériau)
    const wall = toon(QUAY);
    const apron = box(w, depth, d, wall, (PORT.x0 + PORT.x1) / 2, APRON_Y - depth / 2 - 0.01, (PORT.z0 + PORT.z1) / 2);
    batcher.add(apron);
    // … et, dessus, les dalles de béton (6 m).
    const topGeo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = topGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 6), uv.getY(i) * (d / 6));
    const top = new THREE.Mesh(topGeo, toonTextured(tileTexture(CONCRETE, '#b5ab96', 1)));
    top.position.set(apron.position.x, APRON_Y, apron.position.z);
    top.receiveShadow = true;
    batcher.add(top);
    physics.addStaticBox({ x: apron.position.x, y: APRON_Y / 2, z: apron.position.z }, { x: w / 2, y: APRON_Y / 2, z: d / 2 });
    this.map.push({ x0: PORT.x0, x1: PORT.x1, z0: PORT.z0, z1: PORT.z1, color: '#c9bfa8' });

    // La côte, de part et d'autre du port : un mur de quai sous la bande de façades.
    for (const [x0, x1] of [[-820, PORT.x0], [PORT.x1, 820]]) {
      const m = box(x1 - x0, depth, 1, wall, (x0 + x1) / 2, APRON_Y - depth / 2, COAST - 0.5);
      batcher.add(m);
    }

    // Marquage au sol : bords de la route de service et de l'allée du quai, zébras du bord du quai.
    const yellow = toon('#f2c230');
    const lines: [number, number, number, number][] = [
      [PORT.x0 + 1, 107.4, PORT.x1 - 1, 107.6],
      [PORT.x0 + 1, 126.6, PORT.x1 - 1, 126.8],
      [PORT.x0 + 1, 130.8, PORT.x1 - 1, 131.0],
    ];
    for (const [x0, z0, x1, z1] of lines) batcher.add(box(x1 - x0, 0.02, z1 - z0, yellow, (x0 + x1) / 2, APRON_Y + 0.01, (z0 + z1) / 2));
    // Bande jaune et noire le long du bord du quai (sud et côtés dans l'eau).
    const hatch = toonTextured(canvasTexture(64, 16, (g) => {
      g.fillStyle = '#f2c230';
      g.fillRect(0, 0, 64, 16);
      g.fillStyle = '#2a2833';
      for (let x = -16; x < 64; x += 16) {
        g.beginPath();
        g.moveTo(x, 16);
        g.lineTo(x + 8, 0);
        g.lineTo(x + 16, 0);
        g.lineTo(x + 8, 16);
        g.fill();
      }
    }));
    const strip = (len: number, x: number, z: number, along: 'x' | 'z') => {
      const geo = new THREE.PlaneGeometry(along === 'x' ? len : 0.7, along === 'x' ? 0.7 : len).rotateX(-Math.PI / 2);
      const uvs = geo.attributes.uv;
      for (let i = 0; i < uvs.count; i++) {
        if (along === 'x') uvs.setX(i, uvs.getX(i) * len / 4);
        else uvs.setXY(i, uvs.getY(i) * len / 4, uvs.getX(i));
      }
      const m = new THREE.Mesh(geo, hatch);
      m.position.set(x, APRON_Y + 0.012, z);
      batcher.add(m);
    };
    strip(PORT.x1 - PORT.x0, (PORT.x0 + PORT.x1) / 2, PORT.z1 - 0.35, 'x');
    for (const x of [PORT.x0 + 0.35, PORT.x1 - 0.35]) strip(PORT.z1 - COAST, x, (COAST + PORT.z1) / 2, 'z');
    // Rails des grues, d'un bout à l'autre du quai.
    const rail = toon('#5d6070');
    for (const z of CRANE_RAILS) {
      for (const o of [-0.45, 0.45]) batcher.add(box(PORT.x1 - PORT.x0 - 1, 0.06, 0.12, rail, (PORT.x0 + PORT.x1) / 2, APRON_Y + 0.03, z + o));
    }
  }

  private buildWater(): void {
    const tex = waveTexture();
    tex.repeat.set(70, 40);
    const mat = new THREE.MeshToonMaterial({ color: '#33a6b8', map: tex });
    const geo = new THREE.PlaneGeometry(1800, 900).rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(geo, mat);
    sea.position.set(0, WATER_Y, COAST + 450);
    sea.receiveShadow = true;
    this.ctx.scene.add(sea);
    this.ctx.animated.push((dt) => {
      tex.offset.x = (tex.offset.x + dt * 0.004) % 1;
      tex.offset.y = (tex.offset.y + dt * 0.0025) % 1;
    });
    // Écume au pied des murs de quai.
    const foam = new THREE.MeshBasicMaterial({ color: '#e8fbf8', transparent: true, opacity: 0.75 });
    const edges: [number, number, number, number][] = [
      [PORT.x0, PORT.z1 + 0.4, PORT.x1, PORT.z1 + 1.1],
      [PORT.x0 - 1.1, COAST, PORT.x0 - 0.4, PORT.z1 + 1.1],
      [PORT.x1 + 0.4, COAST, PORT.x1 + 1.1, PORT.z1 + 1.1],
      [-820, COAST + 0.1, PORT.x0 - 0.4, COAST + 0.8],
      [PORT.x1 + 0.4, COAST + 0.1, 820, COAST + 0.8],
    ];
    for (const [x0, z0, x1, z1] of edges) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), foam);
      m.position.set((x0 + x1) / 2, WATER_Y + 0.02, (z0 + z1) / 2);
      this.ctx.scene.add(m);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Clôture, portails, guérite                                          */
  /* ------------------------------------------------------------------ */

  private buildFence(): void {
    const { batcher, physics } = this.ctx;
    const H = 2.6;
    const link = new THREE.MeshToonMaterial({ map: chainLinkTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    const post = toon('#8d909a');
    // Segments entre les portails.
    const cuts = GATES.map((g) => [g.x - g.width / 2, g.x + g.width / 2]).sort((a, b) => a[0] - b[0]);
    let x = PORT.x0;
    const segs: [number, number][] = [];
    for (const [a, b] of cuts) {
      if (a > x) segs.push([x, a]);
      x = b;
    }
    if (x < PORT.x1) segs.push([x, PORT.x1]);
    for (const [a, b] of segs) {
      const len = b - a;
      const geo = new THREE.PlaneGeometry(len, H);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.6, uv.getY(i) * H / 0.6);
      const mesh = new THREE.Mesh(geo, link);
      mesh.position.set((a + b) / 2, APRON_Y + H / 2, FENCE_Z);
      batcher.add(mesh);
      // Lisse du haut et fil barbelé.
      batcher.add(box(len, 0.08, 0.08, post, (a + b) / 2, APRON_Y + H, FENCE_Z));
      batcher.add(box(len, 0.03, 0.03, '#5d6070', (a + b) / 2, APRON_Y + H + 0.25, FENCE_Z));
      for (let p = a; p <= b + 0.01; p += Math.max(2.5, len / Math.round(len / 3))) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, H + 0.35, 6), post);
        m.position.set(Math.min(p, b), APRON_Y + (H + 0.35) / 2, FENCE_Z);
        batcher.add(m);
      }
      physics.addStaticBox({ x: (a + b) / 2, y: APRON_Y + H / 2, z: FENCE_Z }, { x: len / 2, y: H / 2, z: 0.08 });
    }
    for (const g of GATES) {
      const a = g.x - g.width / 2;
      const b = g.x + g.width / 2;
      // Battants grand ouverts, rabattus à plat contre la clôture, côté port.
      for (const [hx, dir] of [[a, 1], [b, -1]] as [number, number][]) {
        const leaf = new THREE.Group();
        const lw = g.width / 2 - 0.2;
        const leafGeo = new THREE.PlaneGeometry(lw, H - 0.2);
        const luv = leafGeo.attributes.uv;
        for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) * lw / 0.6, luv.getY(i) * (H - 0.2) / 0.6);
        const frame = new THREE.Mesh(leafGeo, link);
        frame.position.x = (dir * lw) / 2;
        leaf.add(frame);
        leaf.add(box(lw, 0.08, 0.08, post, (dir * lw) / 2, H / 2 - 0.1, 0));
        leaf.add(box(lw, 0.08, 0.08, post, (dir * lw) / 2, -H / 2 + 0.2, 0));
        leaf.position.set(hx, APRON_Y + H / 2, FENCE_Z + 0.3);
        // Rabattu, il sortirait du port (portail ouest) : il s'ouvre alors à angle droit, vers l'intérieur.
        const flat = hx - dir * lw > PORT.x0 && hx - dir * lw < PORT.x1;
        leaf.rotation.y = flat ? Math.PI + dir * 0.04 : dir * -Math.PI / 2;
        batcher.add(leaf);
        // Gros poteaux du portail.
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H + 0.6, 10), toon('#e8b931'));
        p.position.set(hx, APRON_Y + (H + 0.6) / 2, FENCE_Z);
        batcher.add(p);
      }
      if (g.main) this.buildMainGate(g.x, g.width);
    }
  }

  /** Le portail principal : arche, enseigne « PORT DE SUNSET CITY », guérite et barrière levée. */
  private buildMainGate(cx: number, width: number): void {
    const { batcher, physics } = this.ctx;
    const pillar = toon('#2b7fa3');
    const top = 7.2;
    for (const s of [-1, 1]) {
      const x = cx + s * (width / 2 + 0.6);
      batcher.add(box(0.9, top, 0.9, pillar, x, APRON_Y + top / 2, FENCE_Z));
      batcher.add(box(1.1, 0.3, 1.1, '#e8b931', x, APRON_Y + top + 0.15, FENCE_Z));
      physics.addStaticBox({ x, y: APRON_Y + top / 2, z: FENCE_Z }, { x: 0.45, y: top / 2, z: 0.45 });
    }
    batcher.add(box(width + 2.1, 0.5, 0.5, pillar, cx, APRON_Y + top - 0.6, FENCE_Z));
    // L'enseigne, face au boulevard (vers le nord).
    const sign = makeSign({ text: 'PORT DE SUNSET CITY', fg: '#ffffff', bg: '#2b7fa3', border: '#ffd166' }, width - 1, 1.3, '#1c4e66', this.ctx);
    sign.position.set(cx, APRON_Y + top + 0.5, FENCE_Z - 0.2);
    sign.rotation.y = Math.PI;
    this.ctx.scene.add(sign);
    // Guérite du gardien, à l'intérieur, à gauche de l'entrée (vue du boulevard).
    const gx = cx - width / 2 - 2.6;
    const gz = FENCE_Z + 2.6;
    const booth = new THREE.Group();
    booth.add(box(2.6, 0.3, 2.4, '#e8e0cf', 0, 0.15, 0));
    booth.add(box(2.6, 1.0, 2.4, '#efe6d2', 0, 0.8, 0));
    const glass = toon('#9fd3e8', { emissive: '#ffd98a', emissiveIntensity: 0 });
    registerNightEmissive(glass, '#ffd98a', 0.8);
    booth.add(box(2.5, 1.0, 2.3, glass, 0, 1.8, 0));
    for (const [px, pz] of [[-1.25, -1.15], [1.25, -1.15], [-1.25, 1.15], [1.25, 1.15]]) booth.add(box(0.1, 1.0, 0.1, '#efe6d2', px, 1.8, pz));
    booth.add(box(3.1, 0.25, 2.9, '#c7604a', 0, 2.42, 0));
    booth.add(box(0.8, 1.8, 0.05, '#7a4a2e', 0.7, 0.9, 1.21));
    booth.position.set(gx, APRON_Y, gz);
    batcher.add(booth);
    physics.addStaticBox({ x: gx, y: APRON_Y + 1.25, z: gz }, { x: 1.3, y: 1.25, z: 1.2 });
    // Barrière levée (rayée rouge et blanc).
    const arm = new THREE.Mesh(new THREE.BoxGeometry(width - 1.5, 0.14, 0.14), toonTextured(canvasTexture(64, 8, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#d63a3a';
        g.fillRect(i * 8, 0, 8, 8);
      }
    })));
    arm.geometry.translate((width - 1.5) / 2, 0, 0);
    arm.position.set(cx - width / 2 + 0.6, APRON_Y + 1.1, FENCE_Z + 1.2);
    arm.rotation.z = 1.25;
    batcher.add(arm);
    batcher.add(box(0.4, 1.1, 0.4, '#e8e0cf', cx - width / 2 + 0.5, APRON_Y + 0.55, FENCE_Z + 1.2));
  }

  /* ------------------------------------------------------------------ */
  /* Hangars                                                             */
  /* ------------------------------------------------------------------ */

  private buildWarehouse(def: WarehouseDef): void {
    const { batcher, physics, scene } = this.ctx;
    const w = def.x1 - def.x0;
    const d = def.z1 - def.z0;
    const h = def.height;
    const cx = (def.x0 + def.x1) / 2;
    const cz = (def.z0 + def.z1) / 2;
    const y0 = APRON_Y;
    // Murs en tôle ondulée (une ondulation tous les ~0,5 m).
    const tex = corrugated(8);
    const walls = new THREE.BoxGeometry(w, h, d);
    const uv = walls.attributes.uv;
    // Faces ±X (0-7) : profondeur ; faces ±Z (16-23) : largeur.
    for (let i = 0; i < uv.count; i++) {
      const across = i < 8 ? d : w;
      uv.setXY(i, uv.getX(i) * across / 4, uv.getY(i));
    }
    const mat = toonTextured(tex, def.color);
    if (def.hollow) {
      // Hangar creux (jalon 17) : quatre murs fins, la porte de service côté quai percée.
      this.hollowWalls(def, mat);
    } else {
      const body = new THREE.Mesh(walls, mat);
      body.position.set(cx, y0 + h / 2, cz);
      body.castShadow = true;
      body.receiveShadow = true;
      batcher.add(body);
      physics.addStaticBox({ x: cx, y: y0 + h / 2, z: cz }, { x: w / 2, y: h / 2, z: d / 2 });
    }
    // Soubassement en béton (une simple plinthe autour d'un hangar creux).
    if (def.hollow) {
      const sd = def.hollow.serviceDoor;
      for (const s of [-1, 1]) {
        batcher.add(box(0.1, 0.6, d + 0.1, '#b9b0a0', cx + s * (w / 2 + 0.02), y0 + 0.3, cz));
        if (s < 0) batcher.add(box(w + 0.1, 0.6, 0.1, '#b9b0a0', cx, y0 + 0.3, def.z0 - 0.02));
      }
      // Côté quai, la plinthe s'arrête de part et d'autre de la porte de service.
      const l = sd.x - sd.width / 2 - 0.15;
      const r = sd.x + sd.width / 2 + 0.15;
      batcher.add(box(l - def.x0, 0.6, 0.1, '#b9b0a0', (def.x0 + l) / 2, y0 + 0.3, def.z1 + 0.02));
      batcher.add(box(def.x1 - r, 0.6, 0.1, '#b9b0a0', (r + def.x1) / 2, y0 + 0.3, def.z1 + 0.02));
    } else {
      batcher.add(box(w + 0.1, 0.6, d + 0.1, '#b9b0a0', cx, y0 + 0.3, cz));
    }
    // Toit en voûte (tôle galvanisée), le long de X.
    const r = d / 2 + 0.35;
    const roofGeo = new THREE.CylinderGeometry(r, r, w + 0.7, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.38, 1);
    const roof = new THREE.Mesh(roofGeo, toon('#a9a7a8'));
    roof.position.set(cx, y0 + h, cz);
    roof.castShadow = true;
    batcher.add(roof);
    // Pignons : demi-disques de la couleur des murs.
    const gable = new THREE.CircleGeometry(d / 2, 24, 0, Math.PI).scale(1, 0.38, 1);
    for (const s of [-1, 1]) {
      const g = new THREE.Mesh(gable, toon(def.color));
      g.position.set(cx + s * (w / 2 + 0.01), y0 + h, cz);
      g.rotation.y = s * Math.PI / 2;
      batcher.add(g);
    }
    // Bandeau sous le toit et chaînages d'angle.
    batcher.add(box(w + 0.2, 0.35, d + 0.2, def.trim, cx, y0 + h - 0.15, cz));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) batcher.add(box(0.35, h, 0.35, def.trim, cx + sx * w / 2, y0 + h / 2, cz + sz * d / 2));
    // Portes roulantes (côté route de service et côté quai), porte de service, numéro.
    const roller = toonTextured(rollerTexture(def.trim === '#ffffff' ? '#e9e2d4' : def.trim));
    const dw = Math.min(8, w * 0.32);
    const dh = Math.min(6, h - 1.6);
    const glow = toon('#2b3a4a', { emissive: '#ffcf7a', emissiveIntensity: 0 });
    registerNightEmissive(glow, '#ffcf7a', def.id === 'moretti' ? 0.75 : 0.45);
    const num = new THREE.MeshBasicMaterial({ map: numberTexture(def.number, def.color), transparent: true });
    registerNightBrightness(num, 1, 0.55);
    for (const side of [-1, 1]) {
      const z = side < 0 ? def.z0 - 0.06 : def.z1 + 0.06;
      const rot = side < 0 ? Math.PI : 0;
      const doorX = cx - side * w * 0.18;
      const door = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), roller);
      door.position.set(doorX, y0 + dh / 2, z);
      door.rotation.y = rot;
      batcher.add(door);
      // Encadrement et caisson de la porte.
      batcher.add(box(dw + 0.5, 0.5, 0.3, STEEL, doorX, y0 + dh + 0.25, z + side * 0.1));
      for (const s of [-1, 1]) batcher.add(box(0.25, dh, 0.25, STEEL, doorX + s * (dw / 2 + 0.12), y0 + dh / 2, z + side * 0.08));
      // Porte de service et sa lampe.
      const px = def.hollow && side > 0 ? def.hollow.serviceDoor.x : cx + side * w * 0.3;
      // La porte de service d'un hangar creux, côté quai, est une vraie porte (voir la mission).
      if (!(def.hollow && side > 0)) batcher.add(box(1.1, 2.2, 0.08, '#3a3540', px, y0 + 1.1, z + side * 0.02));
      const lamp = box(0.5, 0.18, 0.35, glow, px, y0 + 2.7, z + side * 0.2);
      batcher.add(lamp);
      // Rangée de fenêtres hautes (allumées la nuit).
      for (let k = -2; k <= 2; k++) {
        const wx = cx + k * (w / 6);
        if (Math.abs(wx - doorX) < dw / 2 + 0.8) continue;
        batcher.add(box(1.6, 0.8, 0.06, glow, wx, y0 + h - 1.3, z + side * 0.01));
      }
      // Le numéro peint, en haut à côté de la porte.
      const n = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), num);
      n.position.set(doorX + side * -(dw / 2 + 2.2), y0 + h - 2.6, z + side * 0.03);
      n.rotation.y = rot;
      scene.add(n);
    }
    // Enseigne au-dessus de la porte côté route de service (face au nord).
    if (def.sign) {
      const sw = Math.min(w - 4, def.sign.text.length * 0.75 + 2);
      const sign = makeSign(def.sign, sw, 1.2, '#1c1630', this.ctx);
      sign.position.set(cx + w * 0.12, y0 + h + 0.9, def.z0 - 0.4);
      sign.rotation.y = Math.PI;
      scene.add(sign);
      // Supports de l'enseigne.
      for (const s of [-1, 1]) batcher.add(box(0.15, 1.4, 0.15, STEEL, cx + w * 0.12 + s * (sw / 2 - 0.4), y0 + h + 0.2, def.z0 - 0.3));
    }
    // Quelques caisses et fûts devant les portes.
    this.clutter(cx - w * 0.38, def.z0 - 1.6, def.id === 'moretti');
    // (Devant un hangar creux, on dégage la porte de service : le tas va dans le coin.)
    this.clutter(def.hollow ? def.x1 - 1.6 : cx + w * 0.36, def.z1 + 1.1, false);
    this.map.push({ x0: def.x0, x1: def.x1, z0: def.z0, z1: def.z1, color: def.color });
  }

  /**
   * Les murs d'un hangar creux (jalon 17) : tôle ondulée de 0,25 m, collisions comprises, avec
   * la porte de service percée côté quai. L'intérieur (doublage, sol, plafond, porte) est
   * construit par la mission (`missions/entrepot.decor.ts`).
   */
  private hollowWalls(def: WarehouseDef, mat: THREE.Material): void {
    const { batcher, physics } = this.ctx;
    const t = 0.25;
    const h = def.height;
    const y0 = APRON_Y;
    const sd = def.hollow!.serviceDoor;
    const slab = (x0: number, x1: number, ya: number, yb: number, z0: number, z1: number) => {
      const sx = x1 - x0;
      const sy = yb - ya;
      const sz = z1 - z0;
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      // Ondulations : environ une tous les 0,5 m, quelle que soit la longueur du pan.
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const across = i < 8 ? sz : sx;
        uv.setXY(i, uv.getX(i) * across / 4, uv.getY(i) * sy / h);
      }
      const m = new THREE.Mesh(geo, mat);
      m.position.set((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      batcher.add(m);
      physics.addStaticBox({ x: m.position.x, y: m.position.y, z: m.position.z }, { x: sx / 2, y: sy / 2, z: sz / 2 });
    };
    const top = y0 + h;
    // Nord (route de service) et pignons est / ouest.
    slab(def.x0, def.x1, y0, top, def.z0, def.z0 + t);
    slab(def.x0, def.x0 + t, y0, top, def.z0 + t, def.z1 - t);
    slab(def.x1 - t, def.x1, y0, top, def.z0 + t, def.z1 - t);
    // Sud (quai), avec la porte de service.
    const l = sd.x - sd.width / 2;
    const r = sd.x + sd.width / 2;
    const door = def.hollow!.floor + sd.height;
    slab(def.x0, l, y0, top, def.z1 - t, def.z1);
    slab(r, def.x1, y0, top, def.z1 - t, def.z1);
    slab(l, r, door, top, def.z1 - t, def.z1);
    // Encadrement sombre de la porte, côté quai.
    const frame = '#2b2b33';
    batcher.add(box(0.12, door - y0 + 0.12, 0.06, frame, l - 0.06, (y0 + door + 0.12) / 2, def.z1 + 0.03));
    batcher.add(box(0.12, door - y0 + 0.12, 0.06, frame, r + 0.06, (y0 + door + 0.12) / 2, def.z1 + 0.03));
    batcher.add(box(sd.width + 0.24, 0.12, 0.06, frame, sd.x, door + 0.06, def.z1 + 0.03));
  }

  /** Caisses, palettes et fûts (collisions comprises). */
  private clutter(x: number, z: number, barrels: boolean): void {
    const { batcher, physics } = this.ctx;
    const items: [number, number, number][] = [[0, 0, 1.1], [1.2, 0.1, 0.9], [0.5, 0.05, 0.9]];
    items.forEach(([dx, dz, s], i) => {
      const c = createCrate(s);
      c.position.set(x + dx, APRON_Y + (i === 2 ? 1.1 : 0), z + dz);
      c.rotation.y = rnd() * 0.4;
      batcher.add(c);
    });
    physics.addStaticBox({ x: x + 0.6, y: APRON_Y + 0.8, z }, { x: 1.2, y: 0.8, z: 0.6 });
    // Une palette à côté.
    const pallet = new THREE.Group();
    for (let k = -1; k <= 1; k++) pallet.add(box(1.2, 0.06, 0.18, '#b98a55', 0, 0.12, k * 0.45));
    for (let k = -1; k <= 1; k++) pallet.add(box(0.12, 0.1, 1.1, '#8f6a42', k * 0.5, 0.05, 0));
    pallet.position.set(x - 1.6, APRON_Y, z + 0.2);
    batcher.add(pallet);
    if (barrels) {
      const colors = ['#2b5f4a', '#2b5f4a', '#7a2b2b', '#2b5f4a'];
      colors.forEach((col, i) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 12), toon(col));
        b.position.set(x + 2.8 + (i % 2) * 0.7, APRON_Y + 0.48, z + Math.floor(i / 2) * 0.7);
        batcher.add(b);
        batcher.add(box(0.66, 0.04, 0.66, '#1c1a22', b.position.x, APRON_Y + 0.75, b.position.z));
      });
      physics.addStaticBox({ x: x + 3.15, y: APRON_Y + 0.48, z: z + 0.35 }, { x: 0.7, y: 0.48, z: 0.7 });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Conteneurs                                                          */
  /* ------------------------------------------------------------------ */

  private containerMatrices: { m: THREE.Matrix4; color: THREE.Color }[] = [];

  private addContainer(x: number, y: number, z: number, rotY = 0): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + 1.3, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
      new THREE.Vector3(1, 1, 1),
    );
    this.containerMatrices.push({ m, color: new THREE.Color(CONTAINER_COLORS[Math.floor(rnd() * CONTAINER_COLORS.length)]) });
  }

  private buildContainers(): void {
    const L = 12.2;
    const W = 2.44;
    const H = 2.6;
    for (const s of CONTAINER_STACKS) {
      for (let r = 0; r < s.rows; r++) {
        const high = Math.max(1, s.high - (r % 2 === 1 && s.high > 1 && rnd() < 0.6 ? 1 : 0));
        const z = s.z + W / 2 + r * (W + 0.12);
        for (let k = 0; k < high; k++) this.addContainer(s.x + L / 2 + (rnd() - 0.5) * 0.25, APRON_Y + k * H, z);
        this.ctx.physics.addStaticBox({ x: s.x + L / 2, y: APRON_Y + (high * H) / 2, z }, { x: L / 2, y: (high * H) / 2, z: W / 2 });
      }
      this.map.push({ x0: s.x, x1: s.x + L, z0: s.z, z1: s.z + s.rows * (W + 0.12), color: '#c7604a' });
    }
    // Le maillage instancié est créé après le cargo (il porte aussi sa pontée) : voir buildShip.
  }

  private finishContainers(): void {
    const geo = new THREE.BoxGeometry(12.2, 2.6, 2.44);
    // L'ondulation court dans la longueur, mais les bouts (portes) en ont moins.
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (i < 8 ? 1 : 6));
    const mat = toonTextured(corrugated(6));
    const inst = new THREE.InstancedMesh(geo, mat, this.containerMatrices.length);
    this.containerMatrices.forEach((c, i) => {
      inst.setMatrixAt(i, c.m);
      inst.setColorAt(i, c.color);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    this.ctx.scene.add(inst);
  }

  /* ------------------------------------------------------------------ */
  /* Grues-portiques                                                     */
  /* ------------------------------------------------------------------ */

  private buildCrane(cx: number, index: number): void {
    const { scene, physics } = this.ctx;
    const color = index === 0 ? '#e8b931' : '#d9553f';
    const paint = toon(color);
    const white = toon('#f1ece2');
    const dark = toon(STEEL);
    const g = new THREE.Group();
    const [zA, zB] = CRANE_RAILS;
    const top = 24;
    const spread = 5;
    // Les quatre jambes, sur leurs bogies.
    for (const sx of [-1, 1]) {
      for (const z of [zA, zB]) {
        g.add(box(1.0, top, 1.0, paint, cx + sx * spread, APRON_Y + top / 2 + 0.9, z));
        g.add(box(2.4, 0.9, 1.4, dark, cx + sx * spread, APRON_Y + 0.45, z));
        physics.addStaticBox({ x: cx + sx * spread, y: APRON_Y + top / 2, z }, { x: 0.6, y: top / 2, z: 0.6 });
      }
      // Traverse basse et haute entre les deux files de rails, croisillons.
      g.add(box(0.7, 0.9, zB - zA, paint, cx + sx * spread, APRON_Y + 9, (zA + zB) / 2));
      const diag = Math.hypot(zB - zA, 12);
      const brace = box(0.35, diag, 0.35, white, cx + sx * spread, APRON_Y + 15, (zA + zB) / 2);
      brace.rotation.x = Math.atan2(zB - zA, 12);
      g.add(brace);
    }
    // Poutre principale (flèche) : du côté terre jusqu'au-dessus du cargo.
    const back = zA - 6;
    const tip = SHIP.z + SHIP.beam / 2 + 6;
    const len = tip - back;
    for (const sx of [-1, 1]) g.add(box(0.8, 1.6, len, paint, cx + sx * 1.6, APRON_Y + top + 1.7, back + len / 2));
    for (const sx of [-1, 1]) g.add(box(spread * 2 + 1, 1.2, 1.2, paint, cx, APRON_Y + top + 0.9, sx < 0 ? zA : zB));
    // Treillis : petites barres blanches le long de la flèche.
    for (let z = back + 2; z < tip - 1; z += 3) g.add(box(3.4, 0.2, 0.2, white, cx, APRON_Y + top + 2.4, z));
    // Salle des machines à l'arrière, cabine dessous, chevalet en A et haubans.
    g.add(box(5, 3, 6, white, cx, APRON_Y + top + 4, back + 3));
    g.add(box(5.2, 0.4, 6.2, paint, cx, APRON_Y + top + 5.7, back + 3));
    const apexY = APRON_Y + top + 12;
    for (const sx of [-1, 1]) {
      const leg = box(0.5, 10.5, 0.5, paint, cx + sx * 1.6, APRON_Y + top + 7, zB - 1);
      g.add(leg);
    }
    g.add(box(3.7, 0.5, 0.5, paint, cx, apexY - 0.3, zB - 1));
    const stay = (z: number) => {
      const dy = apexY - (APRON_Y + top + 2.5);
      const dz = z - (zB - 1);
      const l = Math.hypot(dy, dz);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, l, 5), dark);
      c.position.set(cx, (apexY + APRON_Y + top + 2.5) / 2, (z + zB - 1) / 2);
      c.rotation.x = Math.atan2(dz, dy);
      g.add(c);
    };
    stay(tip - 1);
    stay(back + 1);
    stay(zB + 12);
    // Grand panneau peint sur la traverse côté terre.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: paintedText(`SUNSET CITY · ${index + 1}`, '', '#1c1630'), transparent: true }));
    plate.position.set(cx, APRON_Y + top + 0.9, zA - 0.62);
    plate.rotation.y = Math.PI;
    g.add(plate);
    g.traverse((o) => {
      o.castShadow = true;
    });
    this.ctx.batcher.add(g);

    // Le chariot, ses câbles et le palonnier (animés), avec un conteneur une fois sur deux.
    const trolley = new THREE.Group();
    trolley.add(box(3.6, 1.0, 3.0, dark, 0, 0, 0));
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5).translate(0, -0.5, 0), dark);
    const cables = [-1, 1].map((s) => {
      const c = cable.clone();
      c.position.set(s * 1.1, -0.5, 0);
      trolley.add(c);
      return c;
    });
    const spreader = new THREE.Group();
    spreader.add(box(2.6, 0.4, 12.4, color, 0, 0, 0));
    const load = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.6, 12.2), toonTextured(corrugated(6), CONTAINER_COLORS[(index * 3 + 1) % CONTAINER_COLORS.length]));
    load.position.y = -1.5;
    spreader.add(load);
    trolley.add(spreader);
    trolley.position.set(cx, APRON_Y + top + 0.4, (zA + tip) / 2);
    scene.add(trolley);
    // Feux d'obstacle rouges en haut du chevalet et au bout de la flèche (clignotent la nuit).
    const red = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
    const lights = [[cx, apexY + 0.4, zB - 1], [cx, APRON_Y + top + 2.6, tip]].map(([x, y, z]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), red);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    });
    const glows = lights.map((l) => l.position.clone());
    createBulbGlows(scene, glows, '#ff3b3b', 3);
    const phase = index * 2.3;
    this.ctx.animated.push((_dt, time) => {
      // Va-et-vient : du quai (z 136) au-dessus du cargo, en levant et en posant la charge.
      const k = (Math.sin(time * 0.11 + phase) + 1) / 2;
      trolley.position.z = THREE.MathUtils.lerp(zA - 2, tip - 4, k);
      const drop = 7 + 9 * Math.pow(Math.abs(Math.cos(time * 0.11 + phase)), 6);
      spreader.position.y = -drop;
      for (const c of cables) c.scale.y = drop;
      load.visible = Math.sin(time * 0.11 + phase) < 0;
      const on = Math.sin(time * 2.4 + phase) > 0;
      for (const l of lights) l.visible = on || NIGHT.value < 0.3;
    });
    this.map.push({ x0: cx - spread - 0.5, x1: cx + spread + 0.5, z0: back, z1: tip, color });
  }

  /* ------------------------------------------------------------------ */
  /* Le cargo                                                            */
  /* ------------------------------------------------------------------ */

  private buildShip(): void {
    const { scene } = this.ctx;
    const len = SHIP.x1 - SHIP.x0;
    const B = SHIP.beam;
    const draft = 3;
    const freeboard = 4.6;
    const deckY = WATER_Y + freeboard;
    const ship = new THREE.Group();
    // Coque : bleu nuit, ligne de flottaison rouge, liseré blanc.
    const hull = new THREE.Mesh(hullGeometry(len, B, draft + freeboard), toon('#24324a'));
    hull.position.y = WATER_Y - draft;
    ship.add(hull);
    const water = new THREE.Mesh(hullGeometry(len + 0.3, B + 0.3, 0.9), toon('#a63a3a'));
    water.position.y = WATER_Y - 0.3;
    ship.add(water);
    const sheer = new THREE.Mesh(hullGeometry(len + 0.2, B + 0.2, 0.35), toon('#f1ece2'));
    sheer.position.y = deckY - 0.5;
    ship.add(sheer);
    // Pont (rouille), pavois.
    const deck = new THREE.Mesh(hullGeometry(len - 1, B - 0.8, 0.1), toon(RUST));
    deck.position.y = deckY - 0.05;
    ship.add(deck);
    // Château à l'arrière : blanc, trois étages de hublots, passerelle, ailerons, cheminée.
    const sx = -len / 2 + 7;
    const white = toon('#f1ece2');
    const win = toon('#2b3a4a', { emissive: '#ffd98a', emissiveIntensity: 0 });
    registerNightEmissive(win, '#ffd98a', 0.9);
    ship.add(box(10, 9, B - 2, white, sx, deckY + 4.5, 0));
    for (let f = 0; f < 3; f++) {
      for (const s of [-1, 1]) ship.add(box(8.6, 0.6, 0.06, win, sx, deckY + 2 + f * 2.6, s * (B / 2 - 0.97)));
      ship.add(box(0.06, 0.6, B - 3.2, win, sx + 5.01, deckY + 2 + f * 2.6, 0));
    }
    ship.add(box(8, 2.6, B + 1.5, white, sx + 0.5, deckY + 10.3, 0));
    ship.add(box(0.06, 1.0, B, win, sx + 4.52, deckY + 10.6, 0));
    ship.add(box(8.4, 0.3, B + 1.9, '#d9553f', sx + 0.5, deckY + 11.75, 0));
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 6, 16), toon('#2b5f4a'));
    funnel.scale.z = 0.7;
    funnel.position.set(sx - 2.5, deckY + 14, 0);
    ship.add(funnel);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.85, 1.1, 16), toon('#e8b931'));
    band.scale.z = 0.7;
    band.position.set(sx - 2.5, deckY + 14.6, 0);
    ship.add(band);
    ship.add(box(0.3, 5, 0.3, STEEL, sx + 1, deckY + 14, 0));
    // Mât de proue et mâts de charge.
    ship.add(box(0.35, 9, 0.35, white, len / 2 - 6, deckY + 4.5, 0));
    ship.add(box(3.2, 0.25, 0.25, white, len / 2 - 6, deckY + 7.5, 0));
    // La pontée : des conteneurs (dans le maillage instancié des conteneurs).
    const rows = Math.floor((B - 3) / 2.56);
    for (let x = sx + 8; x + 12.2 < len / 2 - 9; x += 12.8) {
      const high = 1 + Math.floor(rnd() * 3);
      for (let r = 0; r < rows; r++) {
        const h = Math.max(1, high - (r === 0 || r === rows - 1 ? 1 : 0));
        for (let k = 0; k < h; k++) {
          // Repère du monde : le cargo n'est pas tourné, seulement décalé.
          this.addContainer(SHIP.x0 + len / 2 + x + 6.1, deckY + k * 2.6, SHIP.z + (r - (rows - 1) / 2) * 2.56);
        }
      }
    }
    this.finishContainers();
    // Nom peint sur la proue (des deux côtés) et sur la poupe.
    const name = new THREE.MeshBasicMaterial({ map: paintedText(SHIP.name, '', '#f1ece2'), transparent: true });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), name);
      p.position.set(len / 2 - 12, deckY - 1.6, s * (B / 2 + 0.02 - 0.6));
      p.rotation.y = s > 0 ? 0 : Math.PI;
      ship.add(p);
    }
    const stern = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: paintedText(SHIP.name, SHIP.port, '#f1ece2'), transparent: true }));
    stern.position.set(-len / 2 - 0.05, deckY - 1.8, 0);
    stern.rotation.y = -Math.PI / 2;
    ship.add(stern);
    ship.traverse((o) => {
      o.castShadow = true;
    });
    ship.position.set(SHIP.x0 + len / 2, 0, SHIP.z);
    scene.add(ship);
    // Passerelle d'embarquement, du quai au pont.
    const gx = SHIP.x0 + 18;
    const z0 = PORT.z1;
    const z1 = SHIP.z - B / 2 + 0.6;
    const l = Math.hypot(z1 - z0, deckY - APRON_Y);
    const plank = box(1.2, 0.12, l, '#d9c79a', gx, (deckY + APRON_Y) / 2 + 0.3, (z0 + z1) / 2);
    plank.rotation.x = -Math.atan2(deckY - APRON_Y, z1 - z0);
    scene.add(plank);
    // Il tangue à peine (et la passerelle reste en place : l'écart est minuscule).
    this.ctx.animated.push((_dt, time) => {
      ship.rotation.x = Math.sin(time * 0.35) * 0.006;
      ship.position.y = Math.sin(time * 0.5) * 0.06;
    });
    this.map.push({ x0: SHIP.x0, x1: SHIP.x1, z0: SHIP.z - B / 2, z1: SHIP.z + B / 2, color: '#24324a' });
  }

  /* ------------------------------------------------------------------ */
  /* Bateaux, phare                                                      */
  /* ------------------------------------------------------------------ */

  private buildBoat(b: (typeof BOATS)[number]): void {
    const g = new THREE.Group();
    const white = toon('#f1ece2');
    if (b.kind === 'tug') {
      g.add(at(new THREE.Mesh(hullGeometry(14, 5.5, 3.2, 0.3), toon(b.color)), 0, -1.6, 0));
      g.add(at(new THREE.Mesh(hullGeometry(14.3, 5.8, 0.5, 0.3), toon('#2a2833')), 0, 1.2, 0));
      g.add(box(5, 2.2, 3.6, white, -0.5, 2.7, 0));
      g.add(box(3, 1.4, 3.2, white, 0, 4.5, 0));
      g.add(box(0.06, 0.6, 3.0, toon('#2b3a4a'), 1.53, 4.6, 0));
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 2.4, 10), toon('#2a2833')), -2.6, 4.6, 0));
      g.add(box(0.8, 0.5, 0.9, '#d9553f', -2.6, 5.4, 0));
      // Pneus le long du bord.
      for (let x = -5; x <= 4; x += 3) {
        for (const s of [-1, 1]) {
          const t = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.14, 6, 10), toon('#1c1a22'));
          t.position.set(x, 1.0, s * 2.85);
          g.add(t);
        }
      }
    } else if (b.kind === 'fishing') {
      g.add(at(new THREE.Mesh(hullGeometry(10, 3.6, 2.2, 0.35), toon(b.color)), 0, -1.2, 0));
      g.add(at(new THREE.Mesh(hullGeometry(10.2, 3.8, 0.3, 0.35), white), 0, 0.9, 0));
      g.add(box(2.4, 1.9, 2.2, white, 1.2, 1.9, 0));
      g.add(box(2.6, 0.2, 2.4, b.color, 1.2, 2.95, 0));
      g.add(box(0.15, 6, 0.15, '#7a4a2e', -1.6, 3.8, 0));
      const boom = box(0.1, 0.1, 6, '#7a4a2e', -1.6, 3.4, 0);
      boom.rotation.x = 0.35;
      g.add(boom);
      // Filet roulé et bouées.
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 10).rotateX(Math.PI / 2), toon('#3f8f4e')), -3.2, 1.25, 0));
      for (const z of [-0.7, 0.7]) g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), toon('#ff8c42')), -4, 1.3, z));
    } else {
      g.add(at(new THREE.Mesh(hullGeometry(7, 2.4, 1.4, 0.4), toon(b.color)), 0, -0.7, 0));
      g.add(at(new THREE.Mesh(hullGeometry(7.1, 2.5, 0.2, 0.4), toon('#2b7fa3')), 0, 0.5, 0));
      const screen = box(0.06, 0.6, 1.8, toon('#9fd3e8'), 1.0, 1.1, 0);
      screen.rotation.z = -0.5;
      g.add(screen);
      g.add(box(2.2, 0.5, 2.0, '#c9b27a', -1.2, 0.85, 0));
    }
    g.position.set(b.x, WATER_Y, b.z);
    g.rotation.y = b.rot;
    g.traverse((o) => {
      o.castShadow = true;
    });
    this.ctx.scene.add(g);
    const phase = rnd() * 6;
    const base = b.rot;
    this.ctx.animated.push((_dt, time) => {
      g.position.y = WATER_Y + Math.sin(time * 1.1 + phase) * 0.12;
      g.rotation.z = Math.sin(time * 0.9 + phase) * 0.035;
      g.rotation.x = Math.sin(time * 0.7 + phase * 2) * 0.03;
      g.rotation.y = base + Math.sin(time * 0.15 + phase) * 0.05;
    });
  }

  private buildLighthouse(): void {
    const { scene } = this.ctx;
    const { x, z } = LIGHTHOUSE;
    const g = new THREE.Group();
    // Rochers et jetée.
    const rock = toon('#8d8578');
    for (let i = 0; i < 9; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(2 + rnd() * 2.5, 0), rock);
      r.position.set((rnd() - 0.5) * 12, WATER_Y + 0.2, (rnd() - 0.5) * 10);
      r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      g.add(r);
    }
    g.add(box(8, 1.4, 8, '#b9b0a0', 0, WATER_Y + 1.2, 0));
    // La tour : anneaux rouges et blancs.
    const H = 16;
    const seg = 4;
    for (let i = 0; i < seg; i++) {
      const r0 = 2.4 - (i / seg) * 0.9;
      const r1 = 2.4 - ((i + 1) / seg) * 0.9;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, H / seg, 18), toon(i % 2 ? '#f1ece2' : '#d63a3a'));
      m.position.y = WATER_Y + 1.9 + (i + 0.5) * (H / seg);
      g.add(m);
    }
    const topY = WATER_Y + 1.9 + H;
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.3, 18), toon('#2a2833')), 0, topY + 0.15, 0));
    const lamp = new THREE.MeshBasicMaterial({ color: '#fff4c8' });
    registerNightBrightness(lamp, 0.7, 1.3);
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 14), lamp), 0, topY + 1.2, 0));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 14), toon('#d63a3a')), 0, topY + 2.8, 0));
    g.position.set(x, 0, z);
    scene.add(g);
    // Le faisceau tournant (visible la nuit) : deux longs cônes additifs.
    const beamMat = new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beam = new THREE.Group();
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(5, 70, 16, 1, true).rotateZ(s * Math.PI / 2).translate(s * 35, 0, 0), beamMat);
      beam.add(c);
    }
    beam.position.set(x, topY + 1.2, z);
    scene.add(beam);
    createBulbGlows(scene, [new THREE.Vector3(x, topY + 1.2, z)], '#fff1b8', 9);
    this.ctx.animated.push((_dt, time) => {
      beam.rotation.y = time * 0.6;
      beamMat.opacity = 0.16 * NIGHT.value;
      beam.visible = NIGHT.value > 0.05;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Bittes d'amarrage, pneus, bouées, lumières                          */
  /* ------------------------------------------------------------------ */

  private buildQuayDetails(): void {
    const { batcher, physics } = this.ctx;
    const iron = toon('#2a2833');
    const bollard = mergeGeometries([
      new THREE.CylinderGeometry(0.3, 0.36, 0.7, 10).translate(0, 0.35, 0),
      new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10).translate(0, 0.74, 0),
    ])!;
    const tire = new THREE.TorusGeometry(0.45, 0.17, 6, 12);
    const ring = new THREE.TorusGeometry(0.38, 0.1, 6, 14);
    const buoy = toonTextured(canvasTexture(64, 8, (g) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#ff6a2a';
        g.fillRect(i * 16, 0, 16, 8);
      }
    }));
    for (let x = PORT.x0 + 4; x < PORT.x1 - 2; x += 9) {
      const b = new THREE.Mesh(bollard, iron);
      b.position.set(x, APRON_Y, PORT.z1 - 1.1);
      batcher.add(b);
      physics.addStaticCylinder({ x, y: APRON_Y + 0.4, z: PORT.z1 - 1.1 }, 0.4, 0.38);
      // Pneus de défense contre le mur du quai.
      const t = new THREE.Mesh(tire, toon('#1c1a22'));
      t.position.set(x + 4.5, APRON_Y - 0.8, PORT.z1 + 0.2);
      batcher.add(t);
    }
    // Bouées de sauvetage sur leurs poteaux, le long du quai.
    for (const x of [PORT.x0 + 8, 46, PORT.x1 - 10]) {
      batcher.add(box(0.12, 1.6, 0.12, '#e8e0cf', x, APRON_Y + 0.8, PORT.z1 - 2.2));
      const r = new THREE.Mesh(ring, buoy);
      r.position.set(x, APRON_Y + 1.25, PORT.z1 - 2.1);
      batcher.add(r);
    }
    // Les amarres du cargo : des bittes vers la proue et la poupe.
    const rope = toon('#e8d6ac');
    const deckY = WATER_Y + 4.6;
    for (const [bx, tx] of [[SHIP.x0 + 4, SHIP.x0 + 2], [SHIP.x1 - 6, SHIP.x1 - 14]]) {
      const a = new THREE.Vector3(bx, APRON_Y + 0.7, PORT.z1 - 1.1);
      const b = new THREE.Vector3(tx, deckY, SHIP.z - SHIP.beam / 2 + 1);
      const l = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, l, 5), rope);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      this.ctx.scene.add(m);
    }
  }

  private buildLights(): void {
    const { scene, physics, batcher } = this.ctx;
    // Lampadaires le long de la route de service (le bras pointe vers le port).
    const lamps = [-30, -6, 20, 60, 90, 110].map((x) => ({ x, z: FENCE_Z + 0.9, y: APRON_Y, rotY: 0 }));
    addStreetLamps(scene, physics, lamps);
    createBulbGlows(scene, lamps.map((l) => new THREE.Vector3(l.x, 5.45, l.z + 1.1)), '#ffd98a', 2.4);
    createLightPools(scene, lamps.map((l) => new THREE.Vector3(l.x, APRON_Y + 0.02, l.z + 1.8)), '#ffc46b', 4.6);
    // Grands mâts d'éclairage du quai.
    const pole = toon('#8d909a');
    const head = new THREE.MeshBasicMaterial({ color: '#fff4d6' });
    registerNightBrightness(head, 0.75, 1.25);
    const heads: THREE.Vector3[] = [];
    const pools: THREE.Vector3[] = [];
    for (const [x, z] of FLOODLIGHTS) {
      batcher.add(box(0.5, 16, 0.5, pole, x, APRON_Y + 8, z));
      batcher.add(box(3.2, 0.3, 0.6, pole, x, APRON_Y + 16, z));
      for (const dx of [-1.1, 0, 1.1]) {
        const h = box(0.8, 0.5, 0.5, head, x + dx, APRON_Y + 15.6, z + 0.25);
        scene.add(h);
        heads.push(h.position.clone());
      }
      physics.addStaticBox({ x, y: APRON_Y + 8, z }, { x: 0.3, y: 8, z: 0.3 });
      pools.push(new THREE.Vector3(x, APRON_Y + 0.025, z + 3));
    }
    createBulbGlows(scene, heads, '#fff1c8', 4);
    createLightPools(scene, pools, '#ffe2a8', 11);
  }

  /* ------------------------------------------------------------------ */
  /* Ce qui bouge : le chariot élévateur, les mouettes                   */
  /* ------------------------------------------------------------------ */

  private buildForklift(): void {
    const g = new THREE.Group();
    const yellow = toon('#f2c230');
    const dark = toon('#2a2833');
    g.add(box(2.2, 0.9, 1.3, yellow, 0, 0.75, 0));
    g.add(box(0.8, 0.9, 1.25, '#3a3540', -0.8, 1.6, 0));
    // Arceau de sécurité.
    for (const [x, z] of [[-0.1, -0.55], [-0.1, 0.55], [-1.1, -0.55], [-1.1, 0.55]]) g.add(box(0.08, 1.4, 0.08, dark, x, 1.9, z));
    g.add(box(1.1, 0.08, 1.2, dark, -0.6, 2.6, 0));
    // Mât et fourches avec une palette de caisses.
    g.add(box(0.12, 2.6, 0.12, dark, 1.2, 1.4, -0.4));
    g.add(box(0.12, 2.6, 0.12, dark, 1.2, 1.4, 0.4));
    for (const z of [-0.3, 0.3]) g.add(box(1.2, 0.05, 0.12, dark, 1.85, 0.5, z));
    const crate = createCrate(0.9);
    crate.position.set(1.9, 0.55, 0);
    g.add(crate);
    for (const [x, z] of [[0.7, -0.65], [0.7, 0.65], [-0.8, -0.65], [-0.8, 0.65]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12).rotateX(Math.PI / 2), dark);
      w.position.set(x, 0.3, z);
      g.add(w);
    }
    g.traverse((o) => {
      o.castShadow = true;
    });
    g.position.set(FORKLIFT.x0, APRON_Y, FORKLIFT.z);
    this.ctx.scene.add(g);
    const span = FORKLIFT.x1 - FORKLIFT.x0;
    this.ctx.animated.push((_dt, time) => {
      // Aller (marche avant), pause, retour (marche arrière), pause.
      const period = 2 * (span / 3 + 3);
      const u = (time % period) / period;
      const go = span / 3 / period;
      let k: number;
      if (u < go) k = u / go;
      else if (u < 0.5) k = 1;
      else if (u < 0.5 + go) k = 1 - (u - 0.5) / go;
      else k = 0;
      g.position.x = FORKLIFT.x0 + span * (k * k * (3 - 2 * k));
    });
  }

  private buildGulls(): void {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.5, 0.05, -0.7, 0.2, 0, -0.1, 0, 0, 0, 0.2, 0, 0.1, -0.5, 0.05, 0.7], 3));
    wing.computeVertexNormals();
    const mat = toon('#ffffff', { side: THREE.DoubleSide });
    const gulls: { g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; cx: number; cz: number; rad: number; y: number; sp: number; ph: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4).scale(2.2, 0.8, 0.8), mat);
      g.add(body);
      const l = new THREE.Mesh(wing, mat);
      const r = new THREE.Mesh(wing, mat);
      r.scale.z = -1;
      // Une aile de chaque côté (la géométrie couvre les deux : on n'en garde qu'une par maillage).
      l.scale.z = 1;
      g.add(l, r);
      g.scale.setScalar(1.6);
      this.ctx.scene.add(g);
      gulls.push({
        g, l, r,
        cx: PORT.x0 + rnd() * (PORT.x1 - PORT.x0 + 60), cz: PORT.z0 + 20 + rnd() * 50,
        rad: 10 + rnd() * 18, y: 11 + rnd() * 10, sp: (0.18 + rnd() * 0.15) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * 6,
      });
    }
    this.ctx.animated.push((_dt, time) => {
      for (const s of gulls) {
        const a = time * s.sp + s.ph;
        s.g.position.set(s.cx + Math.cos(a) * s.rad, s.y + Math.sin(time * 0.7 + s.ph) * 1.2, s.cz + Math.sin(a) * s.rad);
        s.g.rotation.y = -a + (s.sp > 0 ? -Math.PI / 2 : Math.PI / 2);
        const flap = Math.sin(time * 7 + s.ph) * 0.45;
        s.l.rotation.x = flap;
        s.r.rotation.x = -flap;
      }
    });
  }
}
