import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';

/**
 * Voiture américaine des années 60 aux formes arrondies : carrosserie bicolore,
 * ailerons arrière, pare-chocs chromés et pneus à flancs blancs.
 * Orientée le long de +X (avant vers +X), posée au sol (y = 0). Longueur ≈ 4,9 m.
 * Réutilisée au jalon 3 pour les voitures conduisibles.
 */
export interface CarParts {
  root: THREE.Group;
  /** Roues (pour les faire tourner au jalon 3). */
  wheels: THREE.Object3D[];
}

export const CAR_HALF_EXTENTS = new THREE.Vector3(2.45, 0.8, 1.0);

export function createVintageCar(bodyColor: string, roofColor: string = PALETTE.cream): CarParts {
  const root = new THREE.Group();
  const body = toon(bodyColor);
  const roof = toon(roofColor);
  const chrome = toon(PALETTE.chrome);
  const glass = toon(PALETTE.glass);
  const tire = toon('#1d1d24');
  const white = toon('#f4f1ea');

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // Carrosserie principale + capot légèrement bombé.
  add(new RoundedBoxGeometry(4.6, 0.62, 1.9, 4, 0.28), body, 0, 0.72, 0);
  add(new RoundedBoxGeometry(1.5, 0.2, 1.7, 3, 0.1), body, 1.45, 1.02, 0);
  // Habitacle : vitres + toit crème.
  add(new RoundedBoxGeometry(2.1, 0.5, 1.62, 3, 0.16), glass, -0.35, 1.25, 0);
  add(new RoundedBoxGeometry(2.25, 0.16, 1.72, 3, 0.08), roof, -0.4, 1.53, 0);
  // Ailerons arrière.
  for (const side of [-1, 1]) {
    const fin = add(new RoundedBoxGeometry(1.1, 0.32, 0.14, 2, 0.06), body, -1.9, 1.08, side * 0.84);
    fin.rotation.z = 0.25;
  }
  // Bande chromée latérale et pare-chocs.
  add(new THREE.BoxGeometry(3.8, 0.06, 1.94), chrome, -0.1, 0.78, 0);
  add(new RoundedBoxGeometry(0.22, 0.24, 2.0, 2, 0.1), chrome, 2.35, 0.55, 0);
  add(new RoundedBoxGeometry(0.22, 0.24, 2.0, 2, 0.1), chrome, -2.35, 0.55, 0);
  // Phares et feux.
  const lamp = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12).rotateZ(Math.PI / 2);
  for (const side of [-0.65, 0.65]) {
    add(lamp, toon('#fff6d6', { emissive: '#fff1b0', emissiveIntensity: 0.4 }), 2.31, 0.82, side);
    add(new THREE.BoxGeometry(0.06, 0.16, 0.22), toon('#e8364f'), -2.31, 0.85, side);
  }
  // Roues à flancs blancs.
  const wheels: THREE.Object3D[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 18).rotateX(Math.PI / 2);
  const wallGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.32, 18).rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12).rotateX(Math.PI / 2);
  for (const [x, z] of [[1.45, 0.86], [1.45, -0.86], [-1.45, 0.86], [-1.45, -0.86]]) {
    const wheel = new THREE.Group();
    wheel.position.set(x, 0.4, z);
    for (const [geo, mat] of [[tireGeo, tire], [wallGeo, white], [capGeo, chrome]] as const) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      wheel.add(m);
    }
    root.add(wheel);
    wheels.push(wheel);
  }
  return { root, wheels };
}
