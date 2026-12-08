import * as THREE from 'three';
import { createRig, decal, draw, inkOutline, part, pinstripe, SvgSpace, toon2, toonWith, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hairCap, hang, lathe, paintedEye, shirtAndTie } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « grosse tête » (maquette `johnny-04-grosse-tete.svg`).
 *
 * Proportions de figurine : la tête ronde fait presque la moitié de la hauteur, le corps
 * est petit avec de grandes mains et de grosses chaussures. Toon 2 tons, costume à rayures
 * tennis, trait d'encre épais tout autour (coque inversée), grands yeux aux paupières
 * mi-closes (regard sérieux, pas de sourire).
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 286).
 */

const C = {
  suit: '#22305A',
  stripe: '#506398',
  skin: '#F1C094',
  ears: '#E3AE80',
  nose: '#E3A57A',
  hair: '#5A3A22',
  ink: '#1B1B1B',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 286);
const INK = S.s(1.6); // le trait de 3 de la maquette dépasse de moitié autour des formes

function build(): CharacterRig {
  // Hanches à y = 232, épaules à y = 176, base de la tête à y = 162, bord du chapeau à y = 64.
  const rig = createRig({
    hipY: S.y(232),
    hipX: S.s(7.5),
    thigh: S.s(22),
    shin: S.s(22),
    shoulderX: S.s(29),
    shoulderY: S.s(56),
    upperArm: S.s(22),
    forearm: S.s(22),
    neckY: S.s(70),
    hatY: S.s(98),
    eyeY: S.y(117),
  }, 'ink', { swagger: 0.6 });

  const suit = pinstripe(C.suit, C.stripe, S.s(8), S.s(1.2));
  const skin = toon2(C.skin);
  const faceMat = (map: THREE.Texture) => toonWith({ map });

  // --- Petites jambes rayées, grosses chaussures -------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    hang(leg, S, 13, 22, suit, 0, 0.95);
    hang(knee, S, 13, 22, suit, 0, 0.95);
    part(foot, ellipsoid(S, 13, 7, 16), toon2(C.ink), 0, -S.s(3), S.s(5));
  }

  // --- Veste courte ------------------------------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 243], [16, 241], [22, 236], [24, 200], [26, 182], [24, 168], [12, 162], [0, 161]], 232, 0.7), suit);
  decal({
    key: 'grosse-shirt', target: jacket, parent: rig.torso, space: S, box: [90, 160, 110, 204],
    material: faceMat,
    paint: (ctx) => {
      shirtAndTie(ctx, [92, 163, 108, 163, 100, 186], [98, 170, 102, 170, 103, 196, 100, 201, 97, 196]);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D('M92 163 L100 186 L108 163 M98 170 L102 170 L103 196 L100 201 L97 196 Z'));
    },
  });

  // --- Bras courts, grandes mains --------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 14, 22, suit, 0, 0.95);
    hang(elbow, S, 14, 22, suit, 0, 0.95);
    part(hand, ellipsoid(S, 9.5, 9.5, 8.5), skin, 0, -S.s(5), 0);
  }

  // --- La grosse tête ronde, ses oreilles et ses cheveux -----------------------------------
  const hy = (v: number) => S.s(162 - v);
  const head = part(rig.head, ellipsoid(S, 54, 54, 50, 48, 32), skin, 0, hy(108), 0);
  for (const x of [46, 154]) part(rig.head, ellipsoid(S, 9, 9, 6), toon2(C.ears), S.x(x), hy(114), -S.s(4));
  // Calotte : descend jusqu'aux oreilles sur les côtés, front dégagé (ligne à y ≈ 82).
  hairCap(rig.head, S, toon2(C.hair), { rx: 55.5, ry: 55.5, rz: 51.5, y: hy(108), angle: Math.PI * 0.53, tilt: -0.5 });

  // Sourcils épais, nez, bouche droite.
  const face = decal({
    key: 'grosse-face', target: head, parent: rig.head, space: S, box: [64, 88, 136, 150],
    material: faceMat,
    paint: (ctx) => {
      draw.line(ctx, C.ink, 4, 'M68 99 Q80 93 92 98');
      draw.line(ctx, C.ink, 4, 'M108 96 Q120 90 132 95');
      draw.ellipse(ctx, C.ink, 100, 132, 7.5, 5.5);
      draw.ellipse(ctx, C.nose, 100, 132, 6, 4);
      draw.line(ctx, C.ink, 3.5, 'M90 144 L110 144');
    },
  });
  face.renderOrder = 1;
  // Grands yeux blancs cerclés, paupière couleur peau à demi baissée, pupille noire.
  for (const [key, cx] of [['grosse-eyeL', 80], ['grosse-eyeR', 120]] as const) {
    paintedEye({
      key, target: head, parent: rig.head, S, box: [cx - 13, 103, cx + 13, 131], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => {
        draw.ellipse(ctx, C.ink, cx, 117, 11.5, 12.5);
        draw.ellipse(ctx, '#FFFFFF', cx, 117, 10, 11);
        draw.ellipse(ctx, C.ink, cx + 2, 120, 4, 4);
        // Paupière : la forme de la maquette « M70 114 Q80 106 90 114 », couleur peau, bordée de noir.
        const lid = new Path2D(`M${cx - 10} 114 Q${cx} 106 ${cx + 10} 114 Z`);
        ctx.fillStyle = C.skin;
        ctx.fill(lid);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke(lid);
      },
    });
  }

  // --- Grand fedora -----------------------------------------------------------------------
  fedora(rig.hat, S, {
    brimY: 64, brimRx: 66, brimThick: 5, x0: 66, cx: 68, cy: 18, topY: 14, bandTop: 52,
    brim: toon2(C.brim), crown: toon2(C.suit), band: toon2(C.band),
  });

  inkOutline(rig.root, INK, C.ink);
  return rig;
}

export const johnnyGrosseTete: StyleDef = {
  id: 'johnny-04-grosse-tete',
  name: 'Grosse tête',
  kind: 'johnny',
  blurb: 'Tête énorme, petit corps, trait d’encre épais.',
  backdrop: '#E9D3B2',
  build,
};
