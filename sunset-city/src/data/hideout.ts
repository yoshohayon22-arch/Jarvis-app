/**
 * Plan du Moonlight Jazz et de sa planque (jalon 7), en coordonnées du monde.
 *
 *   x -70 (fond)                    x -61                              x -52 (rue, est)
 *   ┌─────────────────────────────────┬────────────────────────────────────┐ z -18 (nord)
 *   │ garde-robe   ordinateur juke-box │[cave]  ═══════ bar ═══════         │
 *   │                                  │                                    │
 *   │ TABLEAU        billard           │ SCÈNE      tables                [porte]
 *   │ des plans                        │ (trio)                             │
 *   │ canapé          magot            │                                    │
 *   └─────────────────────────────────┴────────────────────────────────────┘ z -4 (sud)
 *          la planque (privée)                 le club (public)
 *
 * Le bâtiment (`downtown.ts`, id « jazz ») a un rez-de-chaussée vide (`interior`) :
 * tout ce qui est dessous est construit par `src/hideout/HideoutInterior.ts`.
 */

export const CLUB = {
  x0: -70,
  x1: -52,
  z0: -18,
  z1: -4,
  wall: 0.25,
  floor: 0.15,
  ceiling: 4.6,
  /** Le volume plein du bâtiment commence ici (voir `BuildingDef.interior`). */
  upper: 4.8,
  /** Cloison club / planque. */
  partitionX: -61,
  /** Porte d'entrée (façade est, au centre) : même place que dans `Buildings.addStorefront`. */
  frontDoor: { z: -11, width: 1.4, height: 2.7 },
  /** Baies vitrées de la façade (mêmes que `Buildings.addStorefront`), en z. */
  windows: [[-17.5, -11.95], [-10.05, -4.5]] as [number, number][],
  windowY: [0.8, 3.4] as [number, number],
  /** Porte de la cave (la planque), dans la cloison, au bout du bar. */
  secretDoor: { z: -15.4, width: 1.2, height: 2.4 },
  /** Scène, contre la cloison. */
  stage: { x0: -60.75, x1: -58.2, z0: -13.6, z1: -6.2, height: 0.45 },
  /** Bar, le long du mur nord. */
  bar: { x0: -59.2, x1: -53.4, z0: -17.75, z1: -16.6 },
};

/** Ce qu'on utilise dans la planque : position de l'invitation et rayon. */
export const SPOTS = {
  board: { x: -68.3, z: -11, r: 1.6, label: 'Consulter le <b>tableau des plans</b>' },
  wardrobe: { x: -66.4, z: -16.3, r: 1.4, label: 'Ouvrir la <b>garde-robe</b>' },
  sofa: { x: -66.8, z: -5.9, r: 1.5, label: 'Faire une <b>sieste</b>' },
  stash: { x: -63.2, z: -5.9, r: 1.4, label: 'Compter le <b>magot</b>' },
  radio: { x: -63.2, z: -16.3, r: 1.4, label: 'Écouter la <b>radio de la police</b>' },
};

/** Où Johnny arrive à la planque après un coup (devant le tableau), et son orientation. */
/** Où rapporter le butin : sur le trottoir devant la porte du Moonlight Jazz (toutes les missions). */
export const HIDEOUT = { x: -49.6, z: -11, radius: 3.2, label: 'Moonlight Jazz (planque)' };

export const HIDEOUT_ARRIVAL = { x: -66.9, z: -11, facing: -Math.PI / 2 };

/** Harlow en planque devant le club (soupçon élevé) : sur le trottoir d'en face, le journal à la main. */
export const STAKEOUT = { x: -32.4, z: -12.2 };
