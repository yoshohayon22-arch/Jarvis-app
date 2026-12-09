import { PALETTE as P } from './palette';

/**
 * Palm Heights, les beaux quartiers de Sunset City (jalon 11).
 *
 * Une colonne de trois pâtés à l'ouest du centre-ville (x -198 → -130). Pas de boutiques ici :
 * chaque pâté est partagé entre de grandes villas (une par demi-pâté, tournées vers la rue),
 * avec pelouse, haies taillées, piscine et voiture de luxe dans l'allée. Le pâté du milieu
 * est entièrement occupé par le domaine Montclair, la cible du casse n° 2 (jalon 12).
 *
 * Au-delà du boulevard, la bande de façades qui ferme la ville est elle aussi faite de villas
 * (décor seulement : on ne peut pas y aller).
 */

/** Tout ce qui est à l'ouest de cette ligne fait partie de Palm Heights (milieu de la rue x = -123). */
export const HEIGHTS_EDGE = -123;

/** Les pâtés des villas (pas d'immeubles générés dedans). */
export const HEIGHTS_COLUMN: [number, number] = [-198, -130];

/** Les trois styles de villa. */
export type VillaStyle = 'modern' | 'hacienda' | 'colonial';

/** Couleurs par style : murs, accent (porte, volets, auvent), toit. */
export const VILLA_LOOKS: Record<VillaStyle, { walls: string[]; accent: string[]; roof: string[] }> = {
  // Moderniste des années 60 : toit plat débordant, grandes baies, mur de pierre.
  modern: { walls: ['#fbf6ec', P.cream, '#e9f1ee'], accent: [P.turquoise, P.mustard, P.sunsetOrange, P.coral], roof: ['#fbf6ec', '#e8dcc4'] },
  // Hacienda : stuc pâle, tuiles de terre cuite, arcades.
  hacienda: { walls: [P.cream, P.peach, P.sand, '#fff0dc'], accent: [P.turquoise, '#3fae6a', P.brick], roof: ['#c7604a', '#d9773f'] },
  // Néo-coloniale : deux étages, colonnes blanches, volets, toit d'ardoise.
  colonial: { walls: ['#ffffff', P.mint, '#ffe9e2', P.sky], accent: ['#2b5f4a', P.slate, '#2d2366'], roof: [P.slate, '#4a4f6a'] },
};

/** Le domaine Montclair : emprise du pâté du milieu, trottoir exclu. */
export const MONTCLAIR = {
  id: 'montclair',
  x0: -194,
  x1: -134,
  z0: -18,
  z1: 18,
  /** Le portail donne sur la rue à l'est (x = -123), en face du centre-ville. */
  facing: 'E' as const,
  name: 'VILLA MONTCLAIR',
  owner: 'Victor Montclair',
};

/** Couleurs des voitures de luxe garées dans les allées (carrosserie / toit). */
export const LUXURY_CAR_COLORS: [string, string][] = [
  ['#fbf6ec', '#d9c08a'],
  ['#1c1630', '#e8b931'],
  ['#c41e3a', '#fbf6ec'],
  ['#e8b931', '#fbf6ec'],
  [P.turquoise, '#ffffff'],
  ['#2b5f4a', P.cream],
];

/** Les panneaux d'entrée « Palm Heights », sur le trottoir du domaine (rot : face vers +x). */
export const HEIGHTS_SIGNS = [
  { x: -130.9, z: -16 },
  { x: -130.9, z: 16 },
];
