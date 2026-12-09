import { BUILDINGS } from './downtown';

/**
 * Le plan du rez-de-chaussée de la Bank of Sunset City (jalon 18), vu de dessus. Le bâtiment
 * (`downtown.ts`, id `bank`) va de x 12 à 30 et de z 2,5 (la ruelle de Diamond Row, au nord) à
 * z 18 (la rue, au sud, avec la colonnade). Son rez-de-chaussée est creux (`interior`).
 *
 *       x 12              x 19.4         x 24.2               x 30
 *  z 2.5 ┌─────────────────┬────porte────┬─────────────────────┐  ← ruelle
 *        │  CHAMBRE FORTE  ║≋≋          │  BUREAU DU          │
 *        │  (lingots,      O≋≋ couloir  porte DIRECTEUR       │
 *        │   coffrets)     ║≋≋          │  (coffre, combinaison)
 *  z 8   ├─────────────────┴───porte────┴─────────────────────┤
 *        │      espace des employés (bureaux, classeurs)       │
 *  z 11  ├═════ guichets ════════════════════════════ ┐  ┌════┤
 *        │                     LE HALL                         │
 *  z 18  └───────────────────── grande porte ──────────────────┘  ← rue
 *
 * O : la porte ronde de la chambre forte. ≋ : le champ de lasers devant elle.
 */
const B = BUILDINGS.find((b) => b.id === 'bank')!;
const WALL = 0.25;

export const BANK = {
  x0: B.x0,
  x1: B.x1,
  z0: B.z0,
  z1: B.z1,
  wall: WALL,
  /** Sol (niveau du trottoir), plafond, et début du volume plein au-dessus. */
  floor: 0.15,
  ceiling: 4.6,
  upper: B.interior!,
  /** La porte de service, côté ruelle : elle donne dans le couloir de la chambre forte. */
  backDoor: { x: 22.6, width: 1.2, height: 2.5 },
  /** La grande porte de la rue (fermée à clé la nuit : on n'entre pas par là). */
  frontDoor: { x: (B.x0 + B.x1) / 2, width: 3.0, height: 3.8 },
  /** La cloison entre l'arrière (chambre forte, couloir, bureau) et l'espace des employés. */
  partition: { z: 8, door: { x0: 20.9, x1: 22.1 } },
  /** La chambre forte : murs de béton épais ; sa porte ronde s'ouvre sur le couloir. */
  vault: { x0: B.x0 + WALL, x1: 19.0, z0: B.z0 + WALL, z1: 7.6, wall: 0.4, door: { z0: 4.6, z1: 5.8, height: 2.1 } },
  /** Le bureau du directeur : cloison ouest (x 24 → 24,2) et sa porte sur le couloir. */
  office: { x0: 24.0, wall: 0.2, door: { z0: 6.0, z1: 7.2 } },
  /** Le champ de lasers devant la porte de la chambre forte (on ne le traverse pas allumé). */
  lasers: { x0: 19.4, x1: 20.8, z0: 3.6, z1: 6.8 },
  /** La rangée des guichets (comptoir et vitres), avec le passage du personnel côté est. */
  counter: { z0: 11.0, z1: 11.6, gate: { x0: 27.0, x1: 28.2 } },
  /** Le bureau du directeur (la combinaison est dans un tiroir) et le boîtier des lasers. */
  desk: { x: 26.8, z: 4.6 },
  breaker: { x: 25.4, z: B.z0 + WALL + 0.06 },
  /** La combinaison de la porte ronde (notée dans le tiroir du directeur). */
  code: '19-62-07',
} as const;
