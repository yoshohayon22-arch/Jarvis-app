import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRig, decal, draw, inkOutline, part, pinstripe, SvgSpace, toon2, toonWith, type CharacterRig } from '../Rig';
import { fedora, hang, lathe, paintedEye, shirtAndTie, taper } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « héroïque » (maquette `johnny-10-heroique.svg`).
 *
 * Silhouette de super-héros de comics : torse en V massif, bras épais, gros poings,
 * mâchoire carrée (tête en boîte arrondie) avec fossette au menton, petite tête par
 * rapport aux épaules, sourcils froncés, regard plissé. Toon 2 tons, rayures tennis,
 * trait d'encre épais. Pas de main dans la poche : il marche les poings serrés.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 290).
 */

const C = {
  suit: '#22305A',
  stripe: '#506398',
  skin: '#F1C094',
  neck: '#E3AE80',
  nose: '#C98A5E',
  hair: '#5A3A22',
  ink: '#1B1B1B',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 290);
const INK = S.s(1.6);

function build(): CharacterRig {
  // Hanches à y = 198, épaules à y = 114, base du cou à y = 96, bord du chapeau à y = 30.
  const rig = createRig({
    hipY: S.y(198),
    hipX: S.s(9),
    thigh: S.s(41),
    shin: S.s(41),
    shoulderX: S.s(46),
    shoulderY: S.s(84),
    upperArm: S.s(39),
    forearm: S.s(39),
    neckY: S.s(102),
    hatY: S.s(66),
    eyeY: S.y(61),
  }, 'ink', { pocketHand: false, swagger: 0.35 });

  const suit = pinstripe(C.suit, C.stripe, S.s(8), S.s(1.2));
  const skin = toon2(C.skin);
  const faceMat = (map: THREE.Texture) => toonWith({ map });

  // --- Jambes solides --------------------------------------------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    taper(leg, S, 18.5, 18, 41, suit, 2, 0.95);
    taper(knee, S, 18, 17.5, 41, suit, 0, 0.95);
    part(foot, new THREE.SphereGeometry(1, 20, 12).scale(S.s(14), S.s(6), S.s(17)), toon2(C.ink), 0, -S.s(4), S.s(4));
  }

  // --- Torse en V massif ----------------------------------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 207], [16, 205], [24, 200], [37, 150], [50, 116], [44, 101], [20, 96], [0, 95]], 198, 0.5, 40), suit);
  decal({
    key: 'hero-shirt', target: jacket, parent: rig.torso, space: S, box: [88, 94, 112, 142],
    material: faceMat,
    paint: (ctx) => shirtAndTie(ctx, [90, 97, 110, 97, 100, 126], [98, 102, 102, 102, 103, 134, 100, 139, 97, 134]),
  });

  // --- Bras épais, gros poings ------------------------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 22, 39, suit, 0, 0.95);
    hang(elbow, S, 22, 39, suit, 0, 0.95);
    part(hand, new THREE.SphereGeometry(S.s(13), 20, 14), skin, 0, -S.s(10), 0);
  }

  // --- Cou de taureau, tête carrée ---------------------------------------------------------------------
  const hy = (v: number) => S.s(96 - v);
  part(rig.head, new THREE.CylinderGeometry(S.s(11), S.s(12), S.s(24), 16), toon2(C.neck), 0, hy(86), -S.s(2));
  const head = part(rig.head, new RoundedBoxGeometry(S.s(40), S.s(64), S.s(38), 5, S.s(11)), skin, 0, hy(56), 0);
  // Dessus des cheveux (la ligne des cheveux sur le front est dessinée sur le visage).
  part(rig.head, new RoundedBoxGeometry(S.s(42), S.s(16), S.s(40), 4, S.s(7)), toon2(C.hair), 0, hy(31), -S.s(0.8));

  const face = decal({
    key: 'hero-face', target: head, parent: rig.head, space: S, box: [78, 22, 122, 90],
    material: faceMat,
    paint: (ctx) => {
      // Mèche plaquée : forme de la maquette (front à y = 36, tempes à y = 48).
      draw.path(ctx, C.hair, 'M80 48 Q78 28 96 24 L108 24 Q122 28 120 48 Q116 36 106 36 L92 36 Q84 38 80 48 Z');
      draw.line(ctx, C.ink, 3.5, 'M85 52 L97 56');
      draw.line(ctx, C.ink, 3.5, 'M115 52 L103 56');
      ctx.strokeStyle = C.nose;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D('M100 60 L97 70 L102 70'));
      draw.line(ctx, C.ink, 2.5, 'M92 76 L108 76');
      draw.line(ctx, C.ink, 2, 'M100 82 L100 87');
    },
  });
  face.renderOrder = 1;
  // Yeux plissés : deux traits.
  for (const [key, x0] of [['hero-eyeL', 86], ['hero-eyeR', 102]] as const) {
    paintedEye({
      key, target: head, parent: rig.head, S, box: [x0, 58, x0 + 12, 64], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => draw.line(ctx, C.ink, 3, `M${x0 + 2} 61 L${x0 + 10} 61`),
    });
  }

  // --- Fedora ---------------------------------------------------------------------------------------------
  fedora(rig.hat, S, {
    brimY: 30, brimRx: 36, x0: 82, cx: 84, cy: 6, topY: 4, bandTop: 23,
    brim: toon2(C.brim), crown: toon2(C.suit), band: toon2(C.band),
  });

  inkOutline(rig.root, INK, C.ink);
  return rig;
}

export const johnnyHeroique: StyleDef = {
  id: 'johnny-10-heroique',
  name: 'Héroïque',
  kind: 'johnny',
  blurb: 'Torse en V, mâchoire carrée, poings serrés : le héros de comics.',
  backdrop: '#E9D3B2',
  build,
};
