/**
 * Le plan du cargo « SILVER GULL » (jalon 19), le casse n° 6 : il charge l'or de la réserve au
 * quai est du port et appareille à 5 h du matin. Vu de dessus (le nord en haut : le quai) :
 *
 *            quai (z 150) ── bittes ──  passerelle (x 80)
 *  z 153 ┌──────────┬──┴──┬────────────────────────────────────┬─────────────────╲
 *        │          │     │ ════ coursive ═══ porte de service │ ▓▓▓ │   (grue)    ╲
 *        │ CHÂTEAU  │pont │ carré  │ capitaine │   SOUTE       │ ▓▓▓ │   (caisses)   ▶ proue
 *        │ (passerelle,   │ (table)│ (couchette│ (l'or)        │panneau            ╱   (x 112)
 *        │  cheminée)     │        │  clé, coffre)             │ de cale         ╱
 *  z 164 └──────────┴─────┴────────────────────────────────────┴─────────────────╱
 *       x 70      x 78   x 84                                 x 98            x 103
 *
 * Tout est au même niveau, le pont (y = DECK) : les gardes ne montent pas d'escalier.
 * Le rouf du milieu (x 84 → 98, z 155 → 162) est l'emprise de la mission : sa porte de service
 * et son boîtier d'alarme donnent sur la coursive extérieure côté quai.
 */

/** La coque : poupe à l'ouest, proue vers l'est, axe en z. */
export const CARGO = {
  name: 'SILVER GULL',
  port: 'SUNSET CITY',
  x0: 70,
  x1: 112,
  z: 158.5,
  beam: 12,
  /** Où commence l'effilement de la proue (fraction de la longueur, comme `Port.ts`). */
  bow: 0.22,
  /** Dessus du pont (le quai est à 0,15 : une passerelle de 7 marches). */
  deck: 1.55,
  /** Pavois (garde-corps plein) : ligne nord, ligne sud, poupe ; hauteur. */
  rail: { north: 153.05, south: 163.95, stern: 70.3, height: 1.0 },
} as const;

/** La passerelle d'embarquement : du quai (z 150) au pont, à travers le pavois nord. */
export const GANGWAY = { x: 80, width: 1.2, z0: 150, steps: 7 } as const;

/** Le château arrière (décor plein : passerelle de navigation, cheminée). */
export const BRIDGE = { x0: 72, x1: 78, z0: 154.6, z1: 162.4, height: 7.4 } as const;

/** Le rouf du milieu : l'emprise de la mission. */
export const HOUSE = {
  x0: 84,
  x1: 98,
  z0: 155,
  z1: 162,
  wall: 0.2,
  /** Plafond (au-dessus du pont). */
  height: 2.6,
  /** Porte de service : mur nord, face au quai. */
  serviceDoor: { x: 90, width: 1.1, height: 2.05 },
  /** La cloison de la coursive (mur le long de X) et ses trois portes. */
  corridor: { z: 157.0, thick: 0.15 },
  doors: {
    carre: { x0: 86.4, x1: 87.4 },
    cabine: { x0: 91.0, x1: 92.0 },
    soute: { x0: 95.2, x1: 96.2 },
  },
  /** Les deux cloisons entre les pièces (murs le long de Z). */
  walls: [89.4, 93.4],
  thin: 0.15,
} as const;

/** Les trois pièces du rouf (côté large, au sud de la coursive). */
export const ROOMS = {
  carre: { x0: HOUSE.x0 + HOUSE.wall, x1: HOUSE.walls[0] },
  cabine: { x0: HOUSE.walls[0] + HOUSE.thin, x1: HOUSE.walls[1] },
  soute: { x0: HOUSE.walls[1] + HOUSE.thin, x1: HOUSE.x1 - HOUSE.wall },
  z0: HOUSE.corridor.z + HOUSE.corridor.thick,
  z1: HOUSE.z1 - HOUSE.wall,
} as const;

/** La cabine du capitaine : sa couchette, la table de nuit (la clé de la soute). */
export const CABIN = {
  bunk: { x0: 89.7, x1: 91.7, z0: 160.85, z1: 161.75 },
  nightstand: { x: 92.1, z: 161.4 },
  /** Où se tenir pour prendre la clé. */
  keySpot: { x: 92.15, z: 160.5 },
} as const;

/** Le pont avant : panneau de cale (on se cache derrière), grue de pont, caisses, guindeau. */
export const FOREDECK = {
  hatch: { x0: 99.5, x1: 102.5, z0: 155.5, z1: 161.5, height: 0.75 },
  crane: { x: 104.5, z: 158.5 },
  crates: [
    { x: 101.0, z: 163.3, high: 1 },
    { x: 100.6, z: 153.75, high: 2 },
  ],
  windlass: { x: 109.6, z: 158.5 },
} as const;

/** Les heures du cargo : à quai de 19 h à 5 h (il appareille à 5 h du matin). */
export const SAILING = { arrives: 19, departs: 5 } as const;

/** Le cap du cargo quand il arrive et repart : il glisse vers l'est sur cette distance. */
export const SEA_LANE = 120;
