import * as THREE from 'three';
import { createRig, part, SvgSpace, toon2, type CharacterRig } from '../Rig';
import type { StyleDef } from './types';

/**
 * Johnny « cubique » (maquette `johnny-03-cubique.svg`).
 *
 * Uniquement des `BoxGeometry`, comme un jouet en blocs : corps en pavés, visage en
 * « pixels » (yeux carrés, sourcils, nez et bouche en petits blocs), fines rayures du
 * costume en baguettes claires. Toon à 2 tons (une face éclairée, une face à l'ombre),
 * pas de contour.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 288).
 */

const C = {
  suit: '#2C3C6E',
  stripe: '#506398',
  shirt: '#F7F2E8',
  tie: '#8C1C2B',
  skin: '#F1C094',
  skinShade: '#E3AE80',
  hair: '#5A3A22',
  eyes: '#1B1B1B',
  mouth: '#8A3B2A',
  shoes: '#151515',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 288);

/** Pavé en unités SVG (largeur, hauteur, profondeur). */
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(S.s(w), S.s(h), S.s(d));

function build(): CharacterRig {
  // Hanches à y = 206, épaules à y = 122, base du cou à y = 120, bord du chapeau à y = 50.
  const rig = createRig({
    hipY: S.y(206),
    hipX: S.s(9.5),
    thigh: S.s(36),
    shin: S.s(36),
    shoulderX: S.s(37),
    shoulderY: S.s(84),
    upperArm: S.s(35),
    forearm: S.s(35),
    neckY: S.s(86),
    hatY: S.s(70),
    eyeY: S.y(80),
  }, 'none', { swagger: 0.45 });

  const suit = toon2(C.suit);
  const skin = toon2(C.skin);
  const stripe = toon2(C.stripe);

  // --- Jambes : deux blocs chacune, chaussures plates ------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    part(leg, box(17, 36, 17), suit, 0, -S.s(18), 0);
    part(knee, box(17, 36, 17), suit, 0, -S.s(18), 0);
    part(foot, box(20, 10, 26), toon2(C.shoes), 0, -S.s(5), S.s(4));
  }

  // --- Veste : un pavé, avec les rayures en baguettes ------------------------------------
  const D = 34; // profondeur du buste
  const jacketY = S.s(206 - 164); // centre du pavé (y = 120 → 208) au-dessus des hanches
  part(rig.torso, box(60, 88, D), suit, 0, jacketY, 0);
  for (const x of [76, 84, 114, 122]) {
    part(rig.torso, box(2, 88, 0.6), stripe, S.x(x + 1), jacketY, S.s(D / 2 + 0.3));
    part(rig.torso, box(2, 88, 0.6), stripe, S.x(x + 1), jacketY, -S.s(D / 2 + 0.3));
  }
  // Plastron blanc et cravate bordeaux.
  part(rig.torso, box(16, 30, 1), toon2(C.shirt), 0, S.s(206 - 135), S.s(D / 2 + 0.5));
  part(rig.torso, box(6, 34, 1.4), toon2(C.tie), 0, S.s(206 - 141), S.s(D / 2 + 1));

  // --- Bras : deux blocs, main cubique -------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    part(arm, box(14, 35, 15), suit, 0, -S.s(17.5), 0);
    part(elbow, box(14, 35, 15), suit, 0, -S.s(17.5), 0);
    part(hand, box(14, 14, 14), skin, 0, -S.s(7), 0);
  }

  // --- Cou et tête cubique ---------------------------------------------------------------
  const head = rig.head;
  const hy = (v: number) => S.s(120 - v); // hauteur SVG → au-dessus du pivot du cou (y = 120)
  part(head, box(14, 12, 14), toon2(C.skinShade), 0, hy(114), 0);
  const H = 56;
  part(head, box(H, H, H), skin, 0, hy(82), 0);
  const front = S.s(H / 2);
  // Cheveux : une plaque sur le dessus, l'arrière du crâne, deux favoris.
  const hair = toon2(C.hair);
  part(head, box(H + 2, 10, H + 2), hair, 0, hy(59), 0);
  part(head, box(H + 2, 26, 3), hair, 0, hy(72), -front - S.s(0.5));
  for (const x of [75, 125]) part(head, box(6, 14, 8), hair, S.x(x), hy(71), front - S.s(3.5));
  // Visage en pixels : yeux carrés (ils clignent), sourcils (le droit relevé), nez, bouche.
  for (const x of [88, 110]) {
    const eye = part(head, box(8, 8, 1), toon2(C.eyes), S.x(x), hy(80), front + S.s(0.5));
    rig.eyes.push(eye);
  }
  part(head, box(12, 3, 1), hair, S.x(88), hy(71.5), front + S.s(0.5));
  part(head, box(12, 3, 1), hair, S.x(110), hy(68.5), front + S.s(0.5));
  part(head, box(5, 8, 3), toon2(C.skinShade), S.x(100.5), hy(88), front + S.s(1.5));
  part(head, box(18, 3, 1), toon2(C.mouth), 0, hy(98.5), front + S.s(0.5));

  // --- Chapeau en blocs : bord, calotte, ruban doré -----------------------------------------
  const ty = (v: number) => S.s(50 - v); // hauteur SVG → au-dessus du pivot du chapeau (y = 50)
  part(rig.hat, box(84, 8, 84), toon2(C.brim), 0, 0, 0);
  part(rig.hat, box(52, 30, 52), suit, 0, ty(33), 0);
  part(rig.hat, box(53, 8, 53), toon2(C.band), 0, ty(42), 0);

  return rig;
}

export const johnnyCubique: StyleDef = {
  id: 'johnny-03-cubique',
  name: 'Cubique',
  kind: 'johnny',
  blurb: 'Corps en blocs, visage en pixels.',
  backdrop: '#D9D3C4',
  build,
};
