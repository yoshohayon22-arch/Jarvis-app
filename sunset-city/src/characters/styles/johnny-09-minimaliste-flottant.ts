import * as THREE from 'three';
import { createRig, decal, draw, part, soft, surfaceAt, SvgSpace, toLocal, type CharacterRig } from '../Rig';
import type { StyleDef } from './types';

/**
 * Johnny « minimaliste flottant » (maquette `johnny-09-minimaliste-flottant.svg`).
 *
 * Le corps est une simple capsule (`CapsuleGeometry`) : pas de bras ni de jambes, seulement
 * des mains et des pieds qui flottent. Matériaux lisses et doux avec un léger reflet,
 * comme les dégradés de la maquette. Pas de contour.
 *
 * Les pièces `legL/R` et `armL/R` du squelette existent mais restent vides : les mains et
 * les pieds flottent au bout de membres invisibles, donc toutes les animations communes
 * (marche, course, saut, pose) marchent sans rien changer.
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 286).
 */

const C = {
  suit: '#283770',
  shirt: '#F7F2E8',
  tie: '#8C1C2B',
  skin: '#F4C9A2',
  hair: '#5A3A22',
  eyes: '#1B1B1B',
  mouth: '#7A3B2A',
  shoes: '#151515',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 286);

function build(): CharacterRig {
  // Pivot des hanches (invisible) à y = 240 ; « épaules » à y = 150 ; cou à y = 120.
  const rig = createRig({
    hipY: S.y(240),
    hipX: S.s(16),
    thigh: S.s(19),
    shin: S.s(19),
    shoulderX: S.s(50),
    shoulderY: S.s(90),
    upperArm: S.s(22),
    forearm: S.s(21),
    neckY: S.s(120),
    hatY: S.s(68),
    eyeY: S.y(86),
  }, 'none', { pocketHand: false, swagger: 0.5 });

  const suit = soft(C.suit, 0.45);
  const skin = soft(C.skin, 0.6);

  // --- Pieds flottants (ovales noirs) ---------------------------------------------------
  for (const foot of [rig.footL, rig.footR]) {
    const g = new THREE.SphereGeometry(1, 20, 12);
    g.scale(S.s(15), S.s(8), S.s(20));
    part(foot, g, soft(C.shoes, 0.35), 0, 0, S.s(4));
  }

  // --- Corps : une capsule (y = 122 → 264) -------------------------------------------------
  const R = 34;
  const body = part(rig.torso, new THREE.CapsuleGeometry(S.s(R), S.s(142 - 2 * R), 10, 28), suit, 0, S.s(240 - 193), 0);
  body.scale.z = 0.82;
  // Plastron en V et cravate, épousant la courbe de la capsule.
  decal({
    key: 'mini-shirt', target: body, parent: rig.torso, space: S, box: [84, 120, 116, 176],
    material: (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.6 }),
    paint: (ctx) => {
      draw.path(ctx, C.shirt, 'M86 124 L114 124 L100 160 Z');
      draw.path(ctx, C.tie, 'M98 130 L102 130 L103 166 L100 172 L97 166 Z');
    },
  });

  // --- Mains flottantes (boules) ---------------------------------------------------------
  for (const hand of [rig.handL, rig.handR]) part(hand, new THREE.SphereGeometry(S.s(11), 20, 14), skin, 0, -S.s(2), 0);

  // --- Tête ronde ------------------------------------------------------------------------
  const hy = (v: number) => S.s(120 - v); // hauteur SVG → au-dessus du pivot du cou
  const head = part(rig.head, new THREE.SphereGeometry(S.s(36), 32, 22), skin, 0, hy(82), 0);
  // Cheveux bruns plaqués en arrière : une calotte qui dégage le visage.
  // Ligne des cheveux : haut du front devant (y = 64), tempes jusqu'aux oreilles (y = 82).
  const hair = part(rig.head, new THREE.SphereGeometry(S.s(37), 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), soft(C.hair, 0.7), 0, hy(82), 0);
  hair.rotation.x = -0.5;
  // Yeux ovales (ils clignent), posés sur la sphère.
  for (const x of [88, 112]) {
    const hit = surfaceAt(head, S.x(x), S.y(86));
    if (!hit) continue;
    const g = new THREE.SphereGeometry(1, 14, 10);
    g.scale(S.s(3.5), S.s(6), S.s(2));
    const eye = part(rig.head, g, soft(C.eyes, 0.3));
    eye.position.copy(toLocal(rig.head, hit.point));
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.normal);
    rig.eyes.push(eye);
  }
  // Sourcils (le droit relevé) et bouche neutre.
  const faceDecal = decal({
    key: 'mini-face', target: head, parent: rig.head, space: S, box: [76, 66, 124, 108],
    material: (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.6 }),
    paint: (ctx) => {
      draw.line(ctx, C.hair, 3, 'M81 76 L94 76');
      draw.line(ctx, C.hair, 3, 'M106 74 L119 71');
      draw.line(ctx, C.mouth, 3, 'M93 102 L107 102');
    },
  });
  faceDecal.renderOrder = 1;

  // --- Chapeau : bord ovale, calotte arrondie, ruban doré ----------------------------------
  const ty = (v: number) => S.s(52 - v); // hauteur SVG → au-dessus du pivot du chapeau (y = 52)
  const brim = part(rig.hat, new THREE.CylinderGeometry(S.s(46), S.s(46), S.s(3), 40), soft(C.brim, 0.5), 0, 0, 0);
  brim.scale.z = 0.95;
  // Calotte : profil de la courbe « M74 52 Q76 18 100 16 Q124 18 126 52 ».
  const crownPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // Courbe de Bézier quadratique de (74,52) à (100,16) avec contrôle (76,18).
    const bx = (1 - t) ** 2 * 74 + 2 * (1 - t) * t * 76 + t * t * 100;
    const by = (1 - t) ** 2 * 52 + 2 * (1 - t) * t * 18 + t * t * 16;
    crownPts.push(new THREE.Vector2(S.s(100 - bx), ty(by))); // du bord (en bas) au sommet
  }
  part(rig.hat, new THREE.LatheGeometry(crownPts, 32), suit);
  part(rig.hat, new THREE.CylinderGeometry(S.s(25.4), S.s(26.4), S.s(9), 32), soft(C.band, 0.5), 0, ty(47.5), 0);

  return rig;
}

export const johnnyMinimaliste: StyleDef = {
  id: 'johnny-09-minimaliste-flottant',
  name: 'Minimaliste flottant',
  kind: 'johnny',
  blurb: 'Une capsule, des mains et des pieds qui flottent.',
  backdrop: '#D9D3C4',
  build,
};
