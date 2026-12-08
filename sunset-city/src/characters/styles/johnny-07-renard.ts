import * as THREE from 'three';
import { createRig, decal, draw, inkOutline, part, pinstripe, surfaceAt, SvgSpace, toLocal, toon2, toonWith, type CharacterRig } from '../Rig';
import { ellipsoid, fedora, hang, lathe, paintedEye, shirtAndTie, taperedTube } from './kit';
import type { StyleDef } from './types';

/**
 * Johnny « renard » (maquette `johnny-07-renard.svg`).
 *
 * Johnny en renard anthropomorphe : tête orange en goutte avec un museau blanc, truffe
 * noire, yeux jaunes en amande aux pupilles fendues, sourcils froncés ; les oreilles
 * traversent le chapeau ; pattes orange ; queue touffue au bout blanc. Même costume rayé.
 * Toon 2 tons, trait d'encre (coque inversée).
 *
 * Toutes les cotes viennent du SVG (viewBox 200 × 300, sol à y = 291).
 */

const C = {
  suit: '#22305A',
  stripe: '#506398',
  fur: '#E07A2E',
  white: '#FFFFFF',
  earIn: '#3A2418',
  eyes: '#F2C14E',
  ink: '#1B1B1B',
  brim: '#151C33',
  band: '#D9A441',
};

const S = new SvgSpace(0.0078, 291);
const INK = S.s(1.6);

/** Tête en goutte (front large, museau pointu en bas), poussée vers l'avant au niveau du museau. */
function headGeometry(): THREE.BufferGeometry {
  const g = lathe(S, [[0, 44], [16, 46], [26, 54], [30, 68], [29, 78], [24, 90], [13, 100], [5, 109], [0, 114]], 114, 0.85, 36);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const svgY = 114 - p.getY(i) / S.scale;
    const t = THREE.MathUtils.clamp((svgY - 80) / 34, 0, 1); // 0 au-dessus des joues, 1 à la truffe
    p.setZ(i, p.getZ(i) * (1 - 0.35 * t) + S.s(16) * t * t);
  }
  g.computeVertexNormals();
  return g;
}

/** Oreille : pyramide plate dont la pointe part vers le haut et l'extérieur. */
function ear(parent: THREE.Object3D, base: [number, number], tip: [number, number], width: number, mat: THREE.Material, z: number, depth: number, hy: (v: number) => number): THREE.Mesh {
  const dx = S.s(tip[0] - base[0]);
  const dy = S.s(base[1] - tip[1]);
  const len = Math.hypot(dx, dy);
  const g = new THREE.ConeGeometry(S.s(width / 2), len, 4, 1);
  g.rotateY(Math.PI / 4);
  g.scale(1, 1, depth);
  const m = part(parent, g, mat, S.x(base[0]) + dx / 2, hy(base[1]) + dy / 2, z);
  m.rotation.z = -Math.atan2(dx, dy);
  return m;
}

function build(): CharacterRig {
  // Hanches à y = 202, épaules à y = 132, base de la tête à y = 114, bord du chapeau à y = 48.
  const rig = createRig({
    hipY: S.y(202),
    hipX: S.s(10),
    thigh: S.s(40),
    shin: S.s(40),
    shoulderX: S.s(36),
    shoulderY: S.s(70),
    upperArm: S.s(34),
    forearm: S.s(34),
    neckY: S.s(88),
    hatY: S.s(66),
    eyeY: S.y(73),
  }, 'ink', { swagger: 0.9 });

  const suit = pinstripe(C.suit, C.stripe, S.s(8), S.s(1.2));
  const fur = toon2(C.fur);
  const white = toon2(C.white);
  const faceMat = (map: THREE.Texture) => toonWith({ map });

  // --- Jambes et chaussures ------------------------------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    hang(leg, S, 16, 40, suit, 0, 0.95);
    hang(knee, S, 16, 40, suit, 0, 0.95);
    part(foot, ellipsoid(S, 14, 6, 16), toon2(C.ink), 0, -S.s(3), S.s(4));
  }

  // --- Veste ---------------------------------------------------------------------------------------
  const jacket = part(rig.torso, lathe(S, [[0, 213], [20, 211], [28, 206], [31, 170], [34, 134], [30, 119], [16, 114], [0, 113]], 202, 0.62), suit);
  decal({
    key: 'renard-shirt', target: jacket, parent: rig.torso, space: S, box: [86, 112, 114, 156],
    material: faceMat,
    paint: (ctx) => shirtAndTie(ctx, [88, 115, 112, 115, 100, 140], [98, 120, 102, 120, 103, 148, 100, 153, 97, 148]),
  });

  // --- Queue touffue (derrière la hanche droite), bout blanc ------------------------------------
  // Points de la maquette (x, y) + une profondeur pour passer derrière le corps.
  const hp = (x: number, y: number, z: number) => new THREE.Vector3(S.x(x), S.s(202 - y), S.s(z));
  const curve = new THREE.CatmullRomCurve3([hp(110, 206, -12), hp(138, 218, -24), hp(160, 210, -22), hp(170, 188, -16), hp(169, 166, -10)]);
  const tail = taperedTube(curve, (t) => S.s(3 + 10 * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.75) * 0.92))) * (t > 0.9 ? 0.45 + (1 - t) * 5.5 : 1), 32, 12);
  // Les 22 % du bout sont blancs (deux groupes de faces, deux matériaux).
  const split = Math.round(32 * 0.78) * 12 * 6;
  tail.clearGroups();
  tail.addGroup(0, split, 0);
  tail.addGroup(split, tail.index!.count - split, 1);
  const tailMesh = new THREE.Mesh(tail, [fur, white]);
  tailMesh.castShadow = true;
  rig.hips.add(tailMesh);

  // --- Bras, pattes orange ---------------------------------------------------------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    hang(arm, S, 16, 34, suit, 0, 0.95);
    hang(elbow, S, 16, 34, suit, 0, 0.95);
    part(hand, ellipsoid(S, 9, 8, 8), fur, 0, -S.s(6), 0);
  }

  // --- Collerette blanche, tête de renard, oreilles -------------------------------------------
  const hy = (v: number) => S.s(114 - v);
  part(rig.head, new THREE.CylinderGeometry(S.s(10.5), S.s(11.5), S.s(16), 16), white, 0, hy(110), -S.s(2));
  const head = part(rig.head, headGeometry(), fur);
  for (const side of [-1, 1]) {
    const bx = (x: number) => 100 + side * (x - 100);
    ear(rig.head, [bx(80), 50], [bx(60), 16], 27, fur, -S.s(4), 0.45, hy);
    ear(rig.head, [bx(75), 44], [bx(65), 27], 14, toon2(C.earIn), -S.s(1.2), 0.3, hy).userData.noInk = true;
  }

  // Truffe noire au bout du museau.
  const tip = surfaceAt(head, 0, S.y(109));
  if (tip) part(rig.head, ellipsoid(S, 5, 4, 4), toon2(C.ink)).position.copy(toLocal(rig.head, tip.point));

  // Museau blanc, sourcils froncés, bouche droite.
  const face = decal({
    key: 'renard-face', target: head, parent: rig.head, space: S, box: [78, 62, 122, 116],
    material: faceMat,
    paint: (ctx) => {
      draw.path(ctx, C.white, 'M82 84 Q100 78 118 84 Q112 102 100 114 Q88 102 82 84 Z');
      draw.line(ctx, C.ink, 3, 'M80 68 L96 70');
      draw.line(ctx, C.ink, 3, 'M104 69 L120 64');
      draw.line(ctx, C.ink, 2.5, 'M93 101 L107 101');
    },
  });
  face.renderOrder = 1;
  // Yeux jaunes en amande, pupilles fendues.
  for (const [key, cx] of [['renard-eyeL', 89], ['renard-eyeR', 111]] as const) {
    paintedEye({
      key, target: head, parent: rig.head, S, box: [cx - 9, 67, cx + 9, 80], material: faceMat, eyes: rig.eyes,
      paint: (ctx) => {
        const almond = new Path2D(`M${cx - 7} 74 Q${cx} 68 ${cx + 7} 74 Q${cx} 78 ${cx - 7} 74 Z`);
        ctx.fillStyle = C.eyes;
        ctx.fill(almond);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.stroke(almond);
        ctx.fillStyle = C.ink;
        ctx.fillRect(cx - 1, 72, 2, 5);
      },
    });
  }

  // --- Fedora : les oreilles passent à travers ------------------------------------------------
  fedora(rig.hat, S, {
    brimY: 48, brimRx: 40, x0: 78, cx: 80, cy: 18, topY: 16, bandTop: 39,
    brim: toon2(C.brim), crown: toon2(C.suit), band: toon2(C.band),
  });

  inkOutline(rig.root, INK, C.ink);
  return rig;
}

export const johnnyRenard: StyleDef = {
  id: 'johnny-07-renard',
  name: 'Renard',
  kind: 'johnny',
  blurb: 'Johnny en renard rusé : oreilles à travers le chapeau, queue touffue.',
  backdrop: '#E5CDB4',
  build,
};
