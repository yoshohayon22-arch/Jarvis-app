import * as THREE from 'three';
import { createRig, decal, draw, inkOutline, part, pinstripe, surfaceAt, SvgSpace, toLocal, toon2, toonWith, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hairCap, hang, lathe, paintedEye, pointedShoe, shirtAndTie } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « caricature » (maquette `johnny-05-caricature.svg`).
 *
 * Dessin de presse : longue tête au gros menton, grand nez crochu, petits yeux ronds,
 * torse étroit, longues jambes fines, souliers pointus, chapeau penché. Toon 2 tons,
 * rayures tennis, trait d'encre (coque inversée).
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 289).
 */

const C = {
  suit: '#22305A',
  stripe: '#506398',
  skin: '#F1C094',
  neck: '#E3AE80',
  hair: '#5A3A22',
  ink: '#1B1B1B',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 289);
const INK = S.s(1.6);

function build(): CharacterRig {
  // Hanches à y = 198, épaules à y = 130, base du cou à y = 114, bord du chapeau à y = 32.
  const rig = createRig({
    hipY: S.y(198),
    hipX: S.s(6.5),
    thigh: S.s(42),
    shin: S.s(42),
    shoulderX: S.s(22),
    shoulderY: S.s(68),
    upperArm: S.s(36),
    forearm: S.s(36),
    neckY: S.s(84),
    hatY: S.s(82),
    eyeY: S.y(63),
  }, 'ink', { swagger: 1 });

  const suit = pinstripe(C.suit, C.stripe, S.s(7), S.s(1.1));
  const skin = toon2(C.skin);
  const faceMat = (map: THREE.Texture) => toonWith({ map });

  // --- Longues jambes fines, souliers pointus ------------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    hang(leg, S, 11, 42, suit, 0, 0.95);
    hang(knee, S, 11, 42, suit, 0, 0.95);
    part(foot, pointedShoe(S, 27, 11, 8, 0.25), toon2(C.ink), 0, -S.s(3), 0);
  }

  // --- Torse étroit -------------------------------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 205], [10, 203], [14, 200], [17, 160], [20, 128], [17, 117], [8, 114], [0, 113]], 198, 0.75), suit);
  decal({
    key: 'carica-shirt', target: jacket, parent: rig.torso, space: S, box: [91, 112, 109, 152],
    material: faceMat,
    paint: (ctx) => shirtAndTie(ctx, [93, 115, 107, 115, 100, 134], [98, 119, 102, 119, 103, 144, 100, 148, 97, 144]),
  });

  // --- Longs bras fins, mains ovales -----------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 8, 36, suit, 0, 0.95);
    hang(elbow, S, 8, 36, suit, 0, 0.95);
    part(hand, ellipsoid(S, 7, 9, 6), skin, 0, -S.s(7), 0);
  }

  // --- Cou, longue tête, gros menton, grand nez ---------------------------------------------
  const hy = (v: number) => S.s(114 - v);
  part(rig.head, new THREE.CylinderGeometry(S.s(5), S.s(5), S.s(24), 14), toon2(C.neck), 0, hy(104), -S.s(2));
  const skull = part(rig.head, ellipsoid(S, 22, 34, 21, 32, 24), skin, S.x(101), hy(64), 0);
  // Le menton déborde à droite et en avant, comme sur le dessin.
  const chin = part(rig.head, ellipsoid(S, 18, 13, 17), skin, S.x(106), hy(96), S.s(4));
  // Calotte de cheveux : front dégagé (ligne à y ≈ 46).
  hairCap(rig.head, S, toon2(C.hair), { rx: 23, ry: 35, rz: 22, x: 1, y: hy(64), angle: Math.PI * 0.42, tilt: -0.42 });

  // Nez crochu : un gros fuseau qui sort du visage et pique vers le bas.
  const hit = surfaceAt(skull, S.x(108), S.y(72));
  if (hit) {
    const g = ellipsoid(S, 8, 13, 9);
    g.rotateX(0.75);
    g.rotateZ(0.35);
    const nose = part(rig.head, g, skin);
    nose.position.copy(toLocal(rig.head, hit.point)).add(new THREE.Vector3(S.s(2), -S.s(4), S.s(6)));
  }

  // Sourcils en accent circonflexe, bouche droite sur le menton.
  const face = decal({
    key: 'carica-face', target: skull, parent: rig.head, space: S, box: [84, 42, 122, 60],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.ink, 2.5, 'M88 54 Q94 48 100 53');
      draw.line(ctx, C.ink, 2.5, 'M106 52 Q112 46 118 51');
    },
  });
  face.renderOrder = 1;
  // Petits yeux ronds noirs.
  for (const [key, cx, cy] of [['carica-eyeL', 94, 63], ['carica-eyeR', 112, 62]] as const) {
    paintedEye({
      key, target: skull, parent: rig.head, S, box: [cx - 4, cy - 4, cx + 4, cy + 4], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => draw.ellipse(ctx, C.ink, cx, cy, 2.6, 2.6),
    });
  }

  // --- Chapeau penché (rotation de -10° dans la maquette) --------------------------------------
  rig.hat.position.x = S.x(102);
  rig.hat.rotation.z = THREE.MathUtils.degToRad(10);
  fedora(rig.hat, S, {
    brimY: 32, brimRx: 32, x0: 84, cx: 86, cy: 8, topY: 6, bandTop: 25,
    brim: toon2(C.brim), crown: toon2(C.suit), band: toon2(C.band),
  });

  inkOutline(rig.root, INK, C.ink);

  // La bouche est sur le menton (volume séparé) : on la dessine après le trait d'encre.
  const mouth = decal({
    key: 'carica-mouth', target: chin, parent: rig.head, space: S, box: [94, 89, 120, 98],
    material: faceMat,
    paint: (ctx) => draw.line(ctx, C.ink, 2.5, 'M98 94 L116 93'),
  });
  mouth.renderOrder = 1;
  return rig;
}

export const johnnyCaricature: StyleDef = {
  id: 'johnny-05-caricature',
  name: 'Caricature',
  kind: 'johnny',
  blurb: 'Gros menton, grand nez, longues jambes : le dessin de presse.',
  backdrop: '#E5CDB4',
  build,
};
