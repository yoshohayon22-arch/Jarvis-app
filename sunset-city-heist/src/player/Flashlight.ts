// Lampe torche tubulaire du début des années 60 : corps chromé moleté, tête
// évasée avec réflecteur parabolique et lentille, interrupteur à glissière en laiton.
// Modélisée par révolution (aucun modèle libre d'époque tenable en main n'existe).
// Repère : axe de la lampe = Y local, tête vers +Y, culot à y = 0.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TORCH_LENGTH = 0.205;

export function buildFlashlight(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lampe-torche';
  const chrome = new THREE.MeshStandardMaterial({ color: '#d9d6cf', metalness: 1, roughness: 0.16, name: 'lampe-chrome' });
  const satin = new THREE.MeshStandardMaterial({ color: '#b9b5ac', metalness: 1, roughness: 0.42, name: 'lampe-moletage' });
  const brass = new THREE.MeshStandardMaterial({ color: '#caa45e', metalness: 1, roughness: 0.3, name: 'lampe-laiton' });
  const glass = new THREE.MeshStandardMaterial({
    color: '#fff6e8', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.28, name: 'lampe-verre',
  });
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: 0.3, name: 'lampe-ampoule' });

  const lathe = (pts: [number, number][], seg = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

  // Culot arrondi + corps lisse + col + tête évasée + bague.
  const shell = lathe([
    [0.0, 0.0], [0.010, 0.0005], [0.0145, 0.0025], [0.0162, 0.006], [0.0166, 0.012],
    [0.0166, 0.026], [0.0160, 0.027],
    // (zone moletée entre 0.027 et 0.112 : maillage séparé)
    [0.0160, 0.112], [0.0166, 0.113], [0.0166, 0.142], [0.0170, 0.146],
    [0.0185, 0.156], [0.0215, 0.168], [0.0245, 0.180], [0.0262, 0.188],
    [0.0270, 0.190], [0.0272, 0.199], [0.0262, 0.2015], [0.0236, 0.2015],
  ]);
  const shellMesh = new THREE.Mesh(shell, chrome);
  g.add(shellMesh);

  // Moletage : petits anneaux en relief (lisibles sous la lumière, cachés en partie par la main).
  const rings: THREE.BufferGeometry[] = [];
  for (let y = 0.028; y < 0.111; y += 0.0034) {
    rings.push(lathe([[0.0160, y], [0.0168, y + 0.0009], [0.0168, y + 0.0019], [0.0160, y + 0.0028]], 32));
  }
  g.add(new THREE.Mesh(mergeGeometries(rings)!, satin));

  // Réflecteur parabolique (chromé poli) visible derrière la lentille.
  const refl: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const r = 0.004 + (0.0232 - 0.004) * (i / 8);
    refl.push([r, 0.178 + 22 * r * r]);
  }
  const reflector = new THREE.Mesh(lathe(refl), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.05, side: THREE.DoubleSide, name: 'lampe-reflecteur' }));
  g.add(reflector);

  // Ampoule (s'allume avec la lampe).
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 14, 10), bulb);
  b.position.y = 0.184;
  b.name = 'ampoule';
  g.add(b);

  // Lentille.
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0238, 40), glass);
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.2005;
  lens.name = 'lentille';
  g.add(lens);

  // Interrupteur à glissière : socle chromé + bouton en laiton strié.
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.034, 0.004), chrome);
  base.position.set(0, 0.128, 0.0172);
  g.add(base);
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.0075, 0.011, 0.0045), brass);
  knob.position.set(0, 0.122, 0.0195);
  knob.name = 'interrupteur';
  g.add(knob);
  // Anneau de dragonne au culot.
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0011, 8, 20), chrome);
  loop.position.set(0, -0.004, 0);
  loop.rotation.y = Math.PI / 2;
  g.add(loop);

  g.userData.bulb = bulb;
  g.userData.knob = knob;
  return g;
}
