/**
 * Le casino Royal Flamingo (jalon 10) : plan de la salle de jeu et règles des jeux.
 *
 * Le bâtiment (`downtown.ts`, id « royal-flamingo ») occupe x 216 → 246, z -18 → 18, sa façade
 * à l'ouest (x 216) donne sur le boulevard du Strip. Son rez-de-chaussée est vide (`interior`) :
 * la salle est construite par `src/casino/CasinoInterior.ts`.
 *
 *   x 216 (boulevard)                                         x 238 (fond)
 *   ┌───────────────────────────────────────────────────────────┐ z -18 (nord)
 *   │  machines à sous ▮▮▮▮▮▮▮▮▮▮                    ═ bar ═   │
 *   │                       ROULETTE                           │
 *   │                                                  [CAISSE] │
 * [porte]   tapis rouge  ─────────────────────────────▶  [CAISSE] │
 *   │                                                  [CAISSE] │
 *   │                       CARTES                      [PRIVÉ] │
 *   │  machines à sous ▮▮▮▮▮▮▮▮▮▮                     roue      │
 *   └───────────────────────────────────────────────────────────┘ z 18 (sud)
 *
 * Derrière le mur du fond (x 238 → 246) : la salle de comptage, pour le grand final.
 */

export const CASINO = {
  id: 'royal-flamingo',
  name: 'Royal Flamingo',
  /** La salle de jeu (dedans des murs). */
  x0: 216,
  x1: 238,
  z0: -18,
  z1: 18,
  /** Le bâtiment entier (pour la peau extérieure du rez-de-chaussée). */
  outerX1: 246,
  wall: 0.3,
  floor: 0.15,
  /** Hauteur du rez-de-chaussée vide (`BuildingDef.interior`), plafond de la salle. */
  ceiling: 6.4,
  /** La baie vitrée de l'entrée (même calcul que `addStripFront`) et la porte au milieu. */
  glass: { half: 9.9, top: 4.4 },
  door: { z: 0, width: 3.2, height: 3.9 },
  roulette: { x: 225.5, z: -7.5, r: 1.6 },
  cards: { x: 225.5, z: 7.5, r: 1.5 },
  bar: { x0: 233.4, x1: 234.4, z0: -17.7, z1: -11.5 },
  cage: { x0: 235.6, z0: -5, z1: 5 },
  privateDoor: { z: 9, width: 1.4 },
  wheel: { x: 236.6, z: 14.5 },
  /** Piliers dorés. */
  pillars: [[221, -3.6], [221, 3.6], [231, -3.6], [231, 3.6]] as [number, number][],
  /** Lustres (x, z). */
  chandeliers: [[221.5, 0], [225.5, -7.5], [225.5, 7.5], [231.5, 0]] as [number, number][],
};

/** Les machines à sous : deux rangées le long des murs nord et sud, tournées vers la salle. */
export const SLOTS: { x: number; z: number; rot: number }[] = [];
for (let i = 0; i < 10; i++) {
  const x = 218.6 + i * 1.35;
  SLOTS.push({ x, z: CASINO.z0 + 0.75, rot: 0 }); // rangée nord, face au sud
  SLOTS.push({ x, z: CASINO.z1 - 0.75, rot: Math.PI }); // rangée sud, face au nord
}

/* ------------------------------------------------------------------ */
/* Machine à sous                                                      */
/* ------------------------------------------------------------------ */

export type SlotSymbol = 'cerise' | 'citron' | 'cloche' | 'etoile' | 'diamant' | 'sept' | 'flamant';

/**
 * Symboles des rouleaux : poids (fréquence sur le rouleau) et gain pour trois identiques,
 * en multiple de la mise. Deux cerises n'importe où rapportent 2×.
 * Réglé pour rendre environ 91 % des mises (la maison gagne toujours… un peu).
 */
export const SLOT_SYMBOLS: { id: SlotSymbol; icon: string; name: string; weight: number; three: number }[] = [
  { id: 'cerise', icon: '🍒', name: 'Cerises', weight: 7, three: 10 },
  { id: 'citron', icon: '🍋', name: 'Citrons', weight: 6, three: 10 },
  { id: 'cloche', icon: '🔔', name: 'Cloches', weight: 4, three: 15 },
  { id: 'etoile', icon: '⭐', name: 'Étoiles', weight: 3, three: 25 },
  { id: 'diamant', icon: '💎', name: 'Diamants', weight: 2, three: 50 },
  { id: 'sept', icon: '7', name: 'Sept', weight: 1.5, three: 100 },
  { id: 'flamant', icon: '🦩', name: 'Flamants (jackpot)', weight: 1, three: 250 },
];
export const SLOT_TWO_CHERRIES = 2;
export const SLOT_BETS = [10, 50, 100, 500];

/** Tire un symbole selon les poids. */
export function drawSymbol(rand = Math.random): SlotSymbol {
  const total = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = rand() * total;
  for (const s of SLOT_SYMBOLS) {
    r -= s.weight;
    if (r < 0) return s.id;
  }
  return 'cerise';
}

/** Gain (en multiple de la mise) pour un tirage de trois symboles. */
export function slotPayout(reels: SlotSymbol[]): number {
  if (reels[0] === reels[1] && reels[1] === reels[2]) return SLOT_SYMBOLS.find((s) => s.id === reels[0])!.three;
  if (reels.filter((r) => r === 'cerise').length === 2) return SLOT_TWO_CHERRIES;
  return 0;
}

/* ------------------------------------------------------------------ */
/* Roulette (européenne : un seul zéro)                                */
/* ------------------------------------------------------------------ */

/** Ordre des cases sur le cylindre. */
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const isRed = (n: number) => RED.has(n);

export type RouletteBet = 'rouge' | 'noir' | 'pair' | 'impair' | 'manque' | 'passe' | 'numero';

/** Les paris proposés : libellé et gain total (mise comprise) quand ils gagnent. */
export const ROULETTE_BETS: { id: RouletteBet; label: string; pays: number }[] = [
  { id: 'rouge', label: 'Rouge', pays: 2 },
  { id: 'noir', label: 'Noir', pays: 2 },
  { id: 'pair', label: 'Pair', pays: 2 },
  { id: 'impair', label: 'Impair', pays: 2 },
  { id: 'manque', label: '1 – 18', pays: 2 },
  { id: 'passe', label: '19 – 36', pays: 2 },
  { id: 'numero', label: 'Plein', pays: 36 },
];
export const ROULETTE_BETS_AMOUNTS = [10, 50, 100, 500, 1000];

/** Le pari gagne-t-il sur ce numéro ? (Le zéro fait tout perdre, sauf un plein sur 0.) */
export function rouletteWins(bet: RouletteBet, n: number, number: number): boolean {
  if (bet === 'numero') return n === number;
  if (n === 0) return false;
  switch (bet) {
    case 'rouge': return isRed(n);
    case 'noir': return !isRed(n);
    case 'pair': return n % 2 === 0;
    case 'impair': return n % 2 === 1;
    case 'manque': return n <= 18;
    case 'passe': return n >= 19;
  }
}

/** Ce qu'on fait dans la salle : position de l'invitation et rayon. */
export const CASINO_SPOTS = {
  roulette: { x: CASINO.roulette.x, z: CASINO.roulette.z, r: 2.7 },
  cards: { x: CASINO.cards.x, z: CASINO.cards.z, r: 2.6 },
  cage: { x: CASINO.cage.x0 - 1.0, z: 0, r: 4.5 },
  bar: { x: CASINO.bar.x0 - 0.9, z: (CASINO.bar.z0 + CASINO.bar.z1) / 2, r: 3.2 },
  privateDoor: { x: CASINO.x1 - 1.0, z: CASINO.privateDoor.z, r: 1.4 },
};

/** Répliques des employés. */
export const CASINO_LINES = {
  welcome: 'Bienvenue au <b>Royal Flamingo</b> ! Les jeux sont faits pour gagner… parfois.',
  cards: 'Le croupier : « Table complète ce soir, monsieur. Revenez plus tard. »',
  cage: 'La caissière : « Vos jetons sont votre argent, monsieur. Bonne chance ! »',
  privateDoor: 'Le vigile : « Personnel uniquement. C\'est la <b>salle de comptage</b>, on ne passe pas. »',
  wanted: 'Le vigile te barre la route : « Pas de jeu avec la police aux trousses. »',
  broke: 'Il te faut au moins 10 $ pour jouer.',
  drink: 'Le barman te sert un cocktail flamant rose. (−15 $)',
};
export const DRINK_PRICE = 15;
