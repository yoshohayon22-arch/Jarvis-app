import * as THREE from 'three';
import type { CharacterRig } from './Rig';

/**
 * Animations procédurales communes à tous les styles (aucun fichier d'animation).
 *
 * Elles n'agissent que sur les pièces du squelette (`Rig.ts`) : marche chaloupée avec une
 * main dans la poche, course, saut, atterrissage, accroupi, geste du chapeau, clignements,
 * et la POSE DE RÉFÉRENCE à l'arrêt (jambes croisées, main dans la poche, l'autre au bord
 * du chapeau).
 *
 * Principe : à chaque image on calcule une « cible » pour chaque articulation (démarche,
 * puis mélange avec les poses : accroupi, pose de référence…), puis chaque articulation
 * glisse en douceur vers sa cible. Les amplitudes verticales suivent la longueur des
 * jambes du style, pour qu'un petit corps ne s'enfonce pas dans le sol.
 */

export interface AnimState {
  /** Vitesse horizontale (m/s). */
  speed: number;
  grounded: boolean;
  verticalVelocity: number;
  running: boolean;
  crouching: boolean;
  /** Sprint (Johnny) : buste penché, bras qui pompent, une main qui retient le chapeau. */
  sprinting?: boolean;
  /** Vitesse de rotation (rad/s) : on penche dans les virages. */
  turnSpeed?: number;
  /** Demi-tour en pleine course : Johnny freine, le buste en arrière. */
  skid?: boolean;
}

/** Toutes les valeurs animées (angles en radians, positions en mètres, échelles). */
const JOINTS = [
  'hipsDrop', 'hipsX', 'hipsRotY', 'hipsRotZ',
  'legLx', 'legLz', 'legRx', 'legRz', 'kneeL', 'kneeR',
  'torsoX', 'torsoY', 'torsoZ',
  'armLx', 'armLz', 'armRx', 'armRz', 'elbowL', 'elbowR', 'handL', 'handR',
  'headX', 'headY', 'headZ', 'hatZ',
] as const;
type Joint = (typeof JOINTS)[number];
type Pose = Record<Joint, number>;

/** `hipsDrop` est une fraction de la longueur des jambes (0 = debout). */
const REST: Pose = {
  hipsDrop: 0, hipsX: 0, hipsRotY: 0, hipsRotZ: 0,
  legLx: 0, legLz: 0, legRx: 0, legRz: 0, kneeL: 0, kneeR: 0,
  torsoX: 0, torsoY: 0, torsoZ: 0,
  armLx: 0, armLz: -0.08, armRx: 0, armRz: 0.08, elbowL: -0.1, elbowR: -0.1, handL: 1, handR: 1,
  headX: 0, headY: 0, headZ: 0, hatZ: 0,
};

/** Pose de référence : jambes croisées, main gauche dans la poche, main droite au chapeau. */
const REFERENCE_POSE: Partial<Pose> = {
  hipsX: 0.03, hipsRotZ: 0.07, hipsRotY: -0.12,
  legLx: -0.08, legLz: 0.26, kneeL: 0.1, legRx: 0.02, legRz: -0.03, kneeR: 0,
  torsoX: -0.03, torsoY: 0.16, torsoZ: -0.1,
  armLx: 0.25, armLz: 0.42, elbowL: -0.55, handL: 0,
  armRx: -2.1, armRz: -0.55, elbowR: -2.0, handR: 1,
  headX: 0.05, headY: 0.12, headZ: -0.08, hatZ: 0.1,
};

/** Main dans la poche (pendant la marche tranquille). */
const POCKET_ARM: Partial<Pose> = { armLx: 0.25, armLz: 0.42, elbowL: -0.55, handL: 0 };

/**
 * Pose en miroir (gauche ↔ droite) : pour un style dont la main dans la poche est à droite.
 * Les rotations autour de Y et Z changent de signe, X reste.
 */
function mirror(p: Partial<Pose>): Partial<Pose> {
  const out: Partial<Pose> = {};
  for (const key of Object.keys(p) as Joint[]) {
    let target = key as string;
    if (/L(?=[xz]?$)/.test(key)) target = key.replace(/L(?=[xz]?$)/, 'R');
    else if (/R(?=[xz]?$)/.test(key)) target = key.replace(/R(?=[xz]?$)/, 'L');
    const flip = /(z|Z|RotY|RotZ|^hipsX|^torsoY|^headY)$/.test(target) ? -1 : 1;
    out[target as Joint] = p[key]! * flip;
  }
  return out;
}

export class Animator {
  private cur: Pose = { ...REST };
  private phase = 0;
  private idleTime = 0;
  private time = 0;
  private hatGesture = -1; // < 0 : pas de geste en cours
  private landSquash = 0;
  private wasGrounded = true;
  private crouch = 0;
  private refWeight = 0;
  private sprintWeight = 0;
  private skidWeight = 0;
  private lean = 0;
  private pocketWeight = 0;
  private nextBlink = 2.5;
  private blinkT = -1;
  private readonly legLength: number;
  private readonly hatBase: THREE.Euler;
  private readonly pocketPose: Partial<Pose>;
  private readonly refPose: Partial<Pose>;

  constructor(private readonly rig: CharacterRig) {
    this.legLength = rig.dims.thigh + rig.dims.shin;
    this.hatBase = rig.hat.rotation.clone();
    const right = rig.traits.pocketSide === 'R';
    this.pocketPose = right ? mirror(POCKET_ARM) : POCKET_ARM;
    // Pose de référence adaptée au personnage : sans main dans la poche, le bras reste le
    // long du corps ; sans chapeau, la main ne monte pas au bord du chapeau.
    const ref: Partial<Pose> = { ...REFERENCE_POSE };
    if (!rig.traits.pocketHand) Object.assign(ref, { armLx: 0.05, armLz: -0.12, elbowL: -0.15, handL: 1 });
    if (!rig.traits.hat) Object.assign(ref, { armRx: 0.05, armRz: 0.12, elbowR: -0.15, hatZ: 0 });
    this.refPose = right ? mirror(ref) : ref;
  }

  /** Lance le geste « ajuster le chapeau ». */
  tipHat(): void {
    if (!this.rig.traits.hat) return;
    if (this.hatGesture < 0) this.hatGesture = 0;
  }

  /** Hauteurs utiles à la caméra (pivot de la 3e personne et yeux en vue subjective). */
  cameraHeights(): { pivot: number; eyes: number } {
    const drop = this.cur.hipsDrop * this.legLength * 0.9;
    const eyes = this.rig.dims.eyeY;
    return { pivot: eyes - 0.12 - drop, eyes: eyes - drop };
  }

  update(dt: number, s: AnimState): void {
    this.time += dt;
    const traits = this.rig.traits;
    const moving = s.speed > 0.3;
    const runAmount = THREE.MathUtils.clamp((s.speed - 3.8) / 2.8, 0, 1);
    const k = (rate: number) => 1 - Math.exp(-rate * dt);
    // Les petites jambes font de plus petits pas : la cadence suit la longueur des jambes.
    const stride = THREE.MathUtils.clamp(0.95 / this.legLength, 0.8, 2.2);

    // Au-delà de la course, les foulées s'allongent plutôt que d'accélérer (pas de « moulinet »).
    const cadence = s.speed > 7 ? 7 + (s.speed - 7) * 0.45 : s.speed;
    this.phase += dt * (cadence * 2.0 * stride + (moving ? 1 : 0));
    const swing = Math.sin(this.phase);
    this.sprintWeight = THREE.MathUtils.lerp(this.sprintWeight, s.sprinting && s.grounded && moving ? 1 : 0, k(6));
    this.skidWeight = THREE.MathUtils.lerp(this.skidWeight, s.skid ? 1 : 0, k(s.skid ? 18 : 6));
    const sp = this.sprintWeight;
    const amp = moving ? THREE.MathUtils.lerp(0.5, 0.95, runAmount) + sp * 0.25 : 0;
    const swagger = (moving ? 1 - runAmount : 0) * traits.swagger;

    // Atterrissage : petit écrasement cartoon.
    if (s.grounded && !this.wasGrounded) this.landSquash = Math.min(0.18, Math.abs(s.verticalVelocity) * 0.025 + 0.06);
    this.wasGrounded = s.grounded;
    this.landSquash = Math.max(0, this.landSquash - dt * 0.9);
    this.rig.body.scale.set(1 + this.landSquash * 0.5, 1 - this.landSquash, 1 + this.landSquash * 0.5);

    // Temps passé immobile → la pose de référence arrive après 2,5 s.
    if (moving || !s.grounded || s.crouching) this.idleTime = 0;
    else this.idleTime += dt;
    const refTarget = this.idleTime > 2.5 && this.hatGesture < 0 && !traits.noReferencePose ? 1 : 0;
    this.refWeight = THREE.MathUtils.lerp(this.refWeight, refTarget, k(refTarget ? 3 : 9));
    const pocketTarget = traits.pocketHand && (moving || traits.alwaysPocket) && !s.crouching && s.grounded ? 1 - runAmount : 0;
    this.pocketWeight = THREE.MathUtils.lerp(this.pocketWeight, pocketTarget, k(6));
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
      t.armLz = -0.1;
      t.armRz = 0.1 + swagger * 0.06;
      t.elbowL = moving ? -0.3 - runAmount * 1.0 : -0.1;
      t.elbowR = moving ? -0.25 - runAmount * 1.0 : -0.1;
      // Le déhanché : bassin qui roule, épaules qui balancent à contretemps.
      t.hipsRotZ = swing * 0.1 * swagger;
      t.hipsRotY = swing * 0.14 * amp;
      t.hipsX = swing * 0.02 * swagger;
      t.torsoY = -swing * 0.2 * amp;
      t.torsoZ = -swing * 0.06 * swagger;
      t.torsoX = moving ? 0.04 + runAmount * 0.2 : 0;
      t.headY = swing * 0.1 * amp + (moving ? 0 : Math.sin(this.time * 0.5) * 0.12);
      t.headZ = moving ? 0.04 * swagger : 0;
      // Rebond à chaque pas + respiration à l'arrêt (en fraction de la longueur des jambes).
      const bob = moving ? Math.abs(Math.cos(this.phase)) * (0.03 + runAmount * 0.04) : Math.sin(this.time * 2) * 0.006;
      t.hipsDrop = -bob + (moving ? 0.02 : 0);
    }

    // ---------- 1 bis) Sprint et dérapage ----------
    if (sp > 0.001 && s.grounded) {
      t.torsoX += 0.22 * sp;
      t.headX += -0.16 * sp;
      t.hipsDrop += 0.03 * sp;
      t.elbowL += -0.5 * sp;
      t.elbowR += -0.5 * sp;
    }
    if (this.skidWeight > 0.001 && s.grounded) {
      const w = this.skidWeight;
      t.torsoX += -0.45 * w;
      t.legLx = THREE.MathUtils.lerp(t.legLx, -0.7, w);
      t.legRx = THREE.MathUtils.lerp(t.legRx, -0.2, w);
      t.kneeL = THREE.MathUtils.lerp(t.kneeL, 0.1, w);
      t.kneeR = THREE.MathUtils.lerp(t.kneeR, 0.7, w);
      t.hipsDrop += 0.12 * w;
      t.armLz += -0.7 * w;
      t.armRz += 0.7 * w;
    }

    // ---------- 2) Main dans la poche en marchant ----------
    this.blend(t, this.pocketPose, this.pocketWeight);

    // ---------- 3) Accroupi (discrétion) : genoux pliés, buste penché ----------
    if (this.crouch > 0.001) {
      const c = this.crouch;
      t.hipsDrop += 0.3 * c;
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

    // ---------- 3 bis) En sprint, la main retient le chapeau (côté opposé à la poche) ----------
    if (traits.hat && sp > 0.001) {
      const right = traits.pocketSide !== 'R';
      const hold: Partial<Pose> = right
        ? { armRx: -2.5, armRz: -0.4, elbowR: -1.7, handR: 1 }
        : { armLx: -2.5, armLz: 0.4, elbowL: -1.7, handL: 1 };
      this.blend(t, hold, sp * 0.9);
    }

    // ---------- 4) Pose de référence ----------
    this.blend(t, this.refPose, traits.pocketHand ? this.refWeight : this.refWeight * 0.6);

    // ---------- 5) Tasse de café à la main (Harlow) : avant-bras droit tenu à l'horizontale ----------
    if (traits.holdCup) {
      t.armRx = t.armRx * 0.35 - 0.12;
      t.armRz = 0.14;
      t.elbowR = -1.45;
      t.handR = 1;
    }

    // Chaque articulation glisse vers sa cible.
    const rate = k(14);
    for (const j of JOINTS) this.cur[j] += (t[j] - this.cur[j]) * rate;
    if (!s.grounded) this.cur.hipsDrop = THREE.MathUtils.lerp(this.cur.hipsDrop, 0, k(10));
    // On penche dans les virages (plus fort quand on va vite), et un peu en avant en sprint.
    const leanTarget = s.grounded
      ? THREE.MathUtils.clamp(-(s.turnSpeed ?? 0) * Math.min(1, s.speed / 9) * 0.07, -0.28, 0.28)
      : 0;
    this.lean = THREE.MathUtils.lerp(this.lean, leanTarget, k(8));
    this.rig.body.rotation.z = this.lean;
    this.apply();

    // Ajuster le chapeau de temps en temps quand il attend.
    if (this.idleTime > 12 && this.hatGesture < 0 && Math.floor(this.idleTime) % 14 === 12) this.tipHat();
    this.updateHatGesture(dt);
    this.updateBlink(dt);
  }

  /** Mélange une pose partielle dans `t` avec le poids `w` (0 = rien, 1 = pose complète). */
  private blend(t: Pose, pose: Partial<Pose>, w: number): void {
    if (w <= 0.001) return;
    for (const key of Object.keys(pose) as Joint[]) t[key] = THREE.MathUtils.lerp(t[key], pose[key]!, w);
  }

  private apply(): void {
    const c = this.cur;
    const r = this.rig;
    // L'accroupissement plie les genoux : le bassin descend de la part correspondante.
    r.hips.position.set(c.hipsX, r.dims.hipY - c.hipsDrop * this.legLength, 0);
    r.hips.rotation.set(0, c.hipsRotY, c.hipsRotZ);
    r.legL.rotation.set(c.legLx, 0, c.legLz);
    r.legR.rotation.set(c.legRx, 0, c.legRz);
    r.kneeL.rotation.x = c.kneeL;
    r.kneeR.rotation.x = c.kneeR;
    // Les pieds restent à plat pendant la marche (compensation de la jambe et du genou).
    r.footL.rotation.x = -(c.legLx + c.kneeL) * 0.6;
    r.footR.rotation.x = -(c.legRx + c.kneeR) * 0.6;
    r.torso.rotation.set(c.torsoX, c.torsoY, c.torsoZ);
    r.armL.rotation.set(c.armLx, 0, c.armLz);
    r.armR.rotation.set(c.armRx, 0, c.armRz);
    r.elbowL.rotation.x = c.elbowL;
    r.elbowR.rotation.x = c.elbowR;
    r.handL.scale.setScalar(Math.max(0.001, c.handL));
    r.handR.scale.setScalar(Math.max(0.001, c.handR));
    r.head.rotation.set(c.headX, c.headY, c.headZ);
    r.hat.rotation.set(this.hatBase.x, this.hatBase.y, this.hatBase.z + c.hatZ);
  }

  /** Clignements naturels des yeux (si le style en a). */
  private updateBlink(dt: number): void {
    const eyes = this.rig.eyes;
    if (!eyes.length) return;
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0) {
      this.blinkT = 0;
      this.nextBlink = 2.5 + Math.random() * 3;
    }
    let open = 1;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      open = 1 - Math.sin(Math.min(1, this.blinkT / 0.14) * Math.PI);
      if (this.blinkT > 0.14) this.blinkT = -1;
    }
    for (const e of eyes) e.scale.y = Math.max(0.08, open);
  }

  private updateHatGesture(dt: number): void {
    if (this.hatGesture < 0) return;
    this.hatGesture += dt;
    const t = this.hatGesture;
    const duration = 1.3;
    // Courbe montée / tenue / descente.
    const k = t < 0.35 ? t / 0.35 : t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.4);
    const ease = k * k * (3 - 2 * k);
    const r = this.rig;
    // Main du chapeau = celle qui n'est pas dans la poche.
    const right = r.traits.pocketSide !== 'R' && !r.traits.holdCup;
    const arm = right ? r.armR : r.armL;
    const elbow = right ? r.elbowR : r.elbowL;
    const p = this.refPose;
    arm.rotation.x = THREE.MathUtils.lerp(arm.rotation.x, (right ? p.armRx : p.armLx)!, ease);
    arm.rotation.z = THREE.MathUtils.lerp(arm.rotation.z, (right ? p.armRz : p.armLz)!, ease);
    elbow.rotation.x = THREE.MathUtils.lerp(elbow.rotation.x, (right ? p.elbowR : p.elbowL)!, ease);
    // Le chapeau descend légèrement sur les yeux puis revient.
    const tilt = t > 0.35 && t < 0.9 ? Math.sin(((t - 0.35) / 0.55) * Math.PI) : 0;
    r.hat.rotation.x = this.hatBase.x + tilt * 0.18;
    if (t > duration) this.hatGesture = -1;
  }
}
