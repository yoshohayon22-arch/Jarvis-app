import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getToonGradient } from '../core/Toon';
import { registerNightEmissive } from '../world/NightLights';
import { PALETTE } from '../data/palette';

/**
 * Voiture américaine des années 60 aux formes arrondies : carrosserie bicolore,
 * ailerons arrière, pare-chocs chromés et pneus à flancs blancs.
 * Orientée le long de +X (avant vers +X), posée au sol (y = 0). Longueur ≈ 4,9 m.
 *
 * Pour pouvoir afficher des dizaines de voitures mobiles, chaque voiture tient en très peu
 * d'appels de dessin : toute la carrosserie (couleurs, chromes, vitres, roues arrière) est
 * UN seul maillage coloré par sommet, avec un matériau toon partagé par toutes les voitures.
 * Seules les roues avant (qui braquent) et les deux phares (qui peuvent casser) sont à part.
 * La géométrie de carrosserie est propre à chaque voiture : on peut la cabosser.
 */
export interface CarParts {
  /** Racine posée au sol. */
  root: THREE.Group;
  /** Groupe intérieur : roulis, tangage et « écrasement » cartoon de la caisse. */
  tilt: THREE.Group;
  /** Carrosserie (géométrie unique, déformable). */
  body: THREE.Mesh;
  /** Roues avant (pivot de braquage). */
  frontWheels: THREE.Object3D[];
  /** Phares gauche et droit (cachés quand ils sont cassés). */
  lamps: THREE.Mesh[];
}

export const CAR_HALF_EXTENTS = new THREE.Vector3(2.45, 0.8, 1.0);

/** Matériau partagé : toon + couleur par sommet. */
let bodyMaterial: THREE.MeshToonMaterial | null = null;
let lampMaterial: THREE.MeshToonMaterial | null = null;
let wheelGeometry: THREE.BufferGeometry | null = null;
let lampGeometry: THREE.BufferGeometry | null = null;

function sharedBodyMaterial(): THREE.MeshToonMaterial {
  if (!bodyMaterial) bodyMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getToonGradient() });
  return bodyMaterial;
}

function sharedLampMaterial(): THREE.MeshToonMaterial {
  if (!lampMaterial) {
    lampMaterial = new THREE.MeshToonMaterial({
      color: '#fff6d6', gradientMap: getToonGradient(), emissive: '#fff1b0', emissiveIntensity: 0.4,
    });
    // La nuit, les phares brillent vraiment.
    registerNightEmissive(lampMaterial, '#fff1b0', 1.6);
  }
  return lampMaterial;
}

/** Peint une géométrie d'une seule couleur (attribut `color`) et la place. */
function painted(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x: number, y: number, z: number, rotZ = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (rotZ) g.rotateZ(rotZ);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Une roue complète (pneu, flanc blanc, enjoliveur), centrée sur son axe. */
function wheelParts(x: number, y: number, z: number): THREE.BufferGeometry[] {
  const tire = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 18).rotateX(Math.PI / 2);
  const wall = new THREE.CylinderGeometry(0.27, 0.27, 0.32, 18).rotateX(Math.PI / 2);
  const cap = new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12).rotateX(Math.PI / 2);
  return [painted(tire, '#1d1d24', x, y, z), painted(wall, '#f4f1ea', x, y, z), painted(cap, PALETTE.chrome, x, y, z)];
}

function sharedWheel(): THREE.BufferGeometry {
  if (!wheelGeometry) wheelGeometry = mergeGeometries(wheelParts(0, 0, 0))!;
  return wheelGeometry;
}

function sharedLamp(): THREE.BufferGeometry {
  if (!lampGeometry) lampGeometry = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12).rotateZ(Math.PI / 2);
  return lampGeometry;
}

export function createVintageCar(bodyColor: string, roofColor: string = PALETTE.cream, stripe?: string): CarParts {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const chrome = PALETTE.chrome;
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rotZ = 0) =>
    parts.push(painted(geo, color, x, y, z, rotZ));

  // Carrosserie principale + capot légèrement bombé.
  add(new RoundedBoxGeometry(4.6, 0.62, 1.9, 4, 0.28), bodyColor, 0, 0.72, 0);
  add(new RoundedBoxGeometry(1.5, 0.2, 1.7, 3, 0.1), bodyColor, 1.45, 1.02, 0);
  // Habitacle : vitres + toit.
  add(new RoundedBoxGeometry(2.1, 0.5, 1.62, 3, 0.16), PALETTE.glass, -0.35, 1.25, 0);
  add(new RoundedBoxGeometry(2.25, 0.16, 1.72, 3, 0.08), roofColor, -0.4, 1.53, 0);
  // Bande décorative sur le capot (voiture de Johnny).
  if (stripe) add(new THREE.BoxGeometry(1.4, 0.03, 0.34), stripe, 1.5, 1.12, 0);
  // Ailerons arrière.
  for (const side of [-1, 1]) add(new RoundedBoxGeometry(1.1, 0.32, 0.14, 2, 0.06), bodyColor, -1.9, 1.08, side * 0.84, 0.25);
  // Bande chromée latérale et pare-chocs.
  add(new THREE.BoxGeometry(3.8, 0.06, 1.94), chrome, -0.1, 0.78, 0);
  add(new RoundedBoxGeometry(0.22, 0.24, 2.0, 2, 0.1), chrome, 2.35, 0.55, 0);
  add(new RoundedBoxGeometry(0.22, 0.24, 2.0, 2, 0.1), chrome, -2.35, 0.55, 0);
  // Feux arrière.
  for (const side of [-0.65, 0.65]) add(new THREE.BoxGeometry(0.06, 0.16, 0.22), '#e8364f', -2.31, 0.85, side);
  // Roues arrière (elles ne braquent pas : elles font partie de la carrosserie).
  for (const z of [0.86, -0.86]) parts.push(...wheelParts(-1.45, 0.4, z));

  const geometry = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geometry.computeBoundingSphere();
  const body = new THREE.Mesh(geometry, sharedBodyMaterial());
  body.castShadow = true;
  body.receiveShadow = true;
  tilt.add(body);

  // Roues avant : un pivot chacune pour braquer.
  const frontWheels: THREE.Object3D[] = [];
  for (const z of [0.86, -0.86]) {
    const w = new THREE.Mesh(sharedWheel(), sharedBodyMaterial());
    w.position.set(1.45, 0.4, z);
    w.castShadow = true;
    root.add(w);
    frontWheels.push(w);
  }
  // Phares.
  const lamps: THREE.Mesh[] = [];
  for (const z of [-0.65, 0.65]) {
    const lamp = new THREE.Mesh(sharedLamp(), sharedLampMaterial());
    lamp.position.set(2.31, 0.82, z);
    tilt.add(lamp);
    lamps.push(lamp);
  }
  return { root, tilt, body, frontWheels, lamps };
}
