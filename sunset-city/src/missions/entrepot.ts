import { DEPOT as D } from '../data/entrepot';
import type { MissionDef } from './types';
import { buildDepotInterior } from './entrepot.decor';

/**
 * Mission 5 — L'Entrepôt du port (jalon 17), le casse n° 4 de l'ordre fixe : l'entrepôt n° 7
 * de la famille Moretti (inventée), « import-export » d'huile d'olive.
 *
 * Tony a un tuyau : la caisse marquée « OLIO D'OLIVA » qui dort dans la cage grillagée ne
 * contient pas d'huile, mais des lingots. Les Moretti ne porteront jamais plainte… mais ils
 * gardent leur entrepôt eux-mêmes : Sal, Nico et Vito, et deux caméras.
 *
 * Le chemin : le quai, derrière le hangar ; le boîtier d'alarme ; la porte de service. Dedans :
 * la cage (cadenas à couper), le bureau (le coffre de la recette), une valise de montres.
 * Plan dans `data/entrepot.ts`, intérieur dans `entrepot.decor.ts`.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;

export const ENTREPOT: MissionDef = {
  id: 'entrepot',
  title: 'L\'Entrepôt du port',
  district: 'Le port',
  place: 'l\'entrepôt des Moretti',
  prize: 'La cargaison des Moretti',
  rep: 260,
  icon: '⚓',
  approaches: ['discret', 'force'],

  // L'arrière (porte de service, alarme) donne sur le quai, au sud : `facing` 'N'.
  footprint: { x0: D.x0, x1: D.x1, z0: D.z0, z1: D.z1, facing: 'N' },
  shell: {
    wall: D.wall,
    floor: D.floor,
    ceiling: D.ceiling,
    serviceDoor: { at: D.serviceDoor.x, width: D.serviceDoor.width, height: D.serviceDoor.height },
  },
  buildInterior: buildDepotInterior,

  // Sur la tôle côté quai, à droite de la porte de service (vu du quai).
  alarm: { x: 81.6, y: 1.6, z: D.z1 + 0.08 },

  loot: [
    {
      id: 'olio', kind: 'grab', label: 'la caisse « OLIO D\'OLIVA »', x: D.crate.x, z: D.crate.z,
      value: 90000, target: true, hold: 2.5, reach: 1.5, mark: 'Caisse « OLIO D\'OLIVA »',
    },
    { id: 'coffre', kind: 'safe', label: 'la recette de la semaine', x: 84.2, z: 108.75, facing: SOUTH, value: 20000, item: 'cash', mark: 'Coffre' },
    { id: 'montres', kind: 'grab', label: 'les montres de contrebande', x: 71.2, z: 111.2, value: 9000, hold: 1.2, reach: 1.4 },
  ],

  props: [
    // Le bureau : table de travail, classeurs, lampe, calendrier.
    { kind: 'desk', x: 81.8, z: 110.6, rot: SOUTH },
    { kind: 'cabinet', x: 85.3, z: 112.2, rot: WEST, length: 2.4, color: '#5b6b4a' },
    { kind: 'lamp', x: 79.0, z: 108.9 },
    { kind: 'plant', x: 79.0, z: 113.4 },
    { kind: 'poster', x: 81.6, z: 108.3, rot: SOUTH, text: 'OLIO MORETTI' },
    // Le coin des gars : la table de jeu près des portes roulantes.
    { kind: 'table', x: 69.2, z: 112.8, length: 1.4, color: '#2b5f4a' },
    { kind: 'crate', x: 64.0, z: 110.0 },
    { kind: 'crate', x: 65.2, z: 110.4 },
    { kind: 'crate', x: 74.8, z: 109.6 },
    { kind: 'poster', x: 70.0, z: 108.3, rot: SOUTH, text: 'DÉFENSE DE FUMER' },
  ],

  zone: {
    id: 'entrepot',
    label: 'Entrepôt Moretti',
    x0: D.x0 + D.wall,
    x1: D.x1 - D.wall,
    z0: D.z0 + D.wall,
    z1: D.z1 - D.wall,
    floor: D.floor,
    signs: false,
    stars: 2,
    // Pris par un garde, Johnny est jeté dehors, sur le quai.
    entrances: [{ x: D.serviceDoor.x, z: D.z1 + 0.15, outX: 0, outZ: 1, width: D.serviceDoor.width }],
    lamps: [],
    // Veilleuses : la cage, le coffre, la porte du bureau, la table de jeu, la porte de service.
    lights: [{ x: 59.2, z: 111.4 }, { x: 84.2, z: 109.8 }, { x: 80.8, z: 115 }, { x: 69.2, z: 113.4 }, { x: 80, z: 124.8 }],
    guards: [
      {
        // Sal fait les cent pas dans l'allée du quai, d'un pignon à l'autre.
        id: 'sal',
        name: 'Sal (Moretti)',
        route: [
          { x: 58.2, z: 124.6, wait: 3, look: EAST },
          { x: 70, z: 124.6 },
          { x: 83.6, z: 124.6, wait: 3, look: WEST },
          { x: 77, z: 120 },
          { x: 77, z: 116.2, wait: 2, look: WEST },
          { x: 77, z: 120 },
          { x: 70, z: 124.6 },
        ],
      },
      {
        // Nico tient le bureau et la table de jeu.
        id: 'nico',
        name: 'Nico (Moretti)',
        route: [
          { x: 80.8, z: 115.6 },
          { x: 80.8, z: 112.4 },
          { x: 82.6, z: 111.8, wait: 4, look: NORTH },
          { x: 80.8, z: 112.4 },
          { x: 80.8, z: 115.6 },
          { x: 70.4, z: 114.6, wait: 4, look: NORTH },
        ],
      },
      {
        // Vito, le cousin à moustache, garde la cage et l'allée ouest.
        id: 'vito',
        name: 'Vito (Moretti)',
        mustache: true,
        route: [
          { x: 57.9, z: 123.4, wait: 2, look: NORTH },
          { x: 57.9, z: 115.2 },
          { x: 60.4, z: 115.0, wait: 3.5, look: NORTH },
          { x: 67.6, z: 115.2 },
          { x: 67.6, z: 123.4, wait: 2, look: SOUTH },
          { x: 67.6, z: 120 },
          { x: 57.9, z: 120 },
        ],
      },
    ],
    cameras: [
      // Sous la voûte, au-dessus de la cage : elle garde la caisse.
      { id: 'cam-cage', x: 62.6, y: 4.2, z: 108.6, facing: -0.95, sweep: 0.5, period: 10 },
      // Coin sud-est : elle balaie l'allée du chariot et le devant du bureau.
      { id: 'cam-quai', x: 85.4, y: 3.8, z: 125.3, facing: -2.55, sweep: 0.45, period: 12 },
    ],
  },

  // La camionnette de Tony, sur le quai, derrière l'entrepôt.
  contact: { van: { x: 64, z: 129.4, rot: 0 }, tony: { x: 68.4, z: 128.9, facing: NORTH } },
  // Après le coup, Harlow attend sur la route de service, entre les deux berlines.
  harlow: { x: 75.5, z: 104.6, facing: SOUTH },
  diversion: { night: [{ x: 58.2, z: 124.4, facing: SOUTH }, { x: 84.2, z: 118, facing: EAST }] },

  plan: {
    front: 'ROUTE DE SERVICE',
    back: 'QUAI',
    walls: [
      [D.cage.x0, D.cage.z1, D.cage.x1, D.cage.z1], [D.cage.x1, D.cage.z0, D.cage.x1, D.cage.z1],
      [D.office.x0, D.office.z1, D.office.x1, D.office.z1], [D.office.x0, D.office.z0, D.office.x0, D.office.z1],
      ...D.stacks.map((s): [number, number, number, number] => [s.x0, (s.z0 + s.z1) / 2, s.x1, (s.z0 + s.z1) / 2]),
    ],
    rooms: [
      { label: 'cage', x: 58.9, z: 111 },
      { label: 'bureau', x: 82, z: 111 },
      { label: 'entrepôt', x: 70, z: 120 },
    ],
  },

  lines: {
    intro: [
      'Johnny, cette fois on joue avec le feu : l\'entrepôt n° 7, au port. Celui des Moretti.',
      'Officiellement, de l\'huile d\'olive. Dans la cage du fond, une caisse « OLIO D\'OLIVA »… pleine de lingots.',
      'Pas de flics chez eux : ils gardent eux-mêmes. Sal, Nico et Vito. Et deux caméras sous la voûte.',
      'Passe par le quai, derrière le hangar : boîtier d\'alarme, puis la porte de service. Le cadenas de la cage se coupe.',
      'Photographie tout ({L2|clic droit}) avant d\'entrer. Et la roue ({croix directionnelle|Tab}) si tu as besoin de moi.',
    ],
    replay: ['Les Moretti ont remis une caisse dans la cage. Ils n\'apprennent pas, hein ?'],
    nightClosed: ['Les portes roulantes, oublie. Fais le tour par le quai : la porte de service est derrière.'],
    nearShop: ['Regarde où tournent les trois gars avant d\'ouvrir. Les caisses, c\'est ta meilleure amie.'],
    alarmBox: ['Un boîtier de quincaillerie : les Moretti font des économies. LIGNE DU COMMISSARIAT, puis SIRÈNE. Rien d\'autre !'],
    safe: ['Le coffre du bureau : la recette de la semaine. Molette, doucement.'],
    safeOpen: [
      'Des lingots, Johnny ! Lourds, hein ? Ne cours pas avec, ça fait du bruit.',
      'Ressors par le quai et file au Moonlight. Et si une berline noire te colle, sème-la.',
    ],
    showcase: ['Bonus. Mais c\'est la caisse, qu\'on est venus chercher.'],
    diversionNight: ['Je fais rouler un fût contre la tôle. Écoute-les râler.'],
    harlow: [
      'Inspecteur Harlow. Les Moretti n\'ont pas porté plainte… Curieux, pour un vol de cette taille.',
      'L\'huile d\'olive, ça glisse entre les doigts, n\'est-ce pas ? Bonne soirée.',
    ],
    harlowHint: ['Harlow traîne sur la route de service du port, devant l\'entrepôt n° 7… Va donc le saluer, l\'air de rien.'],
    objArmed: 'Fais le tour par le <b>quai</b>, derrière l\'entrepôt n° 7, puis coupe l\'<b>alarme</b> près de la porte de service.',
    objCut: 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir), puis coupe le <b>cadenas de la cage</b>.',
  },

  headlines: {
    discret: {
      title: 'L\'HUILE S\'EST ÉVAPORÉE',
      sub: 'Une caisse disparaît de l\'entrepôt Moretti : la famille ne dit rien',
      body: 'Ni effraction, ni témoin, ni plainte : au port, on raconte qu\'une caisse d\'« huile d\'olive » '
        + 'a quitté l\'entrepôt n° 7 en pleine nuit. « Une broutille », jure un porte-parole de la famille.',
    },
    force: {
      title: 'COUPS DE SIRÈNE AU PORT',
      sub: 'Alarme, berlines noires et voitures de patrouille sur les quais',
      body: 'Un cambrioleur a forcé l\'entrepôt des Moretti et filé avec une caisse. Les dockers jurent '
        + 'avoir vu deux berlines noires le prendre en chasse, avant la police.',
    },
  },
  repeat: {
    discret: { title: 'ENCORE L\'ENTREPÔT N° 7', sub: 'Pour la {n}e fois, une caisse quitte le hangar Moretti sans un bruit' },
    force: { title: 'LE PORT EN ÉTAT DE SIÈGE', sub: '{n}e casse chez les Moretti : la famille double la garde' },
  },
};
