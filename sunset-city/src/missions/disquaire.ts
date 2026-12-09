import type { MissionDef } from './types';

/**
 * Mission 2 — Le Saxophone d'or (jalon 8). L'exemple qui prouve le format : ce fichier de
 * données suffit, sans une ligne de code 3D. L'intérieur standard construit la boutique,
 * le butin et le décor à partir de ce qui suit.
 *
 * Le disquaire Hi-Fi Records (bâtiment `records`, façade au nord sur la rue, arrière au sud
 * sur la ruelle de Diamond Row) expose sous verre le saxophone doré de Sonny Dupree, la
 * légende qui jouait au Moonlight Jazz en 1948. Le patron du club veut le récupérer.
 *
 *   rue (nord)                    x -12 …………………… x -3
 *   ┌───────────[vitrine]──[porte]──[vitrine]──────┐ z -18
 *   │ étagère   bac            (rue)               │
 *   │ étagère        ◇ saxo sous verre    comptoir │   boutique
 *   │ étagère   bac                         caisse │
 *   ├───────────────────────────────────[privé]────┤ z -7
 *   │ [coffre]   étagère       bureau    caisses   │   réserve
 *   └──────[porte de service]──────────────────────┘ z -2,5
 *   ruelle (sud)
 *
 * Pas d'heures d'ouverture : la boutique n'est jamais ouverte quand on y vient (en douce la
 * nuit, ou en force). Un gardien de nuit et une caméra.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

export const DISQUAIRE: MissionDef = {
  id: 'disquaire',
  title: 'Le Saxophone d\'or',
  district: 'Centre-ville',
  place: 'Hi-Fi Records',
  prize: 'Le saxophone de Sonny Dupree',
  rep: 40,
  icon: '🎺',
  approaches: ['discret', 'force'],

  building: 'records',
  shell: {
    wall: 0.25,
    floor: 0.15,
    ceiling: 4.6,
    serviceDoor: { at: -9, width: 1.4, height: 2.5 },
    partition: { at: -7, door: { at: -4.6, width: 1.4, height: 2.6 }, sign: 'PRIVÉ' },
    floors: { shop: 'parquet', back: 'beton' },
    colors: { shop: '#3e7f86', back: '#8d9483', trim: '#ffe08a' },
    lamps: [[-9, -15], [-5, -15], [-7, -11.5], [-9, -9], [-5, -9], [-9, -4.8], [-5, -4.8]],
  },

  // Sur le mur de la ruelle, à gauche de la porte de service (vu de la ruelle).
  alarm: { x: -10.7, y: 1.55, z: -2.42 },

  loot: [
    { id: 'saxo', kind: 'pedestal', label: 'le Saxophone d\'or', x: -7, z: -12, value: 16000, target: true, item: 'sax', mark: 'Saxophone d\'or' },
    { id: 'caisse', kind: 'safe', label: 'la recette de la semaine', x: -11.3, z: -4.4, value: 4500, facing: EAST, item: 'cash', mark: 'Coffre' },
    { id: 'pressages', kind: 'grab', label: 'les pressages originaux', x: -4.0, z: -4.6, value: 2400, facing: WEST, item: 'records' },
    { id: 'raretes', kind: 'grab', label: 'le bac des raretés', x: -6.2, z: -8.6, value: 1500, facing: NORTH, item: 'records' },
  ],

  props: [
    // Boutique : comptoir et caisse côté est, étagères de disques à l'ouest, bacs au milieu.
    { kind: 'counter', x: -4.2, z: -14.2, rot: EAST, length: 3.2 },
    { kind: 'register', x: -4.2, z: -13.3, rot: WEST },
    { kind: 'shelf', x: -11.5, z: -14.5, rot: EAST, length: 3.6 },
    { kind: 'shelf', x: -11.5, z: -10.0, rot: EAST, length: 3.6 },
    { kind: 'recordBin', x: -9.0, z: -15.0, length: 1.6 },
    { kind: 'recordBin', x: -9.0, z: -10.5, length: 1.6 },
    { kind: 'rug', x: -7, z: -12, length: 3.0, color: '#2d2366' },
    { kind: 'speaker', x: -3.65, z: -11.3, rot: WEST },
    { kind: 'speaker', x: -10.9, z: -7.6, rot: EAST },
    { kind: 'plant', x: -11.2, z: -17.0 },
    { kind: 'poster', x: -3.27, z: -10.0, rot: WEST, text: 'BEBOP 62', color: '#ff4f9a' },
    { kind: 'poster', x: -8.6, z: -7.12, rot: NORTH, text: 'SONNY DUPREE', color: '#2d2366' },
    // Réserve : étagère contre la cloison, bureau du patron, caisses de disques.
    { kind: 'shelf', x: -8.5, z: -6.7, length: 2.4 },
    { kind: 'desk', x: -6.4, z: -3.3, rot: NORTH },
    { kind: 'crate', x: -3.75, z: -3.25 },
  ],

  zone: {
    id: 'disquaire',
    label: 'Disquaire Hi-Fi Records',
    x0: -11.75,
    x1: -3.25,
    z0: -17.75,
    z1: -2.75,
    floor: 0.15,
    signs: false,
    // Pris par le gardien, Johnny est raccompagné dans la ruelle (la porte d'entrée est fermée à clé).
    entrances: [{ x: -9, z: -2.85, outX: 0, outZ: 1, width: 1.4 }],
    lamps: [],
    // Veilleuses : le saxophone, le coffre, la porte de service.
    lights: [{ x: -7, z: -12 }, { x: -10.2, z: -4.4 }, { x: -9, z: -3.5 }],
    portals: [{ x: -4.6, z: -7 }],
    guards: [
      {
        id: 'earl',
        name: 'Earl (gardien de nuit)',
        mustache: true,
        route: [
          { x: -6.0, z: -16.3, wait: 2.5, look: NORTH },
          { x: -9.0, z: -12.8 },
          { x: -6.0, z: -8.6, wait: 1.5, look: EAST },
          { x: -4.6, z: -7.8 },
          { x: -4.6, z: -5.8 },
          { x: -8.5, z: -4.6, wait: 3, look: WEST },
          { x: -4.6, z: -5.8 },
          { x: -4.6, z: -7.8 },
        ],
      },
    ],
    cameras: [
      // Coin sud-est de la boutique : elle balaie le saxophone et la vitrine.
      { id: 'cam-disquaire', x: -3.6, y: 4.0, z: -7.4, facing: -2.36, sweep: 0.55, period: 10 },
    ],
  },

  // La camionnette de Tony, garée dans la rue devant la boutique.
  contact: { van: { x: -6.5, z: -23.35, rot: Math.PI }, tony: { x: -9.6, z: -20.9, facing: Math.PI - 0.55 } },
  harlow: { x: -4.6, z: -20.0, facing: 0 },
  diversion: { night: [{ x: -6.0, z: -16.0, facing: NORTH }, { x: -9.0, z: -4.0, facing: 0 }] },

  lines: {
    intro: [
      'Johnny ! Un petit boulot qui sent bon le jazz : Hi-Fi Records, le disquaire, juste là.',
      'En vitrine, sous une cloche de verre : le saxophone doré de Sonny Dupree. Il jouait au Moonlight en 48.',
      'Le patron du club le veut, le disquaire refuse de le vendre. Alors on va l\'emprunter… pour toujours.',
      'La porte d\'entrée est blindée. On passe par la ruelle : boîtier d\'alarme, porte de service, et Earl, le gardien de nuit.',
      'Photographie d\'abord ({L2|clic droit}) : le gardien, la caméra, le saxo. Et la roue ({croix directionnelle|Tab}) si tu as besoin de moi.',
    ],
    replay: ['Le disquaire a racheté un saxo doré « identique ». Personne n\'y croit, mais on va le reprendre quand même.'],
    nightClosed: ['C\'est fermé, et ce sera toujours fermé pour nous : passe par la ruelle. Le boîtier d\'alarme est à gauche de la porte de service.'],
    nearShop: ['Le saxo brille dans la vitrine. Regarde bien où passe Earl avant d\'entrer.'],
    safe: ['Le petit coffre du patron : la recette de la semaine. Tourne doucement la molette.'],
    safeOpen: ['Tu l\'as ! Le saxo de Sonny Dupree… Rapporte-le au Moonlight, le patron va pleurer de joie.'],
    showcase: ['Des pressages originaux ? Mon cousin en connaît un qui paie bien. C\'est du bonus.'],
    harlow: [
      'Inspecteur Harlow. Un saxophone, maintenant ? Votre fantôme a l\'oreille musicale.',
      'Et devinez où ce saxo jouait, en 48 ? Au Moonlight Jazz. Drôle de coïncidence.',
    ],
    harlowHint: ['Harlow fait les cent pas devant le disquaire… Passe donc le saluer, l\'air de rien.'],
    objArmed: 'C\'est fermé : coupe l\'<b>alarme</b> (boîtier dans la ruelle, derrière la boutique), puis passe par la porte de service.',
  },

  headlines: {
    discret: {
      title: 'LE SAXO S\'EST ENVOLÉ',
      sub: 'Le saxophone doré de Sonny Dupree disparaît sans un bruit',
      body: 'Ni vitre brisée sur le trottoir, ni alarme : au matin, la cloche de verre du disquaire était vide. '
        + '« Même Earl, notre gardien, n\'a rien entendu », soupire le patron de Hi-Fi Records.',
    },
    force: {
      title: 'CASSE CHEZ LE DISQUAIRE',
      sub: 'Alarme, sirènes et course-poursuite pour un saxophone',
      body: 'Le cambrioleur a forcé l\'arrière de Hi-Fi Records et filé avec le saxophone doré de Sonny Dupree, '
        + 'sous le nez des patrouilles. « Un mélomane enragé », selon un témoin.',
    },
  },
  repeat: {
    discret: { title: 'LE SAXO S\'ENVOLE ENCORE', sub: 'Pour la {n}e fois, le saxophone doré quitte sa vitrine sans un bruit' },
    force: { title: 'LE DISQUAIRE ENCORE CAMBRIOLÉ', sub: '{n}e casse : le patron parle de fermer boutique' },
  },
};
