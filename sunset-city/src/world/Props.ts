import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import type { Physics } from '../core/Physics';

/**
 * Mobilier urbain. Les objets très répétés (palmiers, lampadaires) utilisent
 * l'instanciation : une seule géométrie dessinée N fois en un appel.
 */

let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export interface Placement {
  x: number;
  z: number;
  rotY?: number;
  /** Hauteur du sol à cet endroit (trottoir = 0.15). */
  y?: number;
}

/* ------------------------------------------------------------------ */
/* Palmiers                                                            */
/* ------------------------------------------------------------------ */

const PALM_HEIGHT = 7.5;
const PALM_BEND = 0.9;

function palmTrunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.17, 0.3, PALM_HEIGHT, 8, 10);
  geo.translate(0, PALM_HEIGHT / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / PALM_HEIGHT;
    pos.setX(i, pos.getX(i) + PALM_BEND * t * t); // tronc légèrement courbé
  }
  geo.computeVertexNormals();
  return geo;
}

function palmFrondsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    // Une palme = un plan allongé, plié en V et qui retombe en arc.
    const g = new THREE.PlaneGeometry(0.95, 3.4, 2, 8);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const along = (p.getY(v) + 1.7) / 3.4; // 0 à la base, 1 au bout
      const across = p.getX(v);
      p.setX(v, across * (1 - along * 0.6));
      p.setZ(v, -along * along * 1.6 + Math.abs(across) * 0.25);
      p.setY(v, along * 3.4);
    }
    g.rotateX(-Math.PI / 2 + 0.35);
    g.rotateY((i / count) * Math.PI * 2 + (i % 2) * 0.2);
    parts.push(g.toNonIndexed());
  }
  const fronds = mergeGeometries(parts)!;
  fronds.computeVertexNormals();
  fronds.translate(PALM_BEND, PALM_HEIGHT - 0.1, 0);
  return fronds;
}

export function addPalms(scene: THREE.Scene, physics: Physics, spots: Placement[]): void {
  const trunk = new THREE.InstancedMesh(palmTrunkGeometry(), toon(PALETTE.palmTrunk), spots.length);
  const fronds = new THREE.InstancedMesh(
    palmFrondsGeometry(),
    toon(PALETTE.palmLeaf, { side: THREE.DoubleSide }),
    spots.length,
  );
  const coconutGeo = new THREE.SphereGeometry(0.17, 8, 6);
  const nuts = new THREE.InstancedMesh(coconutGeo, toon('#6b4a2b'), spots.length * 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const leafA = new THREE.Color(PALETTE.palmLeaf);
  const leafB = new THREE.Color(PALETTE.palmLeafDark);
  spots.forEach((spot, i) => {
    const rot = spot.rotY ?? rnd() * Math.PI * 2;
    const scale = 0.85 + rnd() * 0.3;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    s.setScalar(scale);
    m.compose(new THREE.Vector3(spot.x, spot.y ?? 0.15, spot.z), q, s);
    trunk.setMatrixAt(i, m);
    fronds.setMatrixAt(i, m);
    fronds.setColorAt(i, leafA.clone().lerp(leafB, rnd()));
    for (let k = 0; k < 3; k++) {
      const local = new THREE.Vector3(PALM_BEND + Math.cos(k * 2.1) * 0.22, PALM_HEIGHT - 0.35, Math.sin(k * 2.1) * 0.22);
      local.multiplyScalar(scale).applyQuaternion(q).add(new THREE.Vector3(spot.x, spot.y ?? 0.15, spot.z));
      nuts.setMatrixAt(i * 3 + k, new THREE.Matrix4().makeTranslation(local.x, local.y, local.z));
    }
    physics.addStaticCylinder({ x: spot.x, y: 2, z: spot.z }, 2, 0.3);
  });
  for (const mesh of [trunk, fronds, nuts]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

/* ------------------------------------------------------------------ */
/* Lampadaires                                                         */
/* ------------------------------------------------------------------ */

export function addStreetLamps(scene: THREE.Scene, physics: Physics, spots: Placement[]): THREE.InstancedMesh {
  // Poteau + bras courbe + lanterne, fusionnés en une seule géométrie.
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 10).translate(0, 0.25, 0));
  parts.push(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8).translate(0, 2.8, 0));
  const arm = new THREE.TorusGeometry(0.55, 0.05, 6, 12, Math.PI / 2);
  arm.rotateY(Math.PI / 2).rotateX(0).translate(0, 5.1, 0.55);
  parts.push(arm);
  parts.push(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6).rotateX(Math.PI / 2).translate(0, 5.65, 0.83));
  parts.push(new THREE.CylinderGeometry(0.12, 0.32, 0.3, 10).translate(0, 5.5, 1.1));
  const poleGeo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  const poles = new THREE.InstancedMesh(poleGeo, toon(PALETTE.lampGreen), spots.length);
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 10, 8).translate(0, 5.3, 1.1),
    new THREE.MeshBasicMaterial({ color: '#fff0c2' }),
    spots.length,
  );
  const m = new THREE.Matrix4();
  spots.forEach((spot, i) => {
    m.compose(
      new THREE.Vector3(spot.x, spot.y ?? 0.15, spot.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot.rotY ?? 0),
      new THREE.Vector3(1, 1, 1),
    );
    poles.setMatrixAt(i, m);
    bulbs.setMatrixAt(i, m);
    physics.addStaticCylinder({ x: spot.x, y: 2.5, z: spot.z }, 2.5, 0.18);
  });
  poles.castShadow = true;
  poles.receiveShadow = true;
  for (const mesh of [poles, bulbs]) {
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  return bulbs;
}

/* ------------------------------------------------------------------ */
/* Petits objets (non instanciés, fusionnés par le StaticBatcher)      */
/* ------------------------------------------------------------------ */

function mesh(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, toon(color));
  m.position.set(x, y, z);
  return m;
}

/** Bouche d'incendie rouge. */
export function createHydrant(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.7, 10), '#d93a3a', 0, 0.35, 0));
  g.add(mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#d93a3a', 0, 0.7, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateZ(Math.PI / 2), '#f0c03a', 0, 0.5, 0));
  return g;
}

/** Banc public (bois + fonte). */
export function createBench(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.0, 0.08, 0.55), PALETTE.wood, 0, 0.48, 0));
  g.add(mesh(new THREE.BoxGeometry(2.0, 0.45, 0.07), PALETTE.wood, 0, 0.82, -0.27));
  for (const x of [-0.85, 0.85]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.5), PALETTE.darkMetal, x, 0.25, 0));
  return g;
}

/** Boîte aux lettres bleue arrondie. */
export function createMailbox(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.85, 0.5), '#2f5fb3', 0, 0.62, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.55, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), '#2f5fb3', 0, 1.04, 0));
  for (const x of [-0.22, 0.22]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.2, 0.07), PALETTE.darkMetal, x, 0.1, 0));
  return g;
}

/** Poubelle municipale. */
export function createTrashCan(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.9, 12), '#5e8c6a', 0, 0.45, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 12), PALETTE.darkMetal, 0, 0.92, 0));
  return g;
}

/** Benne à ordures (ruelle). */
export function createDumpster(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.0, 1.2, 1.2), '#3f7a5a', 0, 0.7, 0));
  const lid = mesh(new THREE.BoxGeometry(2.05, 0.08, 1.3), '#2f5d45', 0, 1.36, -0.05);
  lid.rotation.x = -0.08;
  g.add(lid);
  for (const x of [-0.8, 0.8]) g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8).rotateX(Math.PI / 2), '#222', x, 0.1, 0.5));
  return g;
}

/** Caisse en bois. */
export function createCrate(size = 0.9): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(size, size, size), '#b5834f', 0, size / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(size * 1.02, size * 0.12, size * 1.02), '#8a5a3c', 0, size * 0.5, 0));
  return g;
}

/** Barrière de travaux rayée (fin de rue : le reste de la ville arrive au jalon 2). */
export function createBarricade(width: number): THREE.Group {
  const g = new THREE.Group();
  for (const y of [0.55, 1.05]) g.add(mesh(new THREE.BoxGeometry(width, 0.28, 0.12), '#ff8c42', 0, y, 0));
  for (let x = -width / 2 + 0.4; x <= width / 2 - 0.3; x += 2.2) {
    g.add(mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), '#f6e7c8', x, 0.65, 0));
    g.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.7), PALETTE.darkMetal, x, 0.05, 0));
  }
  return g;
}

const TRAFFIC_LIGHT_MATS = ['#e8364f', '#ffb52e', '#3ed17a'].map((c) => new THREE.MeshBasicMaterial({ color: c }));

/** Feu tricolore (décor). */
export function createTrafficLight(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8), PALETTE.darkMetal, 0, 2.1, 0));
  g.add(mesh(new THREE.BoxGeometry(0.45, 1.2, 0.4), PALETTE.mustard, 0, 3.8, 0.25));
  TRAFFIC_LIGHT_MATS.forEach((mat, i) => {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat);
    light.position.set(0, 4.2 - i * 0.37, 0.47);
    g.add(light);
  });
  return g;
}
