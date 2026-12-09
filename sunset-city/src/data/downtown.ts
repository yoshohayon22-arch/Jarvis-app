import { PALETTE as P } from './palette';
import type { BuildingDef } from '../world/Buildings';

/**
 * Centre-ville de Sunset City — jalon 2 : une grille de 3 × 3 îlots entourée d'un boulevard
 * circulaire, lui-même bordé d'une rangée de façades qui ferme la ville.
 *
 * Jalon 9 : la ville s'agrandit vers l'est avec Le Strip, deux colonnes d'îlots de plus
 * (x 130 → 280). Entre elles, le boulevard des casinos (x = 205) : trois casinos et deux hôtels
 * faits main se font face, avec un panneau « Bienvenue » à chaque bout.
 *
 * Jalon 11 : elle s'agrandit vers l'ouest avec Palm Heights, une colonne de villas
 * (x -198 → -130), construites par `world/Villas.ts`.
 *
 * Repère : X = est, Z = sud, Y = haut. Unité = mètre.
 *
 *   ┌──────────────── façades extérieures ─────────────────┐
 *   │  ┌───────── boulevard circulaire (z -94 → -80) ─────┐ │
 *   │  │  [NO]  │  commissariat · gazette  │  [NE]       │ │
 *   │  │────────┼──────────────────────────┼─────────────│ │   rues à x ±41 et z ±29
 *   │  │ jazz…  │  hôtel · ciné · DIAMOND  │  radio…     │ │
 *   │  │────────┼──────────────────────────┼─────────────│ │
 *   │  │  [SO]  │  motel · café · drugstore│  [SE]       │ │   ← Johnny apparaît ici
 *   │  └──────────────────────────────────────────────────┘ │
 *   └────────────────────────────────────────────────────────┘
 *
 * Les bâtiments décrits à la main (BUILDINGS) sont les lieux importants du jeu ; le reste des
 * îlots est rempli automatiquement par `CityPlan` (graine fixe : la ville est toujours la même).
 */
export const LAYOUT = {
  /** Demi-dimensions du pâté central, trottoir compris. */
  blockHalfX: 34,
  blockHalfZ: 22,
  sidewalk: 4,
  roadWidth: 14,
  alleyHalf: 2.5,
  curbHeight: 0.15,
  /**
   * Colonnes et rangées d'îlots : bords extérieurs des trottoirs. Les trois premières colonnes
   * sont le centre-ville ; les deux dernières (jalon 9) sont Le Strip, de part et d'autre du
   * boulevard des casinos (x = 205). Jalon 11 : la colonne la plus à l'ouest est Palm Heights,
   * les beaux quartiers (voir `heights.ts`).
   */
  columns: [[-198, -130], [-116, -48], [-34, 34], [48, 116], [130, 198], [212, 280]] as [number, number][],
  rows: [[-80, -36], [-22, 22], [36, 80]] as [number, number][],
  /** Bords extérieurs du boulevard circulaire (la ville n'est plus centrée sur x = 0). */
  ring: { x0: -212, x1: 294, z0: -94, z1: 94 },
  /** Profondeur de la bande de façades qui entoure le boulevard. */
  frameDepth: 24,
  /** Limites jouables (murs invisibles) : le trottoir extérieur du boulevard. */
  bound: { x0: -216, x1: 298, z0: -98, z1: 98 },
};

/** Vrai si le point est dans la ville jouable, à `margin` mètres près (négatif = plus loin dedans). */
export function inBounds(x: number, z: number, margin = 0): boolean {
  const b = LAYOUT.bound;
  return x > b.x0 - margin && x < b.x1 + margin && z > b.z0 - margin && z < b.z1 + margin;
}

/** Point d'apparition de Johnny : trottoir sud, face à Diamond Row. */
// Côté bordure du trottoir sud : la caméra a la place de reculer sans buter sur la façade du café.
export const SPAWN = { x: -2, z: 36.7 };

/** Zones où l'on ne pose aucun mobilier (vue dégagée sur les lieux importants). */
export const CLEAR_ZONES = [
  { x: -2, z: 22, r: 6 }, // devant Diamond Row
  { x: SPAWN.x, z: SPAWN.z, r: 3.5 },
  // Panneaux « Bienvenue sur le Strip » (jalon 9).
  { x: 192, z: 78.6, r: 4 },
  { x: 218, z: -78.6, r: 4 },
  // Entrée du casino Royal Flamingo (jalon 10) : rien devant la porte.
  { x: 213, z: 0, r: 4 },
  // Palm Heights (jalon 11) : panneaux d'entrée et portail du domaine Montclair.
  { x: -130.9, z: -16, r: 3.5 },
  { x: -130.9, z: 16, r: 3.5 },
  { x: -132, z: 0, r: 5 },
  // Villa Montclair (jalon 12) : la camionnette de Tony et la grille des jardiniers.
  { x: -179.5, z: 23.35, r: 5.5 },
  { x: -175, z: 19.8, r: 3 },
  // Fourgon blindé (jalon 13) : ses deux arrêts (le trottoir où marchent les convoyeurs) et la camionnette.
  { x: 21, z: 22.5, r: 6 },
  { x: -21, z: -21, r: 7 },
  { x: -46.3, z: 14, r: 4 },
  // Devant la porte basculante du QG (jalon 16) : ni palmier, ni lampadaire, ni borne.
  { x: -50, z: 1, r: 5.5 },
];

export const BUILDINGS: BuildingDef[] = [
  // ---------------- Rangée sud du pâté central (façades vers le sud) ----------------
  { id: 'diner', x0: -30, x1: -18, z0: 2.5, z1: 18, height: 6.5, color: P.turquoise, trim: P.cream, facing: 'S', interior: 4.8, style: 'diner',
    sign: { text: "MOLLY'S DINER", fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
    roofSign: { text: "MOLLY'S", fg: '#fff6d6', bg: '#ff4f9a', border: '#ffe9a8' }, awning: [P.neonPink, P.cream] },
  { id: 'tailor', x0: -18, x1: -9, z0: 2.5, z1: 18, height: 10, color: P.mustard, trim: P.cream, facing: 'S', interior: 4.8,
    sign: { text: "SAL'S TAILOR", fg: '#2d2366', bg: '#f6e7c8', border: '#2d2366' }, awning: [P.slate, P.cream] },
  { id: 'diamond-row', x0: -9, x1: 5, z0: 2.5, z1: 18, height: 11, color: P.cream, trim: P.neonPink, facing: 'S', style: 'jewelry', interior: 4.8,
    sign: { text: 'DIAMOND ROW', fg: '#ffe08a', bg: '#2d2366', border: '#ffe08a' }, awning: [P.neonPink, '#ffffff'] },
  { id: 'barber', x0: 5, x1: 12, z0: 2.5, z1: 18, height: 8, color: P.coral, trim: P.cream, facing: 'S', interior: 4.8, style: 'barber',
    sign: { text: 'BARBER', fg: '#ffffff', bg: '#3a6ea5', border: '#ffffff' }, awning: [P.sky, '#ffffff'] },
  { id: 'bank', x0: 12, x1: 30, z0: 2.5, z1: 18, height: 16, color: P.sand, trim: P.cream, facing: 'S', style: 'bank', interior: 4.8,
    sign: { text: 'BANK OF SUNSET CITY', fg: '#b8860b', bg: '#fff7e0', border: '#b8860b' } },

  // ---------------- Rangée nord du pâté central (façades vers le nord) ----------------
  { id: 'hotel', x0: -30, x1: -12, z0: -18, z1: -2.5, height: 26, color: P.flamingo, trim: P.cream, facing: 'N', interior: 4.8, style: 'deco',
    sign: { text: 'HOTEL CORAL', fg: '#ffffff', bg: '#2ec4b6', border: '#ffffff' }, awning: [P.turquoise, P.cream] },
  { id: 'records', x0: -12, x1: -3, z0: -18, z1: -2.5, height: 8, color: P.lavender, trim: P.cream, facing: 'N', interior: 4.8,
    sign: { text: 'HI-FI RECORDS', fg: '#ffe08a', bg: '#2d2366', border: '#ff4f9a' }, awning: [P.mustard, P.cream] },
  { id: 'laundromat', x0: -3, x1: 8, z0: -18, z1: -2.5, height: 10, color: P.mint, trim: P.cream, facing: 'N', interior: 4.8,
    sign: { text: 'LAUNDROMAT', fg: '#2ec4b6', bg: '#ffffff', border: '#2ec4b6' }, awning: [P.turquoise, '#ffffff'] },
  { id: 'cinema', x0: 8, x1: 30, z0: -18, z1: -2.5, height: 14, color: P.sunsetOrange, trim: P.cream, facing: 'N', interior: 4.8, style: 'cinema',
    roofSign: { text: 'CINEMA ROYALE', fg: '#fff6d6', bg: '#2d2366', border: '#ff4f9a' } },

  // ---------------- En face, au sud (façades vers le nord) ----------------
  { id: 'motel', x0: -30, x1: -12, z0: 40, z1: 58, height: 7.5, color: P.peach, trim: P.turquoise, facing: 'N', interior: 4.8,
    sign: { text: 'SUNRISE MOTEL', fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
    roofSign: { text: 'MOTEL', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' }, awning: [P.turquoise, P.cream] },
  { id: 'cafe', x0: -12, x1: 0, z0: 40, z1: 58, height: 9, color: P.sky, trim: P.cream, facing: 'N', interior: 4.8,
    sign: { text: 'CAFE NAPOLI', fg: '#c7604a', bg: '#fff7e0', border: '#3fae6a' }, awning: ['#3fae6a', P.cream] },
  { id: 'pharmacy', x0: 0, x1: 12, z0: 40, z1: 58, height: 11, color: P.cream, trim: P.turquoise, facing: 'N', interior: 4.8,
    sign: { text: 'DRUGSTORE', fg: '#ffffff', bg: '#e8364f', border: '#ffffff' }, awning: ['#e8364f', '#ffffff'] },
  { id: 'office-south', x0: 12, x1: 30, z0: 40, z1: 58, height: 24, color: P.lavender, trim: P.cream, facing: 'N', style: 'deco',
    noStorefront: true },

  // ---------------- En face, au nord (façades vers le sud) ----------------
  { id: 'police', x0: -30, x1: -8, z0: -58, z1: -40, height: 12, color: P.slate, trim: P.cream, facing: 'S', style: 'police',
    sign: { text: 'POLICE - 1ST PRECINCT', fg: '#ffffff', bg: '#2d3a5c', border: '#ffe08a' } },
  { id: 'gazette', x0: -8, x1: 12, z0: -58, z1: -40, height: 19, color: P.cream, trim: P.slate, facing: 'S', interior: 4.8, style: 'deco',
    sign: { text: 'SUNSET GAZETTE', fg: '#1c1630', bg: '#f6e7c8', border: '#1c1630' },
    roofSign: { text: 'THE SUNSET GAZETTE', fg: '#1c1630', bg: '#fff7e0', border: '#ff4f9a' } },
  { id: 'hardware', x0: 12, x1: 30, z0: -58, z1: -40, height: 9, color: P.brick, trim: P.cream, facing: 'S', interior: 4.8,
    sign: { text: 'HARDWARE & TOOLS', fg: '#ffe08a', bg: '#2c3a46', border: '#ffe08a' }, awning: [P.mustard, P.brick] },

  // ---------------- En face, à l'ouest (façades vers l'est) ----------------
  { id: 'jazz', x0: -70, x1: -52, z0: -18, z1: -4, height: 10, color: '#3b3f8f', trim: P.mustard, facing: 'E', interior: 4.8,
    sign: { text: 'MOONLIGHT JAZZ', fg: '#6fc3e8', bg: '#1c1630', border: '#e8b931' }, awning: ['#1c1630', P.mustard] },
  // Jalon 16 : son rez-de-chaussée est le QG (garage secret + atelier de Tony, `src/hq/`).
  { id: 'west-tower', x0: -70, x1: -52, z0: -4, z1: 6, height: 22, color: P.mint, trim: P.cream, facing: 'E', style: 'deco', noStorefront: true, interior: 4.8 },
  { id: 'shoes', x0: -70, x1: -52, z0: 6, z1: 18, height: 8, color: P.flamingo, trim: P.cream, facing: 'E', interior: 4.8,
    sign: { text: 'SHOES', fg: '#ff4f9a', bg: '#ffffff', border: '#ff4f9a' }, awning: [P.neonPink, '#ffffff'] },

  // ---------------- En face, à l'est (façades vers l'ouest) ----------------
  { id: 'radio', x0: 52, x1: 70, z0: -18, z1: -6, height: 9, color: P.peach, trim: P.slate, facing: 'W', interior: 4.8,
    sign: { text: 'TV & RADIO', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' }, awning: [P.sunsetOrange, P.cream] },
  { id: 'bakery', x0: 52, x1: 70, z0: -6, z1: 6, height: 8, color: P.cream, trim: P.coral, facing: 'W', interior: 4.8,
    sign: { text: 'BAKERY', fg: '#c7604a', bg: '#fff7e0', border: '#c7604a' }, awning: [P.coral, '#ffffff'] },
  { id: 'east-tower', x0: 52, x1: 70, z0: 6, z1: 18, height: 20, color: P.turquoise, trim: P.cream, facing: 'W', style: 'deco', noStorefront: true },

  // ---------------- Immeubles d'angle ----------------
  { id: 'corner-ne', x0: 52, x1: 70, z0: -58, z1: -40, height: 30, color: P.coral, trim: P.cream, facing: 'S', style: 'deco', noStorefront: true },
  { id: 'corner-nw', x0: -70, x1: -52, z0: -58, z1: -40, height: 18, color: P.mustard, trim: P.cream, facing: 'S', noStorefront: true },
  { id: 'corner-se', x0: 52, x1: 70, z0: 40, z1: 58, height: 14, color: P.mint, trim: P.coral, facing: 'N', noStorefront: true },
  { id: 'corner-sw', x0: -70, x1: -52, z0: 40, z1: 58, height: 26, color: P.flamingo, trim: P.cream, facing: 'N', style: 'deco', noStorefront: true },

  // ================= LE STRIP (jalon 9) : le boulevard des casinos, x = 205 =================
  // Côté ouest du boulevard (façades vers l'est). Le pylône est du côté opposé au panneau
  // « Bienvenue » (pylonSide : +1 = vers le nord pour une façade à l'est).
  { id: 'lucky-comet', x0: 164, x1: 194, z0: -76, z1: -40, height: 13, color: '#2d2366', trim: P.mustard, facing: 'E', style: 'casino',
    sign: { text: 'LUCKY COMET', fg: '#7ff0ff', bg: '#1c1630', border: '#ff4f9a' },
    strip: { accent: '#7ff0ff', tower: 34, towerColor: '#3b3f8f', pylonSide: -1, topper: 'comet',
      pylon: { text: 'CASINO', fg: '#ffe066', bg: '#2d2366', border: '#7ff0ff' } } },
  { id: 'golden-cactus', x0: 164, x1: 194, z0: -18, z1: 18, height: 12, color: P.sand, trim: '#3fae6a', facing: 'E', style: 'casino',
    sign: { text: 'GOLDEN CACTUS', fg: '#2b8a55', bg: '#fff3d1', border: '#e8b931' },
    strip: { accent: '#8ee0bd', tower: 26, towerColor: P.peach, pylonSide: 1, topper: 'cactus',
      pylon: { text: 'JACKPOT', fg: '#e8b931', bg: '#1c1630', border: '#8ee0bd' } } },
  { id: 'hotel-saturne', x0: 164, x1: 194, z0: 40, z1: 76, height: 10, color: P.sky, trim: P.cream, facing: 'E', style: 'hotel',
    sign: { text: 'HOTEL SATURNE', fg: '#ff8c42', bg: '#1c1630', border: '#ffb88a' },
    strip: { accent: '#ff8c42', tower: 50, towerColor: P.cream, pylonSide: 1, topper: 'planet',
      pylon: { text: 'HOTEL', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' } } },
  // Côté est du boulevard (façades vers l'ouest : pylonSide +1 = vers le sud).
  { id: 'ace-of-clubs', x0: 216, x1: 246, z0: -76, z1: -40, height: 12, color: '#f6e7c8', trim: '#e63946', facing: 'W', style: 'casino',
    sign: { text: 'ACE OF CLUBS', fg: '#1c1630', bg: '#fff7e0', border: '#e63946' },
    strip: { accent: '#e63946', tower: 28, towerColor: '#c7604a', pylonSide: 1, topper: 'club',
      pylon: { text: 'POKER', fg: '#ffffff', bg: '#e63946', border: '#ffffff' } } },
  { id: 'royal-flamingo', x0: 216, x1: 246, z0: -18, z1: 18, height: 14, color: P.flamingo, trim: P.cream, facing: 'W', style: 'casino', interior: 6.4,
    sign: { text: 'ROYAL FLAMINGO', fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
    strip: { accent: P.neonPink, tower: 44, towerColor: '#ffc2d6', pylonSide: -1, topper: 'flamingo',
      pylon: { text: 'CASINO', fg: '#fff6d6', bg: '#ff4f9a', border: '#fff6d6' } } },
  { id: 'sunset-palms', x0: 216, x1: 246, z0: 40, z1: 76, height: 10, color: P.mint, trim: P.cream, facing: 'W', style: 'hotel',
    sign: { text: 'SUNSET PALMS', fg: '#2ec4b6', bg: '#fff7e0', border: '#ff8c42' },
    strip: { accent: P.turquoise, tower: 38, towerColor: P.mint, pylonSide: -1, topper: 'star',
      pylon: { text: 'PISCINE', fg: '#ffffff', bg: '#2ec4b6', border: '#ffe066' } } },
];

/** Les panneaux « Bienvenue sur le Strip », aux deux bouts du boulevard (rot : 0 = face au sud). */
export const WELCOME_SIGNS = [
  { x: 192, z: 78.6, rot: 0 },
  { x: 218, z: -78.6, rot: Math.PI },
];

/**
 * Les quartiers : leur nom s'affiche quand Johnny passe de l'un à l'autre. Ce sont des bandes
 * est-ouest, sauf le Port (jalon 14), au sud du boulevard : il passe avant les autres (le premier
 * de la liste qui contient Johnny l'emporte).
 */
export const DISTRICTS: { id: string; name: string; icon: string; x0: number; x1: number; z0?: number; z1?: number }[] = [
  { id: 'port', name: 'Le Port', icon: '⚓', x0: -48, x1: 116, z0: 99, z1: Infinity },
  { id: 'heights', name: 'Palm Heights', icon: '🌴', x0: -Infinity, x1: -123 },
  { id: 'centre', name: 'Centre-ville', icon: '🏙️', x0: -123, x1: 123 },
  { id: 'strip', name: 'Le Strip', icon: '🎰', x0: 123, x1: Infinity },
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

/* ------------------------------------------------------------------------------------- */
/* Remplissage automatique des îlots                                                      */
/* ------------------------------------------------------------------------------------- */

/** Enseignes des boutiques ordinaires (années 60), tirées au hasard pour les façades générées. */
export const SHOP_SIGNS: { text: string; fg: string; bg: string; border?: string }[] = [
  { text: 'GROCERY', fg: '#ffffff', bg: '#3fae6a', border: '#ffe08a' },
  { text: 'DELI', fg: '#c7604a', bg: '#fff7e0', border: '#c7604a' },
  { text: 'PAWN SHOP', fg: '#ffe08a', bg: '#2d2366', border: '#ffe08a' },
  { text: 'FLOWERS', fg: '#ff4f9a', bg: '#fff3d1', border: '#3fae6a' },
  { text: 'BOOKS', fg: '#2d2366', bg: '#f6e7c8', border: '#2d2366' },
  { text: 'TOYS', fg: '#ffffff', bg: '#ff8c42', border: '#ffffff' },
  { text: 'PIZZA', fg: '#e8364f', bg: '#fff7e0', border: '#3fae6a' },
  { text: 'DONUTS', fg: '#ff4f9a', bg: '#ffffff', border: '#ff4f9a' },
  { text: 'HATS', fg: '#ffe08a', bg: '#5d7394', border: '#ffe08a' },
  { text: 'CAMERAS', fg: '#ffffff', bg: '#1c1630', border: '#2ec4b6' },
  { text: 'LIQUOR', fg: '#ff4f9a', bg: '#1c1630', border: '#ff4f9a' },
  { text: 'COCKTAILS', fg: '#2ec4b6', bg: '#1c1630', border: '#ff4f9a' },
  { text: 'TIKI BAR', fg: '#ffe08a', bg: '#8a5a3c', border: '#3fae6a' },
  { text: 'BOWLING', fg: '#ffffff', bg: '#e8364f', border: '#ffffff' },
  { text: 'ATOMIC CAFE', fg: '#2ec4b6', bg: '#fff3d1', border: '#ff8c42' },
  { text: 'STARDUST', fg: '#ffe08a', bg: '#2d2366', border: '#ff4f9a' },
  { text: 'VELVET CLUB', fg: '#ff4f9a', bg: '#2a1440', border: '#ffe08a' },
  { text: 'ICE CREAM', fg: '#ff8fb8', bg: '#ffffff', border: '#6fc3e8' },
  { text: 'CANDY', fg: '#ffffff', bg: '#ff8fb8', border: '#ffffff' },
  { text: 'TV REPAIR', fg: '#1c1630', bg: '#ffe08a', border: '#1c1630' },
  { text: 'DRY CLEAN', fg: '#2f5fb3', bg: '#ffffff', border: '#2f5fb3' },
  { text: 'BEAUTY SALON', fg: '#ff4f9a', bg: '#fff3d1', border: '#9d86e0' },
  { text: 'SHOE SHINE', fg: '#e8b931', bg: '#2c3a46', border: '#e8b931' },
  { text: 'PHOTO STUDIO', fg: '#ffffff', bg: '#9d86e0', border: '#ffffff' },
  { text: 'TOBACCO', fg: '#e8b931', bg: '#5b3a29', border: '#e8b931' },
  { text: 'MUSIC', fg: '#ffffff', bg: '#2ec4b6', border: '#ffffff' },
  { text: 'ARCADE', fg: '#ffe08a', bg: '#e8364f', border: '#2ec4b6' },
  { text: 'SPORTS', fg: '#ffffff', bg: '#2f5fb3', border: '#e8364f' },
  { text: 'HARDWARE', fg: '#ffe08a', bg: '#2c3a46', border: '#ff8c42' },
  { text: 'BURGERS', fg: '#e8364f', bg: '#ffe08a', border: '#e8364f' },
  { text: 'NOODLES', fg: '#ffffff', bg: '#c7604a', border: '#ffe08a' },
  { text: 'TACOS', fg: '#3fae6a', bg: '#fff3d1', border: '#ff8c42' },
  { text: 'LUCKY SEVEN', fg: '#ffe08a', bg: '#1c1630', border: '#3fae6a' },
  { text: 'TRAVEL', fg: '#2ec4b6', bg: '#ffffff', border: '#ff8c42' },
  { text: 'OPTICIAN', fg: '#2d2366', bg: '#8ee0bd', border: '#2d2366' },
  { text: 'BOUTIQUE', fg: '#ffffff', bg: '#ff4f9a', border: '#ffffff' },
  { text: 'ROCKET DINER', fg: '#ff4f9a', bg: '#fff3d1', border: '#2ec4b6' },
  { text: 'PALM BAR', fg: '#3fae6a', bg: '#1c1630', border: '#3fae6a' },
  { text: 'GAS & OIL', fg: '#ffffff', bg: '#e8364f', border: '#ffe08a' },
  { text: 'BANK LOANS', fg: '#b8860b', bg: '#fff7e0', border: '#b8860b' },
];

/** Grandes enseignes de toit (quelques immeubles seulement). */
export const ROOF_SIGNS: { text: string; fg: string; bg: string; border?: string }[] = [
  { text: 'STARDUST LANES', fg: '#fff6d6', bg: '#2d2366', border: '#ff4f9a' },
  { text: 'TIKI LOUNGE', fg: '#ffe08a', bg: '#8a5a3c', border: '#3fae6a' },
  { text: 'HOTEL FLAMINGO', fg: '#ffffff', bg: '#ff8fb8', border: '#ffffff' },
  { text: 'RADIO KSUN', fg: '#2ec4b6', bg: '#1c1630', border: '#2ec4b6' },
  { text: 'DANCING', fg: '#ff4f9a', bg: '#1c1630', border: '#ffe08a' },
  { text: 'COLA', fg: '#ffffff', bg: '#e8364f', border: '#ffffff' },
  { text: 'PALM MOTOR INN', fg: '#ffe08a', bg: '#2ec4b6', border: '#ffffff' },
  { text: 'LUCKY CASINO', fg: '#ffe08a', bg: '#e8364f', border: '#ffe08a' },
];

export const GEN_COLORS = [P.turquoise, P.coral, P.flamingo, P.mint, P.lavender, P.peach, P.sky, P.sand, P.mustard, P.cream, P.brick, P.slate, P.sunsetOrange];
export const GEN_TRIMS = [P.cream, '#ffffff', P.turquoise, P.mustard, P.coral, P.slate];
export const GEN_AWNINGS: [string, string][] = [
  [P.neonPink, P.cream], [P.turquoise, '#ffffff'], [P.mustard, P.cream], ['#3fae6a', P.cream],
  ['#e8364f', '#ffffff'], [P.sky, '#ffffff'], [P.sunsetOrange, P.cream], [P.lavender, '#ffffff'],
];

/** Lieux remarquables affichés sur la carte (identifiants de BUILDINGS). */
export const LANDMARKS: { id: string; label: string; icon: string; color: string }[] = [
  { id: 'diamond-row', label: 'Diamond Row', icon: '◆', color: '#7ff0ff' },
  { id: 'bank', label: 'Banque de Sunset City', icon: '$', color: '#e8b931' },
  { id: 'police', label: 'Commissariat', icon: '★', color: '#6f9cff' },
  { id: 'jazz', label: 'Moonlight Jazz', icon: '♪', color: '#9d86e0' },
  { id: 'hotel', label: 'Hôtel Coral', icon: 'H', color: '#ff8fb8' },
  { id: 'cinema', label: 'Cinéma Royale', icon: '▶', color: '#ff8c42' },
  { id: 'diner', label: "Molly's Diner", icon: '☕', color: '#2ec4b6' },
  { id: 'motel', label: 'Sunrise Motel', icon: 'M', color: '#ff4f9a' },
  { id: 'royal-flamingo', label: 'Casino Royal Flamingo', icon: '♠', color: '#ff4f9a' },
  { id: 'hotel-saturne', label: 'Hôtel Saturne', icon: 'S', color: '#ff8c42' },
  { id: 'montclair', label: 'Villa Montclair', icon: '♛', color: '#8fd16f' },
];
