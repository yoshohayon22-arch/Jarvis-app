// Ciel et lumière principale.
//  - Le HDRI sert de fond, d'éclairage d'ambiance et de reflets.
//  - La direction du soleil (ou de la lune) est retrouvée dans le HDRI (pixel le plus
//    lumineux), puis on fait tourner le ciel pour placer l'astre où le niveau le veut :
//    ombres et ciel sont toujours cohérents.
//  - Les ombres du soleil sont statiques (calculées une fois) : coût nul par frame.

import * as THREE from 'three';
import { DataUtils } from 'three';

export interface SkyPreset {
  hdri: 'day' | 'night';
  /** Azimut voulu de l'astre (degrés, 0 = nord/-Z, 90 = est/+X, 180 = sud/+Z). */
  azimuth: number;
  /** Élévation imposée (degrés) ; si absente, celle du HDRI. */
  elevation?: number;
  sunColor: string;
  sunIntensity: number;
  envIntensity: number;
  backgroundIntensity: number;
  fogColor: string;
  fogDensity: number;
  /** Zone couverte par la carte d'ombre (demi-taille en mètres). */
  shadowExtent: number;
}

export class Sky {
  readonly sun: THREE.DirectionalLight;
  readonly sunDir = new THREE.Vector3();
  private pmrem: THREE.PMREMGenerator;
  envMap?: THREE.Texture;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight();
    this.sun.name = 'soleil';
  }

  apply(scene: THREE.Scene, hdr: THREE.DataTexture, p: SkyPreset, shadowSize: number): void {
    // 1. Où est l'astre dans l'image ?
    const local = brightestDirection(hdr);
    const az0 = Math.atan2(local.x, -local.z); // 0 = -Z, +π/2 = +X
    const wantAz = THREE.MathUtils.degToRad(p.azimuth);
    const rotY = az0 - wantAz;
    // 2. On fait tourner le ciel (fond + éclairage) pour placer l'astre.
    scene.backgroundRotation.set(0, rotY, 0);
    scene.environmentRotation.set(0, rotY, 0);
    const elev = p.elevation !== undefined ? THREE.MathUtils.degToRad(p.elevation) : Math.asin(THREE.MathUtils.clamp(local.y, -1, 1));
    this.sunDir.set(Math.sin(wantAz) * Math.cos(elev), Math.sin(elev), -Math.cos(wantAz) * Math.cos(elev)).normalize();

    this.envMap = this.pmrem.fromEquirectangular(hdr).texture;
    scene.environment = this.envMap;
    scene.environmentIntensity = p.envIntensity;
    scene.background = hdr;
    scene.backgroundIntensity = p.backgroundIntensity;
    scene.backgroundBlurriness = 0;
    scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);

    // 3. Soleil / lune avec ombres douces.
    const s = this.sun;
    s.color.set(p.sunColor);
    s.intensity = p.sunIntensity;
    s.position.copy(this.sunDir).multiplyScalar(120);
    s.target.position.set(0, 0, 0);
    s.castShadow = true;
    s.shadow.mapSize.set(shadowSize, shadowSize);
    const e = p.shadowExtent;
    const cam = s.shadow.camera;
    cam.left = -e; cam.right = e; cam.top = e; cam.bottom = -e;
    cam.near = 1; cam.far = 300;
    cam.updateProjectionMatrix();
    s.shadow.bias = -0.0002;
    s.shadow.normalBias = 0.025;
    s.shadow.radius = 3;
    scene.add(s, s.target);
  }

  dispose(): void {
    this.envMap?.dispose();
    this.pmrem.dispose();
  }
}

/**
 * Direction (dans le repère du HDRI, avant rotation) du pixel le plus lumineux.
 * On suit la convention de three.js pour les panoramas équirectangulaires.
 */
function brightestDirection(tex: THREE.DataTexture): THREE.Vector3 {
  const { width, height, data } = tex.image as { width: number; height: number; data: Uint16Array | Float32Array };
  const half = tex.type === THREE.HalfFloatType;
  const val = (i: number) => (half ? DataUtils.fromHalfFloat((data as Uint16Array)[i]) : (data as Float32Array)[i]);
  let best = -1, bx = 0, by = 0;
  // Seulement l'hémisphère supérieur, échantillonné une ligne sur deux.
  for (let y = 0; y < height / 2; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const l = val(i) * 0.2126 + val(i + 1) * 0.7152 + val(i + 2) * 0.0722;
      if (l > best) { best = l; bx = x; by = y; }
    }
  }
  // flipY : la ligne 0 des données est le haut du panorama (v = 1).
  const u = (bx + 0.5) / width;
  const v = 1 - (by + 0.5) / height;
  const phi = (u - 0.5) * Math.PI * 2;
  const theta = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi));
}
