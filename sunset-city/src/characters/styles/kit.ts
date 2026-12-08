import * as THREE from 'three';
import { decal, draw, part, pivotAtCenter, type SvgDraw, type SvgSpace } from '../Rig';

/**
 * Petite boîte à outils partagée par les styles : elle transforme les formes simples des
 * maquettes SVG (rectangles arrondis, ellipses, contours de torse, fedora) en volumes 3D.
 * Toutes les cotes sont données en unités SVG ; `S` fait la conversion en mètres.
 */

/**
 * Volume de révolution dont le profil suit un contour de la maquette :
 * `profile` = liste de [demi-largeur, ordonnée SVG], du bas vers le haut (ou l'inverse).
 * Le résultat est placé par rapport à l'ordonnée SVG `baseY` (le pivot de la pièce).
 * `depth` aplatit d'avant en arrière (1 = rond, 0,6 = torse plat).
 */
export function lathe(S: SvgSpace, profile: [number, number][], baseY: number, depth = 1, segments = 32): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, S.s(r)), S.s(baseY - y)));
  // Le tour doit aller du bas vers le haut pour que les faces regardent vers l'extérieur.
  if (pts[0].y > pts[pts.length - 1].y) pts.reverse();
  const g = new THREE.LatheGeometry(pts, segments);
  g.scale(1, 1, depth);
  return g;
}

/** Échantillonne une courbe de Bézier quadratique SVG (p0 → p2, contrôle p1). */
export function quad(p0: [number, number], p1: [number, number], p2: [number, number], n = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (1 - t) ** 2;
    const b = 2 * (1 - t) * t;
    const c = t * t;
    out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]);
  }
  return out;
}

/**
 * Segment de membre (rectangle arrondi de la maquette → capsule) qui pend sous son pivot :
 * son axe va de `top` (au-dessus du pivot, en unités SVG) jusqu'à `length` sous le pivot,
 * et ses bouts ronds sont CENTRÉS sur ces deux points. Ainsi la cuisse et le tibia (ou le
 * bras et l'avant-bras) partagent la même sphère au genou : l'articulation reste lisse,
 * sans pincement, même pliée.
 */
export function hang(parent: THREE.Object3D, S: SvgSpace, width: number, length: number, mat: THREE.Material, top = 0, depth = 1): THREE.Mesh {
  const r = S.s(width / 2);
  const axis = S.s(length + top);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, axis), 8, 16);
  g.scale(1, 1, depth);
  return part(parent, g, mat, 0, S.s(top) - axis / 2, 0);
}

/**
 * Segment effilé (trapèze de la maquette → tronc de cône aux bouts arrondis), de `wTop`
 * à `wBottom` de large, pendu sous son pivot.
 */
export function taper(parent: THREE.Object3D, S: SvgSpace, wTop: number, wBottom: number, length: number, mat: THREE.Material, top = 0, depth = 1): THREE.Mesh {
  const g = new THREE.CylinderGeometry(S.s(wTop / 2), S.s(wBottom / 2), S.s(length + top), 16, 1);
  g.scale(1, 1, depth);
  return part(parent, g, mat, 0, S.s(top) - S.s(length + top) / 2, 0);
}

/** Ellipsoïde (ellipse de la maquette, avec une profondeur `rz`). Rayons en unités SVG. */
export function ellipsoid(S: SvgSpace, rx: number, ry: number, rz: number, wSeg = 24, hSeg = 16): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, wSeg, hSeg);
  g.scale(S.s(rx), S.s(ry), S.s(rz));
  return g;
}

/**
 * Calotte de cheveux, posée EXACTEMENT sur l'ellipsoïde (rx, ry, rz) de la tête (un peu
 * agrandi) : une calotte basculée vers l'arrière pour dégager le front. Plutôt que de
 * tourner une demi-sphère (qui couperait la tête en dents de scie quand la tête est
 * ovale), on prend les directions d'une calotte basculée et on projette chaque point sur
 * l'ellipsoïde : la ligne des cheveux reste nette.
 *  - `angle` : ouverture de la calotte depuis le sommet (π/2 = jusqu'à l'équateur) ;
 *  - `tilt` : bascule vers l'arrière (négatif = front plus dégagé).
 */
export function hairCap(parent: THREE.Object3D, S: SvgSpace, mat: THREE.Material, o: {
  rx: number; ry: number; rz: number; x?: number; y: number; z?: number; angle: number; tilt: number;
}): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, o.angle);
  g.rotateX(o.tilt);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const [rx, ry, rz] = [S.s(o.rx), S.s(o.ry), S.s(o.rz)];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 / Math.sqrt((v.x / rx) ** 2 + (v.y / ry) ** 2 + (v.z / rz) ** 2);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return part(parent, g, mat, S.s(o.x ?? 0), o.y, S.s(o.z ?? 0));
}

/**
 * Fedora d'après les cotes de la maquette :
 *  - bord : ellipse de demi-largeur `brimRx` à l'ordonnée `brimY` (le pivot du chapeau) ;
 *  - calotte : courbe « M x0 brimY Q cx cy 100 topY » tournée autour de l'axe ;
 *  - ruban : de `bandTop` jusqu'au bord.
 */
export function fedora(parent: THREE.Object3D, S: SvgSpace, o: {
  brimY: number; brimRx: number; brimThick?: number;
  x0: number; cx: number; cy: number; topY: number; bandTop: number;
  brim: THREE.Material; crown: THREE.Material; band: THREE.Material;
  segments?: number; depth?: number;
}): void {
  const seg = o.segments ?? 40;
  const ty = (v: number) => S.s(o.brimY - v);
  const brimH = S.s(o.brimThick ?? 3);
  const brim = part(parent, new THREE.CylinderGeometry(S.s(o.brimRx), S.s(o.brimRx), brimH, seg), o.brim, 0, 0, 0);
  brim.scale.z = o.depth ?? 0.92;
  // Calotte : du bord (en bas) au sommet.
  const prof = quad([o.x0, o.brimY], [o.cx, o.cy], [100, o.topY], 12).map(([x, y]) => new THREE.Vector2(Math.max(0.0001, S.s(100 - x)), ty(y)));
  const crown = part(parent, new THREE.LatheGeometry(prof, seg), o.crown);
  crown.scale.z = 0.9;
  // Ruban : largeur de la calotte à sa hauteur (interpolée sur le profil), à peine plus large.
  const widthAt = (y: number) => {
    const p = quad([o.x0, o.brimY], [o.cx, o.cy], [100, o.topY], 40);
    let best = p[0];
    for (const q of p) if (Math.abs(q[1] - y) < Math.abs(best[1] - y)) best = q;
    return 100 - best[0];
  };
  const band = part(parent, new THREE.CylinderGeometry(S.s(widthAt(o.bandTop) + 0.6), S.s(widthAt(o.brimY) + 0.6), ty(o.bandTop) - brimH / 2, seg), o.band, 0, (ty(o.bandTop) + brimH / 2) / 2, 0);
  band.scale.z = 0.9;
}

/** Œil dessiné (décalcomanie) qui cligne : il est rangé dans `eyes`. */
export function paintedEye(o: {
  key: string; target: THREE.Mesh; parent: THREE.Object3D; S: SvgSpace;
  box: [number, number, number, number]; paint: SvgDraw;
  material: (map: THREE.Texture) => THREE.Material; eyes: THREE.Object3D[];
}): void {
  const eye = decal({ key: o.key, target: o.target, parent: o.parent, space: o.S, box: o.box, paint: o.paint, material: o.material });
  eye.renderOrder = 2;
  o.eyes.push(pivotAtCenter(eye));
}

/** Plastron en V + cravate fine (identiques d'un style à l'autre, seules les cotes changent). */
export function shirtAndTie(ctx: CanvasRenderingContext2D, v: number[], tie: number[], shirt = '#F7F2E8', tieColor = '#8C1C2B'): void {
  draw.poly(ctx, shirt, v);
  draw.poly(ctx, tieColor, tie);
}

/**
 * Queue effilée le long d'une courbe 3D (renard) : un tube dont le rayon suit `radius(t)`.
 */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, tubular = 28, radial = 12): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / (radial + 1));
    const t = ring / tubular;
    const c = curve.getPointAt(t);
    v.fromBufferAttribute(p, i).sub(c).multiplyScalar(radius(t)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // Bouts fermés : on resserre le premier et le dernier anneau sur l'axe.
  g.computeVertexNormals();
  return g;
}

/**
 * Chaussure pointue (souliers de dandy des maquettes 05, 06, 08) : une boîte dont l'avant
 * s'affine en pointe et s'abaisse. Cotes en unités SVG ; le talon est sous la cheville.
 */
export function pointedShoe(S: SvgSpace, length: number, width: number, height: number, point = 0.35): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(S.s(width), S.s(height), S.s(length), 1, 1, 4);
  const p = g.attributes.position;
  const half = S.s(length) / 2;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) + half) / (2 * half); // 0 au talon, 1 à la pointe
    const k = t < 0.5 ? 1 : 1 - (t - 0.5) * 2 * (1 - point);
    p.setX(i, p.getX(i) * k);
    // Le dessus descend vers la pointe.
    if (p.getY(i) > 0) p.setY(i, p.getY(i) - S.s(height) * 0.55 * Math.max(0, t - 0.35));
  }
  g.translate(0, 0, half * 0.55);
  g.computeVertexNormals();
  return g;
}
