import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, toonTextured } from '../core/Toon';
import { pinstripeTexture } from '../core/CanvasTextures';

/**
 * Johnny Ace — style « Formes fortes » : forme dominante = TRIANGLE INVERSÉ.
 *  - épaules très larges, taille très fine, longues jambes fines ;
 *  - tête en « médiator » (large en haut, menton pointu), grosses mains ;
 *  - costume bleu nuit à fines rayures, chemise blanche, cravate fine ;
 *  - cheveux bruns coiffés en arrière, fedora assorti au costume avec ruban, porté penché ;
 *  - sourire en coin, sourcil relevé, clin d'œil.
 *
 * Animations procédurales (aucun fichier externe) : démarche chaloupée (il se déhanche et
 * frime, une main dans la poche), course, saut, accroupi, et sa POSE DE RÉFÉRENCE à l'arrêt :
 * jambes croisées, une main dans la poche, l'autre qui touche le bord du fedora penché.
 *
 * Principe : à chaque image on calcule une « cible » pour chaque articulation (démarche,
 * puis on mélange avec les poses : accroupi, pose de référence…), puis chaque articulation
 * glisse en douceur vers sa cible.
 */

const COLORS = {
  suit: '#27336b',
  suitStripe: '#7080bc',
  shirt: '#f7f4ee',
  tie: '#141826',
  skin: '#f1c39d',
  hair: '#4a2c1a',
  hatBand: '#0d0f18',
  shoes: '#15121a',
  eyeWhite: '#fffdf6',
  pupil: '#1a1420',
  brows: '#3a2214',
  mouth: '#7a2e2a',
};

/** Hauteur du bassin quand Johnny est debout. */
const HIP_Y = 1.03;

export interface AnimState {
  /** Vitesse horizontale (m/s). */
  speed: number;
  grounded: boolean;
  verticalVelocity: number;
  running: boolean;
  crouching: boolean;
}

/** Toutes les valeurs animées (angles en radians, positions en mètres, échelles). */
const JOINTS = [
  'hipsY', 'hipsX', 'hipsRotY', 'hipsRotZ',
  'legLx', 'legLz', 'legRx', 'legRz', 'kneeL', 'kneeR',
  'torsoX', 'torsoY', 'torsoZ',
  'armLx', 'armLz', 'armRx', 'armRz', 'elbowL', 'elbowR', 'handL', 'handR',
  'headX', 'headY', 'headZ', 'hatZ',
] as const;
type Joint = (typeof JOINTS)[number];
type Pose = Record<Joint, number>;

const REST: Pose = {
  hipsY: HIP_Y, hipsX: 0, hipsRotY: 0, hipsRotZ: 0,
  legLx: 0, legLz: 0, legRx: 0, legRz: 0, kneeL: 0, kneeR: 0,
  torsoX: 0, torsoY: 0, torsoZ: 0,
  armLx: 0, armLz: -0.1, armRx: 0, armRz: 0.1, elbowL: -0.15, elbowR: -0.15, handL: 1, handR: 1,
  headX: 0, headY: 0, headZ: 0, hatZ: 0.1,
};

/**
 * Pose de référence (section 5 du GAME_DESIGN) : jambes croisées, main gauche dans la poche,
 * main droite au bord du fedora penché, déhanché, tête inclinée avec assurance.
 * (Le côté « gauche » du modèle est celui des x négatifs.)
 */
const REFERENCE_POSE: Partial<Pose> = {
  hipsX: 0.035, hipsRotZ: 0.08, hipsRotY: -0.12,
  legLx: -0.1, legLz: 0.3, kneeL: 0.12, legRx: 0.02, legRz: -0.03, kneeR: 0,
  torsoX: -0.04, torsoY: 0.18, torsoZ: -0.12,
  armLx: 0.25, armLz: 0.42, elbowL: -0.55, handL: 0,
  armRx: -2.1, armRz: -0.6, elbowR: -2.1, handR: 1,
  headX: 0.06, headY: 0.12, headZ: -0.1, hatZ: 0.2,
};

/** Main dans la poche (pendant la marche tranquille). */
const POCKET_ARM: Partial<Pose> = { armLx: 0.25, armLz: 0.42, elbowL: -0.55, handL: 0 };

export class JohnnyModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private hat = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private kneeL = new THREE.Group();
  private kneeR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private elbowL = new THREE.Group();
  private elbowR = new THREE.Group();
  private handL = new THREE.Group();
  private handR = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private brows: THREE.Mesh[] = [];
  private browBaseY: number[] = [];

  private cur: Pose = { ...REST };
  private phase = 0;
  private idleTime = 0;
  private time = 0;
  private hatGesture = -1; // < 0 : pas de geste en cours
  private landSquash = 0;
  private wasGrounded = true;
  private crouch = 0;
  private refWeight = 0;
  private pocketWeight = 0;
  private nextBlink = 2.5;
  private nextWink = 6;
  private blinkT = -1;
  private winkT = -1;

  constructor() {
    const suitTex = pinstripeTexture(COLORS.suit, COLORS.suitStripe);
    const suit = toonTextured(suitTex);
    const plainSuit = toon(COLORS.suit);
    const skin = toon(COLORS.skin);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = HIP_Y;

    // --- Longues jambes fines (pantalon rayé, chaussures vernies pointues) -----------
    for (const [leg, knee, side] of [[this.legL, this.kneeL, -1], [this.legR, this.kneeR, 1]] as const) {
      leg.position.set(side * 0.075, -0.03, 0);
      this.hips.add(leg);
      add(leg, new THREE.CylinderGeometry(0.064, 0.05, 0.5, 10), suit, 0, -0.25, 0);
      knee.position.y = -0.5;
      leg.add(knee);
      add(knee, new THREE.CylinderGeometry(0.05, 0.044, 0.44, 10), suit, 0, -0.22, 0);
      const shoe = new RoundedBoxGeometry(0.12, 0.08, 0.3, 2, 0.035);
      // Bout de chaussure effilé.
      const sp = shoe.attributes.position;
      for (let i = 0; i < sp.count; i++) if (sp.getZ(i) > 0.05) sp.setX(i, sp.getX(i) * 0.75);
      shoe.computeVertexNormals();
      add(knee, shoe, toon(COLORS.shoes), 0, -0.47, 0.06);
    }

    // --- Bassin minuscule : la taille de guêpe du triangle inversé -------------------
    add(this.hips, new RoundedBoxGeometry(0.21, 0.15, 0.15, 2, 0.06), suit, 0, 0.01, 0);
    this.torso.position.y = 0.06;
    this.hips.add(this.torso);
    // Ceinture fine.
    add(this.torso, new THREE.CylinderGeometry(0.088, 0.09, 0.035, 14).scale(1, 1, 0.8), toon(COLORS.tie), 0, 0.02, 0);
    // Veste : un cône à l'envers (pointe en bas), aplati d'avant en arrière.
    const jacket = new THREE.CylinderGeometry(0.34, 0.085, 0.62, 18);
    jacket.scale(1, 1, 0.52);
    add(this.torso, jacket, suit, 0, 0.35, 0);
    // Pans de veste sur les hanches.
    add(this.torso, new THREE.CylinderGeometry(0.09, 0.125, 0.16, 14).scale(1, 1, 0.8), suit, 0, -0.03, 0);
    // Épaules rembourrées, bien arrondies.
    for (const s of [-1, 1]) {
      add(this.torso, new THREE.SphereGeometry(0.12, 14, 10).scale(1.15, 0.8, 0.85), suit, s * 0.32, 0.6, 0);
    }
    // Plastron : le V blanc, la cravate, les revers et la pochette suivent la pente de la veste.
    const front = new THREE.Group();
    front.position.set(0, 0.5, 0.128);
    front.rotation.x = 0.21;
    this.torso.add(front);
    const vee = new THREE.CylinderGeometry(0.1, 0.0, 0.32, 3, 1).rotateY(Math.PI).scale(1, 1, 0.15);
    add(front, vee, toon(COLORS.shirt), 0, 0.02, 0.0);
    add(front, new THREE.BoxGeometry(0.032, 0.27, 0.018), toon(COLORS.tie), 0, 0.0, 0.017);
    add(front, new THREE.BoxGeometry(0.05, 0.04, 0.022), toon(COLORS.tie), 0, 0.14, 0.016);
    for (const s of [-1, 1]) {
      const lapel = add(front, new THREE.BoxGeometry(0.065, 0.3, 0.02), plainSuit, s * 0.095, 0.02, 0.012);
      lapel.rotation.z = s * 0.38;
    }
    add(front, new THREE.BoxGeometry(0.065, 0.026, 0.02), toon(COLORS.shirt), -0.2, 0.0, 0.0); // pochette

    // --- Bras et GROSSES mains cartoon --------------------------------------------------
    for (const [arm, elbow, hand, side] of [
      [this.armL, this.elbowL, this.handL, -1],
      [this.armR, this.elbowR, this.handR, 1],
    ] as const) {
      arm.position.set(side * 0.4, 0.6, 0);
      this.torso.add(arm);
      add(arm, new THREE.CylinderGeometry(0.062, 0.054, 0.32, 10), suit, 0, -0.15, 0);
      elbow.position.y = -0.31;
      arm.add(elbow);
      add(elbow, new THREE.CylinderGeometry(0.054, 0.05, 0.29, 10), suit, 0, -0.145, 0);
      add(elbow, new THREE.CylinderGeometry(0.054, 0.054, 0.05, 10), toon(COLORS.shirt), 0, -0.3, 0); // manchette
      hand.position.y = -0.38;
      elbow.add(hand);
      add(hand, new THREE.SphereGeometry(0.1, 14, 10).scale(0.82, 1.08, 0.95), skin, 0, -0.01, 0.01);
      add(hand, new THREE.SphereGeometry(0.042, 8, 6).scale(0.9, 1.3, 0.9), skin, side * -0.08, 0.03, 0.04); // pouce
    }

    // --- Cou, tête en médiator ----------------------------------------------------------
    add(this.torso, new THREE.CylinderGeometry(0.058, 0.066, 0.12, 10), skin, 0, 0.7, 0);
    add(this.torso, new THREE.CylinderGeometry(0.074, 0.08, 0.05, 12), toon(COLORS.shirt), 0, 0.665, 0); // col
    this.head.position.y = 0.74;
    this.torso.add(this.head);
    this.buildHead(skin, plainSuit);
  }

  /** Tête : sphère déformée en médiator, gros yeux expressifs, sourire en coin, fedora. */
  private buildHead(skin: THREE.Material, hatMat: THREE.Material): void {
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const R = 0.235;
    const FACE_Y = 0.27; // centre du « médiator » au-dessus de la base du cou

    const geo = new THREE.SphereGeometry(R, 28, 20);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const t = y / R; // -1 (bas) … 1 (haut)
      if (t < 0.25) {
        // Vers le bas : on resserre en pointe et on étire le menton.
        const k = (0.25 - t) / 1.25;
        p.setXYZ(i, x * 1.08 * (1 - 0.74 * Math.pow(k, 1.1)), y * (1 + 0.3 * k), z * (1 - 0.4 * k));
      } else {
        p.setXYZ(i, x * 1.08, y, z);
      }
    }
    geo.computeVertexNormals();
    const face = add(this.head, geo, skin, 0, FACE_Y, 0);
    face.updateMatrixWorld();

    // Pour coller les détails sur le visage, on lance un rayon vers l'avant du visage.
    const ray = new THREE.Raycaster();
    const surfaceZ = (x: number, y: number) => {
      ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(face, false)[0];
      return hit ? hit.point.z : 0.15;
    };

    // Gros yeux (blanc + pupille), qui peuvent cligner ou faire un clin d'œil.
    for (const s of [-1, 1]) {
      const ex = s * 0.092;
      const ey = FACE_Y + 0.025;
      const eye = new THREE.Group();
      eye.position.set(ex, ey, surfaceZ(ex, ey) - 0.012);
      this.head.add(eye);
      add(eye, new THREE.SphereGeometry(0.064, 16, 12).scale(0.8, 1.12, 0.42), toon(COLORS.eyeWhite), 0, 0, 0);
      // Pupilles qui regardent un peu de côté : regard malin.
      add(eye, new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.15, 0.6), toon(COLORS.pupil), 0.014, -0.006, 0.026);
      this.eyes.push(eye);
      // Sourcils épais ; le droit est relevé (air sûr de lui).
      const bx = s * 0.094;
      const by = ey + 0.095 + (s > 0 ? 0.014 : 0);
      const brow = add(this.head, new RoundedBoxGeometry(0.115, 0.03, 0.03, 1, 0.012), toon(COLORS.brows), bx, by, surfaceZ(bx, by) + 0.01);
      brow.rotation.z = s > 0 ? 0.22 : -0.08;
      this.brows.push(brow);
      this.browBaseY.push(by);
    }

    // Nez.
    add(this.head, new THREE.SphereGeometry(0.034, 10, 8).scale(0.9, 1, 1.2), skin, 0.005, FACE_Y - 0.05, surfaceZ(0, FACE_Y - 0.05) + 0.01);
    // Sourire en coin : un arc de tore, relevé d'un seul côté.
    const arc = Math.PI * 0.6;
    const smirk = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 6, 16, arc), toon(COLORS.mouth));
    const my = FACE_Y - 0.12;
    smirk.position.set(0.026, my, surfaceZ(0.022, my) - 0.004);
    smirk.rotation.set(-0.25, 0, -Math.PI / 2 - arc / 2 + 0.3);
    this.head.add(smirk);

    // Oreilles.
    for (const s of [-1, 1]) add(this.head, new THREE.SphereGeometry(0.038, 8, 6).scale(0.5, 1, 0.8), skin, s * (R + 0.02), FACE_Y - 0.01, -0.01);

    // Cheveux bruns plaqués en arrière (sur le dessus et l'arrière du crâne) + favoris.
    const hair = add(this.head, new THREE.SphereGeometry(R + 0.012, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), toon(COLORS.hair), 0, FACE_Y + 0.01, -0.02);
    hair.rotation.x = -0.86;
    hair.scale.set(1.1, 1.0, 1.04);
    for (const s of [-1, 1]) add(this.head, new THREE.BoxGeometry(0.022, 0.08, 0.05), toon(COLORS.hair), s * (R + 0.01), FACE_Y + 0.02, 0.03);

    // --- Fedora assorti au costume, ruban, pincement, porté penché ------------------
    this.hat.position.set(-0.01, FACE_Y + 0.17, -0.015);
    this.hat.rotation.x = -0.08;
    this.hat.rotation.z = REST.hatZ;
    this.head.add(this.hat);
    const brim = add(this.hat, new THREE.CylinderGeometry(0.34, 0.35, 0.026, 28), hatMat, 0, 0, 0);
    brim.scale.set(1.0, 1, 1.1);
    // Bord légèrement relevé à l'arrière, cassé vers l'avant.
    const bp = brim.geometry.attributes.position;
    for (let i = 0; i < bp.count; i++) bp.setY(i, bp.getY(i) + Math.max(0, -bp.getZ(i) - 0.12) * 0.25);
    brim.geometry.computeVertexNormals();
    const crown = new THREE.CylinderGeometry(0.18, 0.215, 0.2, 20);
    // Pincement caractéristique sur le dessus du fedora.
    const cp = crown.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      if (cp.getY(i) > 0.09) cp.setY(i, cp.getY(i) - 0.04 * Math.max(0, Math.cos(Math.atan2(cp.getZ(i), cp.getX(i)) * 2)));
    }
    crown.computeVertexNormals();
    add(this.hat, crown, hatMat, 0, 0.11, 0).scale.set(1, 1, 1.1);
    add(this.hat, new THREE.CylinderGeometry(0.217, 0.217, 0.055, 20), toon(COLORS.hatBand), 0, 0.04, 0).scale.set(1, 1, 1.1);
  }

  /** Lance le geste « ajuster le fedora ». */
  tipHat(): void {
    if (this.hatGesture < 0) this.hatGesture = 0;
  }

  /** Lance un clin d'œil. */
  wink(): void {
    if (this.winkT < 0) this.winkT = 0;
  }

  /** Hauteurs utiles à la caméra (pivot de la 3e personne et yeux en vue subjective). */
  cameraHeights(): { pivot: number; eyes: number } {
    const drop = (HIP_Y - this.cur.hipsY) * 0.9;
    return { pivot: 1.68 - drop, eyes: 1.8 - drop };
  }

  animate(dt: number, s: AnimState): void {
    this.time += dt;
    const moving = s.speed > 0.3;
    const runAmount = THREE.MathUtils.clamp((s.speed - 3.8) / 2.8, 0, 1);
    const k = (rate: number) => 1 - Math.exp(-rate * dt);

    // Phase du cycle de marche proportionnelle à la distance parcourue.
    this.phase += dt * (s.speed * 2.0 + (moving ? 1 : 0));
    const swing = Math.sin(this.phase);
    const amp = moving ? THREE.MathUtils.lerp(0.5, 0.95, runAmount) : 0;
    const swagger = moving ? 1 - runAmount : 0; // le déhanché s'efface quand il court

    // Atterrissage : petit écrasement cartoon.
    if (s.grounded && !this.wasGrounded) this.landSquash = Math.min(0.18, Math.abs(s.verticalVelocity) * 0.025 + 0.06);
    this.wasGrounded = s.grounded;
    this.landSquash = Math.max(0, this.landSquash - dt * 0.9);
    this.body.scale.set(1 + this.landSquash * 0.5, 1 - this.landSquash, 1 + this.landSquash * 0.5);

    // Temps passé immobile → la pose de référence arrive après 2,5 s.
    if (moving || !s.grounded || s.crouching) this.idleTime = 0;
    else this.idleTime += dt;
    const refTarget = this.idleTime > 2.5 && this.hatGesture < 0 ? 1 : 0;
    this.refWeight = THREE.MathUtils.lerp(this.refWeight, refTarget, k(refTarget ? 3 : 9));
    this.pocketWeight = THREE.MathUtils.lerp(this.pocketWeight, moving && !s.crouching && s.grounded ? 1 - runAmount : 0, k(6));
    this.crouch = THREE.MathUtils.lerp(this.crouch, s.crouching && s.grounded ? 1 : 0, k(10));

    // ---------- 1) Démarche ----------
    const t: Pose = { ...REST };
    if (!s.grounded) {
      // En l'air : jambes repliées, bras écartés pour l'équilibre.
      Object.assign(t, {
        legLx: -0.6, legRx: 0.25, kneeL: 0.9, kneeR: 0.3,
        armLz: -0.9, armRz: 0.9, armLx: -0.3, armRx: -0.3, elbowL: -0.4, elbowR: -0.4,
        torsoX: 0.05,
      });
    } else {
      t.legLx = swing * amp;
      t.legRx = -swing * amp;
      t.kneeL = moving ? Math.max(0, -Math.cos(this.phase)) * amp * 1.3 : 0;
      t.kneeR = moving ? Math.max(0, Math.cos(this.phase)) * amp * 1.3 : 0;
      t.armLx = -swing * amp * 0.8;
      t.armRx = swing * amp * 0.9;
      t.armLz = -0.12;
      t.armRz = 0.12 + swagger * 0.08;
      t.elbowL = moving ? -0.3 - runAmount * 1.0 : -0.15;
      t.elbowR = moving ? -0.25 - runAmount * 1.0 : -0.15;
      // Le déhanché : bassin qui roule, épaules qui balancent à contretemps.
      t.hipsRotZ = swing * 0.11 * swagger + (moving ? 0 : 0.03);
      t.hipsRotY = swing * 0.14 * amp;
      t.hipsX = swing * 0.025 * swagger;
      t.torsoY = -swing * 0.22 * amp;
      t.torsoZ = -swing * 0.07 * swagger;
      t.torsoX = moving ? 0.04 + runAmount * 0.2 : 0;
      t.headY = swing * 0.1 * amp + (moving ? 0 : Math.sin(this.time * 0.5) * 0.12);
      t.headZ = moving ? 0.05 * swagger : 0;
      // Rebond à chaque pas + respiration à l'arrêt.
      const bob = moving ? Math.abs(Math.cos(this.phase)) * (0.03 + runAmount * 0.04) : Math.sin(this.time * 2) * 0.006;
      t.hipsY = HIP_Y + bob - (moving ? 0.02 : 0);
    }

    // ---------- 2) Main dans la poche en marchant (frime) ----------
    this.blend(t, POCKET_ARM, this.pocketWeight);

    // ---------- 3) Accroupi (discrétion) : genoux pliés, buste penché ----------
    if (this.crouch > 0.001) {
      const c = this.crouch;
      t.hipsY -= 0.3 * c;
      t.legLx += -0.95 * c;
      t.legRx += -0.95 * c;
      t.kneeL += 1.5 * c;
      t.kneeR += 1.5 * c;
      t.torsoX += 0.38 * c;
      t.headX += -0.3 * c;
      t.armLx += -0.35 * c;
      t.armRx += -0.35 * c;
      t.elbowL += -0.5 * c;
      t.elbowR += -0.5 * c;
    }

    // ---------- 4) Pose de référence ----------
    this.blend(t, REFERENCE_POSE, this.refWeight);

    // Chaque articulation glisse vers sa cible.
    const rate = k(14);
    for (const j of JOINTS) this.cur[j] += (t[j] - this.cur[j]) * rate;
    if (!s.grounded) this.cur.hipsY = THREE.MathUtils.lerp(this.cur.hipsY, HIP_Y, k(10));
    this.apply();

    // Ajuster le fedora de temps en temps quand il attend (hors pose de référence complète).
    if (this.idleTime > 12 && this.hatGesture < 0 && Math.floor(this.idleTime) % 14 === 12) this.tipHat();
    this.updateHatGesture(dt);
    this.updateFace(dt);
  }

  /** Mélange une pose partielle dans `t` avec le poids `w` (0 = rien, 1 = pose complète). */
  private blend(t: Pose, pose: Partial<Pose>, w: number): void {
    if (w <= 0.001) return;
    for (const key of Object.keys(pose) as Joint[]) t[key] = THREE.MathUtils.lerp(t[key], pose[key]!, w);
  }

  private apply(): void {
    const c = this.cur;
    this.hips.position.set(c.hipsX, c.hipsY, 0);
    this.hips.rotation.set(0, c.hipsRotY, c.hipsRotZ);
    this.legL.rotation.set(c.legLx, 0, c.legLz);
    this.legR.rotation.set(c.legRx, 0, c.legRz);
    this.kneeL.rotation.x = c.kneeL;
    this.kneeR.rotation.x = c.kneeR;
    this.torso.rotation.set(c.torsoX, c.torsoY, c.torsoZ);
    this.armL.rotation.set(c.armLx, 0, c.armLz);
    this.armR.rotation.set(c.armRx, 0, c.armRz);
    this.elbowL.rotation.x = c.elbowL;
    this.elbowR.rotation.x = c.elbowR;
    const hl = Math.max(0.001, c.handL);
    const hr = Math.max(0.001, c.handR);
    this.handL.scale.setScalar(hl);
    this.handR.scale.setScalar(hr);
    this.head.rotation.set(c.headX, c.headY, c.headZ);
    this.hat.rotation.z = c.hatZ;
  }

  /** Clignements naturels et clins d'œil (plus fréquents quand il prend la pose). */
  private updateFace(dt: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0 && this.winkT < 0) {
      this.blinkT = 0;
      this.nextBlink = 2.5 + Math.random() * 3;
    }
    this.nextWink -= dt * (this.refWeight > 0.8 ? 2.5 : 1);
    if (this.nextWink <= 0) {
      this.wink();
      this.nextWink = 8 + Math.random() * 6;
    }
    // Ouverture de chaque œil (1 = ouvert).
    let left = 1;
    let right = 1;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const b = Math.sin(Math.min(1, this.blinkT / 0.14) * Math.PI);
      left = right = 1 - b;
      if (this.blinkT > 0.14) this.blinkT = -1;
    }
    let browDrop = 0;
    if (this.winkT >= 0) {
      this.winkT += dt;
      const w = this.winkT;
      // Fermeture rapide, tenue, réouverture.
      const closed = w < 0.08 ? w / 0.08 : w < 0.45 ? 1 : Math.max(0, 1 - (w - 0.45) / 0.12);
      left = Math.min(left, 1 - closed);
      browDrop = closed;
      if (w > 0.6) this.winkT = -1;
    }
    this.eyes[0].scale.y = Math.max(0.08, left);
    this.eyes[1].scale.y = Math.max(0.08, right);
    // Le sourcil du côté du clin d'œil s'abaisse.
    this.brows[0].position.y = this.browBaseY[0] - browDrop * 0.02;
  }

  private updateHatGesture(dt: number): void {
    if (this.hatGesture < 0) return;
    this.hatGesture += dt;
    const t = this.hatGesture;
    const duration = 1.3;
    // Courbe montée / tenue / descente.
    const k = t < 0.35 ? t / 0.35 : t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.4);
    const ease = k * k * (3 - 2 * k);
    this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, REFERENCE_POSE.armRx!, ease);
    this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, REFERENCE_POSE.armRz!, ease);
    this.elbowR.rotation.x = THREE.MathUtils.lerp(this.elbowR.rotation.x, REFERENCE_POSE.elbowR!, ease);
    // Le chapeau descend légèrement sur les yeux puis revient.
    const tilt = t > 0.35 && t < 0.9 ? Math.sin(((t - 0.35) / 0.55) * Math.PI) : 0;
    this.hat.rotation.x = -0.08 + tilt * 0.18;
    if (t > duration) {
      this.hatGesture = -1;
      this.hat.rotation.x = -0.08;
      this.wink();
    }
  }
}
