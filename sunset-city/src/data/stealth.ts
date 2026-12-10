import { MISSIONS } from '../missions';

/**
 * Zones surveillées de la ville (jalon 4 — Discrétion).
 *
 * Tout est décrit ici en données : une zone privée (rectangle), ses entrées, ses lampes
 * murales, ses gardes (avec leur ronde) et ses caméras. Le moteur (`src/stealth/`) ne
 * connaît aucune zone en particulier : ajouter une zone = ajouter une entrée à `STEALTH_ZONES`.
 * C'est ce format que reprendront les missions (jalon 8).
 *
 * Repère : X = est, Z = sud, Y = haut. Unité = mètre. Angles en radians, dans le repère des
 * personnages : 0 = regarde vers +Z (sud), π/2 = vers +X (est), π = nord, -π/2 = ouest.
 */

/** Un point de la ronde d'un garde. */
export interface PatrolPoint {
  x: number;
  z: number;
  /** Pause à ce point, en secondes (0 = il passe sans s'arrêter). */
  wait?: number;
  /** Direction regardée pendant la pause (sinon : il garde son cap). */
  look?: number;
}

export interface GuardDef {
  id: string;
  /** Nom affiché quand on le marque (« Garde Vince marqué »). */
  name: string;
  /** Ronde en boucle (le garde revient au premier point après le dernier). */
  route: PatrolPoint[];
  /** Moustache, pour les distinguer un peu. */
  mustache?: boolean;
  /**
   * Rôle (jalon 5) : `guard` (par défaut) poursuit Johnny et l'attrape ; `vendor` (vendeur)
   * ne court pas : il appuie sur le bouton d'alarme et reste derrière son comptoir.
   */
  role?: 'guard' | 'vendor';
  /** Présent seulement boutique ouverte (`open`) ou fermée (`closed`) ; toujours sinon. */
  when?: 'open' | 'closed';
  /** Ronde quand la boutique est fermée (sinon : la même que `route`). */
  routeClosed?: PatrolPoint[];
}

export interface CameraDef {
  id: string;
  /** Position de l'objectif (sur le mur). */
  x: number;
  y: number;
  z: number;
  /** Direction centrale du balayage. */
  facing: number;
  /** Demi-amplitude du balayage. */
  sweep: number;
  /** Durée d'un aller-retour complet, en secondes. */
  period: number;
}

export interface StealthZoneDef {
  id: string;
  label: string;
  /** Rectangle de la zone (au sol). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Hauteur du sol dans la zone (la ruelle est au niveau du trottoir). */
  floor: number;
  /**
   * Entrées : panneau « PRIVÉ » et ligne jaune au sol. `out` = direction vers l'extérieur
   * (un vecteur unité au sol) : c'est par là que les gardes raccompagnent Johnny.
   */
  entrances: { x: number; z: number; outX: number; outZ: number; width: number }[];
  /** Lampes murales au-dessus des portes de service : `nx, nz` = normale du mur (vers la ruelle). */
  lamps: { x: number; z: number; nx: number; nz: number }[];
  guards: GuardDef[];
  cameras: CameraDef[];
  /** Panneaux « PRIVÉ » et bande au sol aux entrées (vrai par défaut ; faux pour un intérieur). */
  signs?: boolean;
  /** Étoiles de recherche quand l'alarme de la zone part (1 par défaut). */
  stars?: number;
  /** Pas d'annonce « ouvert au public » en y entrant (zone qui n'est privée que par moments). */
  quiet?: boolean;
  /** Lumières sans lampe murale (veilleuses d'un intérieur) : on y est visible la nuit. */
  lights?: { x: number; z: number }[];
  /**
   * Portes intérieures (jalon 5) : passage dans un mur parallèle à l'axe X, situé en `z`.
   * Un garde qui veut passer de l'autre côté du mur passe par là.
   * Jalon 19 : `x0, x1` (facultatifs) bornent la cloison : la porte ne sert qu'à un garde (ou
   * une destination) dont le x est dans ces bornes. Plusieurs pièces dans une même cloison ont
   * chacune leur porte ; un garde dehors (le pont du cargo) n'est pas détourné.
   */
  portals?: { x: number; z: number; x0?: number; x1?: number }[];
}

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;

/**
 * La ruelle derrière Diamond Row : l'entrée discrète de la bijouterie (game design, section 8).
 * Elle traverse le pâté central d'ouest en est (x -30 → 30, z -2,5 → 2,5) entre les façades
 * arrière de la rangée sud (diner, tailleur, Diamond Row, barbier, banque) et de la rangée nord.
 * Bennes et caisses (posées par `City.buildAlley`) servent de cachettes.
 */
export const STEALTH_ZONES: StealthZoneDef[] = [
  {
    id: 'ruelle-diamond-row',
    label: 'Ruelle de Diamond Row',
    x0: -30,
    x1: 30,
    z0: -2.5,
    z1: 2.5,
    floor: 0.15,
    entrances: [
      { x: -30, z: 0, outX: -1, outZ: 0, width: 5 },
      { x: 30, z: 0, outX: 1, outZ: 0, width: 5 },
    ],
    lamps: [
      { x: -6.2, z: 2.5, nx: 0, nz: -1 }, // porte de service de Diamond Row
      { x: 22.6, z: 2.5, nx: 0, nz: -1 }, // porte de service de la banque
      { x: -21, z: -2.5, nx: 0, nz: 1 }, // arrière de l'hôtel
    ],
    guards: [
      {
        id: 'vince',
        name: 'Vince',
        mustache: true,
        route: [
          { x: -25, z: 0, wait: 3, look: WEST },
          { x: -9, z: 0.2 },
          { x: -4.5, z: -0.6, wait: 2.5, look: SOUTH },
          { x: -9, z: 0.2 },
        ],
      },
      {
        id: 'lou',
        name: 'Lou',
        route: [
          { x: 4, z: -1.2, wait: 3, look: WEST },
          { x: 14, z: -0.8 },
          { x: 25, z: -0.2, wait: 3, look: EAST },
          { x: 14, z: -0.8, wait: 1.5, look: SOUTH },
        ],
      },
    ],
    cameras: [
      // Au-dessus de la porte de service de Diamond Row, tournée vers l'ouest de la ruelle.
      { id: 'cam-diamond', x: 2.6, y: 3.6, z: 2.3, facing: WEST - 0.35, sweep: 0.6, period: 9 },
      // Coin ouest : surveille l'entrée depuis l'intérieur.
      { id: 'cam-ouest', x: -29.2, y: 3.8, z: -2.3, facing: EAST - 0.25, sweep: 0.45, period: 11 },
      // Coin est, à l'arrière de la banque.
      { id: 'cam-banque', x: 29.2, y: 3.8, z: 2.3, facing: WEST - 0.25, sweep: 0.45, period: 10 },
    ],
  },
];

// L'intérieur de chaque mission (jalon 8) est décrit dans son fichier, `src/missions/`.
STEALTH_ZONES.push(...MISSIONS.map((m) => m.zone));

/** Réglages de la perception (vision, ouïe, vitesse de détection). */
export const STEALTH = {
  guard: {
    /** Portée de vue le jour / la nuit (la lampe torche aide un peu la nuit). */
    rangeDay: 15,
    rangeNight: 11,
    /** Demi-angle du cône de vision. */
    halfFov: 0.82,
    eyeHeight: 1.62,
    /** Remplissage de la jauge par seconde, de près et en pleine lumière. */
    rate: 1.5,
    walkSpeed: 1.7,
    runSpeed: 5.2,
    /** Distance à laquelle un garde en alerte attrape Johnny. */
    catchDistance: 1.25,
    /** Johnny qui court s'entend à cette distance (même dans le dos). */
    hearRun: 8,
    hearWalk: 2.2,
  },
  camera: {
    range: 15,
    halfFov: 0.45,
    rate: 1.2,
  },
  /** Facteurs de visibilité de Johnny. */
  crouch: 0.45,
  run: 1.6,
  still: 0.7,
  car: 2.5,
  /** Dans l'ombre, la nuit (loin des lampes). */
  shadow: 0.32,
  /** Rayon d'éclairage d'une lampe murale ou d'un lampadaire, la nuit. */
  lampRadius: 3.8,
  /** La jauge redescend de tant par seconde quand Johnny n'est plus vu. */
  decay: 0.22,
  /** Seuils : « ? » visible dès `show`, le garde va voir à `suspicious`, alerte à 1. */
  show: 0.04,
  suspicious: 0.5,
  /** Durée minimale de l'alarme, et temps de recherche avant d'abandonner. */
  alarmMin: 8,
  search: 7,
};
