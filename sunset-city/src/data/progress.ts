/**
 * Progression de Johnny (jalon 7) : argent, réputation, soupçon de Harlow, matériel,
 * améliorations de la planque et liste des casses. Tous les réglages sont ici.
 */

import type { Approach } from '../ui/Newspaper';
import { MISSIONS } from '../missions';

/** Partage du butin et argent de départ. */
export const ECONOMY = {
  /** Argent en poche au tout début. */
  startMoney: 1500,
  /** Part de Tony sur chaque coup. */
  tonyShare: 0.25,
  /** Rejouer un coup déjà réussi : le receleur paie moins (la marchandise est « connue »). */
  replayFactor: 0.6,
};

/** Titres de réputation : on passe au suivant en atteignant `min` points. */
export const RANKS = [
  { min: 0, title: 'Inconnu au bataillon' },
  { min: 40, title: 'Petit voleur' },
  { min: 100, title: 'Monte-en-l\'air' },
  { min: 180, title: 'Gentleman cambrioleur' },
  { min: 300, title: 'Le Fantôme' },
  { min: 450, title: 'Légende de Sunset City' },
];

/** Réputation gagnée à chaque coup réussi. */
export const REPUTATION = {
  /** Premier succès sur une cible, puis les fois suivantes. */
  first: 60,
  replay: 15,
  /** Bonus selon la manière (la discrétion impressionne le milieu). */
  approach: { discret: 30, deguise: 20, force: 5 } as Record<Approach, number>,
  /** Coup mené comme prévu sur le tableau des plans : réputation × 1,5. */
  planBonus: 1.5,
};

/**
 * Soupçon de l'inspecteur Harlow (0 à 100). Les indices laissés pendant un coup le font
 * monter ; le temps qui passe (et l'argent) le font baisser.
 */
export const SUSPICION = {
  /** Indices laissés par un coup. */
  alarm: 25,
  perStar: 6,
  byDay: 10,
  /** Vu par une caméra encore allumée (même sans alarme). */
  camera: 8,
  /** Raté : arrêté pendant la mission, ou pris par un garde avec le butin. */
  busted: 15,
  caught: 10,
  /** Raté parce que la cible est partie (jalon 19) : personne ne t'a vu. */
  missed: 0,
  /** Voler une voiture de police, hors mission. */
  stealPolice: 3,
  /** Baisse naturelle par journée de jeu (24 h). Pas pendant que Harlow surveille le club. */
  decayPerDay: 12,
  /** Faire une sieste à la planque (profil bas). */
  nap: 4,
  /** « Faire disparaître les indices » au tableau : prix par point effacé, et points effacés. */
  cleanPrice: 90,
  cleanAmount: 30,
  /** Seuils : une patrouille de plus ; Harlow dès 2 étoiles et planqué devant le club. */
  patrolAt: 30,
  stakeoutAt: 60,
};

export type GearId = 'stetho' | 'schema' | 'brouilleur' | 'plaques';

/** Matériel acheté au tableau des plans pour le prochain coup (utilisé une seule fois). */
export const GEAR: { id: GearId; icon: string; name: string; price: number; desc: string }[] = [
  { id: 'stetho', icon: '🩺', name: 'Stéthoscope de pro', price: 1200,
    desc: 'Le coffre « chauffe » de plus loin, et une erreur ne fait pas perdre les chiffres trouvés.' },
  { id: 'schema', icon: '📐', name: 'Schéma du boîtier', price: 900,
    desc: 'Les deux bons fils de l\'alarme sont repérés au crayon rouge.' },
  { id: 'brouilleur', icon: '📡', name: 'Brouilleur de Tony', price: 1500,
    desc: 'Les ordres de Tony se rechargent deux fois plus vite.' },
  { id: 'plaques', icon: '🚘', name: 'Plaques maquillées', price: 1000,
    desc: 'La police perd ta trace deux fois plus vite pendant le coup.' },
];

export type UpgradeId = 'jukebox' | 'billard' | 'neon' | GadgetId;

/** Les trouvailles de Tony, vendues à l'atelier du QG (jalon 16) : achetées une fois, pour toujours. */
export type GadgetId = 'souffle' | 'semelles' | 'ressorts';

export const GADGETS: { id: GadgetId; icon: string; name: string; price: number; desc: string }[] = [
  { id: 'souffle', icon: '🎷', name: 'Souffle de saxophoniste', price: 3000,
    desc: 'Les exercices de respiration du trio : le sprint dure 60 % plus longtemps.' },
  { id: 'semelles', icon: '👞', name: 'Semelles de crêpe', price: 2000,
    desc: 'Johnny court sans bruit : les gardes ne l\'entendent plus arriver.' },
  { id: 'ressorts', icon: '🦘', name: 'Talonnettes à ressort', price: 1500,
    desc: 'Un petit ressort dans chaque talon : Johnny saute plus haut.' },
];

/** Améliorations de la planque : achetées une fois, visibles pour toujours. */
export const UPGRADES: { id: UpgradeId; icon: string; name: string; price: number; desc: string }[] = [
  { id: 'jukebox', icon: '🎵', name: 'Juke-box chromé', price: 4000, desc: 'Un Wurlitzer qui clignote dans le coin.' },
  { id: 'billard', icon: '🎱', name: 'Table de billard', price: 7500, desc: 'Pour réfléchir entre deux coups.' },
  { id: 'neon', icon: '💡', name: 'Néon « ACE »', price: 12000, desc: 'Ton nom en lettres de feu au-dessus du tableau.' },
];

export interface HeistCard {
  id: string;
  title: string;
  district: string;
  target: string;
  /** Réputation nécessaire pour débloquer le plan. */
  rep: number;
  /** Le coup existe déjà dans le jeu (les autres arrivent aux prochains jalons). */
  playable: boolean;
  /** Butin principal annoncé sur la fiche. */
  prize: string;
}

/**
 * Les casses du tableau des plans : les missions jouables (`src/missions/`, jalon 8) et les
 * gros coups du game design, encore en préparation. Triés par réputation requise.
 */
const FUTURE: HeistCard[] = [
  // L'ordre fixe du game design (section 9) : du plus petit au plus gros coup.
  { id: 'villa', title: 'La Villa Montclair', district: 'Palm Heights', target: 'Collection d\'art', rep: 100, playable: false,
    prize: 'La Dame au flamant' },
  { id: 'fourgon', title: 'Le Fourgon blindé', district: 'En ville', target: 'Fourgon de la Bank of Sunset City', rep: 180, playable: false,
    prize: 'La paie des dockers' },
  { id: 'entrepot', title: 'L\'Entrepôt du port', district: 'Le port', target: 'Contrebande de la mafia', rep: 260, playable: false,
    prize: 'La cargaison des Moretti' },
  { id: 'banque', title: 'La Banque de Sunset City', district: 'Centre-ville', target: 'Salle des coffres', rep: 350, playable: false,
    prize: 'Les lingots' },
  // Jalon 19 : le « train ou bateau d'or » du game design devient le cargo du port.
  { id: 'bateau', title: 'Le Bateau de l\'or', district: 'Le port', target: 'Soute du cargo', rep: 450, playable: false,
    prize: 'L\'or de la réserve' },
  { id: 'casino', title: 'Le Casino Royal Flamingo', district: 'Le Strip', target: 'Salle de comptage', rep: 600, playable: false,
    prize: 'La recette du week-end' },
];

export const HEISTS: HeistCard[] = [
  ...MISSIONS.map((m) => ({ id: m.id, title: m.title, district: m.district, target: m.place, rep: m.rep, playable: true, prize: m.prize })),
  // Un coup « à venir » devenu une vraie mission (même id) ne s'affiche qu'une fois.
  ...FUTURE.filter((f) => !MISSIONS.some((m) => m.id === f.id)),
].sort((a, b) => a.rep - b.rep);

/** Ce que dit Harlow entre les coups, selon le soupçon (radio de Tony qui rapporte les rumeurs). */
export const HARLOW_RUMORS = [
  'Harlow tourne en rond. Il n\'a rien, à part sa mauvaise humeur.',
  'Harlow interroge des témoins dans le quartier. Il y a une patrouille de plus en ville.',
  'Harlow planque devant le club, dans sa voiture ! Il débarquera dès deux étoiles.',
];

/** Répliques à la planque. */
export const HIDEOUT_LINES = {
  welcome: [
    'Bienvenue à la maison, Johnny. Derrière le bar, la porte de la cave : c\'est notre planque.',
    'Le tableau des plans, le magot, la garde-robe, le canapé… Fais comme chez toi.',
  ],
  nap: ['Une petite sieste, et la ville aura oublié ta tête.'],
  stakeout: ['Harlow est garé en face du club. Ne rentre pas avec les flics aux trousses, hein.'],
  stakeoutLine: ['Belle soirée pour un peu de jazz, pas vrai ? Je reste dans le coin… au cas où.'],
  cleaned: ['Mon cousin s\'occupe des témoins. Ils ne se souviennent plus de rien. Du tout.'],
  broke: ['T\'as pas les moyens, gamin. Un coup d\'abord, les achats ensuite.'],
  /** `{lieu}` = le lieu de la mission ciblée. */
  planSet: ['Le plan est noté. Viens me voir à la camionnette, devant {lieu}, quand tu es prêt.'],
  target: ['C\'est noté : je gare la camionnette devant {lieu}. Viens me voir quand tu es prêt.'],
  locked: ['Pas encore, Johnny. Il te faut plus de réputation pour qu\'on te prenne au sérieux.'],
  soon: ['Ce plan-là, on le prépare encore. Bientôt.'],
};
