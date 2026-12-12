import { CONFIG } from './config';

/** Le temps de jeu est exprimé en jours (0 = jour 1 à minuit). Fonctions pures, testables. */
export const hourOf = (time: number) => (time - Math.floor(time)) * 24;
export const dayNumber = (time: number) => Math.floor(time) + 1;

export function formatHour(time: number): string {
  const h = hourOf(time);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Phase de la lune dans [0,1) : 0 = nouvelle lune, 0.5 = pleine lune. */
export function moonPhase(time: number): number {
  const p = (time + CONFIG.time.lunarOffsetDays) / CONFIG.time.lunarCycleDays;
  return p - Math.floor(p);
}

/** Fraction éclairée du disque lunaire, de 0 à 1. */
export const moonIllumination = (time: number) => (1 - Math.cos(2 * Math.PI * moonPhase(time))) / 2;

export function moonName(time: number): string {
  const p = moonPhase(time);
  const names = ['Nouvelle lune', 'Premier croissant', 'Premier quartier', 'Gibbeuse croissante', 'Pleine lune', 'Gibbeuse décroissante', 'Dernier quartier', 'Dernier croissant'];
  return names[Math.floor(p * 8 + 0.5) % 8];
}

export interface Vec3Like { x: number; y: number; z: number }

/** Direction du soleil (unitaire). Il se lève à l'est (+x) à 6 h et se couche à l'ouest à 18 h. */
export function sunDirection(time: number, out: Vec3Like): Vec3Like {
  const a = ((hourOf(time) - 6) / 24) * Math.PI * 2;
  const x = Math.cos(a), y = Math.sin(a), z = 0.28;
  const l = Math.hypot(x, y, z);
  out.x = x / l; out.y = y / l; out.z = z / l;
  return out;
}

/** La lune suit le soleil avec un retard proportionnel à sa phase : la pleine lune est donc levée toute la nuit. */
export function moonDirection(time: number, out: Vec3Like): Vec3Like {
  const a = ((hourOf(time) - 6) / 24) * Math.PI * 2 - moonPhase(time) * Math.PI * 2;
  const x = Math.cos(a), y = Math.sin(a), z = -0.2;
  const l = Math.hypot(x, y, z);
  out.x = x / l; out.y = y / l; out.z = z / l;
  return out;
}

/** 1 en plein jour, 0 en pleine nuit, transition douce à l'aube et au crépuscule. */
export function daylight(time: number): number {
  const y = sunDirection(time, { x: 0, y: 0, z: 0 }).y;
  const t = Math.min(1, Math.max(0, (y + 0.12) / 0.3));
  return t * t * (3 - 2 * t);
}
