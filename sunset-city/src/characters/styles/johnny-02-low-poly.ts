import * as THREE from 'three';
import { createRig, decal, draw, part, pivotAtCenter, SvgSpace, toon2, toonWith, type CharacterRig } from '../Rig';
import type { StyleDef } from './types';

/**
 * Johnny « low-poly » (maquette `johnny-02-low-poly.svg`).
 *
 * Facettes plates à 2 tons : chaque volume a très peu de faces (prismes à 5 ou 6 pans,
 * sommet tourné vers l'avant comme l'arête centrale de la maquette) et un matériau toon
 * à 2 paliers avec `flatShading`. Pas de contour.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 290).
 */

const C = {
  suit: '#2C3C6E',
  shirt: '#F7F2E8',
  tie: '#8C1C2B',
  skin: '#F6CDA2',
  skinShade: '#D49668',
  hair: '#6B4528',
  hairDark: '#4A2E1A',
  eyes: '#1B1B1B',
  mouth: '#8A3B2A',
  shoes: '#1E1E1E',
  brim: '#151C33',
  band: '#E3B04B',
};

const S = new SvgSpace(0.0078, 290);

/** Prisme à `n` pans dont un sommet pointe vers l'avant (+Z). `rx` = demi-largeur visible. */
function prism(rTop: number, rBottom: number, h: number, n: number, depth = 1): THREE.BufferGeometry {
  // Avec n pans et un sommet devant, la demi-largeur visible vaut r × (plus grand |sin| des sommets).
  let widest = 0;
  for (let i = 0; i < n; i++) widest = Math.max(widest, Math.abs(Math.sin((i / n) * Math.PI * 2)));
  const k = 1 / widest;
  const g = new THREE.CylinderGeometry(rTop * k, rBottom * k, h, n, 1);
  g.scale(1, 1, depth);
  return g;
}

/** Tête : tour à 6 pans dont le profil suit le contour de la maquette (menton pointu). */
function headGeometry(): THREE.BufferGeometry {
  // (demi-largeur, hauteur) en unités SVG au-dessus du pivot (y = 112).
  const profile: [number, number][] = [[0, 0], [3, 1], [22, 18], [28, 50], [15, 61], [0, 66]];
  const k = 1 / Math.sin(Math.PI / 3); // demi-largeur visible d'un hexagone sommet devant
  const pts = profile.map(([r, y]) => new THREE.Vector2(S.s(r) * k, S.s(y)));
  const g = new THREE.LatheGeometry(pts, 6);
  g.scale(1, 1, 0.82);
  return g;
}

function build(): CharacterRig {
  // Pivot des hanches à y = 200 ; épaules à y = 120 ; base du cou à y = 112 ; chapeau à y = 52.
  const rig = createRig({
    hipY: S.y(200),
    hipX: S.s(10),
    thigh: S.s(41),
    shin: S.s(41),
    shoulderX: S.s(35),
    shoulderY: S.s(80),
    upperArm: S.s(40),
    forearm: S.s(40),
    neckY: S.s(88),
    hatY: S.s(60),
    eyeY: S.y(79),
  }, 'none', { swagger: 0.7 });

  const suit = toon2(C.suit, true);
  const skin = toon2(C.skin, true);

  // --- Jambes : prismes à 5 pans, chaussures en coin -------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    part(leg, prism(S.s(8), S.s(7), S.s(41), 5, 0.9), suit, 0, -S.s(20.5), 0);
    part(knee, prism(S.s(7), S.s(6), S.s(41), 5, 0.9), suit, 0, -S.s(20.5), 0);
    const shoe = new THREE.BoxGeometry(S.s(14), S.s(8), S.s(28));
    // Bout de chaussure qui s'abaisse et s'affine (un coin, comme la maquette).
    const p = shoe.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) > 0 && p.getY(i) > 0) p.setY(i, p.getY(i) - S.s(5));
      if (p.getZ(i) > 0) p.setX(i, p.getX(i) * 0.8);
    }
    shoe.computeVertexNormals();
    part(foot, shoe, toon2(C.shoes, true), 0, -S.s(4), S.s(5));
  }

  // --- Veste : prisme à 6 pans, plus large aux épaules ----------------------------------
  const jacket = part(rig.torso, prism(S.s(34), S.s(26), S.s(92), 6, 0.5), suit, 0, S.s(40), 0);
  // Plastron blanc en V + cravate bordeaux, recopiés de la maquette.
  decal({
    key: 'lowpoly-shirt', target: jacket, parent: rig.torso, space: S, box: [84, 106, 116, 160],
    material: (map) => toonWith({ map }, true),
    paint: (ctx) => {
      draw.poly(ctx, C.shirt, [86, 112, 100, 108, 114, 112, 100, 142]);
      draw.poly(ctx, C.tie, [98, 116, 102, 116, 103, 150, 100, 156, 97, 150]);
    },
  });

  // --- Bras en deux prismes, mains à facettes -------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    part(arm, prism(S.s(6.5), S.s(6), S.s(40), 5, 0.9), suit, 0, -S.s(20), 0);
    part(elbow, prism(S.s(6), S.s(5.5), S.s(40), 5, 0.9), suit, 0, -S.s(20), 0);
    const h = new THREE.IcosahedronGeometry(S.s(9), 0);
    h.scale(0.95, 1.05, 0.75);
    part(hand, h, skin, 0, -S.s(8), 0);
  }

  // --- Cou, tête hexagonale, cheveux ------------------------------------------------------
  part(rig.head, prism(S.s(6), S.s(6), S.s(18), 5, 0.9), toon2(C.skinShade, true), 0, S.s(6), -S.s(2));
  const face = part(rig.head, headGeometry(), skin, 0, 0, 0);
  const hairProfile: [number, number][] = [[29.5, 34], [30.5, 48], [16, 62], [0, 68]];
  const k = 1 / Math.sin(Math.PI / 3);
  const hair = part(rig.head, new THREE.LatheGeometry(hairProfile.map(([r, y]) => new THREE.Vector2(S.s(r) * k, S.s(y))), 6), toon2(C.hair, true));
  hair.scale.set(1, 1, 0.86);
  // Calotte du crâne (la ligne des cheveux sur le front est dessinée avec le visage).
  hair.rotation.x = -0.12;
  hair.position.set(0, S.s(2), -S.s(1));

  // Visage : mèches sur le front, sourcils, nez, bouche neutre (le personnage ne sourit pas).
  decal({
    key: 'lowpoly-face', target: face, parent: rig.head, space: S, box: [70, 44, 130, 104],
    material: (map) => toonWith({ map }, true),
    paint: (ctx) => {
      draw.poly(ctx, C.hair, [72, 62, 100, 46, 100, 56, 76, 74]);
      draw.poly(ctx, C.hair, [100, 46, 128, 62, 124, 74, 100, 56]);
      draw.poly(ctx, C.hairDark, [82, 72, 95, 69, 95, 71, 82, 74]);
      draw.poly(ctx, C.hairDark, [105, 68, 118, 65, 118, 67, 105, 70]);
      draw.poly(ctx, C.skinShade, [100, 82, 95, 92, 100, 93]);
      draw.poly(ctx, C.mouth, [91, 98, 109, 98, 109, 100, 91, 100]);
    },
  });
  // Yeux séparés : ils clignent.
  for (const [key, pts] of [['lowpoly-eyeL', [84, 78, 94, 76, 94, 81, 84, 82]], ['lowpoly-eyeR', [106, 76, 116, 78, 116, 82, 106, 81]]] as const) {
    const xs = [pts[0], pts[2], pts[4], pts[6]];
    const eye = decal({
      key, target: face, parent: rig.head, space: S, box: [Math.min(...xs) - 1, 74, Math.max(...xs) + 1, 84],
      material: (map) => toonWith({ map }, true),
      paint: (ctx) => draw.poly(ctx, C.eyes, [...pts]),
    });
    rig.eyes.push(pivotAtCenter(eye));
  }

  // --- Fedora : bord à 8 pans, calotte à 6 pans pointue, ruban doré ---------------------
  const hatY = (v: number) => S.s(52 - v); // hauteur SVG → hauteur au-dessus du pivot du chapeau
  part(rig.hat, new THREE.CylinderGeometry(S.s(44), S.s(44), S.s(3), 8), toon2(C.brim, true), 0, 0, 0);
  const crown = prism(S.s(18), S.s(24), S.s(34), 6, 0.9);
  // Sommet de la calotte légèrement pointu (comme la maquette).
  const cp = crown.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    if (Math.abs(cp.getX(i)) < 1e-6 && Math.abs(cp.getZ(i)) < 1e-6 && cp.getY(i) > 0) cp.setY(i, cp.getY(i) + S.s(6));
  }
  crown.computeVertexNormals();
  part(rig.hat, crown, toon2(C.suit, true), 0, hatY(31), 0);
  part(rig.hat, prism(S.s(24.3), S.s(24.8), S.s(8), 6, 0.92), toon2(C.band, true), 0, hatY(44), 0);

  return rig;
}

export const johnnyLowPoly: StyleDef = {
  id: 'johnny-02-low-poly',
  name: 'Low-poly',
  kind: 'johnny',
  blurb: 'Facettes plates à deux tons, sans contour.',
  backdrop: '#E5CDB4',
  build,
};
