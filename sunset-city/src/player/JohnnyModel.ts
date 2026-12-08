import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, toonTextured } from '../core/Toon';
import { pinstripeTexture } from '../core/CanvasTextures';

/**
 * Johnny Ace — le gentleman élégant façon Rat Pack.
 *  - costume ajusté bleu nuit à fines rayures, chemise blanche, cravate fine ;
 *  - cheveux bruns coiffés en arrière ;
 *  - fedora assorti au costume avec ruban ;
 *  - silhouette élancée, tête et mains légèrement exagérées, petit sourire en coin.
 *
 * Modèle construit en primitives (pas de fichier externe) avec une hiérarchie d'articulations
 * animées procéduralement : marche, course, saut, attente et le geste d'ajuster le chapeau.
 */

const COLORS = {
  suit: '#1d2647',
  suitStripe: '#56618f',
  shirt: '#f7f4ee',
  tie: '#141826',
  skin: '#f1c39d',
  hair: '#4a2c1a',
  hatBand: '#0d0f18',
  shoes: '#15121a',
  eyes: '#1a1420',
  brows: '#3a2214',
  mouth: '#8c3b34',
};

export interface AnimState {
  /** Vitesse horizontale (m/s). */
  speed: number;
  grounded: boolean;
  verticalVelocity: number;
  running: boolean;
}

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

  private phase = 0;
  private idleTime = 0;
  private hatGesture = -1; // < 0 : pas de geste en cours
  private landSquash = 0;
  private wasGrounded = true;
  private lean = 0;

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
    this.hips.position.y = 0.98;

    // --- Jambes (pantalon rayé, chaussures vernies) ---------------------------------
    for (const [leg, knee, side] of [[this.legL, this.kneeL, -1], [this.legR, this.kneeR, 1]] as const) {
      leg.position.set(side * 0.11, -0.02, 0);
      this.hips.add(leg);
      add(leg, new THREE.CylinderGeometry(0.085, 0.075, 0.48, 10), suit, 0, -0.24, 0);
      knee.position.y = -0.47;
      leg.add(knee);
      add(knee, new THREE.CylinderGeometry(0.075, 0.07, 0.44, 10), suit, 0, -0.22, 0);
      add(knee, new RoundedBoxGeometry(0.14, 0.09, 0.27, 2, 0.04), toon(COLORS.shoes), 0, -0.46, 0.05);
    }

    // --- Bassin et torse (veste cintrée : épaules larges, taille fine) --------------
    add(this.hips, new RoundedBoxGeometry(0.34, 0.2, 0.22, 2, 0.06), suit, 0, 0.02, 0);
    this.torso.position.y = 0.1;
    this.hips.add(this.torso);
    const jacket = new THREE.CylinderGeometry(0.235, 0.17, 0.56, 12);
    jacket.scale(1, 1, 0.68);
    add(this.torso, jacket, suit, 0, 0.28, 0);
    // Pans de la veste qui descendent sur les hanches.
    add(this.torso, new THREE.CylinderGeometry(0.18, 0.2, 0.18, 12).scale(1, 1, 0.7), suit, 0, -0.04, 0);
    // Plastron de chemise (V blanc), revers, cravate fine.
    const vee = new THREE.CylinderGeometry(0.095, 0.0, 0.3, 3, 1).rotateY(Math.PI).scale(1, 1, 0.2);
    add(this.torso, vee, toon(COLORS.shirt), 0, 0.42, 0.135);
    add(this.torso, new THREE.BoxGeometry(0.035, 0.26, 0.02), toon(COLORS.tie), 0, 0.41, 0.152);
    add(this.torso, new THREE.BoxGeometry(0.05, 0.04, 0.025), toon(COLORS.tie), 0, 0.54, 0.15);
    for (const s of [-1, 1]) {
      const lapel = add(this.torso, new THREE.BoxGeometry(0.06, 0.26, 0.02), plainSuit, s * 0.085, 0.43, 0.145);
      lapel.rotation.z = s * 0.35;
    }
    // Pochette blanche.
    add(this.torso, new THREE.BoxGeometry(0.06, 0.025, 0.02), toon(COLORS.shirt), -0.13, 0.46, 0.13);
    // Épaulettes.
    add(this.torso, new THREE.SphereGeometry(0.1, 10, 8).scale(1.1, 0.7, 0.9), suit, -0.22, 0.52, 0);
    add(this.torso, new THREE.SphereGeometry(0.1, 10, 8).scale(1.1, 0.7, 0.9), suit, 0.22, 0.52, 0);

    // --- Bras (avec manchettes blanches et grandes mains cartoon) -------------------
    for (const [arm, elbow, side] of [[this.armL, this.elbowL, -1], [this.armR, this.elbowR, 1]] as const) {
      arm.position.set(side * 0.25, 0.5, 0);
      this.torso.add(arm);
      add(arm, new THREE.CylinderGeometry(0.065, 0.058, 0.33, 10), suit, 0, -0.16, 0);
      elbow.position.y = -0.32;
      arm.add(elbow);
      add(elbow, new THREE.CylinderGeometry(0.058, 0.052, 0.3, 10), suit, 0, -0.15, 0);
      add(elbow, new THREE.CylinderGeometry(0.056, 0.056, 0.05, 10), toon(COLORS.shirt), 0, -0.31, 0);
      const hand = add(elbow, new THREE.SphereGeometry(0.075, 10, 8), skin, 0, -0.39, 0.01);
      hand.scale.set(0.85, 1.15, 1.0);
      add(elbow, new THREE.SphereGeometry(0.03, 6, 5), skin, side * -0.06, -0.36, 0.035); // pouce
    }

    // --- Cou et tête (un peu grosse, lisible de loin) --------------------------------
    add(this.torso, new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin, 0, 0.6, 0);
    add(this.torso, new THREE.CylinderGeometry(0.075, 0.078, 0.05, 10), toon(COLORS.shirt), 0, 0.575, 0); // col
    this.head.position.y = 0.66;
    this.torso.add(this.head);
    const face = add(this.head, new THREE.SphereGeometry(0.155, 18, 14), skin, 0, 0.14, 0);
    face.scale.set(0.95, 1.08, 1.0);
    // Mâchoire carrée de séducteur.
    add(this.head, new RoundedBoxGeometry(0.22, 0.1, 0.2, 2, 0.05), skin, 0, 0.04, 0.02);
    add(this.head, new THREE.SphereGeometry(0.028, 8, 6).scale(0.9, 1, 1.2), skin, 0, 0.12, 0.155); // nez
    for (const s of [-1, 1]) {
      add(this.head, new THREE.SphereGeometry(0.035, 8, 6).scale(0.5, 1, 0.8), skin, s * 0.15, 0.12, 0); // oreilles
      add(this.head, new THREE.SphereGeometry(0.019, 8, 6), toon(COLORS.eyes), s * 0.055, 0.165, 0.138);
      const brow = add(this.head, new THREE.BoxGeometry(0.06, 0.014, 0.015), toon(COLORS.brows), s * 0.058, 0.205, 0.14);
      brow.rotation.z = s * -0.12 + (s > 0 ? 0.15 : 0); // un sourcil malicieusement relevé
    }
    // Petit sourire en coin.
    const smirk = add(this.head, new THREE.BoxGeometry(0.07, 0.012, 0.012), toon(COLORS.mouth), 0.012, 0.06, 0.142);
    smirk.rotation.z = 0.22;

    // Cheveux bruns plaqués en arrière (visibles sous le chapeau, derrière et sur les tempes).
    const hairBack = add(this.head, new THREE.SphereGeometry(0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), toon(COLORS.hair), 0, 0.15, -0.015);
    hairBack.rotation.x = -0.35;
    hairBack.scale.set(1.0, 1.0, 1.05);
    for (const s of [-1, 1]) add(this.head, new THREE.BoxGeometry(0.02, 0.07, 0.05), toon(COLORS.hair), s * 0.148, 0.155, 0.04); // favoris

    // --- Fedora assorti au costume, avec ruban ----------------------------------------
    this.hat.position.set(0, 0.27, -0.005);
    this.hat.rotation.x = -0.08;
    this.hat.rotation.z = 0.06; // porté légèrement de travers : la classe
    this.head.add(this.hat);
    const brim = add(this.hat, new THREE.CylinderGeometry(0.26, 0.27, 0.022, 24), plainSuit, 0, 0, 0);
    brim.scale.set(1.0, 1, 1.12);
    const crown = new THREE.CylinderGeometry(0.14, 0.168, 0.17, 18);
    // Pincement caractéristique sur le dessus du fedora.
    const p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0.08) p.setY(i, p.getY(i) - 0.035 * Math.max(0, Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 2)));
    }
    crown.computeVertexNormals();
    const crownMesh = add(this.hat, crown, plainSuit, 0, 0.095, 0);
    crownMesh.scale.set(1, 1, 1.12);
    const band = add(this.hat, new THREE.CylinderGeometry(0.171, 0.171, 0.045, 18), toon(COLORS.hatBand), 0, 0.035, 0);
    band.scale.set(1, 1, 1.12);
  }

  /** Lance le geste « ajuster le fedora ». */
  tipHat(): void {
    if (this.hatGesture < 0) this.hatGesture = 0;
  }

  animate(dt: number, s: AnimState): void {
    const moving = s.speed > 0.3;
    const runAmount = THREE.MathUtils.clamp((s.speed - 3.5) / 3, 0, 1);

    // Phase du cycle de marche proportionnelle à la distance parcourue.
    this.phase += dt * (s.speed * 2.1 + (moving ? 1 : 0));
    const swing = Math.sin(this.phase);
    const amp = moving ? THREE.MathUtils.lerp(0.55, 0.95, runAmount) : 0;
    const damp = (obj: THREE.Object3D, axis: 'x' | 'y' | 'z', target: number, rate = 14) => {
      obj.rotation[axis] = THREE.MathUtils.lerp(obj.rotation[axis], target, 1 - Math.exp(-rate * dt));
    };

    // Atterrissage : petit écrasement cartoon.
    if (s.grounded && !this.wasGrounded) this.landSquash = Math.min(0.18, Math.abs(s.verticalVelocity) * 0.025 + 0.06);
    this.wasGrounded = s.grounded;
    this.landSquash = Math.max(0, this.landSquash - dt * 0.9);
    this.body.scale.set(1 + this.landSquash * 0.5, 1 - this.landSquash, 1 + this.landSquash * 0.5);

    if (!s.grounded) {
      // En l'air : jambes repliées, bras écartés.
      damp(this.legL, 'x', -0.6, 10);
      damp(this.legR, 'x', 0.25, 10);
      damp(this.kneeL, 'x', 0.9, 10);
      damp(this.kneeR, 'x', 0.3, 10);
      damp(this.armL, 'z', -0.9, 10);
      damp(this.armR, 'z', 0.9, 10);
      damp(this.armL, 'x', -0.3, 10);
      damp(this.armR, 'x', -0.3, 10);
      damp(this.elbowL, 'x', -0.4, 10);
      damp(this.elbowR, 'x', -0.4, 10);
      this.hips.position.y = THREE.MathUtils.lerp(this.hips.position.y, 0.98, 1 - Math.exp(-10 * dt));
    } else {
      damp(this.legL, 'x', swing * amp);
      damp(this.legR, 'x', -swing * amp);
      damp(this.kneeL, 'x', moving ? Math.max(0, -Math.cos(this.phase)) * amp * 1.3 : 0);
      damp(this.kneeR, 'x', moving ? Math.max(0, Math.cos(this.phase)) * amp * 1.3 : 0);
      damp(this.armL, 'x', -swing * amp * 0.8);
      damp(this.armR, 'x', swing * amp * 0.8);
      damp(this.armL, 'z', -0.08);
      damp(this.armR, 'z', 0.08);
      damp(this.elbowL, 'x', moving ? -0.3 - runAmount * 0.9 : -0.12);
      damp(this.elbowR, 'x', moving ? -0.3 - runAmount * 0.9 : -0.12);
      // Rebond à chaque pas + respiration à l'arrêt.
      const bob = moving ? Math.abs(Math.cos(this.phase)) * (0.035 + runAmount * 0.04) : Math.sin(this.idleTime * 2) * 0.006;
      this.hips.position.y = 0.98 + bob - (moving ? 0.02 : 0);
    }

    // Démarche assurée : léger balancement des épaules, inclinaison en course.
    this.lean = THREE.MathUtils.lerp(this.lean, moving ? 0.06 + runAmount * 0.18 : 0, 1 - Math.exp(-6 * dt));
    this.torso.rotation.x = this.lean;
    this.torso.rotation.y = moving ? swing * 0.12 * amp : 0;
    this.head.rotation.y = moving ? -swing * 0.08 * amp : Math.sin(this.idleTime * 0.5) * 0.15;

    // À l'arrêt depuis un moment : Johnny ajuste son fedora d'un geste.
    if (moving || !s.grounded) {
      this.idleTime = 0;
    } else {
      this.idleTime += dt;
      if (this.idleTime > 5 && this.hatGesture < 0 && Math.floor(this.idleTime) % 9 === 5) this.tipHat();
    }
    this.updateHatGesture(dt);
  }

  private updateHatGesture(dt: number): void {
    if (this.hatGesture < 0) return;
    this.hatGesture += dt;
    const t = this.hatGesture;
    const duration = 1.3;
    // Courbe montée / tenue / descente.
    const k = t < 0.35 ? t / 0.35 : t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.4);
    const ease = k * k * (3 - 2 * k);
    this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, -2.5, ease);
    this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, 0.5, ease);
    this.elbowR.rotation.x = THREE.MathUtils.lerp(this.elbowR.rotation.x, -1.6, ease);
    // Le chapeau descend légèrement sur les yeux puis revient.
    const tilt = t > 0.35 && t < 0.9 ? Math.sin(((t - 0.35) / 0.55) * Math.PI) : 0;
    this.hat.rotation.x = -0.08 + tilt * 0.16;
    if (t > duration) {
      this.hatGesture = -1;
      this.hat.rotation.x = -0.08;
    }
  }
}
