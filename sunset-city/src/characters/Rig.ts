import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Squelette commun à TOUS les styles de personnages.
 *
 * Chaque style construit ses formes (boîtes, facettes, capsules…) et les accroche à ces
 * pièces nommées. Les animations (marche, course, saut, accroupi, pose…) ne touchent qu'aux
 * pièces : elles marchent donc avec tous les styles sans être refaites.
 *
 *   root ─ body (écrasement à l'atterrissage)
 *           └ hips (bassin, hauteur dims.hipY)
 *               ├ legL / legR ─ kneeL / kneeR ─ footL / footR
 *               └ torso ─ armL / armR ─ elbowL / elbowR ─ handL / handR
 *                       └ head ─ hat
 *
 * Un style qui n'a pas une pièce (le minimaliste flottant n'a ni bras ni jambes) la laisse
 * simplement vide : la main flotte au bout d'un bras invisible.
 *
 * Repère : le personnage regarde vers +Z, Y vers le haut ; son côté « gauche » (L) est en X négatif.
 */

/** Pièces publiques du squelette (noms imposés par le game design). */
export const PIECE_NAMES = [
  'root', 'torso', 'head', 'hat', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR',
] as const;

/** Mesures du squelette, en mètres. */
export interface RigDims {
  /** Hauteur du pivot des hanches, debout. */
  hipY: number;
  /** Écart de chaque jambe par rapport au centre. */
  hipX: number;
  /** Hanche → genou, genou → cheville. */
  thigh: number;
  shin: number;
  /** Épaule par rapport au pivot du torse (= hanches). */
  shoulderX: number;
  shoulderY: number;
  /** Épaule → coude, coude → poignet. */
  upperArm: number;
  forearm: number;
  /** Pivot de la tête (base du cou) par rapport au torse. */
  neckY: number;
  /** Pivot du chapeau par rapport à la tête. */
  hatY: number;
  /** Hauteur des yeux, debout (sert à la caméra). */
  eyeY: number;
}

/**
 * Contours :
 *  - `none` = aucun (style en aplats) ;
 *  - `post` = contour cartoon du moteur de rendu (passe d'image) ;
 *  - `ink`  = trait d'encre dessiné par le personnage lui-même (coque inversée, voir `inkOutline`),
 *             d'épaisseur fixe comme sur la maquette. Le contour du moteur est alors coupé pour lui.
 */
export type OutlineMode = 'none' | 'post' | 'ink';

/** Petits traits de caractère qui nuancent l'animation commune selon le style. */
export interface AnimTraits {
  /** Main gauche dans la poche en marchant tranquillement. */
  pocketHand: boolean;
  /** Amplitude du déhanché (0 = raide, 1 = chaloupé). */
  swagger: number;
  /** Côté de la main dans la poche (L = gauche du personnage, R = droite). */
  pocketSide: 'L' | 'R';
  /** La main reste dans la poche même à l'arrêt (silhouette de la maquette). */
  alwaysPocket: boolean;
  /** Le personnage porte un chapeau (sinon : pas de geste « ajuster le chapeau »). */
  hat: boolean;
  /** Tient une tasse de café dans la main droite (avant-bras à l'horizontale). */
  holdCup: boolean;
  /** Pas de « pose de référence » à l'arrêt (gardes : ils restent droits, au garde-à-vous). */
  noReferencePose: boolean;
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hat: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  footL: THREE.Group;
  footR: THREE.Group;
  dims: RigDims;
  /** Yeux (gauche, droit) : on écrase leur échelle Y pour cligner. Vide si le style n'en a pas. */
  eyes: THREE.Object3D[];
  outline: OutlineMode;
  traits: AnimTraits;
}

const group = (name: string, parent?: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
};

/** Crée le squelette vide, aux bonnes mesures. Le style y accroche ensuite ses formes. */
export function createRig(
  dims: RigDims,
  outline: OutlineMode,
  traits: Partial<AnimTraits> = {},
): CharacterRig {
  const root = group('root');
  const body = group('body', root);
  const hips = group('hips', body, 0, dims.hipY);
  const legL = group('legL', hips, -dims.hipX);
  const legR = group('legR', hips, dims.hipX);
  const kneeL = group('kneeL', legL, 0, -dims.thigh);
  const kneeR = group('kneeR', legR, 0, -dims.thigh);
  const footL = group('footL', kneeL, 0, -dims.shin);
  const footR = group('footR', kneeR, 0, -dims.shin);
  const torso = group('torso', hips);
  const armL = group('armL', torso, -dims.shoulderX, dims.shoulderY);
  const armR = group('armR', torso, dims.shoulderX, dims.shoulderY);
  const elbowL = group('elbowL', armL, 0, -dims.upperArm);
  const elbowR = group('elbowR', armR, 0, -dims.upperArm);
  const handL = group('handL', elbowL, 0, -dims.forearm);
  const handR = group('handR', elbowR, 0, -dims.forearm);
  const head = group('head', torso, 0, dims.neckY);
  const hat = group('hat', head, 0, dims.hatY);
  return {
    root, body, hips, torso, head, hat, armL, armR, elbowL, elbowR, handL, handR,
    legL, legR, kneeL, kneeR, footL, footR,
    dims, eyes: [], outline,
    traits: { pocketHand: true, swagger: 1, pocketSide: 'L', alwaysPocket: false, hat: true, holdCup: false, noReferencePose: false, ...traits },
  };
}

// ---------------------------------------------------------------------------------------
// Passage des coordonnées des maquettes SVG (viewBox 200 × 300) aux mètres du jeu.
// ---------------------------------------------------------------------------------------

/**
 * Repère d'une maquette : `scale` mètres par unité SVG, `groundY` = ordonnée SVG du sol
 * (sous les chaussures). L'axe X du SVG est centré sur 100.
 */
export class SvgSpace {
  constructor(readonly scale: number, readonly groundY: number) {}
  /** Abscisse SVG → X du jeu. */
  x(v: number): number {
    return (v - 100) * this.scale;
  }
  /** Ordonnée SVG → hauteur au-dessus du sol. */
  y(v: number): number {
    return (this.groundY - v) * this.scale;
  }
  /** Longueur SVG → mètres. */
  s(v: number): number {
    return v * this.scale;
  }
}

// ---------------------------------------------------------------------------------------
// Matériaux partagés (cache) : un style reconstruit pour l'aperçu réutilise les mêmes.
// ---------------------------------------------------------------------------------------

const gradients = new Map<string, THREE.DataTexture>();

/** Rampe d'éclairage toon à N paliers (ex. [140, 255] = 2 tons). */
export function toonRamp(steps: number[]): THREE.DataTexture {
  const key = steps.join(',');
  let tex = gradients.get(key);
  if (!tex) {
    tex = new THREE.DataTexture(new Uint8Array(steps), steps.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    gradients.set(key, tex);
  }
  return tex;
}

const materials = new Map<string, THREE.Material>();

/** Renvoie un matériau du cache, ou le crée avec `make`. */
export function cachedMaterial<T extends THREE.Material>(key: string, make: () => T): T {
  let m = materials.get(key);
  if (!m) {
    m = make();
    materials.set(key, m);
  }
  return m as T;
}

/**
 * Couleur « fidèle à la maquette ». Le jeu utilise le tone mapping Neutral, dont le « pied »
 * retire une petite valeur à tous les canaux des couleurs sombres : un bleu nuit en ressort
 * plus saturé (le rouge et le vert s'écrasent). On compense en sens inverse pour retrouver
 * la teinte du SVG sur la face éclairée.
 */
export function faithful(color: THREE.ColorRepresentation): THREE.Color {
  const c = new THREE.Color(color); // linéaire
  const m = Math.min(c.r, c.g, c.b);
  // Neutral : canal_sortie = canal - x + 6,25·x² (x = canal minimal, si x < 0,08), sinon - 0,04.
  const x = m < 0.04 ? Math.sqrt(m / 6.25) : m + 0.04;
  const lift = m < 0.04 ? x - m : 0.04;
  return new THREE.Color(Math.min(1, c.r + lift), Math.min(1, c.g + lift), Math.min(1, c.b + lift));
}

/** Toon à 2 tons (ombre tranchée) ; `flat` = facettes visibles (low-poly). */
export function toon2(color: THREE.ColorRepresentation, flat = false): THREE.MeshToonMaterial {
  const c = faithful(color);
  return cachedMaterial(`toon2|${c.getHexString()}|${flat}`, () => toonWith({ color: c }, flat));
}

/**
 * Matériau toon 2 tons avec options (texture…). `flat` = facettes : le moteur le gère pour
 * le toon, mais le type TypeScript de MeshToonMaterial n'expose pas `flatShading`.
 */
export function toonWith(params: THREE.MeshToonMaterialParameters, flat = false): THREE.MeshToonMaterial {
  // Ombre à 35 % de la lumière directe : la face à l'ombre est nettement plus foncée, comme sur les maquettes.
  const m = new THREE.MeshToonMaterial({ gradientMap: toonRamp([90, 255]), ...params });
  if (flat) Object.assign(m, { flatShading: true });
  return m;
}

/** Matériau lisse et doux (aplats dégradés, petit reflet). */
export function soft(color: THREE.ColorRepresentation, roughness = 0.55): THREE.MeshStandardMaterial {
  const c = faithful(color);
  // Une petite lueur propre (émissive) adoucit la face à l'ombre, comme les dégradés des maquettes.
  return cachedMaterial(`soft|${c.getHexString()}|${roughness}`, () => new THREE.MeshStandardMaterial({
    color: c,
    roughness,
    metalness: 0,
    emissive: c.clone().multiplyScalar(0.22),
  }));
}

/** Ajoute un maillage à une pièce (ombres portées activées). */
export function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------------------
// Décalcomanies : dessiner un détail plat (visage, plastron, cravate) directement sur un
// volume courbe ou à facettes, en recopiant les tracés de la maquette SVG.
// ---------------------------------------------------------------------------------------

/** Dessin d'une décalcomanie, dans les coordonnées de la maquette SVG. */
export type SvgDraw = (ctx: CanvasRenderingContext2D) => void;

/** Petits raccourcis pour recopier des formes SVG dans un canvas. */
export const draw = {
  poly(ctx: CanvasRenderingContext2D, color: string, pts: number[]): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  },
  path(ctx: CanvasRenderingContext2D, color: string, d: string): void {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(d));
  },
  line(ctx: CanvasRenderingContext2D, color: string, width: number, d: string): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(d));
  },
  ellipse(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  },
};

const decalTextures = new Map<string, THREE.CanvasTexture>();

/** Met à jour les matrices monde de tout le personnage (depuis sa racine). */
function updateWorld(obj: THREE.Object3D): void {
  let top = obj;
  while (top.parent) top = top.parent;
  top.updateMatrixWorld(true);
}

/**
 * Projette un dessin sur la face avant d'un volume.
 *  - `box` = zone de la maquette [x0, y0, x1, y1] (unités SVG) à projeter ;
 *  - le résultat est rattaché à `parent` (la pièce qui porte le volume) et suit ses animations.
 *
 * À appeler pendant la construction, quand le personnage est en pose de repos à l'origine.
 */
export function decal(opts: {
  key: string;
  target: THREE.Mesh;
  parent: THREE.Object3D;
  space: SvgSpace;
  box: [number, number, number, number];
  paint: SvgDraw;
  /** Fabrique le matériau à partir de la texture (toon à facettes, lisse…). */
  material: (map: THREE.Texture) => THREE.Material;
  /** Profondeur de projection en mètres (défaut : moitié avant du volume). */
  depth?: number;
}): THREE.Mesh {
  const { target, parent, space, box } = opts;
  const [x0, y0, x1, y1] = box;
  const PX = 10; // pixels par unité SVG

  let tex = decalTextures.get(opts.key);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((x1 - x0) * PX);
    canvas.height = Math.ceil((y1 - y0) * PX);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PX, PX);
    ctx.translate(-x0, -y0);
    opts.paint(ctx);
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    decalTextures.set(opts.key, tex);
  }

  // Le projecteur est placé devant le volume et regarde vers -Z.
  updateWorld(target);
  const bounds = new THREE.Box3().setFromObject(target);
  const center = bounds.getCenter(new THREE.Vector3());
  const depth = opts.depth ?? (bounds.max.z - center.z) * 2;
  const pos = new THREE.Vector3(space.x((x0 + x1) / 2), space.y((y0 + y1) / 2), bounds.max.z);
  const size = new THREE.Vector3(space.s(x1 - x0), space.s(y1 - y0), depth);
  const geo = new DecalGeometry(target, pos, new THREE.Euler(), size);
  // Géométrie produite en coordonnées monde → on la ramène dans le repère de la pièce.
  geo.applyMatrix4(parent.matrixWorld.clone().invert());

  const mat = cachedMaterial(`decal|${opts.key}`, () => {
    const m = opts.material(tex!);
    m.transparent = false;
    m.alphaTest = 0.5;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -4;
    m.polygonOffsetUnits = -4;
    return m;
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.decal = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Regroupe un maillage sous un pivot placé à son centre : on peut alors l'écraser
 * (clignement d'un œil) sans qu'il glisse.
 */
export function pivotAtCenter(mesh: THREE.Mesh): THREE.Group {
  mesh.geometry.computeBoundingBox();
  const c = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.position.copy(mesh.position).add(c);
  mesh.parent?.add(pivot);
  mesh.geometry.translate(-c.x, -c.y, -c.z);
  mesh.position.set(0, 0, 0);
  pivot.add(mesh);
  return pivot;
}

/** Point de la surface avant d'un maillage à (x, y) monde (pose de repos), et sa normale. */
export function surfaceAt(target: THREE.Mesh, x: number, y: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
  updateWorld(target);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(target, false)[0];
  if (!hit || !hit.face) return null;
  const normal = hit.face.normal.clone().transformDirection(target.matrixWorld);
  return { point: hit.point, normal };
}

/** Convertit un point monde (pose de repos) dans le repère d'une pièce. */
export function toLocal(parent: THREE.Object3D, p: THREE.Vector3): THREE.Vector3 {
  updateWorld(parent);
  return parent.worldToLocal(p.clone());
}

// ---------------------------------------------------------------------------------------
// Rayure tennis (costume de Johnny) et trait d'encre (styles avec contour).
// ---------------------------------------------------------------------------------------

/**
 * Toon 2 tons rayé : fines rayures verticales claires sur le fond, comme le motif
 * `pattern` des maquettes. Les rayures sont calculées dans le repère du volume (axe X),
 * donc elles suivent les bras et les jambes quand ils bougent. `period` et `width` en mètres.
 */
export function pinstripe(base: string, stripe: string, period: number, width: number, flat = false): THREE.MeshToonMaterial {
  const b = faithful(base);
  const st = faithful(stripe);
  return cachedMaterial(`pin|${b.getHexString()}|${st.getHexString()}|${period}|${width}|${flat}`, () => {
    const m = toonWith({ color: b }, flat);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.stripeColor = { value: st };
      shader.uniforms.stripePeriod = { value: period };
      shader.uniforms.stripeWidth = { value: width };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vStripeX;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStripeX = position.x;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vStripeX;\nuniform vec3 stripeColor;\nuniform float stripePeriod;\nuniform float stripeWidth;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // Distance au centre de la rayure la plus proche, adoucie au pixel près (pas de scintillement).
            float d = abs(fract(vStripeX / stripePeriod) - 0.5) * stripePeriod;
            float aa = fwidth(vStripeX) * 0.75;
            float k = 1.0 - smoothstep(stripeWidth * 0.5 - aa, stripeWidth * 0.5 + aa, d);
            // Au loin les rayures se fondent dans le fond (moyenne des deux couleurs).
            float fade = clamp(aa / stripePeriod * 2.0, 0.0, 1.0);
            k = mix(k, stripeWidth / stripePeriod, fade);
            diffuseColor.rgb = mix(diffuseColor.rgb, stripeColor, k);
          }`);
    };
    m.customProgramCacheKey = () => 'pinstripe';
    return m;
  });
}

/** Matériau du trait d'encre : faces arrière, gonflées le long des normales lissées. */
function inkMaterial(color: string, thickness: number): THREE.MeshBasicMaterial {
  return cachedMaterial(`ink|${color}|${thickness}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.BackSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.inkThickness = { value: thickness };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float inkThickness;')
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normalize(normal) * inkThickness;');
    };
    m.customProgramCacheKey = () => `ink${thickness}`;
    return m;
  });
}

/**
 * Trait d'encre autour de chaque volume du personnage (technique de la « coque inversée ») :
 * une copie de chaque maillage, en noir, un peu plus grosse et vue de l'intérieur. Elle
 * dépasse tout autour du volume, ce qui dessine un contour d'épaisseur constante, comme le
 * trait de la maquette — y compris là où deux pièces se chevauchent (bras devant le torse).
 *
 * Les normales sont lissées (sommets fusionnés) pour que les angles des boîtes restent fermés.
 * Les décalcomanies et les pièces marquées `userData.noInk` n'en ont pas.
 */
export function inkOutline(root: THREE.Object3D, thickness: number, color = '#1B1B1B'): void {
  const mat = inkMaterial(color, thickness);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.decal && !o.userData.noInk && !o.userData.ink) meshes.push(o);
  });
  for (const m of meshes) {
    const g = m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    const merged = mergeVertices(g, 1e-4);
    g.dispose();
    merged.computeVertexNormals();
    const hull = new THREE.Mesh(merged, mat);
    hull.userData.ink = true;
    hull.castShadow = false;
    hull.renderOrder = -1;
    m.add(hull);
  }
}
