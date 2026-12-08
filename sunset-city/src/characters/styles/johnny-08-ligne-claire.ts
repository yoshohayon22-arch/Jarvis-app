import * as THREE from 'three';
import { cachedMaterial, createRig, decal, draw, faithful, inkOutline, part, SvgSpace, toonRamp, toonWith, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hairCap, lathe, paintedEye, pointedShoe, shirtAndTie, taper } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « ligne claire » (maquette `johnny-08-ligne-claire.svg`).
 *
 * Bande dessinée franco-belge : proportions presque réalistes, aplats de couleur avec une
 * ombre à peine marquée, trait d'encre fin et régulier, petits yeux en points, revers de
 * veste et lignes de coupe dessinés. Costume uni (pas de rayures).
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 288).
 */

const C = {
  suit: '#2A3A6A',
  lapel: '#22305A',
  seam: '#4B5E94',
  shirt: '#FFFFFF',
  tie: '#B02A35',
  skin: '#F4C9A0',
  hair: '#6B4528',
  ink: '#1B1B1B',
  brim: '#1B2547',
  band: '#E3B04B',
};

const S = new SvgSpace(0.0078, 288);
const INK = S.s(0.85); // trait de 1,6 sur la maquette

/** Aplat : toon dont l'ombre est très légère (la ligne claire n'ombre presque pas). */
function flat(color: string): THREE.MeshToonMaterial {
  const c = faithful(color);
  return cachedMaterial(`flat|${c.getHexString()}`, () => toonWith({ color: c, gradientMap: toonRamp([200, 255]) }));
}

function build(): CharacterRig {
  // Hanches à y = 188, épaules à y = 112, base du cou à y = 98, bord du chapeau à y = 43.
  const rig = createRig({
    hipY: S.y(188),
    hipX: S.s(7),
    thigh: S.s(47),
    shin: S.s(47),
    shoulderX: S.s(23),
    shoulderY: S.s(76),
    upperArm: S.s(34),
    forearm: S.s(34),
    neckY: S.s(90),
    hatY: S.s(55),
    eyeY: S.y(62),
  }, 'ink', { swagger: 0.6 });

  const suit = flat(C.suit);
  const skin = flat(C.skin);
  const faceMat = (map: THREE.Texture) => toonWith({ map, gradientMap: toonRamp([200, 255]) });

  // --- Jambes droites, souliers pointus -------------------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    taper(leg, S, 14, 13.5, 47, suit, 2, 0.9);
    taper(knee, S, 13.5, 13, 47, suit, 0, 0.9);
    part(foot, pointedShoe(S, 24, 12, 7, 0.4), flat(C.ink), 0, -S.s(3), 0);
  }

  // --- Veste droite, revers et lignes de coupe -------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 192], [20, 192], [23, 150], [26, 110], [22, 100], [14, 98], [0, 97]], 188, 0.6), suit);
  decal({
    key: 'claire-shirt', target: jacket, parent: rig.torso, space: S, box: [84, 96, 116, 192],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.seam, 1, 'M88 112 L88 190 M112 112 L112 190');
      shirtAndTie(ctx, [92, 99, 108, 99, 100, 122], [98, 103, 102, 103, 102, 130, 100, 133, 98, 130], C.shirt, C.tie);
      draw.poly(ctx, C.lapel, [88, 99, 94, 99, 100, 128, 90, 112]);
      draw.poly(ctx, C.lapel, [112, 99, 106, 99, 100, 128, 110, 112]);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D('M88 99 L94 99 L100 128 L90 112 Z M112 99 L106 99 L100 128 L110 112 Z M98 103 L102 103 L102 130 L100 133 L98 130 Z'));
    },
  });

  // --- Bras fins, mains ovales -------------------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    taper(arm, S, 9, 8.5, 34, suit, 4, 0.9);
    taper(elbow, S, 8.5, 8, 34, suit, 0, 0.9);
    part(hand, ellipsoid(S, 5, 7, 4.5), skin, 0, -S.s(6), 0);
  }

  // --- Cou, tête, oreilles, cheveux -----------------------------------------------------------------
  const hy = (v: number) => S.s(98 - v);
  part(rig.head, new THREE.CylinderGeometry(S.s(5), S.s(5), S.s(16), 12), skin, 0, hy(91), -S.s(1));
  const head = part(rig.head, lathe(S, [[0, 90], [8, 88], [12, 80], [13.5, 70], [14, 58], [12, 46], [7, 41], [0, 40]], 98, 0.95, 32), skin);
  for (const x of [86, 114]) part(rig.head, ellipsoid(S, 3, 5, 2.5), skin, S.x(x), hy(64), -S.s(2));
  hairCap(rig.head, S, flat(C.hair), { rx: 15, ry: 18.8, rz: 14.6, y: hy(58), angle: Math.PI * 0.5, tilt: -0.42 });

  // Sourcils, nez en trait, bouche droite.
  const face = decal({
    key: 'claire-face', target: head, parent: rig.head, space: S, box: [88, 52, 112, 82],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.ink, 1.4, 'M91 58 L97 57');
      draw.line(ctx, C.ink, 1.4, 'M103 56 L109 56');
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.2;
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D('M100 63 L98 72 L101 72'));
      draw.line(ctx, C.ink, 1.4, 'M95 79 L105 79');
    },
  });
  face.renderOrder = 1;
  // Yeux en points (signature de la ligne claire).
  for (const [key, cx] of [['claire-eyeL', 94], ['claire-eyeR', 106]] as const) {
    paintedEye({
      key, target: head, parent: rig.head, S, box: [cx - 3, 59, cx + 3, 65], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => draw.ellipse(ctx, C.ink, cx, 62, 1.7, 1.7),
    });
  }

  // --- Petit fedora ---------------------------------------------------------------------------------
  fedora(rig.hat, S, {
    brimY: 43, brimRx: 25, brimThick: 2.5, x0: 88, cx: 89, cy: 26, topY: 24, bandTop: 38,
    brim: flat(C.brim), crown: flat(C.suit), band: flat(C.band),
  });

  inkOutline(rig.root, INK, C.ink);
  return rig;
}

export const johnnyLigneClaire: StyleDef = {
  id: 'johnny-08-ligne-claire',
  name: 'Ligne claire',
  kind: 'johnny',
  blurb: 'BD franco-belge : aplats, trait fin, proportions réalistes.',
  backdrop: '#F2EBDD',
  build,
};
