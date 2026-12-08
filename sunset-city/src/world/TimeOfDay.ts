import * as THREE from 'three';
import type { Sky } from './Sky';
import type { Lighting } from './Lighting';
import type { City } from './City';
import { TIME, updateNightMaterials } from './NightLights';

/**
 * Cycle jour / nuit.
 *
 * L'heure avance en continu (une journée complète dure 16 minutes à la vitesse normale).
 * Pour chaque moment clé de la journée on a dessiné une « palette » (ciel, brouillard,
 * lumières, nuages) ; entre deux moments clés, les couleurs sont mélangées en douceur.
 * La partie commence à 18 h 30, juste avant le coucher du soleil : l'heure dorée de Sunset City.
 */

interface Palette {
  /** Heure (0 à 24). */
  h: number;
  top: string; mid: string; low: string; horizon: string;
  fog: string;
  /** Lumière principale (soleil ou lune) : couleur et intensité. */
  key: string; keyI: number;
  hemiSky: string; hemiGround: string; hemiI: number;
  cloud: string; cloudShade: string;
  /** Teinte des gratte-ciel lointains. */
  skyline: string;
  stars: number;
}

const NIGHT: Omit<Palette, 'h'> = {
  top: '#070a24', mid: '#141a48', low: '#26296a', horizon: '#3b3a80', fog: '#23285a',
  key: '#9fb4ff', keyI: 0.75, hemiSky: '#7d86d8', hemiGround: '#4a3f72', hemiI: 1.15,
  cloud: '#33366c', cloudShade: '#242757', skyline: '#2a2c5e', stars: 1,
};

const KEYS: Palette[] = [
  { h: 0, ...NIGHT },
  { h: 4.6, ...NIGHT },
  { h: 5.9, top: '#2a2a6e', mid: '#7a4f9a', low: '#f08a7a', horizon: '#ffc39a', fog: '#b98aa8',
    key: '#ffb48a', keyI: 1.3, hemiSky: '#b9a6e6', hemiGround: '#e0a08c', hemiI: 1.3,
    cloud: '#f2a4b0', cloudShade: '#a86f9a', skyline: '#a8789e', stars: 0.15 },
  { h: 7.6, top: '#4a7fd6', mid: '#84b7ef', low: '#c6e0f5', horizon: '#f7e4c4', fog: '#d9d4e6',
    key: '#fff0d6', keyI: 2.4, hemiSky: '#c8dcff', hemiGround: '#f2d2b0', hemiI: 1.5,
    cloud: '#ffffff', cloudShade: '#c9d3ee', skyline: '#b8c0dc', stars: 0 },
  { h: 12, top: '#3b78d8', mid: '#6fb0f0', low: '#a8d8f6', horizon: '#e9f1f2', fog: '#cfe0ee',
    key: '#fff6e6', keyI: 2.7, hemiSky: '#cfe2ff', hemiGround: '#f0d8b8', hemiI: 1.6,
    cloud: '#ffffff', cloudShade: '#d5ddf0', skyline: '#a9bcd8', stars: 0 },
  { h: 16.5, top: '#3a62c4', mid: '#8aa6e8', low: '#f3c9a8', horizon: '#ffd9a0', fog: '#ebc0b0',
    key: '#ffe2b8', keyI: 2.6, hemiSky: '#d6c8f0', hemiGround: '#f7c49c', hemiI: 1.6,
    cloud: '#fff0e6', cloudShade: '#e0b8c8', skyline: '#c9a2b8', stars: 0 },
  // L'heure dorée : la palette d'origine du jeu.
  { h: 18.75, top: '#2d2366', mid: '#b2427f', low: '#ff7a59', horizon: '#ffc56e', fog: '#e9918a',
    key: '#ffcf9e', keyI: 2.6, hemiSky: '#d2baf0', hemiGround: '#f7b48c', hemiI: 1.6,
    cloud: '#ffb0a0', cloudShade: '#e07a8f', skyline: '#d47a9e', stars: 0 },
  { h: 19.9, top: '#1d1a4f', mid: '#5a2e78', low: '#c2507a', horizon: '#f08a6a', fog: '#8a5a86',
    key: '#ff9a7a', keyI: 1.1, hemiSky: '#9a92d8', hemiGround: '#b8789a', hemiI: 1.3,
    cloud: '#b0608a', cloudShade: '#6a3a70', skyline: '#7a5a8e', stars: 0.35 },
  { h: 21.2, ...NIGHT },
  { h: 24, ...NIGHT },
];

/** Durée d'une journée complète (secondes réelles) selon le réglage « Vitesse du temps ». */
export const DAY_LENGTHS = [Infinity, 48 * 60, 16 * 60, 4 * 60];
export const SPEED_LABELS = ['Arrêtée', 'Lente (48 min)', 'Normale (16 min)', 'Rapide (4 min)'];

export class TimeOfDay {
  /** Heure de la journée, de 0 à 24. */
  hours = 18.5;
  /** 0 = plein jour, 1 = nuit noire (néons et fenêtres allumés). */
  night = 0;
  private c = new THREE.Color();
  private c2 = new THREE.Color();
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();

  constructor(
    private readonly sky: Sky,
    private readonly lighting: Lighting,
    private readonly scene: THREE.Scene,
    private readonly city: City,
  ) {
    this.apply();
  }

  update(dt: number, speed: number): void {
    const len = DAY_LENGTHS[speed] ?? DAY_LENGTHS[2];
    if (Number.isFinite(len)) this.hours = (this.hours + (dt * 24) / len) % 24;
    TIME.value += dt;
    this.sky.update(dt);
    this.apply();
  }

  /** Avance ou recule l'heure (menu pause). */
  addHours(n: number): void {
    this.hours = (((this.hours + n) % 24) + 24) % 24;
    this.apply();
  }

  /** Heure affichée, ex. « 18:42 ». */
  get label(): string {
    const total = Math.floor(this.hours * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  private apply(): void {
    const h = this.hours;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = THREE.MathUtils.smoothstep(h, a.h, b.h);
    const mix = (ka: string, kb: string, out: THREE.Color) => out.set(ka).lerp(this.c2.set(kb), t);
    const num = (na: number, nb: number) => na + (nb - na) * t;

    // Ciel et brouillard.
    const u = this.sky.uniforms;
    mix(a.top, b.top, u.top.value);
    mix(a.mid, b.mid, u.mid.value);
    mix(a.low, b.low, u.low.value);
    mix(a.horizon, b.horizon, u.horizon.value);
    u.stars.value = num(a.stars, b.stars);
    const fog = this.scene.fog as THREE.Fog;
    mix(a.fog, b.fog, fog.color);
    this.sky.setCloudColors(mix(a.cloud, b.cloud, this.c).clone(), mix(a.cloudShade, b.cloudShade, this.c));
    this.city.setSkylineTint(mix(a.skyline, b.skyline, this.c));

    // Course du soleil : lever à l'est à 6 h, plein sud à midi, coucher à l'ouest vers 20 h 15.
    const sunA = ((h - 6) / 14.25) * Math.PI;
    this.sunDir.set(Math.cos(sunA), Math.sin(sunA) * 0.9, Math.sin(sunA) * 0.45 + 0.2).normalize();
    // La lune se lève vers 19 h à l'est et passe au nord.
    const moonA = ((((h - 19) % 24) + 24) % 24) / 12 * Math.PI;
    this.moonDir.set(Math.cos(moonA), Math.sin(moonA) * 0.75, -0.35 * Math.sin(moonA) - 0.15).normalize();
    u.sunDir.value.copy(this.sunDir);
    u.moonDir.value.copy(this.moonDir);

    // Lumière principale : le soleil, puis la lune quand il est couché (transition douce).
    const ws = THREE.MathUtils.smoothstep(this.sunDir.y, -0.06, 0.06);
    const wm = (1 - ws) * THREE.MathUtils.smoothstep(this.moonDir.y, 0.0, 0.12);
    const dir = this.sunDir.clone().multiplyScalar(ws).addScaledVector(this.moonDir, wm);
    if (dir.y < 0.08) dir.y = 0.08; // jamais d'ombre infinie au ras du sol
    this.lighting.sunDirection.copy(dir.normalize());
    const sun = this.lighting.sun;
    mix(a.key, b.key, sun.color);
    sun.intensity = num(a.keyI, b.keyI) * Math.max(ws, wm * 0.9 + (1 - ws) * 0.15);
    const hemi = this.lighting.hemi;
    mix(a.hemiSky, b.hemiSky, hemi.color);
    mix(a.hemiGround, b.hemiGround, hemi.groundColor);
    hemi.intensity = num(a.hemiI, b.hemiI);

    // Néons et fenêtres : allumés le soir, éteints au petit matin.
    this.night = h >= 12
      ? THREE.MathUtils.smoothstep(h, 19.0, 20.4)
      : 1 - THREE.MathUtils.smoothstep(h, 5.6, 6.9);
    updateNightMaterials(this.night);
  }
}
