import { CASINO } from './casino';

/**
 * La salle de comptage du casino Royal Flamingo (jalon 20), le grand final. Elle occupe la bande
 * du bâtiment derrière le mur du fond de la salle de jeu (x 238 → 246), vue de dessus :
 *
 *        x 238 (mur du fond du casino)        x 246 (flanc est)
 *  z -18 ┌──────────────────────────────────┐  ← nord
 *        │  ▣ ▣ ▣  chariots de la recette   │
 *        │  ═══ table ═══   ═══ table ═══   │   SALLE DE COMPTAGE
 *        │  (jetons)        (liasses)       │   (deux caméras)
 *  z -2  ├──────────╫╫ grille ╫╫────────────┤
 *        │ coffre         écrans ▤▤▤        │   SÉCURITÉ : le pupitre (grille,
 *        │                pupitre ▭         │   caméras), le chef de la sécurité
 *  z 8   ├──porte──┬─────────────────────────┤
 *  P     │ banc     │         casiers ▥▥▥    │   VESTIAIRE des vigiles
 *  (privé)          │                        │   P : la porte « PRIVÉ » de la salle de jeu
 *  z 18  └─────────────────── porte ─────────┘  ← rue de traverse (sud) : porte de service
 *
 * On entre par la porte de service, sur la rue de traverse au sud du casino. La grille d'acier de
 * la salle de comptage ne s'ouvre que depuis le pupitre de la sécurité, sous l'œil du chef.
 */
const WALL = 0.25;

export const COUNT = {
  x0: CASINO.x1,
  x1: CASINO.outerX1,
  z0: CASINO.z0,
  z1: CASINO.z1,
  wall: WALL,
  floor: CASINO.floor,
  /** Plafond bas des pièces de service (le volume plein du bâtiment commence à 6,4 m). */
  ceiling: 3.6,
  upper: CASINO.ceiling,
  /** La porte de service, au sud, sur la rue de traverse : elle donne dans le vestiaire. */
  backDoor: { x: 243.2, width: 1.2, height: 2.4 },
  /** Cloison vestiaire / sécurité, avec sa porte (côté ouest). */
  lockerWall: { z: 8, thick: 0.2, door: { x0: 239.4, x1: 240.6 } },
  /** Cloison sécurité / salle de comptage, avec la grille d'acier (au milieu). */
  grilleWall: { z: -2, thick: 0.3, gate: { x0: 241.2, x1: 243.2 } },
  /** Le pupitre de la sécurité (devant les écrans, mur est) : la grille et les caméras. */
  console: { x: 244.55, z: 2.6 },
  screens: { z0: 0.6, z1: 4.6 },
  /** Les deux tables de comptage (le long de z). */
  tables: [{ x: 240.1, z0: -12.6, z1: -5.0 }, { x: 243.9, z0: -12.6, z1: -5.0 }],
  /** Les chariots de la recette, au fond (nord). */
  carts: { z: -16.3, xs: [240.4, 242.0, 243.6] },
  /** Les casiers des vigiles (mur est du vestiaire). */
  lockers: { x: 245.4, z0: 9.6, z1: 14.4 },
} as const;
