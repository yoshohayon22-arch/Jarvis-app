import { PALETTE as P } from './palette';

/**
 * Le Port de Sunset City (jalon 14), 4e quartier de la ville.
 *
 * La ville a enfin sa côte : au sud du boulevard, au-delà de la bande de façades, c'est la mer
 * (z > COAST). Le port avance dans l'eau comme une presqu'île, sous le centre-ville
 * (x -48 → 116, jusqu'au quai z = 150). On y entre par deux portails dans la clôture, dans
 * l'axe des rues x = -41 et x = 41.
 *
 * Du nord au sud : la route de service le long de la clôture, la rangée des hangars (dont
 * l'entrepôt n° 7 des Moretti, la cible du casse n° 4, au jalon 17), l'allée du quai, les piles
 * de conteneurs, les rails des deux grues-portiques, et le quai où est amarré un cargo.
 *
 * Tout est en données ici ; la 3D est construite par `world/Port.ts`.
 *
 * Repère : X = est, Z = sud, Y = haut. Unité = mètre.
 */

/** La mer commence ici (au sud de la bande de façades), partout sauf sur le port. */
export const COAST = 118;
/** Niveau de l'eau (sous le niveau des rues). */
export const WATER_Y = -1.1;

/** L'emprise du port : de la clôture (z0) au bord du quai (z1). */
export const PORT = { x0: -48, x1: 116, z0: 98, z1: 150 };

/** Hauteur du terre-plein (comme un trottoir : les piétons y marchent). */
export const APRON_Y = 0.15;

/** La clôture grillagée, le long du boulevard, et ses deux portails (milieu, largeur). */
export const FENCE_Z = 99;
export const GATES: { x: number; width: number; main?: boolean }[] = [
  { x: -41, width: 12 },
  { x: 41, width: 14, main: true },
];

/** Un hangar (entrepôt) : emprise, couleur du bardage, numéro peint, enseigne facultative. */
export interface WarehouseDef {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  color: string;
  /** Couleur des portes roulantes et des bandes. */
  trim: string;
  number: string;
  sign?: { text: string; fg: string; bg: string; border?: string };
  /** Hauteur des murs (le toit en voûte vient au-dessus). */
  height: number;
  /**
   * Hangar creux (jalon 17) : quatre murs fins au lieu d'un bloc plein, et la porte de service
   * côté quai percée (l'intérieur est construit par la mission). Sinon, bloc plein.
   */
  hollow?: { serviceDoor: { x: number; width: number; height: number }; floor: number };
}

export const WAREHOUSES: WarehouseDef[] = [
  { id: 'hangar-3', x0: -44, x1: -18, z0: 108, z1: 126, color: P.turquoise, trim: P.cream, number: '3', height: 8 },
  { id: 'hangar-5', x0: -10, x1: 26, z0: 108, z1: 126, color: P.coral, trim: P.cream, number: '5', height: 9,
    sign: { text: 'DOCKS COMPANY', fg: '#ffffff', bg: '#c7604a', border: '#ffd166' } },
  // L'entrepôt des Moretti : cible du casse n° 4 (jalon 17), creux (intérieur : `missions/entrepot.decor.ts`).
  { id: 'moretti', x0: 56, x1: 86, z0: 108, z1: 126, color: '#5b6b4a', trim: '#d9c79a', number: '7', height: 9,
    hollow: { serviceDoor: { x: 80, width: 1.2, height: 2.3 }, floor: 0.2 },
    sign: { text: 'MORETTI IMPORT-EXPORT', fg: '#f6e7c8', bg: '#2b2b33', border: '#e8b931' } },
  { id: 'hangar-9', x0: 92, x1: 112, z0: 108, z1: 126, color: P.mustard, trim: '#ffffff', number: '9', height: 8 },
];

/** Piles de conteneurs : coin nord-ouest, nombre en longueur (le long de X) et hauteur. */
export const CONTAINER_STACKS: { x: number; z: number; rows: number; high: number; rot?: boolean }[] = [
  { x: -44, z: 132, rows: 2, high: 3 },
  { x: -30, z: 132, rows: 3, high: 2 },
  { x: -4, z: 132, rows: 2, high: 1 },
  { x: 10, z: 133, rows: 3, high: 2 },
  { x: 58, z: 132, rows: 3, high: 3 },
  { x: 74, z: 132, rows: 2, high: 2 },
  { x: 90, z: 132, rows: 3, high: 2 },
  { x: 103, z: 133, rows: 1, high: 1 },
];

/** Couleurs des conteneurs (bardage ondulé, couleurs passées par le soleil). */
export const CONTAINER_COLORS = ['#c7604a', '#2b7fa3', '#3f8f4e', '#e8b931', '#8a4f7d', '#d9773f', '#efe6d2', '#4a5a8a'];

/** Les deux grues-portiques, sur leurs rails le long du quai (x du milieu). */
export const CRANES = [{ x: 4 }, { x: 28 }];
/** Rails des grues : z des deux files de roues. */
export const CRANE_RAILS: [number, number] = [141, 148];

/** Le cargo amarré : emprise de la coque (la proue vers l'est), nom peint. */
export const SHIP = { x0: -30, x1: 62, z: 160, beam: 15, name: 'STELLA DEL SUD', port: 'PALERMO' };

/** Petits bateaux dans l'eau autour du port : position, cap (0 = proue vers +X), type. */
export const BOATS: { x: number; z: number; rot: number; kind: 'tug' | 'fishing' | 'launch'; color: string }[] = [
  { x: 134, z: 136, rot: Math.PI / 2 + 0.3, kind: 'tug', color: '#c7604a' },
  { x: -66, z: 130, rot: -0.2, kind: 'fishing', color: '#2b7fa3' },
  { x: -60, z: 146, rot: 0.4, kind: 'fishing', color: '#3f8f4e' },
  { x: 128, z: 168, rot: 2.8, kind: 'launch', color: '#efe6d2' },
];

/** Le phare, au bout de la jetée (décor, dans l'eau à l'est). */
export const LIGHTHOUSE = { x: 172, z: 196 };

/** Mâts d'éclairage du quai (la nuit, de grandes flaques de lumière). */
export const FLOODLIGHTS: [number, number][] = [[-22, 131.4], [30, 139.2], [52, 131.4], [88, 131.4]];

/**
 * Le chariot élévateur qui fait la navette sur l'allée du quai (aller-retour entre deux x).
 */
export const FORKLIFT = { z: 130.2, x0: -40, x1: 24 };

/**
 * Le réseau des piétons du port (dockers) : une boucle par la route de service et l'allée du
 * quai, reliée au trottoir du boulevard par les deux portails.
 */
export const PORT_WALK = { service: 103.6, quay: 128.6, west: -46, east: 114 };

/** Voitures garées dans le port (on peut les voler) : les berlines noires des Moretti. */
export const PORT_PARKING: { x: number; z: number; rot: number; colors: [string, string] }[] = [
  { x: 67, z: 105.6, rot: 0, colors: ['#1c1a22', '#1c1a22'] },
  { x: 84, z: 105.6, rot: 0, colors: ['#1c1a22', '#3a3540'] },
  { x: -28, z: 105.6, rot: Math.PI, colors: [P.mustard, P.cream] },
  { x: 32, z: 116, rot: Math.PI / 2, colors: [P.turquoise, '#ffffff'] },
];
