// Main gantée procédurale (gant de cuir noir de Johnny).
//
// La main est construite autour d'un axe de préhension (l'axe Z local) : les doigts
// sont des chaînes de phalanges (capsules effilées) qui s'enroulent autour d'un
// cylindre de rayon donné — celui de la lampe torche, ou rien (poing fermé).
// Les phalanges du pouce restent un sous-groupe pour pouvoir l'animer (clic de lampe).
//
// Repère « poing » (prise en marteau, main droite vue de derrière) : axe de
// préhension = Z (l'outil pointe vers -Z), jointures à droite (+X), les doigts passent
// sous l'outil et finissent à gauche, le pouce est posé dessus (+Y), le poignet est
// en bas à droite et en arrière.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface HandParts {
  root: THREE.Group;
  /** Groupe du pouce (pivot à sa base) pour l'animation. */
  thumb: THREE.Group;
  /** Point du poignet, en repère poing (pour raccorder l'avant-bras). */
  wrist: THREE.Vector3;
}

/** Segment effilé entre deux points (capsule avec rayons différents). */
function segment(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, flat = 0.86): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  // Profil : demi-sphère de rayon ra, tronc conique, demi-sphère de rayon rb.
  const pts: THREE.Vector2[] = [];
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(t) * rb, len + Math.cos(t) * rb * 0.9));
  }
  for (let i = n; i >= 0; i--) {
    const t = (i / n) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(t) * ra, -Math.cos(t) * ra * 0.9));
  }
  pts.reverse();
  const g = new THREE.LatheGeometry(pts, 16);
  // Doigts légèrement aplatis (section ovale), plus naturels qu'un cylindre.
  g.scale(1, 1, flat);
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/** Petite bosse ellipsoïde (articulation, coussinet, couture). */
function knob(p: THREE.Vector3, r: [number, number, number], rot = new THREE.Euler()): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 16, 12);
  g.scale(...r);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot));
  g.translate(p.x, p.y, p.z);
  return g;
}

function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}

/**
 * Construit une main droite qui serre un cylindre de rayon gripR (axe Z).
 * mirror = true produit une main gauche.
 */
export function buildHand(leather: THREE.Material, gripR: number, mirror = false): HandParts {
  const root = new THREE.Group();
  root.name = mirror ? 'main-gauche' : 'main-droite';
  const geos: THREE.BufferGeometry[] = [];

  // Les doigts s'enroulent dans le plan XY autour de l'axe Z : angle a mesuré depuis
  // +Y vers +X ; ils partent des jointures (à droite) et descendent sous l'outil.
  const fingers = [
    { z: -0.031, len: [0.047, 0.029, 0.024], r: 0.0098, a0: 1.18 },  // index
    { z: -0.010, len: [0.051, 0.032, 0.025], r: 0.0101, a0: 1.24 },  // majeur
    { z: 0.011, len: [0.048, 0.030, 0.024], r: 0.0096, a0: 1.26 },   // annulaire
    { z: 0.030, len: [0.039, 0.023, 0.021], r: 0.0086, a0: 1.3 },    // auriculaire
  ];
  const knuckles: THREE.Vector3[] = [];
  for (const f of fingers) {
    // Rayon de l'arc suivi par l'axe du doigt.
    const R = gripR + f.r * 1.05;
    // Articulation métacarpo-phalangienne : en haut à droite du cylindre.
    let ang = f.a0;
    let p = new THREE.Vector3(Math.sin(ang) * (R + 0.006), Math.cos(ang) * (R + 0.006), f.z);
    knuckles.push(p.clone());
    let r = f.r;
    for (let i = 0; i < 3; i++) {
      // Chaque phalange est une corde de l'arc ; on avance d'un angle = longueur / rayon.
      const dAng = (f.len[i] / R) * (i === 0 ? 1.0 : 1.08);
      ang += dAng;
      const rr = R + (i === 2 ? -0.001 : 0);
      const q = new THREE.Vector3(Math.sin(ang) * rr, Math.cos(ang) * rr, f.z + (i - 1) * 0.0012);
      const r2 = r * (i === 2 ? 0.84 : 0.93);
      geos.push(segment(p, q, r, r2));
      // Petit renflement d'articulation (cuir plissé).
      geos.push(knob(p, [r * 1.08, r * 1.02, r * 1.05]));
      p = q;
      r = r2;
    }
  }

  // Dos de la main : bloc arrondi qui relie les jointures au poignet.
  const kMid = knuckles[0].clone().add(knuckles[3]).multiplyScalar(0.5);
  const outward = new THREE.Vector3(kMid.x, kMid.y, 0).normalize();
  // Direction jointures → poignet : vers l'extérieur du cylindre et vers le bas-arrière.
  const toWrist = new THREE.Vector3(0.3, -0.84, 0.45).normalize();
  const palmLen = 0.088;
  const wrist = kMid.clone().addScaledVector(toWrist, palmLen);
  {
    const g = new RoundedBoxGeometry(0.084, 0.03, palmLen + 0.018, 6, 0.0148);
    // Orientation : Z local = longueur (vers le poignet), X local = largeur (le long de l'axe de préhension).
    const zAxis = toWrist.clone();
    const xAxis = new THREE.Vector3(0, 0, -1).projectOnPlane(zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    g.applyMatrix4(m);
    // Le dos de la main est légèrement bombé : on pousse les sommets côté dos.
    const pos = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const across = v.dot(xAxis) / 0.042;
      const up = v.dot(yAxis);
      const along = v.dot(zAxis) / ((palmLen + 0.018) / 2);
      // Dos bombé dans les deux sens, et légèrement plus étroit vers le poignet.
      if (up > 0) v.addScaledVector(yAxis, (1 - Math.min(1, across * across)) * (1 - 0.5 * along * along) * 0.007);
      v.addScaledVector(xAxis, -v.dot(xAxis) * Math.max(0, along) * 0.18);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const c = kMid.clone().addScaledVector(toWrist, palmLen / 2 - 0.004).addScaledVector(outward, -0.002);
    g.translate(c.x, c.y, c.z);
    geos.push(g);
  }
  // Paume (côté intérieur, contre le cylindre) : bourrelet sous le dos de la main.
  geos.push(knob(kMid.clone().addScaledVector(toWrist, 0.05).addScaledVector(outward, -0.016), [0.03, 0.022, 0.044], new THREE.Euler(0.3, 0, -0.6)));
  // Coussinet de l'auriculaire (hypothénar).
  geos.push(knob(knuckles[3].clone().addScaledVector(toWrist, 0.05).add(new THREE.Vector3(-0.01, -0.012, 0.006)), [0.016, 0.02, 0.022]));
  // Jointures marquées sous le cuir.
  for (const k of knuckles) geos.push(knob(k.clone().addScaledVector(outward, 0.004), [0.0105, 0.0085, 0.0095]));
  // Couture du gant : fines nervures sur le dos de la main (détail typique des gants de conduite).
  for (let i = 0; i < 3; i++) {
    const a = knuckles[i].clone().lerp(knuckles[i + 1], 0.5).addScaledVector(toWrist, 0.012).addScaledVector(outward, 0.006);
    const b = a.clone().addScaledVector(toWrist, 0.05).addScaledVector(outward, -0.002);
    geos.push(segment(a, b, 0.0016, 0.0012, 1));
  }

  // Manchette du gant : cylindre évasé au poignet.
  {
    const g = new THREE.CylinderGeometry(0.033, 0.038, 0.055, 24, 1, true);
    g.rotateX(Math.PI / 2);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toWrist);
    g.applyQuaternion(q);
    const c = wrist.clone().addScaledVector(toWrist, 0.012);
    g.translate(c.x, c.y, c.z);
    geos.push(g);
  }

  const merged = mergeGeometries(geos.map(clean), false)!;
  boxUV(merged, 0.06);
  const mesh = new THREE.Mesh(merged, leather);
  mesh.name = 'gant';
  root.add(mesh);

  // Pouce : métacarpien + 2 phalanges, sous-groupe animable (pivot à la base).
  const thumb = new THREE.Group();
  thumb.name = 'pouce';
  // Base du pouce : sous l'outil, côté paume, vers l'arrière.
  const base = new THREE.Vector3(-0.012, -gripR - 0.02, 0.028);
  thumb.position.copy(base);
  {
    const tg: THREE.BufferGeometry[] = [];
    // Le pouce remonte le long du flanc gauche puis se pose sur le dessus, vers l'avant
    // (sur l'interrupteur de la lampe).
    const o = base;
    const p0 = new THREE.Vector3(0, 0, 0);
    const p1 = new THREE.Vector3();
    p1.set(-0.028 - o.x, -0.002 - o.y, 0.004 - o.z);
    const p2 = new THREE.Vector3(-0.014 - o.x, gripR + 0.011 - o.y, -0.026 - o.z);
    const p3 = new THREE.Vector3(-0.002 - o.x, gripR + 0.0105 - o.y, -0.05 - o.z);
    tg.push(segment(p0, p1, 0.0145, 0.0118));
    tg.push(segment(p1, p2, 0.0118, 0.0106));
    tg.push(segment(p2, p3, 0.0106, 0.0088));
    tg.push(knob(p1, [0.0125, 0.0115, 0.012]));
    tg.push(knob(p2, [0.011, 0.0104, 0.0108]));
    // Éminence thénar (gras du pouce), contre l'outil.
    tg.push(knob(new THREE.Vector3(-0.006, 0.004, -0.004), [0.02, 0.016, 0.027], new THREE.Euler(0.2, 0.3, 0.5)));
    const tm = new THREE.Mesh(mergeGeometries(tg.map(clean), false)!, leather);
    boxUV(tm.geometry, 0.06);
    tm.name = 'pouce';
    thumb.add(tm);
  }
  root.add(thumb);

  // Main gauche = miroir (three.js inverse automatiquement le sens des faces
  // quand le déterminant de la matrice est négatif).
  if (mirror) root.scale.x = -1;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return { root, thumb, wrist };
}

/** Avant-bras : manchette de chemise blanche + manche de costume sombre. */
export function buildForearm(wool: THREE.Material, shirt: THREE.Material, length = 0.42): THREE.Group {
  const g = new THREE.Group();
  // Le long de +Z local, depuis le poignet (z=0).
  const cuff = new THREE.CylinderGeometry(0.039, 0.041, 0.035, 28, 1, true);
  cuff.rotateX(Math.PI / 2);
  cuff.translate(0, 0, 0.045);
  boxUV(cuff, 0.1);
  const cuffMesh = new THREE.Mesh(cuff, shirt);
  cuffMesh.name = 'manchette';
  g.add(cuffMesh);
  // Bouton de manchette en laiton.
  // Manche : légèrement conique, avec un bord épais (ourlet) côté poignet.
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0.038, 0.06));
  pts.push(new THREE.Vector2(0.047, 0.062));
  pts.push(new THREE.Vector2(0.049, 0.075));
  pts.push(new THREE.Vector2(0.05, 0.16));
  pts.push(new THREE.Vector2(0.055, 0.3));
  pts.push(new THREE.Vector2(0.06, length));
  const sleeve = new THREE.LatheGeometry(pts, 32);
  sleeve.rotateX(Math.PI / 2);
  // Plis de tissu : légère ondulation de la surface.
  const pos = sleeve.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(y, x);
    const k = 1 + 0.035 * Math.sin(a * 3 + z * 22) * Math.min(1, (z - 0.07) * 8);
    pos.setXY(i, x * k, y * k);
  }
  sleeve.computeVertexNormals();
  boxUV(sleeve, 0.12);
  const sleeveMesh = new THREE.Mesh(sleeve, wool);
  sleeveMesh.name = 'manche';
  g.add(sleeveMesh);
  return g;
}

/** UV par projection cubique (suffisant pour du cuir et du tissu). */
function boxUV(g: THREE.BufferGeometry, tile: number): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u, v;
    if (ax > ay && ax > az) { u = z; v = y; } else if (ay > az) { u = x; v = z; } else { u = x; v = y; }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
