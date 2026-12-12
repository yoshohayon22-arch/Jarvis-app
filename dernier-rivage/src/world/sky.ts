import * as THREE from 'three/webgpu';
import { dot, float, vec3, floor, fract, hash, length, normalWorldGeometry, normalize, positionLocal, smoothstep, step, uniform } from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { clamp, lerp, smoothstep as sstep } from '../core/rng';
import type { WeatherState } from '../core/state';
import { daylight, moonDirection, moonIllumination, sunDirection } from '../core/time';

/** Uniformes d'ambiance partagés avec l'océan, la rivière et la végétation. */
export const ENV = {
  sunDir: uniform(new THREE.Vector3(0, 1, 0)),
  sunColor: uniform(new THREE.Color(1, 1, 1)),
  horizon: uniform(new THREE.Color(0.6, 0.75, 0.9)),
  zenith: uniform(new THREE.Color(0.2, 0.4, 0.75)),
  day: uniform(1),
  wind: uniform(0.4),
  storm: uniform(0),
};

const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const NIGHT_H = C(0.012, 0.018, 0.035), NIGHT_Z = C(0.004, 0.006, 0.016);
const DAWN_H = C(0.95, 0.52, 0.3), DAWN_Z = C(0.22, 0.26, 0.48);
const DAY_H = C(0.66, 0.8, 0.93), DAY_Z = C(0.16, 0.36, 0.74);
const GREY = C(0.42, 0.46, 0.5);

export class Sky {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a3a, 1);
  readonly fog = new THREE.FogExp2(0x9ec3e6, 0.0004);
  /** Luminosité ambiante 0..1 (utile au son et aux pensées). */
  light = 1;

  private sky = new SkyMesh();
  private stars: THREE.Mesh;
  private moon: THREE.Mesh;
  private starOpacity = uniform(0);
  private sunV = new THREE.Vector3();
  private moonV = new THREE.Vector3();
  private tmp = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.sky.scale.setScalar(1000);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // Étoiles : semis procédural sur une sphère, visible seulement la nuit
    const dir = normalize(positionLocal);
    const grid = dir.mul(190);
    const cell = floor(grid), f = fract(grid).sub(0.5);
    const rnd = hash(cell.x.add(cell.y.mul(157.3)).add(cell.z.mul(113.7)));
    const star = step(0.985, rnd).mul(smoothstep(0.32, 0.02, length(f))).mul(rnd.sub(0.985).mul(60).add(0.25));
    const starMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    starMat.colorNode = vec3(star.mul(this.starOpacity).mul(smoothstep(-0.05, 0.25, dir.y)).mul(2.2));
    this.stars = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 32), starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    scene.add(this.stars);

    // Lune : une vraie sphère éclairée par le soleil, la phase apparaît toute seule
    const moonMat = new THREE.MeshBasicNodeMaterial({ fog: false });
    const lit = smoothstep(-0.05, 0.2, dot(normalWorldGeometry, ENV.sunDir));
    moonMat.colorNode = float(0.02).add(lit.mul(1.6)).mul(vec3(1, 0.97, 0.9));
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), moonMat);
    this.moon.renderOrder = -8;
    scene.add(this.moon);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -65; sc.right = 65; sc.top = 65; sc.bottom = -65; sc.near = 1; sc.far = 520;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.12;
    this.sun.shadow.radius = 3;
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = this.fog;
  }

  setShadows(enabled: boolean, size: number): void {
    this.sun.castShadow = enabled;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null as never;
    }
  }

  update(time: number, w: WeatherState, camera: THREE.Camera, focus: THREE.Vector3, underwater: boolean, jungle: number): void {
    sunDirection(time, this.sunV);
    moonDirection(time, this.moonV);
    const sy = this.sunV.y;
    const day = daylight(time);
    const moonUp = sstep(-0.05, 0.15, this.moonV.y) * moonIllumination(time);
    const overcast = w.cloud;

    // Palette du ciel selon la hauteur du soleil
    const golden = sstep(-0.12, 0.02, sy) * (1 - sstep(0.08, 0.38, sy));
    const hor = this.tmp.copy(NIGHT_H).lerp(DAY_H, day).lerp(DAWN_H, golden * 0.85);
    hor.lerp(GREY.clone().multiplyScalar(0.25 + 0.75 * day), overcast * 0.85);
    hor.r += 0.02 * moonUp; hor.g += 0.028 * moonUp; hor.b += 0.05 * moonUp;
    (ENV.horizon.value as THREE.Color).copy(hor);
    const zen = (ENV.zenith.value as THREE.Color).copy(NIGHT_Z).lerp(DAY_Z, day).lerp(DAWN_Z, golden * 0.6);
    zen.lerp(GREY.clone().multiplyScalar(0.2 + 0.6 * day), overcast * 0.8);
    zen.b += 0.03 * moonUp; zen.g += 0.015 * moonUp;

    // Lumière directionnelle : le soleil le jour, la lune la nuit
    const sunStrength = sstep(-0.03, 0.22, sy) * (1 - 0.93 * sstep(0.45, 1, overcast));
    const warm = sstep(0.0, 0.4, sy);
    const lightDir = sunStrength > 0.02 || this.moonV.y < 0 ? this.sunV : this.moonV;
    if (sunStrength > 0.02) {
      this.sun.color.setRGB(1, lerp(0.5, 0.95, warm), lerp(0.22, 0.86, warm));
      this.sun.intensity = 6.2 * sunStrength;
    } else {
      this.sun.color.setRGB(0.55, 0.68, 1);
      this.sun.intensity = 0.5 * moonUp * (1 - 0.7 * overcast);
    }
    (ENV.sunColor.value as THREE.Color).copy(this.sun.color).multiplyScalar(this.sun.intensity / 6.2);
    (ENV.sunDir.value as THREE.Vector3).copy(this.sunV);
    ENV.day.value = day;
    ENV.wind.value = w.wind;

    // L'ombre suit le joueur, par pas entiers pour ne pas scintiller
    const snap = 130 / this.sun.shadow.mapSize.x * 4;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + lightDir.x * 260, focus.y + Math.max(0.12, lightDir.y) * 260, fz + lightDir.z * 260);

    this.hemi.color.copy(zen).lerp(hor, 0.5);
    this.hemi.groundColor.setRGB(0.32, 0.27, 0.18).multiplyScalar(0.25 + 0.75 * day);
    this.hemi.intensity = lerp(0.17 + 0.45 * moonUp, 1.15, day) * (1 - 0.12 * overcast) * 3.3;
    this.light = clamp(day + 0.25 * moonUp, 0, 1);

    // Ciel physique
    this.sky.position.copy(camera.position);
    this.sky.sunPosition.value.copy(this.sunV);
    this.sky.turbidity.value = lerp(2.2, 9, overcast) + golden * 2 + w.heat * 3;
    this.sky.rayleigh.value = lerp(1.1, 0.6, overcast) + golden * 1.4;
    this.sky.mieCoefficient.value = 0.004 + 0.012 * overcast + 0.004 * w.heat;
    this.sky.cloudCoverage.value = lerp(0.22, 0.98, overcast);
    this.sky.cloudDensity.value = lerp(0.35, 0.9, overcast);
    this.sky.cloudSpeed.value = 0.00002 * (0.5 + 2 * w.wind);

    this.stars.position.copy(camera.position);
    this.stars.rotation.z = time * Math.PI * 2;
    this.starOpacity.value = (1 - day) * (1 - overcast) * (1 - 0.5 * moonUp);
    this.moon.position.copy(camera.position).addScaledVector(this.moonV, 3800);

    // Brouillard atmosphérique : brume de mer, brouillard du matin, rideau de pluie, eau trouble
    if (underwater) {
      this.fog.color.setRGB(0.02, 0.2, 0.24).multiplyScalar(0.15 + 0.85 * day);
      this.fog.density = 0.085;
    } else {
      this.fog.color.copy(hor);
      if (w.fog > 0.01) this.fog.color.lerp(this.tmp.setRGB(0.8, 0.84, 0.86).multiplyScalar(0.2 + 0.8 * day), Math.min(1, w.fog));
      this.fog.density = 0.00042 + 0.016 * w.fog * (0.35 + 0.65 * jungle) + 0.0035 * w.rain + 0.0006 * w.heat;
    }
  }
}
