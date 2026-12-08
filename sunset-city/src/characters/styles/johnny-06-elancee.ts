import * as THREE from 'three';
import { createRig, decal, draw, inkOutline, part, pinstripe, SvgSpace, toon2, toonWith, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hairCap, hang, lathe, paintedEye, pointedShoe, shirtAndTie } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « élancé » (maquette `johnny-06-elancee.svg`).
 *
 * Silhouette de mode : très grand et très fin, petite tête, torse en V, jambes
 * interminables, souliers pointus, chapeau penché, une main toujours dans la poche
 * (la droite, comme sur la maquette). Toon 2 tons, rayures tennis serrées, trait d'encre fin.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 289).
 */

const C = {
  suit: '#22305A',
  stripe: '#506398',
  skin: '#F1C094',
  neck: '#E3AE80',
  hair: '#5A3A22',
  mouth: '#7A3B2A',
  ink: '#1B1B1B',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 289);
const INK = S.s(1.35);

function build(): CharacterRig {
  // Hanches à y = 170, épaules à y = 92, base du cou à y = 82, bord du chapeau à y = 38.
  const rig = createRig({
    hipY: S.y(170),
    hipX: S.s(5.5),
    thigh: S.s(57),
    shin: S.s(57),
    shoulderX: S.s(26),
    shoulderY: S.s(78),
    upperArm: S.s(42),
    forearm: S.s(42),
    neckY: S.s(88),
    hatY: S.s(44),
    eyeY: S.y(55),
  }, 'ink', { swagger: 1, pocketSide: 'R', alwaysPocket: true });

  const suit = pinstripe(C.suit, C.stripe, S.s(6), S.s(1));
  const skin = toon2(C.skin);
  const faceMat = (map: THREE.Texture) => toonWith({ map });

  // --- Jambes interminables, souliers pointus ----------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    hang(leg, S, 9, 57, suit, 0, 0.95);
    hang(knee, S, 9, 57, suit, 0, 0.95);
    part(foot, pointedShoe(S, 25, 9, 8, 0.15), toon2(C.ink), 0, -S.s(1), 0);
  }

  // --- Torse en V : larges épaules, taille fine ------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 177], [6, 176], [10, 172], [20, 130], [30, 93], [28, 85], [20, 82], [0, 81]], 170, 0.55), suit);
  decal({
    key: 'elancee-shirt', target: jacket, parent: rig.torso, space: S, box: [91, 80, 109, 122],
    material: faceMat,
    paint: (ctx) => shirtAndTie(ctx, [93, 83, 107, 83, 100, 104], [98, 88, 102, 88, 103, 116, 100, 120, 97, 116]),
  });

  // --- Bras fins ------------------------------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 7.5, 42, suit, 0, 0.95);
    hang(elbow, S, 7.5, 42, suit, 0, 0.95);
    part(hand, ellipsoid(S, 5, 7, 4.5), skin, 0, -S.s(5), 0);
  }

  // --- Petite tête ovale ------------------------------------------------------------------------
  const hy = (v: number) => S.s(82 - v);
  part(rig.head, new THREE.CylinderGeometry(S.s(4), S.s(4), S.s(20), 12), toon2(C.neck), 0, hy(74), -S.s(1));
  const head = part(rig.head, ellipsoid(S, 15, 19, 14.5, 28, 20), skin, 0, hy(54), 0);
  hairCap(rig.head, S, toon2(C.hair), { rx: 15.7, ry: 19.8, rz: 15.3, y: hy(54), angle: Math.PI * 0.47, tilt: -0.5 });

  // Sourcils (le droit relevé), bouche droite.
  const face = decal({
    key: 'elancee-face', target: head, parent: rig.head, space: S, box: [88, 43, 112, 68],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.ink, 2, 'M90 50 L97 49');
      draw.line(ctx, C.ink, 2, 'M103 47 L110 45');
      draw.line(ctx, C.mouth, 2, 'M95 65 L106 65');
    },
  });
  face.renderOrder = 1;
  // Yeux mi-clos : deux traits.
  for (const [key, d] of [['elancee-eyeL', 'M91 55 L97 55'], ['elancee-eyeR', 'M103 55 L109 54']] as const) {
    const x0 = key.endsWith('L') ? 89 : 101;
    paintedEye({
      key, target: head, parent: rig.head, S, box: [x0, 52, x0 + 10, 58], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => draw.line(ctx, C.ink, 2.5, d),
    });
  }

  // --- Chapeau penché de 12° ---------------------------------------------------------------------
  rig.hat.rotation.z = THREE.MathUtils.degToRad(12);
  fedora(rig.hat, S, {
    brimY: 38, brimRx: 28, x0: 86, cx: 88, cy: 16, topY: 14, bandTop: 32,
    brim: toon2(C.brim), crown: toon2(C.suit), band: toon2(C.band),
  });

  inkOutline(rig.root, INK, C.ink);
  return rig;
}

export const johnnyElancee: StyleDef = {
  id: 'johnny-06-elancee',
  name: 'Élancé',
  kind: 'johnny',
  blurb: 'Très grand, très fin, main dans la poche, chapeau penché.',
  backdrop: '#E9D3B2',
  build,
};
