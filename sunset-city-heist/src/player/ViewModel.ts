// Vue FPS : mains gantées de Johnny, manches de costume, lampe torche d'époque.
// Rendue dans sa propre scène (voir Graphics.ts) avec un FOV fixe, éclairée par
// une copie du soleil (atténuée à l'intérieur) et la sonde de lumière de la pièce.
//
// Animations procédurales : respiration, balancement de marche (en huit), course
// (bras qui pompent), inertie du regard, accroupi, atterrissage, clic de la lampe,
// recul de la main quand on est collé à un mur.

import * as THREE from 'three';
import { buildHand, buildForearm, type HandParts } from './HandModel';
import { buildFlashlight, TORCH_LENGTH } from './Flashlight';
import type { MotionState } from './PlayerController';

const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.01, 10);
  /** Faisceau de la lampe dans le monde (ajouté à la scène principale). */
  readonly beam: THREE.SpotLight;
  lampOn = false;

  private rig = new THREE.Group();
  private right = new THREE.Group();
  private left = new THREE.Group();
  private rightHand: HandParts;
  private leftHand: HandParts;
  private sun = new THREE.DirectionalLight('#ffffff', 0);
  private lensGlow: THREE.Mesh;
  private handLight = new THREE.PointLight('#ffd9a8', 0, 0.6, 2);
  private mats: THREE.MeshStandardMaterial[] = [];
  private bulb: THREE.MeshStandardMaterial;
  private knob: THREE.Mesh;

  // État des ressorts d'animation
  private swayPos = new THREE.Vector2();
  private swayRot = new THREE.Vector2();
  private runBlend = 0;
  private walkAmp = 0;
  private thumbAnim = 0;
  private t = 0;
  private wallPush = 0;
  private landKick = 0;

  constructor(leather: THREE.MeshStandardMaterial, wool: THREE.MeshStandardMaterial, shirt: THREE.MeshStandardMaterial) {
    this.mats = [leather, wool, shirt];
    this.scene.add(this.camera);
    this.camera.add(this.rig);

    // --- Lampe torche d'époque (axe Y local) couchée sur -Z, tenue au milieu du moletage ---
    const gripR = 0.0168;
    const torch = new THREE.Group();
    const model = buildFlashlight();
    model.rotation.x = -Math.PI / 2; // +Y (tête) → -Z
    model.position.z = 0.07; // le centre du moletage (y = 0,07) tombe dans le poing
    torch.add(model);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = m.receiveShadow = false;
        this.mats.push(m.material as THREE.MeshStandardMaterial);
      }
    });
    this.bulb = model.userData.bulb;
    this.knob = model.userData.knob;
    // Disque lumineux devant la lentille (s'allume avec la lampe, déclenche le bloom).
    const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2b0').multiplyScalar(5), transparent: true, opacity: 0, depthWrite: false });
    this.lensGlow = new THREE.Mesh(new THREE.CircleGeometry(0.022, 32), lensMat);
    this.lensGlow.position.z = -(TORCH_LENGTH - 0.07) - 0.002;
    this.lensGlow.rotation.y = Math.PI;
    torch.add(this.lensGlow);

    // --- Main droite qui tient la lampe ---
    this.rightHand = buildHand(leather, gripR, false);
    const fist = new THREE.Group();
    fist.add(this.rightHand.root);
    fist.add(torch);
    const forearmR = buildForearm(wool, shirt);
    placeForearm(forearmR, this.rightHand.wrist, new THREE.Vector3(0.22, -0.72, 0.66));
    fist.add(forearmR);
    this.right.add(fist);
    // Pose de repos : la lampe pointe vers l'avant, la main en bas à droite.
    fist.rotation.set(0.04, 0.09, 0, 'YXZ');
    this.right.position.set(0.15, -0.118, -0.36);
    this.rig.add(this.right);

    // --- Main gauche : poing fermé, visible quand on court ---
    this.leftHand = buildHand(leather, 0.006, true);
    const lfist = new THREE.Group();
    lfist.add(this.leftHand.root);
    const forearmL = buildForearm(wool, shirt);
    placeForearm(forearmL, this.leftHand.wrist, new THREE.Vector3(0.22, -0.72, 0.66));
    forearmL.scale.x = -1;
    forearmL.position.x *= -1;
    lfist.add(forearmL);
    lfist.rotation.set(0.25, -0.35, -1.1, 'YXZ');
    this.left.add(lfist);
    this.left.position.set(-0.24, -0.42, -0.36);
    this.left.visible = false;
    this.rig.add(this.left);

    this.handLight.position.set(0.16, -0.12, -0.5);
    this.rig.add(this.handLight);
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#202020', 0.05));

    // Faisceau : projecteur chaud (ampoule à incandescence), sans ombre portée.
    this.beam = new THREE.SpotLight('#ffd4a3', 0, 28, 0.42, 0.55, 1.6);
    this.beam.castShadow = false;
  }

  setFov(fov: number): void {
    // FOV de la vue FPS indépendant du FOV du monde (mains toujours à la même taille).
    this.camera.fov = 52 + (fov - 68) * 0.25;
    this.camera.updateProjectionMatrix();
  }

  resize(): void {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  toggleLamp(): void {
    this.lampOn = !this.lampOn;
    this.thumbAnim = 1;
  }

  /** Éclairage de la vue FPS : direction du soleil, visibilité, sonde locale. */
  setLighting(sunDirView: THREE.Vector3, sunColor: THREE.Color, sunIntensity: number, env: THREE.Texture | null, envIntensity: number): void {
    this.sun.position.copy(sunDirView).multiplyScalar(5);
    this.sun.color.copy(sunColor);
    this.sun.intensity = sunIntensity;
    for (const m of this.mats) {
      if (m.envMap !== env) {
        m.envMap = env;
        m.needsUpdate = true;
      }
      m.envMapIntensity = envIntensity;
    }
  }

  update(dt: number, mo: MotionState, mainCamera: THREE.PerspectiveCamera, wallDist: number, mainScene: THREE.Scene): void {
    this.t += dt;
    const t = this.t;

    // Course : la lampe s'abaisse, la main gauche apparaît et les bras pompent.
    this.runBlend = damp(this.runBlend, mo.running && mo.speed > 3.5 ? 1 : 0, 7, dt);
    const moving = mo.grounded ? Math.min(1.3, mo.speed / 3.1) : 0;
    this.walkAmp = damp(this.walkAmp, moving, 8, dt);

    // Inertie du regard : les mains « traînent » derrière la caméra.
    const lx = THREE.MathUtils.clamp(mo.lookDelta.x / Math.max(dt, 1e-3), -6, 6);
    const ly = THREE.MathUtils.clamp(mo.lookDelta.y / Math.max(dt, 1e-3), -6, 6);
    this.swayRot.x = damp(this.swayRot.x, ly * 0.022, 10, dt);
    this.swayRot.y = damp(this.swayRot.y, lx * 0.03, 10, dt);
    this.swayPos.x = damp(this.swayPos.x, -lx * 0.006, 8, dt);
    this.swayPos.y = damp(this.swayPos.y, -ly * 0.004, 8, dt);

    // Balancement de marche en « huit » (phase partagée avec les bruits de pas).
    const ph = mo.stepPhase;
    const a = this.walkAmp * (1 - this.runBlend * 0.4);
    const bobX = Math.cos(ph) * 0.011 * a;
    const bobY = -Math.abs(Math.sin(ph)) * 0.012 * a;
    // Respiration (plus marquée après une course).
    const breath = Math.sin(t * 1.6) * 0.0025 + Math.sin(t * 0.7) * 0.0015;

    this.landKick = Math.max(this.landKick, mo.landed);
    this.landKick = damp(this.landKick, 0, 6, dt);

    // Recul quand on est collé à un mur (la lampe ne traverse rien).
    this.wallPush = damp(this.wallPush, THREE.MathUtils.clamp((0.75 - wallDist) / 0.5, 0, 1), 10, dt);

    const r = this.runBlend;
    this.rig.position.set(
      this.swayPos.x + bobX,
      this.swayPos.y + bobY + breath - this.landKick * 0.05 - mo.crouch * 0.008,
      this.wallPush * 0.1,
    );
    this.rig.rotation.set(this.swayRot.x + this.landKick * 0.08, this.swayRot.y, Math.cos(ph) * 0.01 * a);

    // Main droite : pose de course = lampe tenue plus bas et inclinée, bras qui pompe.
    const pump = Math.sin(ph) * r;
    this.right.position.set(
      0.15 + r * 0.04,
      -0.118 - r * 0.07 + pump * 0.035 - this.wallPush * 0.04,
      -0.36 + r * 0.06 - pump * 0.05,
    );
    this.right.rotation.set(-r * 0.55 + pump * 0.12 - this.wallPush * 0.5, r * 0.35, r * 0.2);

    // Main gauche : n'apparaît qu'en course, en opposition de phase.
    this.left.visible = r > 0.02;
    this.left.position.set(-0.26, -0.5 + r * 0.16 - pump * 0.05, -0.36 + pump * 0.06);
    this.left.rotation.set(-0.2 - pump * 0.15, 0, 0);

    // Clic de la lampe : le pouce appuie puis remonte.
    if (this.thumbAnim > 0) this.thumbAnim = Math.max(0, this.thumbAnim - dt * 5);
    const press = Math.sin(this.thumbAnim * Math.PI);
    this.rightHand.thumb.rotation.set(0, 0, -press * 0.35);
    this.right.rotation.z += press * 0.04;

    // Lampe : lueur de la lentille + faisceau dans le monde.
    const lens = this.lensGlow.material as THREE.MeshBasicMaterial;
    lens.opacity = damp(lens.opacity, this.lampOn ? 1 : 0, 25, dt);
    this.bulb.emissiveIntensity = lens.opacity * 6;
    this.knob.position.y = this.lampOn ? 0.131 : 0.122; // glissière en avant = allumée
    this.handLight.intensity = this.lampOn ? 0.25 : 0;
    this.beam.intensity = this.lampOn ? 38 : 0;
    if (this.beam.parent !== mainScene) {
      mainScene.add(this.beam, this.beam.target);
    }
    // Le faisceau part de la position de la lampe et suit (avec un peu de retard) le regard.
    const off = new THREE.Vector3(0.18, -0.2, -0.3).applyQuaternion(mainCamera.quaternion);
    this.beam.position.copy(mainCamera.position).add(off);
    const dir = new THREE.Vector3(-this.swayRot.y * 0.6, this.swayRot.x * 0.6 - r * 0.35, -1)
      .normalize()
      .applyQuaternion(mainCamera.quaternion);
    this.beam.target.position.copy(this.beam.position).addScaledVector(dir, 10);
    this.beam.target.updateMatrixWorld();
  }
}

/** Place un avant-bras au poignet, orienté vers le coude. */
function placeForearm(arm: THREE.Group, wrist: THREE.Vector3, toElbow: THREE.Vector3): void {
  arm.position.copy(wrist);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), toElbow.clone().normalize());
}
