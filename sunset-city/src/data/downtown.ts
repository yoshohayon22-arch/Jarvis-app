import { PALETTE as P } from './palette';
import type { BuildingDef } from '../world/Buildings';

/**
 * Centre-ville de Sunset City — jalon 1 : un pâté de maisons central (coupé par une ruelle)
 * entouré de 4 rues, avec les façades d'en face.
 *
 * Repère : X = est, Z = sud, Y = haut. Unité = mètre.
 *
 *            rue Nord (z -36 → -22)
 *   ┌──────────────────────────────────┐
 *   │  hôtel · disques · laverie · ciné │  rangée nord (façades vers le nord)
 *   │══════════ ruelle (z ±2.5) ═══════│
 *   │ diner · tailleur · DIAMOND ROW ·  │  rangée sud (façades vers le sud)
 *   │        barbier · banque           │
 *   └──────────────────────────────────┘
 *            rue Sud (z 22 → 36)          ← Johnny apparaît sur le trottoir d'en face
 */
export const LAYOUT = {
  /** Demi-dimensions du pâté central, trottoir compris. */
  blockHalfX: 34,
  blockHalfZ: 22,
  sidewalk: 4,
  roadWidth: 14,
  alleyHalf: 2.5,
  /** Limites jouables (murs invisibles). */
  boundX: 70,
  boundZ: 58,
  curbHeight: 0.15,
} as const;

/** Point d'apparition de Johnny : trottoir sud, face à Diamond Row. */
// Côté bordure du trottoir sud : la caméra a la place de reculer sans buter sur la façade du café.
export const SPAWN = { x: -2, z: 36.7 };

/** Zones où l'on ne pose aucun mobilier (vue dégagée sur les lieux importants). */
export const CLEAR_ZONES = [
  { x: -2, z: 22, r: 6 }, // devant Diamond Row
  { x: SPAWN.x, z: SPAWN.z, r: 3.5 },
];

export const BUILDINGS: BuildingDef[] = [
  // ---------------- Rangée sud du pâté central (façades vers le sud) ----------------
  { id: 'diner', x0: -30, x1: -18, z0: 2.5, z1: 18, height: 6.5, color: P.turquoise, trim: P.cream, facing: 'S', style: 'diner',
    sign: { text: "MOLLY'S DINER", fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
    roofSign: { text: "MOLLY'S", fg: '#fff6d6', bg: '#ff4f9a', border: '#ffe9a8' }, awning: [P.neonPink, P.cream] },
  { id: 'tailor', x0: -18, x1: -9, z0: 2.5, z1: 18, height: 10, color: P.mustard, trim: P.cream, facing: 'S',
    sign: { text: "SAL'S TAILOR", fg: '#2d2366', bg: '#f6e7c8', border: '#2d2366' }, awning: [P.slate, P.cream] },
  { id: 'diamond-row', x0: -9, x1: 5, z0: 2.5, z1: 18, height: 11, color: P.cream, trim: P.neonPink, facing: 'S', style: 'jewelry',
    sign: { text: 'DIAMOND ROW', fg: '#ffe08a', bg: '#2d2366', border: '#ffe08a' }, awning: [P.neonPink, '#ffffff'] },
  { id: 'barber', x0: 5, x1: 12, z0: 2.5, z1: 18, height: 8, color: P.coral, trim: P.cream, facing: 'S', style: 'barber',
    sign: { text: 'BARBER', fg: '#ffffff', bg: '#3a6ea5', border: '#ffffff' }, awning: [P.sky, '#ffffff'] },
  { id: 'bank', x0: 12, x1: 30, z0: 2.5, z1: 18, height: 16, color: P.sand, trim: P.cream, facing: 'S', style: 'bank',
    sign: { text: 'BANK OF SUNSET CITY', fg: '#b8860b', bg: '#fff7e0', border: '#b8860b' } },

  // ---------------- Rangée nord du pâté central (façades vers le nord) ----------------
  { id: 'hotel', x0: -30, x1: -12, z0: -18, z1: -2.5, height: 26, color: P.flamingo, trim: P.cream, facing: 'N', style: 'deco',
    sign: { text: 'HOTEL CORAL', fg: '#ffffff', bg: '#2ec4b6', border: '#ffffff' }, awning: [P.turquoise, P.cream] },
  { id: 'records', x0: -12, x1: -3, z0: -18, z1: -2.5, height: 8, color: P.lavender, trim: P.cream, facing: 'N',
    sign: { text: 'HI-FI RECORDS', fg: '#ffe08a', bg: '#2d2366', border: '#ff4f9a' }, awning: [P.mustard, P.cream] },
  { id: 'laundromat', x0: -3, x1: 8, z0: -18, z1: -2.5, height: 10, color: P.mint, trim: P.cream, facing: 'N',
    sign: { text: 'LAUNDROMAT', fg: '#2ec4b6', bg: '#ffffff', border: '#2ec4b6' }, awning: [P.turquoise, '#ffffff'] },
  { id: 'cinema', x0: 8, x1: 30, z0: -18, z1: -2.5, height: 14, color: P.sunsetOrange, trim: P.cream, facing: 'N', style: 'cinema',
    roofSign: { text: 'CINEMA ROYALE', fg: '#fff6d6', bg: '#2d2366', border: '#ff4f9a' } },

  // ---------------- En face, au sud (façades vers le nord) ----------------
  { id: 'motel', x0: -30, x1: -12, z0: 40, z1: 58, height: 7.5, color: P.peach, trim: P.turquoise, facing: 'N',
    sign: { text: 'SUNRISE MOTEL', fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
    roofSign: { text: 'MOTEL', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' }, awning: [P.turquoise, P.cream] },
  { id: 'cafe', x0: -12, x1: 0, z0: 40, z1: 58, height: 9, color: P.sky, trim: P.cream, facing: 'N',
    sign: { text: 'CAFE NAPOLI', fg: '#c7604a', bg: '#fff7e0', border: '#3fae6a' }, awning: ['#3fae6a', P.cream] },
  { id: 'pharmacy', x0: 0, x1: 12, z0: 40, z1: 58, height: 11, color: P.cream, trim: P.turquoise, facing: 'N',
    sign: { text: 'DRUGSTORE', fg: '#ffffff', bg: '#e8364f', border: '#ffffff' }, awning: ['#e8364f', '#ffffff'] },
  { id: 'office-south', x0: 12, x1: 30, z0: 40, z1: 58, height: 24, color: P.lavender, trim: P.cream, facing: 'N', style: 'deco',
    noStorefront: true },

  // ---------------- En face, au nord (façades vers le sud) ----------------
  { id: 'police', x0: -30, x1: -8, z0: -58, z1: -40, height: 12, color: P.slate, trim: P.cream, facing: 'S', style: 'police',
    sign: { text: 'POLICE - 1ST PRECINCT', fg: '#ffffff', bg: '#2d3a5c', border: '#ffe08a' } },
  { id: 'gazette', x0: -8, x1: 12, z0: -58, z1: -40, height: 19, color: P.cream, trim: P.slate, facing: 'S', style: 'deco',
    sign: { text: 'SUNSET GAZETTE', fg: '#1c1630', bg: '#f6e7c8', border: '#1c1630' },
    roofSign: { text: 'THE SUNSET GAZETTE', fg: '#1c1630', bg: '#fff7e0', border: '#ff4f9a' } },
  { id: 'hardware', x0: 12, x1: 30, z0: -58, z1: -40, height: 9, color: P.brick, trim: P.cream, facing: 'S',
    sign: { text: 'HARDWARE & TOOLS', fg: '#ffe08a', bg: '#2c3a46', border: '#ffe08a' }, awning: [P.mustard, P.brick] },

  // ---------------- En face, à l'ouest (façades vers l'est) ----------------
  { id: 'jazz', x0: -70, x1: -52, z0: -18, z1: -4, height: 10, color: '#3b3f8f', trim: P.mustard, facing: 'E',
    sign: { text: 'MOONLIGHT JAZZ', fg: '#6fc3e8', bg: '#1c1630', border: '#e8b931' }, awning: ['#1c1630', P.mustard] },
  { id: 'west-tower', x0: -70, x1: -52, z0: -4, z1: 6, height: 22, color: P.mint, trim: P.cream, facing: 'E', style: 'deco', noStorefront: true },
  { id: 'shoes', x0: -70, x1: -52, z0: 6, z1: 18, height: 8, color: P.flamingo, trim: P.cream, facing: 'E',
    sign: { text: 'SHOES', fg: '#ff4f9a', bg: '#ffffff', border: '#ff4f9a' }, awning: [P.neonPink, '#ffffff'] },

  // ---------------- En face, à l'est (façades vers l'ouest) ----------------
  { id: 'radio', x0: 52, x1: 70, z0: -18, z1: -6, height: 9, color: P.peach, trim: P.slate, facing: 'W',
    sign: { text: 'TV & RADIO', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' }, awning: [P.sunsetOrange, P.cream] },
  { id: 'bakery', x0: 52, x1: 70, z0: -6, z1: 6, height: 8, color: P.cream, trim: P.coral, facing: 'W',
    sign: { text: 'BAKERY', fg: '#c7604a', bg: '#fff7e0', border: '#c7604a' }, awning: [P.coral, '#ffffff'] },
  { id: 'east-tower', x0: 52, x1: 70, z0: 6, z1: 18, height: 20, color: P.turquoise, trim: P.cream, facing: 'W', style: 'deco', noStorefront: true },

  // ---------------- Immeubles d'angle ----------------
  { id: 'corner-ne', x0: 52, x1: 70, z0: -58, z1: -40, height: 30, color: P.coral, trim: P.cream, facing: 'S', style: 'deco', noStorefront: true },
  { id: 'corner-nw', x0: -70, x1: -52, z0: -58, z1: -40, height: 18, color: P.mustard, trim: P.cream, facing: 'S', noStorefront: true },
  { id: 'corner-se', x0: 52, x1: 70, z0: 40, z1: 58, height: 14, color: P.mint, trim: P.coral, facing: 'N', noStorefront: true },
  { id: 'corner-sw', x0: -70, x1: -52, z0: 40, z1: 58, height: 26, color: P.flamingo, trim: P.cream, facing: 'N', style: 'deco', noStorefront: true },
];

/** Couleurs des voitures garées (bicolores : carrosserie / toit). */
export const PARKED_CAR_COLORS: [string, string][] = [
  [P.turquoise, P.cream],
  [P.neonPink, P.cream],
  [P.mustard, '#ffffff'],
  [P.sky, P.cream],
  [P.coral, '#ffffff'],
  [P.mint, P.cream],
  [P.lavender, '#ffffff'],
];
