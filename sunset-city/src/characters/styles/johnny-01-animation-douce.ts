import * as THREE from 'three';
import { createRig, decal, draw, part, soft, SvgSpace, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hairCap, hang, lathe, paintedEye, shirtAndTie } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « animation douce » (maquette `johnny-01-animation-douce.svg`).
 *
 * Style de film d'animation : volumes arrondis, matériaux lisses (MeshStandardMaterial) qui
 * reproduisent les dégradés doux de la maquette, grands yeux avec iris brun et reflet,
 * oreilles, pas de contour. Proportions naturelles.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 290).
 */

const C = {
  suit: '#2B3A6C', // milieu du dégradé #34467E → #151D38
  suitDark: '#1C2648',
  shirt: '#F7F2E8',
  tie: '#8C1C2B',
  skin: '#F7D0AC', // milieu du dégradé #FFE2C6 → #E0A779
  skinShade: '#E3AE80',
  nose: '#E0A779',
  hair: '#5A3A22',
  iris: '#6B4423',
  pupil: '#111111',
  mouth: '#8A3B2A',
  shoes: '#151515',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 290);

function build(): CharacterRig {
  // Hanches à y = 202, épaules à y = 130, base du cou à y = 112, bord du chapeau à y = 48.
  const rig = createRig({
    hipY: S.y(202),
    hipX: S.s(10),
    thigh: S.s(41),
    shin: S.s(41),
    shoulderX: S.s(36),
    shoulderY: S.s(72),
    upperArm: S.s(35),
    forearm: S.s(35),
    neckY: S.s(90),
    hatY: S.s(64),
    eyeY: S.y(80),
  }, 'none', { swagger: 0.8 });

  const suit = soft(C.suit, 0.5);
  const skin = soft(C.skin, 0.6);
  // Le dessin du visage garde sa luminosité (blanc des yeux bien blanc) : une part émissive.
  const faceMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissiveMap: map, emissive: new THREE.Color(0.35, 0.35, 0.35) });

  // --- Jambes (rectangles arrondis de 16 de large) et chaussures ovales ------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    hang(leg, S, 16, 41, suit, 0, 0.95);
    hang(knee, S, 16, 41, suit, 0, 0.95);
    part(foot, ellipsoid(S, 12, 6, 15), soft(C.shoes, 0.4), 0, -S.s(1), S.s(4));
  }

  // --- Veste : contour de la maquette tourné en volume ----------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 213], [20, 211], [28, 206], [31, 170], [34, 134], [30, 118], [16, 112], [0, 111]], 202, 0.62), suit);
  decal({
    key: 'douce-shirt', target: jacket, parent: rig.torso, space: S, box: [88, 110, 112, 156],
    material: faceMat,
    paint: (ctx) => shirtAndTie(ctx, [90, 113, 110, 113, 100, 142], [98, 118, 102, 118, 103, 148, 100, 153, 97, 148]),
  });

  // --- Bras et mains rondes ---------------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 16, 35, suit, 0, 0.95);
    hang(elbow, S, 16, 35, suit, 0, 0.95);
    part(hand, ellipsoid(S, 9, 9, 8), skin, 0, -S.s(6), 0);
  }

  // --- Cou, tête ovale, oreilles ----------------------------------------------------------
  const hy = (v: number) => S.s(112 - v); // ordonnée SVG → hauteur au-dessus du pivot du cou
  part(rig.head, new THREE.CylinderGeometry(S.s(6), S.s(6.5), S.s(20), 16), soft(C.skinShade, 0.6), 0, hy(104), -S.s(2));
  const head = part(rig.head, ellipsoid(S, 30, 33, 28, 36, 24), skin, 0, hy(74), 0);
  for (const x of [71, 129]) part(rig.head, ellipsoid(S, 5, 7, 4), soft(C.skinShade, 0.6), S.x(x), hy(78), -S.s(3));
  // Cheveux bruns plaqués : calotte qui laisse le front libre (ligne des cheveux à y ≈ 54).
  hairCap(rig.head, S, soft(C.hair, 0.65), { rx: 31, ry: 34, rz: 29, y: hy(74), angle: Math.PI * 0.5, tilt: -0.55 });

  // Visage : sourcils, petit nez, bouche neutre (il ne sourit pas).
  const face = decal({
    key: 'douce-face', target: head, parent: rig.head, space: S, box: [78, 60, 122, 100],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.hair, 3, 'M82 69 Q89 65 96 68');
      draw.line(ctx, C.hair, 3, 'M104 67 Q111 62 118 65');
      draw.ellipse(ctx, C.nose, 100, 89, 4, 3);
      draw.line(ctx, C.mouth, 2.5, 'M92 97 L108 97');
    },
  });
  face.renderOrder = 1;
  // Grands yeux : blanc, iris brun, pupille, petit reflet.
  for (const [key, cx] of [['douce-eyeL', 89], ['douce-eyeR', 111]] as const) {
    paintedEye({
      key, target: head, parent: rig.head, S, box: [cx - 7, 71, cx + 7, 87], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => {
        draw.ellipse(ctx, '#FFFFFF', cx, 79, 6, 7);
        draw.ellipse(ctx, C.iris, cx + 1, 80, 4, 4);
        draw.ellipse(ctx, C.pupil, cx + 1, 80, 2, 2);
        draw.ellipse(ctx, '#FFFFFF', cx + 2.5, 78.5, 1.2, 1.2);
      },
    });
  }

  // --- Fedora bleu nuit à ruban doré --------------------------------------------------------
  fedora(rig.hat, S, {
    brimY: 48, brimRx: 40, x0: 77, cx: 79, cy: 18, topY: 16, bandTop: 39,
    brim: soft(C.brim, 0.5), crown: soft(C.suit, 0.45), band: soft(C.band, 0.45),
  });

  return rig;
}

export const johnnyAnimationDouce: StyleDef = {
  id: 'johnny-01-animation-douce',
  name: 'Animation douce',
  kind: 'johnny',
  blurb: 'Volumes ronds et matières douces, grands yeux, sans contour.',
  backdrop: '#E9D3B2',
  build,
};
