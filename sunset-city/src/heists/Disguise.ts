import * as THREE from 'three';
import { toon } from '../core/Toon';

/**
 * Le déguisement de Johnny (jalon 5) : lunettes rondes et moustache en guidon, posées sur la
 * tête de n'importe quel style de personnage. Utilisé par toutes les missions de jour.
 */

/* ------------------------------------------------------------------ */
/* Déguisement                                                          */
/* ------------------------------------------------------------------ */

/** Lunettes rondes et moustache en guidon, à l'échelle 1 (tête d'environ 0,3 m). */
export function buildDisguise(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'deguisement';
  const frame = toon('#1c1630');
  const lens = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.45 });
  const glasses = new THREE.Group();
  glasses.name = 'lunettes';
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 20), frame);
    ring.position.set(s * 0.065, 0, 0);
    glasses.add(ring);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), lens);
    glass.position.set(s * 0.065, 0, -0.002);
    glasses.add(glass);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.16), frame);
    arm.position.set(s * 0.118, 0.01, -0.08);
    glasses.add(arm);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.01), frame);
  glasses.add(bridge);
  g.add(glasses);
  const stache = new THREE.Group();
  stache.name = 'moustache';
  const hair = toon('#2b1d16');
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.07, 4, 8), hair);
    half.rotation.z = s * (Math.PI / 2 - 0.35);
    half.position.set(s * 0.042, -0.012, 0);
    stache.add(half);
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), hair);
    curl.position.set(s * 0.088, 0.006, 0);
    stache.add(curl);
  }
  g.add(stache);
  return g;
}

/**
 * Place le déguisement sur la tête d'un style quelconque : on mesure la tête (sans le chapeau)
 * dans son propre repère, puis on pose les lunettes à hauteur des yeux et la moustache plus bas,
 * contre la face avant (+Z).
 */
export function fitToHead(g: THREE.Group, head: THREE.Object3D): void {
  head.updateWorldMatrix(true, true);
  const inv = head.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  const skip = new Set<THREE.Object3D>();
  head.traverse((o) => {
    if (o.name === 'hat') o.traverse((c) => skip.add(c));
  });
  head.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || skip.has(m) || m.name === 'deguisement' || !m.visible) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
    box.union(tmp);
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.15, 0, -0.15), new THREE.Vector3(0.15, 0.3, 0.15));
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const scale = THREE.MathUtils.clamp(size.x / 0.3, 0.5, 2.2);
  g.scale.setScalar(scale);
  // Face avant à une hauteur donnée : la tête est à peu près un ellipsoïde.
  const front = (y: number) => {
    const t = THREE.MathUtils.clamp((y - c.y) / (size.y / 2), -0.95, 0.95);
    return c.z + (size.z / 2) * Math.sqrt(1 - t * t);
  };
  const glasses = g.getObjectByName('lunettes')!;
  const stache = g.getObjectByName('moustache')!;
  g.position.set(0, 0, 0);
  const eyeY = box.min.y + size.y * 0.56;
  const mouthY = box.min.y + size.y * 0.3;
  glasses.position.set(c.x / scale, eyeY / scale, (front(eyeY) + 0.012) / scale);
  stache.position.set(c.x / scale, mouthY / scale, (front(mouthY) + 0.008) / scale);
}
