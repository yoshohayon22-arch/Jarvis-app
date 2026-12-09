import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import {
  createRig, cachedMaterial, faithful, toonRamp, inkOutline, pivotAtCenter,
  type AnimTraits, type CharacterRig,
} from './Rig';

/**
 * Construction d'un personnage 3D directement à partir de sa maquette SVG.
 *
 * Utilisé par les 9 trios (27 personnages) : plutôt que de recopier à la main les cotes de
 * chaque maquette, on lit le SVG lui-même :
 *  1. le SVG est posé, invisible, dans la page : le navigateur calcule pour nous les contours,
 *     les couleurs héritées des groupes et les transformations (chapeau penché…) ;
 *  2. chaque forme listée comme « volume » (torse, tête, oreilles, chapeau…) est mesurée rang
 *     par rang puis tournée autour de son axe vertical : sa silhouette de face est exactement
 *     celle de la maquette ;
 *  3. les bras et les jambes deviennent des segments pendants (pour les animations communes),
 *     à la largeur et à la longueur dessinées ;
 *  4. tous les autres tracés (yeux, sourcils, cravate, boutons…) sont peints tels quels par le
 *     navigateur dans une image, projetée en décalcomanie sur le volume qui les porte.
 *
 * Seule une petite fiche par personnage (`CharSpec`) dit quel numéro de forme est quoi.
 * Les numéros suivent l'ordre du fichier, hors <defs> (même règle que l'outil de liste).
 */

// ---------------------------------------------------------------------------------------
// Fiches
// ---------------------------------------------------------------------------------------

/** Pièce du squelette qui porte un volume. */
export type Piece = 'torso' | 'head' | 'hat';

export interface VolSpec {
  /** Numéro de la forme dans la maquette. */
  i: number;
  on: Piece;
  /**
   *  - `sweep` (défaut) : silhouette tournée autour de son axe vertical ;
   *  - `disc` : bord de chapeau (ellipsoïde aplati) ;
   *  - `slab` : plaque découpée dans la silhouette, posée devant (col relevé, outils…) ;
   *  - `rod` : baguette le long d'un trait (tournevis, pince…).
   */
  kind?: 'sweep' | 'disc' | 'slab' | 'rod';
  /** Profondeur relative à la largeur (1 = rond, 0,6 = aplati d'avant en arrière). */
  depth?: number;
  /** Anneau qui épouse un autre volume (ceinture, ruban du chapeau) : numéro de ce volume. */
  wrap?: number;
  /** Décalage vers l'avant, en unités SVG. */
  dz?: number;
  /** Épaisseur d'une plaque, en unités SVG. */
  thick?: number;
}

export interface CharSpec {
  /** Jambes, chaussures, bras : 2 formes chacun (l'ordre n'importe pas, on trie par X). */
  legs: [number, number];
  shoes: [number, number];
  arms: [number, number];
  /** Mains (une seule si l'autre est dans la poche). */
  hands: number[];
  vols: VolSpec[];
  /** Forme principale de chaque œil (pour le clignement). Facultatif. */
  eyes?: [number, number];
  /** Bouche : redessinée en trait neutre si la maquette sourit. */
  mouth?: number;
  /** Cheveux : forme dessinée (sa couleur couvre aussi l'arrière du crâne), ou couleur + hauteur. */
  hair?: number | { color: string; y: number };
  /** Formes ignorées (traits de mouvement, vapeur, contours doublés…). */
  skip?: number[];
  /** Objet tenu en main (tasse, clé) : formes, main qui tient, forme de la main, rotation. */
  held?: { hand: 'L' | 'R'; i: number[]; anchor: number; rot?: number; slab?: number[] };
  traits?: Partial<AnimTraits>;
}

/** Rendu d'un trio : matière, facettes, trait d'encre. */
export interface Look {
  id: string;
  shade: 'toon' | 'vinyl';
  /** Rampe d'éclairage toon (0-255). */
  ramp: number[];
  /** Facettes visibles. */
  flat: boolean;
  /** Nombre de côtés des volumes tournés. */
  seg: number;
  /** Trait d'encre extérieur, en unités SVG (0 = aucun). */
  ink: number;
  inkColor?: string;
  /** Lumière néon sur les bords : [gauche, droite]. */
  rim?: [string, string];
  /** Assombrit toutes les couleurs (néon : la scène est dans la pénombre). */
  dim?: number;
}

// ---------------------------------------------------------------------------------------
// Lecture du SVG
// ---------------------------------------------------------------------------------------

type GeomEl = SVGGeometryElement;

interface Box { x0: number; y0: number; x1: number; y1: number }

interface Paint { color: string; stripe?: { color: string; period: number; width: number } }

interface Shape {
  i: number;
  el: GeomEl;
  tag: string;
  /** Repère local de la forme → repère de la maquette. */
  ctm: DOMMatrix;
  fill: Paint | null;
  stroke: Paint | null;
  strokeWidth: number;
  opacity: number;
  /** Boîte dans le repère de la maquette. */
  box: Box;
  /** Calques transparents noirs ou blancs (ombres, reflets peints) : remplacés par l'éclairage. */
  overlay: boolean;
}

interface SvgDoc {
  key: string;
  svg: SVGSVGElement;
  shapes: Shape[];
}

const docs = new Map<string, SvgDoc>();
let host: HTMLDivElement | null = null;

/** Conteneur invisible (mais mis en page : il faut que le navigateur calcule les formes). */
function getHost(): HTMLDivElement {
  if (!host) {
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden;pointer-events:none';
    document.body.appendChild(host);
  }
  return host;
}

const hex = (css: string): string => '#' + new THREE.Color().setStyle(css).getHexString();

/** Couleur d'un dégradé (moyenne de ses arrêts) ou d'un motif rayé (fond + rayure). */
function resolvePaint(svg: SVGSVGElement, css: string): Paint | null {
  if (!css || css === 'none') return null;
  const ref = /url\(["']?#([^"')]+)["']?\)/.exec(css);
  if (!ref) return { color: hex(css) };
  const def = svg.querySelector(`[id="${ref[1]}"]`);
  if (!def) return null;
  if (def.tagName === 'linearGradient' || def.tagName === 'radialGradient') {
    const stops = [...def.querySelectorAll('stop')].map((s) => new THREE.Color(s.getAttribute('stop-color') ?? '#888'));
    const c = stops.reduce((a, b) => a.add(b), new THREE.Color(0, 0, 0)).multiplyScalar(1 / Math.max(1, stops.length));
    return { color: '#' + c.getHexString() };
  }
  if (def.tagName === 'pattern') {
    const w = parseFloat(def.getAttribute('width') ?? '10');
    let base = '';
    let stripe: Paint['stripe'];
    for (const r of def.querySelectorAll('rect')) {
      const x = parseFloat(r.getAttribute('x') ?? '0');
      const rw = parseFloat(r.getAttribute('width') ?? '0');
      const f = r.getAttribute('fill') ?? '#000';
      if (x === 0 && rw >= w) base = f;
      else stripe = { color: f, period: w, width: rw };
      const op = parseFloat(r.getAttribute('opacity') ?? '1');
      if (stripe && op < 1) stripe.color = `${stripe.color}|${op}`;
    }
    // Motif sans fond (rayures posées sur un dégradé) : le fond vient de la forme d'en dessous.
    return { color: base || 'transparent', stripe };
  }
  return null;
}

/** Lit (une fois) une maquette et la garde en page pour les mesures. */
export function loadSvg(key: string, raw: string): SvgDoc {
  const cached = docs.get(key);
  if (cached) return cached;
  const parsed = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const svg = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
  // Taille = viewBox : le repère du navigateur est alors exactement celui de la maquette.
  const vb = svg.viewBox.baseVal;
  svg.setAttribute('width', String(vb.width));
  svg.setAttribute('height', String(vb.height));
  getHost().appendChild(svg);

  const shapes: Shape[] = [];
  const all = svg.querySelectorAll<GeomEl>('rect, circle, ellipse, path, polygon, polyline, line');
  for (const el of all) {
    if (el.closest('defs, pattern, clipPath, filter, symbol, mask')) continue;
    if (el.getAttribute('width') === '100%') continue;
    const i = shapes.length;
    el.setAttribute('data-k', String(i));
    const cs = getComputedStyle(el);
    const ctm = el.getCTM() ?? new DOMMatrix();
    const b = el.getBBox();
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(ctm));
    const box = {
      x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)),
      x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)),
    };
    const fill = resolvePaint(svg, cs.fill);
    const opacity = parseFloat(cs.opacity || '1') * parseFloat(el.getAttribute('fill-opacity') ?? '1');
    const overlay = opacity < 0.5 && !!fill && /^#(000000|ffffff)$/.test(fill.color);
    shapes.push({
      i, el, tag: el.tagName, ctm, fill,
      stroke: resolvePaint(svg, cs.stroke),
      strokeWidth: parseFloat(cs.strokeWidth || '0') || 0,
      opacity, box, overlay,
    });
  }
  const doc = { key, svg, shapes };
  docs.set(key, doc);
  return doc;
}

/** Contour d'une forme, en points de son repère local. */
function outline(s: Shape): [number, number][] {
  const el = s.el;
  if (s.tag === 'polygon' || s.tag === 'polyline') {
    const pts = (el as unknown as SVGPolygonElement).points;
    const out: [number, number][] = [];
    for (let k = 0; k < pts.numberOfItems; k++) out.push([pts.getItem(k).x, pts.getItem(k).y]);
    return out;
  }
  if (s.tag === 'rect' && !parseFloat(el.getAttribute('rx') ?? '0')) {
    const b = el.getBBox();
    return [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]];
  }
  const len = el.getTotalLength();
  const n = 240;
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const p = el.getPointAtLength((k / n) * len);
    out.push([p.x, p.y]);
  }
  return out;
}

interface Row { y: number; cx: number; rx: number }

/** Coupe la silhouette en tranches horizontales (repère local) : centre et demi-largeur. */
function rows(s: Shape, n = 40): Row[] {
  const poly = outline(s);
  const b = s.el.getBBox();
  const out: Row[] = [];
  const eps = Math.max(0.05, b.height * 0.004);
  for (let k = 0; k < n; k++) {
    // Tranches resserrées en haut et en bas (là où une silhouette ronde change vite).
    const t = (1 - Math.cos((Math.PI * k) / (n - 1))) / 2;
    const y = b.y + eps + (b.height - 2 * eps) * t;
    let x0 = Infinity;
    let x1 = -Infinity;
    for (let a = 0; a < poly.length; a++) {
      const [ax, ay] = poly[a];
      const [bx, by] = poly[(a + 1) % poly.length];
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
    }
    if (x1 > x0) out.push({ y, cx: (x0 + x1) / 2, rx: (x1 - x0) / 2 });
  }
  return out;
}

/** Point de la maquette (repère racine) à l'intérieur de la surface peinte d'une forme ? */
function contains(s: Shape, x: number, y: number): boolean {
  const p = new DOMPoint(x, y).matrixTransform(s.ctm.inverse());
  return s.el.isPointInFill(p);
}

/** Redessine une bouche souriante en trait neutre (règle : personne ne sourit). */
function neutralMouth(s: Shape): void {
  const el = s.el;
  if (el.tagName !== 'path' || el.getAttribute('data-neutral')) return;
  el.setAttribute('data-neutral', '1');
  const len = el.getTotalLength();
  const a = el.getPointAtLength(0);
  const m = el.getPointAtLength(len / 2);
  const filled = !!s.fill && s.fill.color !== 'transparent';
  const end = filled ? el.getPointAtLength(len * 0.33) : el.getPointAtLength(len);
  const sag = m.y - (a.y + end.y) / 2;
  if (!filled && sag < 1.5) return; // déjà neutre (trait droit, moue, ondulation)
  const b = el.getBBox();
  const y = filled ? b.y + b.height * 0.4 : (a.y + end.y) / 2 + sag * 0.35;
  const x0 = b.x + b.width * 0.08;
  const x1 = b.x + b.width * 0.92;
  el.setAttribute('d', `M${x0} ${y} L${x1} ${y}`);
  el.setAttribute('fill', 'none');
  if (filled) {
    el.setAttribute('stroke', '#1B1B1B');
    el.setAttribute('stroke-width', String(Math.max(3, b.height * 0.25)));
  }
  el.setAttribute('stroke-linecap', 'round');
}

// ---------------------------------------------------------------------------------------
// Matières
// ---------------------------------------------------------------------------------------

interface MatOpts {
  stripe?: { color: THREE.Color; period: number; width: number };
  /** Zone recolorée (cheveux à l'arrière du crâne), dans le repère de la pièce. */
  zone?: { color: THREE.Color; y: number; z: number };
  map?: THREE.Texture;
}

function lookColor(look: Look, css: string): THREE.Color {
  const c = faithful(css);
  if (look.dim) c.multiplyScalar(look.dim);
  return c;
}

/** Matière d'un trio (toon ou vinyle), avec rayures, zone de cheveux et lumière néon au besoin. */
function lookMaterial(look: Look, color: THREE.Color, o: MatOpts = {}): THREE.Material {
  const key = [
    'trio', look.id, color.getHexString(),
    o.stripe ? `s${o.stripe.color.getHexString()}${o.stripe.period}${o.stripe.width}` : '',
    o.zone ? `z${o.zone.color.getHexString()}${o.zone.y.toFixed(4)}${o.zone.z.toFixed(4)}` : '',
    o.map ? `m${o.map.uuid}` : '',
  ].join('|');
  return cachedMaterial(key, () => {
    const m: THREE.MeshToonMaterial | THREE.MeshPhysicalMaterial = look.shade === 'vinyl'
      ? new THREE.MeshPhysicalMaterial({
        color, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12,
        emissive: color.clone().multiplyScalar(0.12),
      })
      : new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(look.ramp) });
    // (le type TypeScript du matériau toon n'expose pas `flatShading`, le moteur le gère pourtant)
    if (look.flat) Object.assign(m, { flatShading: true });
    if (o.map) {
      m.map = o.map;
      m.color.set('#ffffff');
      if (look.dim) m.color.multiplyScalar(look.dim);
      if (m instanceof THREE.MeshPhysicalMaterial) m.emissive.set('#000000');
    }
    const rim = look.rim;
    if (o.stripe || o.zone || rim) {
      m.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
        let frag = '';
        let head = '\nvarying vec3 vObj;';
        if (o.stripe) {
          shader.uniforms.stripeColor = { value: o.stripe.color };
          shader.uniforms.stripePeriod = { value: o.stripe.period };
          shader.uniforms.stripeWidth = { value: o.stripe.width };
          head += '\nuniform vec3 stripeColor;\nuniform float stripePeriod;\nuniform float stripeWidth;';
          frag += `{
            float d = abs(fract(vObj.x / stripePeriod) - 0.5) * stripePeriod;
            float aa = fwidth(vObj.x) * 0.75;
            float k = 1.0 - smoothstep(stripeWidth * 0.5 - aa, stripeWidth * 0.5 + aa, d);
            k = mix(k, stripeWidth / stripePeriod, clamp(aa / stripePeriod * 2.0, 0.0, 1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, stripeColor, k);
          }`;
        }
        if (o.zone) {
          shader.uniforms.zoneColor = { value: o.zone.color };
          shader.uniforms.zoneY = { value: o.zone.y };
          shader.uniforms.zoneZ = { value: o.zone.z };
          head += '\nuniform vec3 zoneColor;\nuniform float zoneY;\nuniform float zoneZ;';
          frag += `{
            float aa = fwidth(vObj.y) + fwidth(vObj.z);
            float k = smoothstep(zoneY - aa, zoneY + aa, vObj.y) * (1.0 - smoothstep(zoneZ - aa, zoneZ + aa, vObj.z));
            diffuseColor.rgb = mix(diffuseColor.rgb, zoneColor, k);
          }`;
        }
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>${head}`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
        if (rim) {
          shader.uniforms.rimL = { value: new THREE.Color(rim[0]) };
          shader.uniforms.rimR = { value: new THREE.Color(rim[1]) };
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 rimL;\nuniform vec3 rimR;')
            .replace('#include <opaque_fragment>', `{
              // Néon : bord éclairé en rose à gauche de l'écran, en turquoise à droite.
              vec3 n = normalize(normal);
              float f = pow(1.0 - clamp(dot(n, normalize(vViewPosition)), 0.0, 1.0), 3.2);
              vec3 rc = mix(rimL, rimR, smoothstep(-0.2, 0.2, n.x));
              outgoingLight = mix(outgoingLight, rc, clamp(f * 1.15, 0.0, 0.85));
            }
            #include <opaque_fragment>`);
        }
      };
      m.customProgramCacheKey = () => `trio${o.stripe ? 's' : ''}${o.zone ? 'z' : ''}${rim ? 'r' : ''}${look.shade}`;
    }
    return m;
  });
}

function paintMaterial(look: Look, p: Paint | null, S: Space, extra: MatOpts = {}): THREE.Material {
  const base = lookColor(look, p && p.color !== 'transparent' ? p.color : '#808080');
  let stripe: MatOpts['stripe'];
  if (p?.stripe) {
    const [c, op] = p.stripe.color.split('|');
    const col = lookColor(look, c);
    stripe = {
      color: op ? base.clone().lerp(col, parseFloat(op)) : col,
      period: S.s(p.stripe.period),
      width: S.s(p.stripe.width),
    };
  }
  return lookMaterial(look, base, { ...extra, stripe });
}

// ---------------------------------------------------------------------------------------
// Repère maquette → mètres
// ---------------------------------------------------------------------------------------

/** `s` mètres par unité SVG ; `cx` = axe vertical du personnage ; `gy` = ordonnée du sol. */
class Space {
  constructor(readonly scale: number, readonly cx: number, readonly gy: number) {}
  x(v: number): number { return (v - this.cx) * this.scale; }
  y(v: number): number { return (this.gy - v) * this.scale; }
  s(v: number): number { return v * this.scale; }
}

/** Fabrique la fonction « point local d'une forme (unités SVG) → point dans le repère d'une pièce ». */
function mapper(S: Space, ctm: DOMMatrix, off: THREE.Vector3) {
  return (x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => {
    const rx = ctm.a * x + ctm.c * y + ctm.e;
    const ry = ctm.b * x + ctm.d * y + ctm.f;
    return out.set(S.x(rx) - off.x, S.y(ry) - off.y, S.s(z) - off.z);
  };
}
type Mapper = ReturnType<typeof mapper>;

// ---------------------------------------------------------------------------------------
// Géométries
// ---------------------------------------------------------------------------------------

/**
 * Silhouette tournée : chaque tranche devient un anneau elliptique (largeur = maquette,
 * profondeur = largeur × depth). Pas de couture : les normales restent lisses tout autour.
 */
function sweepGeometry(rs: Row[], o: { depth: number; seg: number; dz: number }, map: Mapper): THREE.BufferGeometry {
  const seg = o.seg;
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const top = rs[0];
  const bot = rs[rs.length - 1];
  const push = (x: number, y: number, z: number) => {
    map(x, y, z, v);
    pos.push(v.x, v.y, v.z);
    return pos.length / 3 - 1;
  };
  // Pôles : on ferme le haut et le bas un peu au-delà des tranches extrêmes.
  const pTop = push(top.cx, top.y - Math.min(top.rx, 1) * 0.15, o.dz);
  const ring0 = pos.length / 3;
  for (const r of rs) {
    for (let j = 0; j < seg; j++) {
      const a = (2 * Math.PI * (j + 0.5)) / seg;
      push(r.cx + r.rx * Math.sin(a), r.y, o.dz + r.rx * o.depth * Math.cos(a));
    }
  }
  const pBot = push(bot.cx, bot.y + Math.min(bot.rx, 1) * 0.15, o.dz);
  const at = (r: number, j: number) => ring0 + r * seg + (j % seg);
  for (let j = 0; j < seg; j++) idx.push(pTop, at(0, j), at(0, j + 1));
  for (let r = 0; r < rs.length - 1; r++) {
    for (let j = 0; j < seg; j++) {
      const a = at(r, j); const b = at(r, j + 1); const c = at(r + 1, j); const d = at(r + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  const last = rs.length - 1;
  for (let j = 0; j < seg; j++) idx.push(pBot, at(last, j + 1), at(last, j));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ellipsoïde dans le repère local d'une forme (bord de chapeau). */
function ellipsoidGeometry(cx: number, cy: number, rx: number, ry: number, rz: number, seg: number, map: Mapper): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg / 2)));
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    // y de la sphère vers le haut = y SVG vers le bas inversé.
    map(cx + p.getX(k) * rx, cy - p.getY(k) * ry, p.getZ(k) * rz, v);
    p.setXYZ(k, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Plaque découpée dans une silhouette (épaisseur en unités SVG), face avant à z = 0. */
function slabGeometry(s: Shape, thick: number, map: Mapper): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline(s).map(([x, y]) => new THREE.Vector2(x, -y)));
  const bevel = Math.min(thick * 0.35, 1.2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6,
  });
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    map(p.getX(k), -p.getY(k), p.getZ(k) - thick, v);
    p.setXYZ(k, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Baguettes le long des segments « M x y L x y » d'un trait. */
function rodGeometries(s: Shape, map: Mapper): THREE.BufferGeometry[] {
  const d = s.el.getAttribute('d') ?? '';
  const out: THREE.BufferGeometry[] = [];
  const re = /M\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*L\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g;
  let m: RegExpExecArray | null;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const r = (s.strokeWidth || 4) / 2;
  while ((m = re.exec(d))) {
    map(+m[1], +m[2], 0, a);
    map(+m[3], +m[4], 0, b);
    const len = a.distanceTo(b);
    const radius = map(r, 0, 0, new THREE.Vector3()).sub(map(0, 0, 0, new THREE.Vector3())).length();
    const g = new THREE.CylinderGeometry(radius, radius, len, 10);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
    out.push(g);
  }
  return out;
}

/** Segment de membre pendant sous son pivot (bouts arrondis centrés sur les articulations). */
function limbGeometry(r: number, len: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, seg);
  g.translate(0, -len / 2, 0);
  g.deleteAttribute('uv');
  return g;
}

// ---------------------------------------------------------------------------------------
// Décalcomanies peintes par le navigateur
// ---------------------------------------------------------------------------------------

const textures = new Map<string, THREE.CanvasTexture>();

/**
 * Peint un sous-ensemble des formes de la maquette (les autres sont masquées) dans une
 * texture, sur la zone `box`. Le dessin arrive un instant après (chargement de l'image) :
 * la texture se met à jour toute seule.
 */
function paintTexture(doc: SvgDoc, keep: number[], box: Box): THREE.CanvasTexture {
  const key = `${doc.key}|${keep.join(',')}|${box.x0.toFixed(1)},${box.y0.toFixed(1)},${box.x1.toFixed(1)},${box.y1.toFixed(1)}`;
  const cached = textures.get(key);
  if (cached) return cached;
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const px = Math.min(10, 1400 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.ceil(w * px));
  canvas.height = Math.max(4, Math.ceil(h * px));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textures.set(key, tex);

  const clone = doc.svg.cloneNode(true) as SVGSVGElement;
  const set = new Set(keep);
  for (const el of clone.querySelectorAll('[data-k]')) {
    if (!set.has(Number(el.getAttribute('data-k')))) el.setAttribute('display', 'none');
  }
  for (const el of clone.querySelectorAll('rect[width="100%"], use')) el.setAttribute('display', 'none');
  clone.setAttribute('viewBox', `${box.x0} ${box.y0} ${w} ${h}`);
  clone.setAttribute('width', String(canvas.width));
  clone.setAttribute('height', String(canvas.height));
  clone.setAttribute('preserveAspectRatio', 'none');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  const img = new Image();
  img.onload = () => {
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    tex.needsUpdate = true;
    URL.revokeObjectURL(url);
  };
  img.src = url;
  return tex;
}

// ---------------------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------------------

interface LimbInfo {
  shape: Shape;
  /** Épaule / hanche et poignet / cheville, en unités SVG. */
  topX: number; topY: number; botX: number; botY: number;
  width: number;
  /** Longueur dessinée. */
  len: number;
  /** Membre dessiné plié (trait courbe) : on le reconstruit pendant. */
  posed: boolean;
  paint: Paint | null;
}

function limbInfo(s: Shape): LimbInfo {
  const strokeOnly = !s.fill || s.fill.color === 'transparent';
  if (strokeOnly) {
    const len = s.el.getTotalLength();
    const a = s.el.getPointAtLength(0).matrixTransform(s.ctm);
    const b = s.el.getPointAtLength(len).matrixTransform(s.ctm);
    return { shape: s, topX: a.x, topY: a.y, botX: b.x, botY: b.y, width: s.strokeWidth, len, posed: true, paint: s.stroke };
  }
  const rs = rows(s, 24);
  const q = (t: number) => rs[Math.round(t * (rs.length - 1))];
  const width = q(0.25).rx + q(0.75).rx;
  const top = rs[0];
  const bot = rs[rs.length - 1];
  const p0 = new DOMPoint(top.cx, top.y).matrixTransform(s.ctm);
  const p1 = new DOMPoint(bot.cx, bot.y).matrixTransform(s.ctm);
  const topY = p0.y + width / 2;
  const botY = p1.y - width / 2;
  return { shape: s, topX: p0.x, topY, botX: p1.x, botY, width, len: Math.max(1, botY - topY), posed: false, paint: s.fill };
}

const center = (b: Box) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as const;
const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);

/** Hauteur (unités SVG) du haut du chapeau et du sol d'une maquette, pour l'échelle du trio. */
export function svgExtent(doc: SvgDoc, spec: CharSpec): { top: number; ground: number } {
  const ground = Math.max(...spec.shoes.map((i) => doc.shapes[i].box.y1));
  const top = Math.min(...spec.vols.map((v) => doc.shapes[v.i].box.y0));
  return { top, ground };
}

/**
 * Construit un personnage à partir de sa maquette et de sa fiche.
 * `scale` = mètres par unité SVG (commun aux trois personnages d'un trio).
 */
export function buildFromSvg(doc: SvgDoc, spec: CharSpec, look: Look, scale: number): CharacterRig {
  const sh = doc.shapes;
  const skip = new Set(spec.skip ?? []);
  if (spec.mouth !== undefined) neutralMouth(sh[spec.mouth]);

  // ---------- Membres et mesures du squelette ----------
  const byX = (a: LimbInfo, b: LimbInfo) => a.topX - b.topX;
  const legs = spec.legs.map((i) => limbInfo(sh[i])).sort(byX);
  const arms = spec.arms.map((i) => limbInfo(sh[i])).sort(byX);
  const shoes = spec.shoes.map((i) => sh[i]).sort((a, b) => center(a.box)[0] - center(b.box)[0]);
  const axis = (legs[0].topX + legs[1].topX) / 2;
  const ground = Math.max(...shoes.map((s) => s.box.y1));
  const S = new Space(scale, axis, ground);

  // Cheville : bas du segment dessiné, ou (jambe pliée) un peu au-dessus du centre de la chaussure.
  const ankle = (l: LimbInfo, shoe: Shape) => (l.posed ? center(shoe.box)[1] - (shoe.box.y1 - shoe.box.y0) * 0.2 : l.botY);
  const hipSvg = (legs[0].topY + legs[1].topY) / 2;
  const legLen = (ankle(legs[0], shoes[0]) - legs[0].topY + ankle(legs[1], shoes[1]) - legs[1].topY) / 2;
  const shoulderSvg = (arms[0].topY + arms[1].topY) / 2;
  const armLen = Math.max(arms[0].len, arms[1].len) * (arms[0].posed ? 0.92 : 1);

  const headVols = spec.vols.filter((v) => v.on === 'head' && (v.kind ?? 'sweep') === 'sweep');
  const headMain = headVols.reduce((a, b) => (area(sh[b.i].box) > area(sh[a.i].box) ? b : a));
  const headBox = sh[headMain.i].box;
  const hatVols = spec.vols.filter((v) => v.on === 'hat');
  const brim = hatVols.find((v) => v.kind === 'disc');
  const hatPivot = brim ? center(sh[brim.i].box)[1] : hatVols.length ? Math.max(...hatVols.map((v) => sh[v.i].box.y1)) : headBox.y0;
  const eyeSvg = spec.eyes ? (center(sh[spec.eyes[0]].box)[1] + center(sh[spec.eyes[1]].box)[1]) / 2 : (headBox.y0 + headBox.y1) / 2;

  const hipY = S.y(hipSvg);
  const headWorldY = S.y(headBox.y1);
  const rig = createRig({
    hipY,
    hipX: S.s((legs[1].topX - legs[0].topX) / 2),
    thigh: S.s(legLen / 2),
    shin: S.s(legLen / 2),
    shoulderX: S.s((arms[1].topX - arms[0].topX) / 2),
    shoulderY: S.y(shoulderSvg) - hipY,
    upperArm: S.s(armLen / 2),
    forearm: S.s(armLen / 2),
    neckY: headWorldY - hipY,
    hatY: S.y(hatPivot) - headWorldY,
    eyeY: S.y(eyeSvg),
  }, look.ink > 0 ? 'ink' : 'none', spec.traits);
  rig.root.updateMatrixWorld(true);
  const worldOf = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const pieceOf: Record<Piece, THREE.Object3D> = { torso: rig.torso, head: rig.head, hat: rig.hat };

  const used = new Set<number>([...spec.legs, ...spec.arms, ...spec.shoes, ...spec.hands]);
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---------- Bras et jambes pendants ----------
  const limb = (l: LimbInfo, upper: THREE.Object3D, lower: THREE.Object3D, half: number) => {
    const mat = paintMaterial(look, l.paint, S);
    const r = S.s(l.width / 2);
    add(upper, limbGeometry(r, S.s(half), Math.max(8, look.seg >= 16 ? 16 : look.seg)), mat);
    add(lower, limbGeometry(r, S.s(half), Math.max(8, look.seg >= 16 ? 16 : look.seg)), mat);
  };
  limb(legs[0], rig.legL, rig.kneeL, legLen / 2);
  limb(legs[1], rig.legR, rig.kneeR, legLen / 2);
  limb(arms[0], rig.armL, rig.elbowL, armLen / 2);
  limb(arms[1], rig.armR, rig.elbowR, armLen / 2);

  // ---------- Volumes ----------
  /** Forme → maillage, avec ses tranches (pour les anneaux qui l'épousent). */
  const meshes = new Map<number, { mesh: THREE.Mesh; rows?: Row[]; depth: number; dz: number; piece: THREE.Object3D }>();
  const seg = look.seg;

  const sweepMesh = (s: Shape, parent: THREE.Object3D, depth: number, dz: number, mat: THREE.Material, rs = rows(s), off = worldOf(parent)) => {
    const g = sweepGeometry(rs, { depth, seg, dz }, mapper(S, s.ctm, off));
    const mesh = add(parent, g, mat);
    meshes.set(s.i, { mesh, rows: rs, depth, dz, piece: parent });
    return mesh;
  };

  // Chaussures (accrochées aux pieds) : plus longues vers l'avant.
  shoes.forEach((s, k) => {
    const foot = k === 0 ? rig.footL : rig.footR;
    const l = legs[k];
    // Repère du pied = cheville dessinée ; jambe pliée sur la maquette : chaussure recentrée dessous.
    const off = new THREE.Vector3(S.x(l.posed ? center(s.box)[0] : l.botX), S.y(ankle(l, s)), 0);
    const w = s.box.x1 - s.box.x0;
    const g = sweepGeometry(rows(s), { depth: 1.5, seg, dz: w * 0.18 }, mapper(S, s.ctm, off));
    meshes.set(s.i, { mesh: add(foot, g, paintMaterial(look, s.fill, S)), depth: 1.5, dz: 0, piece: foot });
  });

  // Mains : au bout du bras, à la place dessinée (ou juste sous le poignet si le bras est plié).
  const handShapes = spec.hands.map((i) => sh[i]);
  for (const s of handShapes) {
    const [hx] = center(s.box);
    const left = hx < axis;
    const arm = left ? arms[0] : arms[1];
    const hand = left ? rig.handL : rig.handR;
    // Repère de la main = poignet dessiné ; bras plié sur la maquette : main juste sous le poignet.
    const [cx, cy] = center(s.box);
    // (la main qui tient un objet est aussi recentrée : l'objet se place par rapport à elle)
    const off = arm.posed || s.i === spec.held?.anchor
      ? new THREE.Vector3(S.x(cx), S.y(cy) + S.s((s.box.y1 - s.box.y0) * 0.3), 0)
      : new THREE.Vector3(S.x(arm.botX), S.y(arm.botY), 0);
    const g = sweepGeometry(rows(s), { depth: 0.85, seg, dz: 0 }, mapper(S, s.ctm, off));
    meshes.set(s.i, { mesh: add(hand, g, paintMaterial(look, s.fill, S)), depth: 0.85, dz: 0, piece: hand });
  }

  // Volumes tournés et bords de chapeau (dans l'ordre : un anneau vient après le volume qu'il épouse).
  const later: VolSpec[] = [];
  for (const v of spec.vols) {
    const s = sh[v.i];
    used.add(v.i);
    const parent = pieceOf[v.on];
    const kind = v.kind ?? 'sweep';
    if (kind === 'slab' || kind === 'rod') { later.push(v); continue; }
    const mat = paintMaterial(look, s.fill, S);
    if (kind === 'disc') {
      const b = s.el.getBBox();
      const g = ellipsoidGeometry(b.x + b.width / 2, b.y + b.height / 2, b.width / 2, (b.height / 2) * 0.45, (b.width / 2) * (v.depth ?? 0.92), seg, mapper(S, s.ctm, worldOf(parent)));
      meshes.set(v.i, { mesh: add(parent, g, mat), depth: v.depth ?? 0.92, dz: 0, piece: parent });
      continue;
    }
    if (v.wrap !== undefined) {
      // Anneau (ceinture, ruban) : épouse le volume porteur, un peu plus large que lui.
      const host = meshes.get(v.wrap);
      const own = rows(s, 12);
      const hr = host?.rows ?? [];
      const at = (y: number): Row | null => {
        for (let k = 0; k < hr.length - 1; k++) {
          if (hr[k].y <= y && hr[k + 1].y >= y) {
            const t = (y - hr[k].y) / Math.max(1e-6, hr[k + 1].y - hr[k].y);
            return { y, cx: hr[k].cx + (hr[k + 1].cx - hr[k].cx) * t, rx: hr[k].rx + (hr[k + 1].rx - hr[k].rx) * t };
          }
        }
        return null;
      };
      const rs = own.map((r) => {
        const h = at(r.y);
        return h ? { y: r.y, cx: h.cx, rx: Math.max(r.rx, h.rx) * 1.035 } : r;
      });
      sweepMesh(s, parent, host?.depth ?? v.depth ?? 0.7, host?.dz ?? 0, mat, rs);
      continue;
    }
    sweepMesh(s, parent, v.depth ?? 0.85, v.dz ?? 0, mat);
  }

  /** Avant de la surface d'une pièce à (x, y) monde, en pose de repos. */
  const frontZ = (parent: THREE.Object3D, x: number, y: number): number => {
    const targets = [...meshes.values()].filter((m) => m.piece === parent).map((m) => m.mesh);
    if (!targets.length) return 0;
    rig.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObjects(targets, false)[0];
    if (hit) return hit.point.z;
    // Hors de la silhouette (col qui dépasse, outil qui pend) : on cherche la surface la plus
    // proche en se rapprochant du centre de la pièce.
    const b = new THREE.Box3();
    for (const t of targets) b.expandByObject(t);
    const c = b.getCenter(new THREE.Vector3());
    for (let k = 1; k <= 24; k++) {
      const t = k / 24;
      ray.set(new THREE.Vector3(x + (c.x - x) * t, y + (c.y - y) * t, 10), new THREE.Vector3(0, 0, -1));
      const h = ray.intersectObjects(targets, false)[0];
      if (h) return h.point.z;
    }
    return b.max.z;
  };

  // Plaques (col relevé, outils) et baguettes, posées sur la surface avant.
  for (const v of later) {
    const s = sh[v.i];
    const parent = pieceOf[v.on];
    const off = worldOf(parent);
    const [cx, cy] = center(s.box);
    const z = frontZ(parent, S.x(cx), S.y(cy)) - off.z;
    if (v.kind === 'rod') {
      for (const g of rodGeometries(s, mapper(S, s.ctm, off))) {
        const mesh = add(parent, g, paintMaterial(look, s.stroke, S));
        mesh.position.z = z;
      }
      continue;
    }
    const thick = v.thick ?? 3;
    const mesh = add(parent, slabGeometry(s, thick, mapper(S, s.ctm, off)), paintMaterial(look, s.fill, S));
    mesh.position.z = z + S.s(thick * 0.6);
    meshes.set(v.i, { mesh, depth: 1, dz: 0, piece: parent });
  }

  // ---------- Objet tenu en main ----------
  if (spec.held) {
    const hd = spec.held;
    const hand = hd.hand === 'L' ? rig.handL : rig.handR;
    const anchorShape = sh[hd.anchor];
    const handMesh = meshes.get(hd.anchor)?.mesh;
    const grip = new THREE.Group();
    grip.name = 'objet-tenu';
    if (handMesh) {
      handMesh.geometry.computeBoundingBox();
      handMesh.geometry.boundingBox!.getCenter(grip.position);
    }
    // Tasse : l'avant-bras est tenu à l'horizontale, on redresse l'objet. Clé : pointée devant.
    grip.rotation.x = hd.rot ?? (spec.traits?.holdCup ? 1.45 : 0);
    hand.add(grip);
    const [ax, ay] = center(anchorShape.box);
    const anchorWorld = new THREE.Vector3(S.x(ax), S.y(ay), 0);
    for (const i of hd.i) {
      used.add(i);
      const s = sh[i];
      const strokeOnly = !s.fill || s.fill.color === 'transparent';
      if (strokeOnly) {
        for (const g of rodGeometries(s, mapper(S, s.ctm, anchorWorld))) add(grip, g, paintMaterial(look, s.stroke, S));
      } else if (hd.slab?.includes(i)) {
        const thick = Math.min(s.box.x1 - s.box.x0, s.box.y1 - s.box.y0) * 0.6;
        const mesh = add(grip, slabGeometry(s, thick, mapper(S, s.ctm, anchorWorld)), paintMaterial(look, s.fill, S));
        mesh.position.z = S.s(thick / 2);
        meshes.set(i, { mesh, depth: 1, dz: 0, piece: grip });
      } else {
        // Construit autour de la main dessinée : la poignée est au centre de la main du jeu.
        sweepMesh(s, grip, 0.9, 0, paintMaterial(look, s.fill, S), rows(s, 16), anchorWorld);
      }
    }
  }

  // ---------- Matières spéciales : rayures posées sur un dégradé, cheveux à l'arrière du crâne ----------
  for (const s of sh) {
    if (used.has(s.i) || skip.has(s.i) || !s.fill?.stripe || s.fill.color !== 'transparent') continue;
    // Motif sans fond, posé sur un volume de même taille : le volume devient rayé.
    for (const [i, m] of meshes) {
      const b = sh[i].box;
      if (Math.abs(b.x0 - s.box.x0) + Math.abs(b.y0 - s.box.y0) + Math.abs(b.x1 - s.box.x1) + Math.abs(b.y1 - s.box.y1) < 2) {
        m.mesh.material = paintMaterial(look, { color: sh[i].fill?.color ?? '#808080', stripe: s.fill.stripe }, S);
        used.add(s.i);
      }
    }
  }
  const headMesh = meshes.get(headMain.i)!.mesh;
  if (spec.hair !== undefined) {
    const hs = typeof spec.hair === 'number' ? sh[spec.hair] : null;
    const color = hs ? hs.fill?.color ?? '#333' : (spec.hair as { color: string }).color;
    const y = hs ? hs.box.y1 - (hs.box.y1 - hs.box.y0) * 0.15 : (spec.hair as { y: number }).y;
    const headOff = worldOf(rig.head);
    headMesh.material = paintMaterial(look, sh[headMain.i].fill, S, {
      zone: { color: lookColor(look, color), y: S.y(y) - headOff.y, z: 0.004 },
    });
  }

  // ---------- Décalcomanies : chaque détail va sur le volume qui le porte ----------
  const vols = [...meshes.keys()].sort((a, b) => a - b);
  const eyeSets: number[][] = [];
  if (spec.eyes) {
    for (const e of spec.eyes) {
      const eb = sh[e].box;
      const set = [e];
      for (const s of sh) {
        if (s.i <= e || used.has(s.i) || skip.has(s.i) || s.overlay) continue;
        const [cx, cy] = center(s.box);
        if (cx >= eb.x0 - 1 && cx <= eb.x1 + 1 && cy >= eb.y0 - 1 && cy <= eb.y1 + 1 && s.box.x1 - s.box.x0 < (eb.x1 - eb.x0) * 2.2) set.push(s.i);
      }
      set.forEach((i) => used.add(i));
      eyeSets.push(set);
    }
  }
  const onVolume = new Map<number, number[]>();
  for (const s of sh) {
    if (used.has(s.i) || skip.has(s.i) || s.overlay) continue;
    const [cx, cy] = center(s.box);
    // Le volume peint juste avant ce détail et qui le contient.
    let target = -1;
    for (const v of vols) if (v < s.i && contains(sh[v], cx, cy)) target = v;
    if (target < 0) continue;
    if (!onVolume.has(target)) onVolume.set(target, []);
    onVolume.get(target)!.push(s.i);
  }
  rig.root.updateMatrixWorld(true);
  const decalOn = (target: number, keep: number[], eye: boolean) => {
    const m = meshes.get(target)!;
    const pad = 1.5;
    const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const i of keep) {
      const b = sh[i].box;
      const sw = sh[i].stroke ? sh[i].strokeWidth / 2 : 0;
      box.x0 = Math.min(box.x0, b.x0 - sw - pad); box.y0 = Math.min(box.y0, b.y0 - sw - pad);
      box.x1 = Math.max(box.x1, b.x1 + sw + pad); box.y1 = Math.max(box.y1, b.y1 + sw + pad);
    }
    const tex = paintTexture(doc, keep, box);
    const bounds = new THREE.Box3().setFromObject(m.mesh, true);
    const c = bounds.getCenter(new THREE.Vector3());
    const depth = (bounds.max.z - c.z) * 2.05;
    const pos = new THREE.Vector3(S.x((box.x0 + box.x1) / 2), S.y((box.y0 + box.y1) / 2), bounds.max.z);
    const size = new THREE.Vector3(S.s(box.x1 - box.x0), S.s(box.y1 - box.y0), Math.max(depth, 0.02));
    const g = new DecalGeometry(m.mesh, pos, new THREE.Euler(), size);
    g.applyMatrix4(m.piece.matrixWorld.clone().invert());
    const mat = cachedMaterial(`trio-decal|${look.id}|${tex.uuid}|${eye}`, () => {
      const dm = lookMaterial(look, new THREE.Color('#ffffff'), { map: tex }).clone();
      dm.transparent = false;
      dm.alphaTest = 0.5;
      dm.polygonOffset = true;
      dm.polygonOffsetFactor = eye ? -6 : -4;
      dm.polygonOffsetUnits = eye ? -6 : -4;
      return dm;
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData.decal = true;
    m.piece.add(mesh);
    return mesh;
  };
  for (const [target, keep] of onVolume) decalOn(target, keep, false);
  for (const set of eyeSets) {
    const [cx, cy] = center(sh[set[0]].box);
    let target = -1;
    for (const v of vols) if (v < set[0] && contains(sh[v], cx, cy)) target = v;
    if (target < 0) target = headMain.i;
    const eye = decalOn(target, set, true);
    eye.renderOrder = 2;
    rig.eyes.push(pivotAtCenter(eye));
  }

  if (look.ink > 0) inkOutline(rig.root, S.s(look.ink), look.inkColor ?? '#1B1B1B');
  return rig;
}
