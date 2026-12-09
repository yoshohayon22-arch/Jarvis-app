import { BANK as K } from '../data/banque';
import type { MissionDef } from './types';
import { buildBankInterior } from './banque.decor';

/**
 * Mission 6 — La Banque de Sunset City (jalon 18), le casse n° 5 de l'ordre fixe : la salle
 * des coffres de la Bank of Sunset City, sur la rue de Diamond Row.
 *
 * On entre par la ruelle (boîtier d'alarme, porte de service), dans le couloir de la chambre
 * forte. Devant sa porte ronde : un champ de lasers, coupé depuis un boîtier du bureau du
 * directeur. La porte elle-même s'ouvre de deux façons :
 *  - la combinaison, notée dans un tiroir du bureau du directeur (discret) ;
 *  - la perceuse : long et bruyant, les gardes viennent voir.
 * Cible : les lingots de la réserve. En bonus : les coffrets des clients, les liasses, le petit
 * coffre du directeur. Plan dans `data/banque.ts`, intérieur dans `banque.decor.ts`.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;

export const BANQUE: MissionDef = {
  id: 'banque',
  title: 'La Banque de Sunset City',
  district: 'Centre-ville',
  place: 'la Bank of Sunset City',
  prize: 'Les lingots',
  rep: 350,
  icon: '🏦',
  approaches: ['discret', 'force'],

  // Le bâtiment `bank` de `downtown.ts` : façade au sud (la rue), arrière sur la ruelle.
  building: 'bank',
  shell: {
    wall: K.wall,
    floor: K.floor,
    ceiling: K.ceiling,
    serviceDoor: { at: K.backDoor.x, width: K.backDoor.width, height: K.backDoor.height },
  },
  buildInterior: buildBankInterior,

  // Sur le mur de la ruelle, à droite de la porte de service (vu de la ruelle).
  alarm: { x: 24.6, y: 1.6, z: K.z0 - 0.08 },

  loot: [
    {
      id: 'lingots', kind: 'grab', label: 'les lingots de la réserve', x: 16.0, z: 5.2,
      value: 150000, target: true, hold: 3, reach: 1.4, mark: 'Lingots',
    },
    { id: 'coffrets', kind: 'grab', label: 'les coffrets des clients', x: 13.1, z: 5.2, value: 30000, hold: 3, reach: 1.2 },
    { id: 'liasses', kind: 'grab', label: 'les liasses de billets', x: 17.9, z: 3.5, value: 22000, hold: 1.5, reach: 1.2 },
    { id: 'coffre-directeur', kind: 'safe', label: 'le coffre du directeur', x: 29.3, z: 3.4, facing: WEST, value: 12000, item: 'cash', mark: 'Coffre du directeur' },
  ],

  props: [
    // Le bureau du directeur : grand bureau, classeurs, plante, tableau.
    { kind: 'desk', x: K.desk.x, z: K.desk.z, rot: SOUTH, color: '#4a2a1c' },
    { kind: 'cabinet', x: 29.35, z: 6.6, rot: WEST, length: 1.8, color: '#6b4a32' },
    { kind: 'plant', x: 24.7, z: 3.3 },
    { kind: 'frame', x: 27.2, z: 2.76, rot: SOUTH, length: 0.9, text: 'ancestor' },
    { kind: 'rug', x: 26.8, z: 5.4, length: 2.6, color: '#7a2b2b' },
    // L'espace des employés : bureaux, classeurs, plantes.
    { kind: 'desk', x: 14.6, z: 9.4, rot: SOUTH },
    { kind: 'desk', x: 17.6, z: 9.4, rot: SOUTH },
    { kind: 'desk', x: 24.2, z: 9.4, rot: SOUTH },
    { kind: 'cabinet', x: 29.35, z: 9.5, rot: WEST, length: 2.2, color: '#6b7a86' },
    { kind: 'plant', x: 12.7, z: 8.6 },
    // Le hall : bancs, plantes, lustres.
    { kind: 'sofa', x: 14.2, z: 16.9, rot: NORTH, color: '#2b5f4a' },
    { kind: 'sofa', x: 27.8, z: 16.9, rot: NORTH, color: '#2b5f4a' },
    { kind: 'plant', x: 12.7, z: 12.2 },
    { kind: 'plant', x: 29.3, z: 12.2 },
    { kind: 'plant', x: 17.9, z: 17.3 },
    { kind: 'plant', x: 24.1, z: 17.3 },
    { kind: 'chandelier', x: 16.5, z: 14.6, length: K.ceiling },
    { kind: 'chandelier', x: 25.5, z: 14.6, length: K.ceiling },
  ],

  zone: {
    id: 'banque',
    label: 'Bank of Sunset City',
    x0: K.x0 + K.wall,
    x1: K.x1 - K.wall,
    z0: K.z0 + K.wall,
    z1: K.z1 - K.wall,
    floor: K.floor,
    signs: false,
    // Une banque qui sonne, c'est toute la ville qui rapplique : trois étoiles.
    stars: 3,
    // Pris par un garde, Johnny est jeté dans la ruelle.
    entrances: [{ x: K.backDoor.x, z: K.z0 - 0.15, outX: 0, outZ: -1, width: K.backDoor.width }],
    lamps: [],
    // Veilleuses : la porte ronde, la réserve, les bureaux des employés, le hall, le directeur.
    lights: [{ x: 20.6, z: 5.2 }, { x: 16, z: 5.2 }, { x: 21.5, z: 9.6 }, { x: 21, z: 14.5 }, { x: 26.8, z: 5.6 }],
    // La cloison (porte du couloir) et les guichets (passage du personnel).
    portals: [{ x: 21.5, z: K.partition.z }, { x: 27.6, z: (K.counter.z0 + K.counter.z1) / 2 }],
    guards: [
      {
        // Walt, le vieux gardien à moustache : le hall, puis derrière les guichets.
        id: 'walt',
        name: 'Walt (gardien)',
        mustache: true,
        route: [
          { x: 14.6, z: 14.4, wait: 3, look: EAST },
          { x: 25.5, z: 14.4 },
          { x: 27.6, z: 12.6 },
          { x: 27.6, z: 10.0 },
          { x: 16.2, z: 10.3, wait: 3, look: NORTH },
          { x: 27.6, z: 10.0 },
          { x: 27.6, z: 12.6 },
          { x: 25.5, z: 16.2, wait: 2.5, look: NORTH },
          { x: 14.6, z: 16.2 },
        ],
      },
      {
        // Ernie fait la ronde de l'arrière : employés, couloir de la chambre forte, bureau.
        id: 'ernie',
        name: 'Ernie (gardien)',
        route: [
          { x: 14.2, z: 10.4, wait: 2, look: EAST },
          { x: 21.5, z: 10.0 },
          { x: 21.5, z: 7.2 },
          { x: 22.4, z: 4.2, wait: 3, look: WEST },
          { x: 22.8, z: 6.6 },
          { x: 25.2, z: 6.6 },
          { x: 26.6, z: 6.4, wait: 3, look: NORTH },
          { x: 25.2, z: 6.6 },
          { x: 22.8, z: 6.6 },
          { x: 21.5, z: 7.2 },
          { x: 21.5, z: 10.0 },
          { x: 28.6, z: 10.2, wait: 2, look: WEST },
        ],
      },
    ],
    cameras: [
      // Coin sud-est du hall : elle balaie les guichets et les bancs.
      { id: 'cam-hall', x: 29.5, y: 4.2, z: 17.4, facing: -1.9, sweep: 0.6, period: 12 },
      // Coin nord-ouest de l'espace des employés, tournée vers l'est.
      { id: 'cam-guichets', x: 12.5, y: 3.8, z: 8.4, facing: 1.47, sweep: 0.5, period: 10 },
      // Coin sud-est du couloir : elle garde la porte ronde.
      { id: 'cam-chambre', x: 23.8, y: 3.8, z: 7.7, facing: -2.18, sweep: 0.35, period: 9 },
    ],
  },

  // La camionnette de Tony, sur l'avenue à l'est, au débouché de la ruelle.
  contact: { van: { x: 35.35, z: -7, rot: Math.PI / 2 }, tony: { x: 33.2, z: -4.6, facing: WEST } },
  // Après le coup, Harlow fait les cent pas devant les colonnes.
  harlow: { x: 21, z: 20.5, facing: NORTH },
  diversion: { night: [{ x: 14.6, z: 15.4, facing: SOUTH }, { x: 28.6, z: 9.8, facing: EAST }] },

  plan: {
    front: 'RUE',
    back: 'RUELLE',
    walls: [
      [K.x0, K.partition.z, K.x1, K.partition.z],
      [K.vault.x1 + 0.2, K.z0, K.vault.x1 + 0.2, K.partition.z],
      [K.office.x0 + 0.1, K.z0, K.office.x0 + 0.1, K.partition.z],
      [K.x0, (K.counter.z0 + K.counter.z1) / 2, K.counter.gate.x0, (K.counter.z0 + K.counter.z1) / 2],
      [K.counter.gate.x1, (K.counter.z0 + K.counter.z1) / 2, K.x1, (K.counter.z0 + K.counter.z1) / 2],
    ],
    rooms: [
      { label: 'coffres', x: 15.6, z: 5.2 },
      { label: 'lasers', x: 21.7, z: 5.2 },
      { label: 'directeur', x: 27, z: 5.2 },
      { label: 'employés', x: 21, z: 9.6 },
      { label: 'hall', x: 21, z: 14.6 },
    ],
  },

  lines: {
    intro: [
      'Johnny, on passe dans la cour des grands : la Bank of Sunset City. La réserve d\'or, dans la chambre forte.',
      'Entrée par la ruelle, comme d\'habitude : le boîtier d\'alarme, puis la porte de service. Elle donne pile sur le couloir de la chambre forte.',
      'Devant la porte ronde, des lasers. Le boîtier qui les commande est dans le bureau du directeur. Et ce vieux maniaque note sa combinaison dans un tiroir.',
      'Pas de combinaison ? Il y a la perceuse… mais ça s\'entend jusqu\'au hall. Deux gardiens, trois caméras.',
      'Si la banque sonne, c\'est trois étoiles. Photographie tout ({L2|clic droit}), et la roue ({croix directionnelle|Tab}) si tu as besoin de moi.',
    ],
    replay: ['La banque a changé la combinaison… et l\'a de nouveau notée dans le tiroir. Les habitudes, hein ?'],
    nightClosed: ['La grande porte, oublie. Fais le tour par la ruelle : la porte de service est derrière.'],
    nearShop: ['Regarde les rondes des deux gardiens avant d\'ouvrir. Et ne marche pas dans les lasers.'],
    alarmBox: ['Le boîtier de la banque. Coupe la LIGNE DU COMMISSARIAT, puis la SIRÈNE. Ne touche à rien d\'autre !'],
    safe: ['Le petit coffre du directeur. Molette, doucement.'],
    safeOpen: [
      'Les lingots ! Johnny, tu viens de vider la réserve de la Bank of Sunset City.',
      'Ressors par la ruelle et file au Moonlight. Lourd, hein ? Ne cours pas avec.',
    ],
    showcase: ['Joli bonus. Mais les lingots d\'abord, c\'est pour eux qu\'on est là.'],
    diversionNight: ['Je cogne contre la vitrine d\'à côté. Ils vont aller voir.'],
    harlow: [
      'Inspecteur Harlow. La Bank of Sunset City… Vous ne visez plus petit, mon fantôme.',
      'Une chambre forte ouverte comme une boîte de sardines. J\'aimerais bien savoir comment. Bonne soirée.',
    ],
    harlowHint: ['Harlow fait les cent pas devant les colonnes de la banque… Va donc le saluer, l\'air de rien.'],
    objArmed: 'Fais le tour par la <b>ruelle</b>, derrière la banque, puis coupe l\'<b>alarme</b> près de la porte de service.',
    objCut: 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir). Lasers : boîtier dans le <b>bureau du directeur</b>.',
  },

  headlines: {
    discret: {
      title: 'LA CHAMBRE FORTE VIDÉE SANS UN BRUIT',
      sub: 'Les lingots de la Bank of Sunset City se sont volatilisés',
      body: 'Ni effraction, ni alarme, ni témoin : au matin, la porte ronde de la chambre forte était '
        + 'refermée… sur une réserve vide. « Celui qui a fait ça connaissait la combinaison », soupire un enquêteur.',
    },
    force: {
      title: 'BRAQUAGE À LA BANQUE !',
      sub: 'Sirènes, gardiens et trois étoiles : le voleur file avec la réserve d\'or',
      body: 'Alarme, police et barrages n\'y ont rien fait : le cambrioleur de la Bank of Sunset City a '
        + 'semé tout le monde dans les rues du centre. Le directeur, M. Pemberton, est « sous le choc ».',
    },
  },
  repeat: {
    discret: { title: 'LA BANQUE, ENCORE !', sub: 'Pour la {n}e fois, la chambre forte se vide sans un bruit' },
    force: { title: 'LA BANQUE ASSIÉGÉE', sub: '{n}e braquage : la Bank of Sunset City envisage de déménager' },
  },
};
