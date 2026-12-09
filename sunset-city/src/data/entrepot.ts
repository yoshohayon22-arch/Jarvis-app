import { WAREHOUSES } from './port';

/**
 * Le plan de l'entrepôt n° 7 des Moretti (jalon 17), au port : le hangar creux de `data/port.ts`
 * (x 56 → 86, z 108 → 126), vu de dessus. Le nord donne sur la route de service (portes
 * roulantes, enseigne), le sud sur le quai (porte de service, alarme).
 *
 *        x 56                                                     x 86
 *  z 108 ┌──────────┬────────────────────────────────┬─────────────┐  ← route de service
 *        │  CAGE    │      (palettes, table de jeu)  │   BUREAU    │
 *        │ (caisse) │                                │  (coffre)   │
 *  z 113.5└──porte──┘                                └───porte─────┘ z 114
 *        │       ▓▓▓▓▓▓▓▓▓▓▓▓   ▓▓▓▓▓▓▓▓▓▓▓▓                         │
 *        │       ▓▓ caisses ▓   ▓▓ caisses ▓       (chariot)          │
 *        │       ▓▓▓▓▓▓▓▓▓▓▓▓   ▓▓▓▓▓▓▓▓▓▓▓▓                         │
 *  z 126 └───────────────────────────────────────────porte─┴──────────┘  ← quai
 *                                               de service (x 80)
 */
const W = WAREHOUSES.find((w) => w.id === 'moretti')!;

export const DEPOT = {
  x0: W.x0,
  x1: W.x1,
  z0: W.z0,
  z1: W.z1,
  /** Épaisseur des murs (tôle) et niveau du sol de béton. */
  wall: 0.25,
  floor: W.hollow!.floor,
  /** Hauteur du faux plafond (sous la voûte) et du haut des murs. */
  ceiling: 8.8,
  upper: 0.15 + W.height,
  /** La porte de service, côté quai. */
  serviceDoor: W.hollow!.serviceDoor,
  /** La cage grillagée (coin nord-ouest) et sa porte, fermée par un cadenas. */
  cage: { x0: W.x0 + 0.25, x1: 61.6, z0: W.z0 + 0.25, z1: 113.5, gate: { x0: 58.4, x1: 59.9 }, height: 3.2 },
  /** Le bureau des Moretti (coin nord-est), cloisons de 3 m, porte au sud. */
  office: { x0: 78.4, x1: W.x1 - 0.25, z0: W.z0 + 0.25, z1: 114, door: { x0: 80.2, x1: 81.4 }, height: 3.0 },
  /** Les deux rangées de caisses (des allées tout autour : on s'y cache). */
  stacks: [
    { x0: 60, x1: 66, z0: 117, z1: 119 },
    { x0: 69.5, x1: 75.5, z0: 117, z1: 119 },
    { x0: 60, x1: 66, z0: 121, z1: 123 },
    { x0: 69.5, x1: 75.5, z0: 121, z1: 123 },
  ],
  /** La caisse « OLIO D'OLIVA » (la cible), dans la cage. */
  crate: { x: 58.6, z: 110.4 },
} as const;
