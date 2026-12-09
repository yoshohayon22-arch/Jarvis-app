import type { CharSpec, VolSpec } from '../svgModel';
import type { CharacterId } from './types';

/**
 * Fiches des maquettes des trios : quel numéro de forme (ordre du fichier SVG, hors <defs>)
 * est quel morceau du personnage. Tout ce qui n'est pas cité (yeux, sourcils, cravate,
 * boutons…) est peint automatiquement sur le volume qui le porte.
 *
 * Pour retrouver les numéros d'une maquette : lister ses formes dans l'ordre (voir
 * GAME_DESIGN.md, « Personnages au choix »).
 */

// Petits raccourcis de lecture.
const torse = (i: number, depth = 0.62): VolSpec => ({ i, on: 'torso', depth });
const cou = (i: number): VolSpec => ({ i, on: 'torso', depth: 0.9 });
const tete = (i: number, depth = 0.86): VolSpec => ({ i, on: 'head', depth });
const oreille = (i: number): VolSpec => ({ i, on: 'head', depth: 0.45 });
const bord = (i: number): VolSpec => ({ i, on: 'hat', kind: 'disc' });
const calotte = (i: number): VolSpec => ({ i, on: 'hat', depth: 0.92 });
/** Ruban du chapeau ou ceinture : anneau qui épouse le volume `sur`. */
const anneau = (i: number, sur: number, on: VolSpec['on'] = 'torso'): VolSpec => ({ i, on, wrap: sur });
/** Plaque posée devant (col relevé, outil, goutte de sueur…). */
const plaque = (i: number, on: VolSpec['on'] = 'torso', thick = 3): VolSpec => ({ i, on, kind: 'slab', thick });
/** Baguette le long d'un trait (tournevis, pince). */
const baguette = (i: number, on: VolSpec['on'] = 'torso'): VolSpec => ({ i, on, kind: 'rod' });

/** Fedora : bord, calotte, ruban. */
const fedora = (b: number, c: number, r: number): VolSpec[] => [bord(b), calotte(c), anneau(r, c, 'hat')];

// Traits d'animation des trois personnages.
const JOHNNY = { pocketHand: true, swagger: 1 };
const TONY = { pocketHand: false, swagger: 0.45, hat: false };
const HARLOW = { pocketHand: false, swagger: 0.25, holdCup: true };

export type TrioSpecs = Record<CharacterId, CharSpec>;

/** A — Rétro géométrique. */
export const SPEC_A: TrioSpecs = {
  johnny: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [7, 8],
    vols: [torse(9, 0.6), cou(14), oreille(15), oreille(16), tete(17), ...fedora(25, 26, 27)],
    hair: 18, eyes: [21, 22], mouth: 24, traits: JOHNNY,
  },
  tony: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [7, 8],
    vols: [
      torse(9, 0.62), plaque(11), plaque(12), anneau(13, 9),
      plaque(15), plaque(16), plaque(18), plaque(19), baguette(20),
      cou(21), oreille(22), oreille(23), tete(24, 0.9),
    ],
    hair: 26, eyes: [29, 30], mouth: 32, skip: [17], traits: TONY,
  },
  harlow: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 18], hands: [6, 25],
    vols: [
      torse(7, 0.58), plaque(11), plaque(12), anneau(13, 7),
      cou(26), oreille(27), oreille(28), tete(29, 0.88), ...fedora(38, 39, 40),
    ],
    held: { hand: 'R', i: [22, 23, 24], anchor: 25 },
    hair: { color: '#8E8E8E', y: 98 }, mouth: 37, skip: [19, 20, 21], traits: HARLOW,
  },
};

/** B — Cartoon arrondi (sert aussi à B2 « BD ombrée » et B3 « néon » : mêmes formes). */
export const SPEC_B: TrioSpecs = {
  johnny: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [12, 13],
    vols: [torse(7, 0.62), oreille(14), oreille(15), tete(16), ...fedora(26, 27, 28)],
    hair: 17, eyes: [18, 19], mouth: 25, traits: JOHNNY,
  },
  tony: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [18, 19],
    vols: [
      torse(7, 0.64), anneau(11, 7), plaque(12), plaque(13), plaque(14), plaque(15), baguette(16), baguette(17),
      oreille(20), oreille(21), tete(22), plaque(31, 'head', 2),
    ],
    hair: 24, eyes: [25, 26], mouth: 30, traits: TONY,
  },
  harlow: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 18], hands: [17, 23],
    vols: [
      torse(6, 0.58), plaque(10), plaque(11), anneau(12, 6),
      oreille(25), oreille(26), tete(27), ...fedora(37, 38, 39),
    ],
    held: { hand: 'R', i: [20, 21, 22], anchor: 23 },
    hair: { color: '#8E8E8E', y: 104 }, eyes: [32, 33], mouth: 36, skip: [19, 24], traits: HARLOW,
  },
};

/** B1 — Arrondi élégant. */
export const SPEC_B1: TrioSpecs = {
  johnny: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [12, 13],
    vols: [torse(7, 0.6), cou(14), oreille(15), oreille(16), tete(17), ...fedora(27, 28, 29)],
    hair: 18, eyes: [19, 20], mouth: 26, traits: JOHNNY,
  },
  tony: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 6], hands: [18, 19],
    vols: [
      torse(7, 0.62), anneau(11, 7), plaque(12), plaque(13), plaque(14), plaque(15), baguette(16), baguette(17),
      cou(20), oreille(21), oreille(22), tete(23), plaque(32, 'head', 2),
    ],
    hair: 25, eyes: [26, 27], mouth: 31, traits: TONY,
  },
  harlow: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 18], hands: [6, 23],
    vols: [
      torse(7, 0.56), plaque(11), plaque(12), anneau(13, 7),
      cou(25), oreille(26), oreille(27), tete(28), ...fedora(38, 39, 40),
    ],
    held: { hand: 'R', i: [20, 21, 22], anchor: 23 },
    hair: { color: '#8E8E8E', y: 92 }, eyes: [33, 34], mouth: 37, skip: [19, 24], traits: HARLOW,
  },
};

/** C — Noir stylisé (silhouettes étirées ; Johnny a la main droite dans la poche). */
export const SPEC_C: TrioSpecs = {
  johnny: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 13], hands: [6],
    vols: [torse(7, 0.55), cou(15), tete(16, 0.9), ...fedora(22, 23, 24)],
    hair: 18, mouth: 21,
    traits: { ...JOHNNY, pocketSide: 'R', alwaysPocket: true },
  },
  tony: {
    legs: [1, 2], shoes: [4, 5], arms: [6, 7], hands: [9, 10],
    vols: [
      torse(11, 0.6), anneau(16, 11), plaque(17), plaque(18), plaque(19), plaque(20), baguette(21),
      cou(22), tete(23, 0.92),
    ],
    hair: 26, eyes: [28, 29], mouth: 30, traits: TONY,
  },
  harlow: {
    legs: [1, 2], shoes: [3, 4], arms: [5, 18], hands: [6, 23],
    vols: [
      torse(7, 0.52), plaque(10), plaque(11), anneau(13, 7),
      cou(25), tete(26, 0.92), ...fedora(35, 36, 37),
    ],
    held: { hand: 'R', i: [20, 21, 22], anchor: 23 },
    hair: { color: '#8E8E8E', y: 76 }, mouth: 34, skip: [19, 24], traits: HARLOW,
  },
};

/** N1 — Formes fortes : Johnny triangle, Tony boule, Harlow rectangle. */
export const SPEC_N1: TrioSpecs = {
  johnny: {
    // Membres dessinés en traits doublés : contour noir (ignoré, l'encre le refait) + couleur.
    legs: [2, 4], shoes: [7, 8], arms: [6, 15], hands: [32],
    vols: [torse(9, 0.58), cou(16), oreille(17), oreille(18), tete(19), ...fedora(28, 29, 30)],
    hair: 20, eyes: [21, 23], mouth: 27, skip: [1, 3, 5, 14, 33],
    // La main gauche reste dans le triangle (pas de main dessinée).
    traits: { ...JOHNNY, alwaysPocket: true },
  },
  tony: {
    legs: [1, 2], shoes: [3, 4], arms: [21, 23], hands: [24, 25],
    vols: [torse(9, 0.78), oreille(26), oreille(27), tete(28, 0.9), plaque(38, 'head', 2)],
    held: { hand: 'L', i: [6, 7], anchor: 25, rot: 1.9 },
    hair: 31, eyes: [32, 33], mouth: 37, skip: [5, 8, 15, 20, 22, 30], traits: TONY,
  },
  harlow: {
    legs: [1, 2], shoes: [3, 4], arms: [18, 20], hands: [23, 27],
    vols: [
      torse(5, 0.6), plaque(9), plaque(10), anneau(11, 5),
      cou(29), oreille(30), oreille(31), tete(32, 0.86), ...fedora(40, 41, 42),
    ],
    held: { hand: 'R', i: [24, 25, 26], anchor: 27 },
    hair: { color: '#8E8E8E', y: 92 }, mouth: 39, skip: [17, 19, 21, 22, 28], traits: HARLOW,
  },
};

/** N2 — Figurine vinyle (grosses têtes brillantes). */
export const SPEC_N2: TrioSpecs = {
  johnny: {
    legs: [3, 4], shoes: [1, 2], arms: [5, 6], hands: [7, 8],
    vols: [torse(9, 0.72), oreille(14), oreille(15), tete(16, 0.9), ...fedora(29, 30, 31)],
    hair: 17, eyes: [18, 19], mouth: 27, traits: JOHNNY,
  },
  tony: {
    legs: [3, 4], shoes: [1, 2], arms: [5, 14], hands: [6, 18],
    vols: [
      torse(7, 0.72), anneau(9, 7), plaque(10), plaque(11), plaque(12),
      oreille(19), oreille(20), tete(21, 0.88), plaque(32, 'head', 2),
    ],
    held: { hand: 'R', i: [15, 16], anchor: 18, rot: 1.9 },
    hair: 23, eyes: [24, 25], mouth: 31, skip: [17], traits: TONY,
  },
  harlow: {
    legs: [3, 4], shoes: [1, 2], arms: [5, 16], hands: [6, 20],
    vols: [
      torse(7, 0.66), anneau(9, 7), plaque(14), plaque(15),
      oreille(22), oreille(23), tete(24, 0.88), ...fedora(35, 36, 37),
    ],
    held: { hand: 'R', i: [17, 18, 19], anchor: 20 },
    hair: { color: '#8E8E8E', y: 148 }, eyes: [29, 30], mouth: 33, skip: [21], traits: HARLOW,
  },
};

/** N3 — Rubber hose (bras en tuyau, gants blancs, yeux en part de tarte). */
export const SPEC_N3: TrioSpecs = {
  johnny: {
    legs: [2, 4], shoes: [9, 10], arms: [6, 8], hands: [14, 17],
    vols: [torse(11, 0.6), oreille(21), oreille(22), tete(23, 0.92), ...fedora(31, 32, 33)],
    hair: 24, eyes: [25, 26], mouth: 30, skip: [1, 3, 5, 7, 18, 20], traits: JOHNNY,
  },
  tony: {
    legs: [2, 4], shoes: [5, 6], arms: [15, 17], hands: [22, 23],
    vols: [torse(7, 0.78), oreille(25), oreille(26), tete(27, 0.92), plaque(39, 'head', 2), plaque(40, 'head', 2)],
    held: { hand: 'L', i: [18, 19, 21], anchor: 22, slab: [18] },
    hair: 30, eyes: [31, 32], mouth: 38, skip: [1, 3, 13, 14, 16, 20, 24, 29], traits: TONY,
  },
  harlow: {
    legs: [2, 4], shoes: [5, 6], arms: [18, 20], hands: [21, 26],
    vols: [
      torse(7, 0.58), plaque(10), plaque(11), anneau(12, 7),
      oreille(29), oreille(30), tete(31, 0.9), ...fedora(43, 44, 45),
    ],
    held: { hand: 'R', i: [23, 24, 25], anchor: 26 },
    hair: { color: '#8E8E8E', y: 112 }, eyes: [34, 35], mouth: 42, skip: [1, 3, 17, 19, 28], traits: HARLOW,
  },
};
