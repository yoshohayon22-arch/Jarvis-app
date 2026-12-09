import * as THREE from 'three';
import { createRig, part, toon2, type CharacterRig } from '../characters/Rig';

/**
 * Garde de sécurité (jalon 4) : uniforme gris-bleu, casquette à visière et insigne doré,
 * ceinturon, lampe torche dans la main droite. Formes rondes et simples, contour cartoon du
 * moteur de rendu : il se lit bien de loin, quel que soit le style choisi pour Johnny.
 *
 * Il utilise le même squelette (`Rig`) et les mêmes animations (`Animator`) que Johnny :
 * marche, course, accroupi… sans rien refaire. Il regarde vers +Z.
 */

export interface GuardLook {
  skin: string;
  hair: string;
  mustache: boolean;
  /** Vendeur de la bijouterie (jalon 5) : chemise, gilet, nœud papillon, lunettes ; ni casquette ni lampe. */
  vendor?: boolean;
  /** Agent de police (jalon 6) : uniforme bleu marine, casquette à damier, pas de lampe torche. */
  police?: boolean;
}

const C = {
  uniform: '#56708f',
  uniformDark: '#3d5371',
  trousers: '#2f3b56',
  cap: '#263049',
  gold: '#e0b040',
  belt: '#231d2a',
  shoes: '#17151c',
  eyes: '#17151c',
  torch: '#3a3a44',
  shirt: '#f4efe6',
  vest: '#7a2338',
  vestDark: '#5a1828',
  vendorTrousers: '#3a3346',
  policeUniform: '#2c3f86',
  policeDark: '#1f2c63',
  policeTrousers: '#1b2147',
  policeCap: '#18204a',
};

/** Verre de la lampe torche : allumé la nuit (le jeu règle sa couleur). */
export const TORCH_LENS = new THREE.MeshBasicMaterial({ color: '#fff4c2' });

let checker: THREE.Material | null = null;
/** Damier du bandeau de casquette des policiers (petite texture partagée). */
function checkerMaterial(): THREE.Material {
  if (checker) return checker;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#f4efe6' : '#151a2a';
      g.fillRect(i * 4, j * 4, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  checker = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return checker;
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
const sphere = (r: number) => new THREE.SphereGeometry(r, 18, 12);

export function buildGuard(look: GuardLook): { rig: CharacterRig; torchTip: THREE.Object3D } {
  const rig = createRig({
    hipY: 0.94,
    hipX: 0.11,
    thigh: 0.44,
    shin: 0.44,
    shoulderX: 0.255,
    shoulderY: 0.56,
    upperArm: 0.3,
    forearm: 0.29,
    neckY: 0.66,
    hatY: 0.27,
    eyeY: 1.7,
  }, 'post', { pocketHand: false, swagger: 0.15, hat: false, noReferencePose: true });

  const vendor = !!look.vendor;
  const police = !!look.police;
  const uniform = toon2(vendor ? C.shirt : police ? C.policeUniform : C.uniform);
  const trousers = toon2(vendor ? C.vendorTrousers : police ? C.policeTrousers : C.trousers);
  const skin = toon2(look.skin);

  // --- Jambes et chaussures ---------------------------------------------------------------
  for (const [leg, knee, foot] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]] as const) {
    part(leg, capsule(0.095, 0.3), trousers, 0, -0.22, 0);
    part(knee, capsule(0.085, 0.3), trousers, 0, -0.22, 0);
    const shoe = part(foot, sphere(0.1), toon2(C.shoes), 0, -0.02, 0.05);
    shoe.scale.set(0.95, 0.55, 1.5);
  }

  // --- Buste : veste d'uniforme, ceinturon, insigne, poches de poitrine --------------------
  const torso = part(rig.torso, capsule(0.215, 0.3), uniform, 0, 0.33, 0);
  torso.scale.set(1, 1, 0.78);
  if (vendor) {
    // Gilet bordeaux boutonné et nœud papillon (pas d'insigne ni de ceinturon).
    const vest = part(rig.torso, capsule(0.222, 0.22), toon2(C.vest), 0, 0.28, 0.0);
    vest.scale.set(1, 1, 0.8);
    for (const y of [0.18, 0.28, 0.38]) part(rig.torso, sphere(0.016), toon2(C.gold), 0, y, 0.178);
    part(rig.torso, new THREE.BoxGeometry(0.05, 0.08, 0.02), toon2(C.vestDark), 0, 0.06, 0.17);
    for (const s of [-1, 1]) {
      const wing = part(rig.torso, new THREE.ConeGeometry(0.035, 0.07, 4).rotateZ(s * Math.PI / 2), toon2('#1c1630'), s * 0.035, 0.53, 0.16);
      wing.scale.set(1, 1, 0.5);
    }
  }
  const belt = vendor ? null : part(rig.torso, new THREE.CylinderGeometry(0.205, 0.205, 0.08, 20), toon2(C.belt), 0, 0.06, 0);
  if (belt) {
    belt.scale.set(1.04, 1, 0.82);
    part(rig.torso, new THREE.BoxGeometry(0.07, 0.05, 0.03), toon2(C.gold), 0, 0.06, 0.17);
    const badge = part(rig.torso, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 6).rotateX(Math.PI / 2), toon2(C.gold), -0.1, 0.46, 0.155);
    badge.rotation.z = Math.PI / 6;
    for (const x of [-0.1, 0.1]) part(rig.torso, new THREE.BoxGeometry(0.1, 0.08, 0.02), toon2(police ? C.policeDark : C.uniformDark), x, 0.38, 0.158);
    // Col et cravate sombre.
    part(rig.torso, new THREE.BoxGeometry(0.05, 0.16, 0.02), toon2(C.trousers), 0, 0.5, 0.158);
  }

  // --- Bras ; la main droite tient la lampe torche, pointée vers l'avant ---------------------
  for (const [arm, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]] as const) {
    part(arm, capsule(0.07, 0.2), uniform, 0, -0.15, 0);
    part(elbow, capsule(0.064, 0.19), uniform, 0, -0.14, 0);
    part(hand, sphere(0.068), skin, 0, -0.04, 0);
  }
  const torch = new THREE.Group();
  torch.position.set(0, -0.06, 0.06);
  rig.handR.add(torch);
  torch.visible = !vendor && !police;
  part(torch, new THREE.CylinderGeometry(0.032, 0.03, 0.22, 10).rotateX(Math.PI / 2), toon2(C.torch), 0, 0, 0.06);
  part(torch, new THREE.CylinderGeometry(0.045, 0.034, 0.06, 12).rotateX(Math.PI / 2), toon2(C.torch), 0, 0, 0.19);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), TORCH_LENS);
  lens.position.set(0, 0, 0.222);
  torch.add(lens);
  const torchTip = new THREE.Object3D();
  torchTip.position.set(0, 0, 0.24);
  torch.add(torchTip);

  // --- Tête : visage rond, oreilles, nez, yeux qui clignent, moustache éventuelle -----------
  const head = rig.head;
  part(head, new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), skin, 0, 0.03, 0);
  const face = part(head, sphere(0.155), skin, 0, 0.18, 0.01);
  face.scale.set(1, 1.08, 0.98);
  for (const x of [-0.152, 0.152]) part(head, sphere(0.04), skin, x, 0.18, 0);
  part(head, sphere(0.035), toon2(look.skin === '#e9b48a' ? '#d99a72' : '#a8714c'), 0, 0.16, 0.16);
  for (const x of [-0.055, 0.055]) {
    const eye = part(head, sphere(0.022), toon2(C.eyes), x, 0.205, 0.138);
    eye.scale.set(0.8, 1.2, 0.6);
    rig.eyes.push(eye);
  }
  // Sourcils (froncés : ils surveillent !).
  for (const s of [-1, 1]) {
    const brow = part(head, new THREE.BoxGeometry(0.06, 0.014, 0.02), toon2(look.hair), s * 0.058, 0.245, 0.142);
    brow.rotation.z = s * -0.25;
  }
  if (look.mustache) {
    const m = part(head, capsule(0.022, 0.08).rotateZ(Math.PI / 2), toon2(look.hair), 0, 0.125, 0.155);
    m.scale.set(1, 1, 0.6);
  }
  // Petite bouche.
  part(head, new THREE.BoxGeometry(0.045, 0.012, 0.01), toon2('#7a3328'), 0, 0.095, 0.15);
  // Cheveux courts sur la nuque.
  const hair = part(head, sphere(0.15), toon2(look.hair), 0, 0.2, -0.03);
  hair.scale.set(1.02, 0.85, 0.95);

  if (vendor) {
    // Raie sur le côté (cheveux plaqués) et lunettes rondes.
    const top = part(head, sphere(0.158), toon2(look.hair), 0.01, 0.25, -0.01);
    top.scale.set(1.02, 0.55, 1.0);
    const rim = toon2('#2a2230');
    for (const x of [-0.058, 0.058]) part(head, new THREE.TorusGeometry(0.036, 0.008, 6, 16), rim, x, 0.205, 0.152);
    part(head, new THREE.BoxGeometry(0.04, 0.008, 0.008), rim, 0, 0.21, 0.155);
    return { rig, torchTip };
  }

  // --- Casquette : calotte, bandeau, visière, insigne -----------------------------------------
  const cap = rig.hat;
  const crown = part(cap, new THREE.CylinderGeometry(0.175, 0.155, 0.1, 20), toon2(police ? C.policeCap : C.cap), 0, 0.06, -0.005);
  crown.scale.set(1, 1, 1.04);
  // Bandeau : uni pour les gardes, à damier noir et blanc pour la police.
  const band = police ? checkerMaterial() : toon2('#151a2a');
  part(cap, new THREE.CylinderGeometry(0.158, 0.158, 0.035, 20, 1, true), band, 0, 0.0, 0);
  const visor = part(cap, new THREE.CylinderGeometry(0.13, 0.13, 0.018, 20, 1, false, -Math.PI / 2, Math.PI), toon2('#151a2a'), 0, -0.005, 0.07);
  visor.rotation.x = 0.18;
  visor.scale.set(1, 1, 0.75);
  part(cap, new THREE.CylinderGeometry(0.028, 0.028, 0.012, 8).rotateX(Math.PI / 2), toon2(C.gold), 0, 0.055, 0.17);

  return { rig, torchTip };
}
