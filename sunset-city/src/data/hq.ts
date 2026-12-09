/**
 * Plan du QG (jalon 16), sous la tour voisine du Moonlight Jazz, en coordonnées du monde.
 *
 *   x -70 (fond)                     x -61                                x -52 (rue, est)
 *   ┌──[porte de la planque]─────────────┬──────────────────────────────────────┐ z -4 (nord)
 *   │ TABLEAU DES       établi          ┊                                      │
 *   │ GADGETS           de Tony         ┊          ┌ ─ ─ ─ ─ ─ ─ ─ ┐       [porte
 *   │                    (Tony)         ┊            emplacement          basculante]
 *   │ étagères                          ┊          └ ─ ─ ─ ─ ─ ─ ─ ┘           │
 *   │ caisses                           ┊     pneus      pistolet à peinture   │
 *   └───────────────────────────────────┴──────────────────────────────────────┘ z 6 (sud)
 *          l'atelier de Tony                      le garage secret
 *
 * Le bâtiment (`downtown.ts`, id « west-tower ») a un rez-de-chaussée vide (`interior`) :
 * tout ce qui est dessous est construit par `src/hq/HQInterior.ts`. Une porte dans le mur
 * sud de la planque y mène (voir `HideoutInterior`).
 */

export const HQ = {
  x0: -70,
  x1: -52,
  z0: -4,
  z1: 6,
  wall: 0.25,
  floor: 0.15,
  ceiling: 4.6,
  /** Le volume plein du bâtiment commence ici (voir `BuildingDef.interior`). */
  upper: 4.8,
  /** Limite (au sol) entre l'atelier et le garage : une ligne jaune et deux piliers. */
  splitX: -61,
  /** Porte de la planque, dans le mur nord (mur sud du club), en x. */
  innerDoor: { x0: -65.25, x1: -64.25, height: 2.4 },
  /** Porte basculante du garage, dans la façade est, en z. */
  garageDoor: { z0: -0.9, z1: 2.9, height: 3.2 },
  /** Emplacement de la voiture (repère au sol), centré sur la porte. */
  bay: { x0: -60.4, x1: -53.2, z0: -1.4, z1: 3.4 },
  /** Pupitre du pistolet à peinture : on y remet la voiture à neuf. */
  paintStation: { x: -54.6, z: 4.9, r: 1.6 },
  /** Tony, devant son établi, tourné vers la salle. */
  tony: { x: -67.6, z: -1.2, r: 2.4 },
  /** Tableau des gadgets (mur ouest). */
  gadgetBoard: { x: -69.0, z: 2.4, r: 1.6 },
};

/** Où la porte basculante s'ouvre : on mesure depuis le trottoir, devant elle. */
export const GARAGE_OPEN = { x: -50.2, z: 1.0, range: 7.2 };

/** Prix d'une remise à neuf (bosses, phares, peinture). */
export const RESPRAY_PRICE = 500;

/** Les teintes du pistolet à peinture de Tony, dans l'ordre. La première est la teinte d'origine. */
export const CAR_PAINTS: { name: string; color: string }[] = [
  { name: 'bleu nuit', color: '#26305e' },
  { name: 'rouge cerise', color: '#b8243c' },
  { name: 'vert bouteille', color: '#1f5a46' },
  { name: 'crème', color: '#eadfc4' },
  { name: 'noir laqué', color: '#1b1a22' },
  { name: 'turquoise', color: '#2a9d9a' },
];

/** Ce que dit Tony quand on lui parle. */
export const TONY_LINES = {
  hello: 'Bienvenue au QG, patron. Ici, personne ne pose de questions.',
  broke: 'Reviens avec l\'argent, patron. Les ressorts, ça ne se donne pas.',
  done: [
    'J\'ai plus rien à te vendre, patron. Mais je bricole, je bricole…',
    'Une voiture qui brille, c\'est une voiture qu\'on ne reconnaît pas.',
    'La porte du garage ? Elle ne s\'ouvre que pour toi. Et pour moi.',
    'Harlow est passé devant ce matin. Il a regardé la tour. Puis il est reparti.',
  ],
  respray: 'Et voilà ! Une peinture fraîche, plus une bosse. Même ta mère ne la reconnaîtrait pas.',
  noCar: 'Gare une voiture sur l\'emplacement, patron, et je m\'en occupe.',
  seen: 'Pas avec les flics qui te regardent, patron ! Sème-les d\'abord.',
  lost: 'La police a perdu la trace de la voiture.',
};
