import { COUNT as K } from '../data/comptage';
import type { MissionDef } from './types';
import { buildCountingRoom } from './casino.decor';

/**
 * Mission 8 — Le Casino Royal Flamingo (jalon 20), le grand final de l'ordre fixe : la salle de
 * comptage, derrière le mur du fond de la salle de jeu, où dort la recette de la semaine.
 *
 * Le chemin : la porte de service sur la rue de traverse (boîtier d'alarme à côté), le vestiaire
 * des vigiles, puis le bureau de la sécurité : son pupitre ouvre la grille d'acier de la salle de
 * comptage (et peut couper ses caméras), mais le chef de la sécurité n'en décolle que pour aller
 * se servir un café. Plan dans `data/comptage.ts`, intérieur dans `casino.decor.ts`.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;

const LW = K.lockerWall;
const GW = K.grilleWall;
const lockerDoorX = (LW.door.x0 + LW.door.x1) / 2;

export const CASINO_HEIST: MissionDef = {
  id: 'casino',
  title: 'Le Casino Royal Flamingo',
  district: 'Le Strip',
  place: 'le Royal Flamingo',
  prize: 'La recette de la semaine',
  rep: 600,
  icon: '🎰',
  approaches: ['discret', 'force'],

  // La bande derrière la salle de jeu : l'arrière (porte de service, alarme) donne au sud.
  footprint: { x0: K.x0, x1: K.x1, z0: K.z0, z1: K.z1, facing: 'N' },
  shell: {
    wall: K.wall,
    floor: K.floor,
    ceiling: K.ceiling,
    serviceDoor: { at: K.backDoor.x, width: K.backDoor.width, height: K.backDoor.height },
  },
  buildInterior: buildCountingRoom,

  // Sur le mur de la rue de traverse, à droite de la porte de service (vu de la rue).
  alarm: { x: 244.6, y: 1.6, z: K.z1 + 0.08 },

  loot: [
    {
      id: 'recette', kind: 'grab', label: 'la recette de la semaine', x: 242.0, z: -15.0,
      value: 300000, target: true, hold: 3.5, reach: 1.7, mark: 'Recette',
    },
    { id: 'jetons', kind: 'grab', label: 'les plaques et les jetons', x: K.tables[0].x + 0.7, z: -8.8, value: 25000, hold: 1.6, reach: 1.1 },
    { id: 'liasses', kind: 'grab', label: 'les liasses comptées', x: K.tables[1].x - 0.7, z: -8.8, value: 18000, hold: 1.4, reach: 1.1 },
    // Le coffre de la sécurité, contre le mur du fond de la salle de jeu.
    { id: 'coffre-securite', kind: 'safe', label: 'le coffre de la sécurité', x: K.x0 + 0.5, z: 0.4, facing: EAST, value: 15000, item: 'cash', mark: 'Coffre de la sécurité' },
  ],

  props: [
    { kind: 'cabinet', x: K.x0 + 0.3, z: 4.6, rot: EAST, length: 1.6, color: '#4a4f5a' },
    { kind: 'plant', x: K.x0 + 0.5, z: 7.2 },
    { kind: 'poster', x: 241.6, z: K.z1 - K.wall - 0.02, rot: NORTH, text: 'PAS DE JEU EN SERVICE' },
  ],

  zone: {
    id: 'casino',
    label: 'Royal Flamingo · salle de comptage',
    x0: K.x0 + 0.05,
    x1: K.x1 - K.wall,
    z0: K.z0 + K.wall,
    z1: K.z1 - K.wall,
    floor: K.floor,
    signs: false,
    stars: 3,
    // Pris par un vigile, Johnny est raccompagné sur le trottoir de la rue de traverse.
    entrances: [{ x: K.backDoor.x, z: K.z1, outX: 0, outZ: 1, width: K.backDoor.width }],
    lamps: [],
    lights: [{ x: 242, z: 13 }, { x: 242, z: 3 }, { x: K.console.x - 0.6, z: K.console.z }, { x: 242, z: -9 }, { x: 242, z: -15 }],
    // La porte du vestiaire. (Pas de passage par la grille : Lucky reste avec la recette.)
    portals: [{ x: lockerDoorX, z: LW.z }],
    guards: [
      {
        // Bruno fait les cent pas dans le vestiaire, le dos à la porte de service.
        id: 'bruno',
        name: 'Bruno (vigile)',
        when: 'closed',
        route: [
          { x: K.backDoor.x, z: 16.2, wait: 3, look: NORTH },
          { x: 244.3, z: 11.6, wait: 2.5, look: EAST },
          { x: 241.2, z: 12.6 },
          { x: 239.2, z: 15.6, wait: 3, look: EAST },
        ],
      },
      {
        // Max, le chef de la sécurité, ne quitte ses écrans que pour aller se servir un café.
        id: 'max',
        name: 'Max (chef de la sécurité)',
        mustache: true,
        when: 'closed',
        route: [
          { x: K.console.x - 0.95, z: K.console.z, wait: 9, look: EAST },
          { x: 241.4, z: 5.4 },
          { x: lockerDoorX, z: 6.9 },
          { x: lockerDoorX, z: 9.2 },
          { x: 239.0, z: 10.6, wait: 4, look: WEST },
          { x: lockerDoorX, z: 9.2 },
          { x: lockerDoorX, z: 6.9 },
          { x: 241.4, z: 5.4 },
        ],
      },
      {
        // Lucky, le comptable armé, tourne entre les tables et les chariots.
        id: 'lucky',
        name: 'Lucky (comptable)',
        when: 'closed',
        route: [
          { x: 242.0, z: -3.4, wait: 3, look: NORTH },
          { x: 242.0, z: -13.6 },
          { x: 239.0, z: -14.6, wait: 3, look: EAST },
          { x: 242.0, z: -13.6 },
          { x: 245.0, z: -14.6, wait: 3, look: WEST },
          { x: 242.0, z: -13.6 },
        ],
      },
    ],
    cameras: [
      // Coin nord-est du vestiaire, tournée vers la porte de service.
      { id: 'cam-vestiaire', x: 245.5, y: 3.0, z: 8.4, facing: -0.75, sweep: 0.45, period: 9 },
      // La salle de comptage : coin nord-ouest et coin sud-est (le pupitre peut les couper).
      { id: 'cam-comptage-no', x: 238.4, y: 3.0, z: -17.5, facing: 0.75, sweep: 0.45, period: 10 },
      { id: 'cam-comptage-se', x: 245.5, y: 3.0, z: -2.4, facing: -2.36, sweep: 0.4, period: 11 },
    ],
  },

  // La camionnette de Tony, sur la rue de traverse, au sud du casino.
  contact: { van: { x: 237, z: 25.4, rot: Math.PI / 2 }, tony: { x: 240.6, z: 21.0, facing: NORTH } },
  // Après le coup, Harlow fait les cent pas devant l'entrée du casino, sur le boulevard.
  harlow: { x: 212.8, z: 3.6, facing: EAST },
  // La nuit, Tony frappe à la porte « PRIVÉ » côté salle de jeu, ou fait tomber une poubelle dehors.
  diversion: { night: [{ x: 238.9, z: 9.0, facing: WEST }, { x: 244.6, z: 16.4, facing: SOUTH }] },

  plan: {
    front: 'SALLE DE JEU',
    back: 'RUE',
    walls: [
      [K.x0, LW.z, K.x1, LW.z],
      [K.x0, GW.z, K.x1, GW.z],
    ],
    rooms: [
      { label: 'comptage', x: 242, z: -10 },
      { label: 'sécurité', x: 242, z: 3 },
      { label: 'vestiaire', x: 242, z: 13 },
    ],
  },

  lines: {
    intro: [
      'Johnny, le grand final : le Royal Flamingo. Pas les machines à sous : la salle de comptage, derrière le mur du fond.',
      'Toute la recette de la semaine dort là, sur des chariots, en attendant le fourgon du lundi.',
      'On entre par la porte de service, sur la rue de traverse au sud. Bruno, un vigile, tourne dans le vestiaire.',
      'La salle de comptage est fermée par une grille d\'acier. Elle s\'ouvre depuis le pupitre de la sécurité… où Max, le chef, a le nez collé sur ses écrans.',
      'Il ne bouge que pour aller se chercher un café. Ce pupitre coupe aussi les caméras de la salle. Photographie tout ({L2|clic droit}).',
    ],
    replay: ['Le Royal Flamingo a changé ses vigiles… mais pas son pupitre. Ni la marque de son café.'],
    nightClosed: ['Pas par la salle de jeu : la porte « PRIVÉ » est gardée. Fais le tour, rue de traverse, au sud.'],
    nearShop: ['Attends que Max parte au café avant de toucher au pupitre. Et Lucky, dans la salle de comptage, ne dort jamais.'],
    alarmBox: ['Le boîtier du casino. Coupe la LIGNE DU COMMISSARIAT, puis la SIRÈNE. Ils ont payé cher : sois précis.'],
    safe: ['Le coffre de la sécurité. La caisse noire des vigiles, sûrement. Molette, doucement.'],
    safeOpen: [
      'La recette du Royal Flamingo… Johnny, c\'est le plus gros coup de l\'histoire de Sunset City.',
      'Ressors par la porte de service et file au Moonlight. Ce soir, c\'est nous la maison, et la maison gagne toujours.',
    ],
    showcase: ['Joli bonus. Mais la recette d\'abord : les chariots, au fond.'],
    diversionNight: ['Je tambourine à la porte « PRIVÉ », côté salle de jeu. Ils vont tous aller voir.'],
    harlow: [
      'Inspecteur Harlow. La recette du Royal Flamingo… Vous avez fait sauter la banque, mon fantôme.',
      'Un jour, la chance tourne. Au casino, elle tourne toujours. Je serai là ce jour-là. Bonne soirée.',
    ],
    harlowHint: ['Harlow fait les cent pas devant l\'entrée du Royal Flamingo… Va lui souhaiter bonne chance, l\'air de rien.'],
    objArmed: 'Fais le tour par la <b>rue de traverse</b>, au sud du casino, puis coupe l\'<b>alarme</b> près de la porte de service.',
    objCut: 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir). La grille s\'ouvre au <b>pupitre de la sécurité</b>.',
  },

  headlines: {
    discret: {
      title: 'LE ROYAL FLAMINGO A PERDU SA MISE',
      sub: 'La recette de la semaine s\'est envolée de la salle de comptage',
      body: 'Grille ouverte, caméras éteintes, pas un vigile réveillé : lundi matin, les chariots de la '
        + 'salle de comptage étaient vides. « On s\'est fait plumer comme des débutants », reconnaît la direction.',
    },
    force: {
      title: 'LA MAISON A PERDU !',
      sub: 'Sirènes sur le Strip : le Royal Flamingo braqué en pleine nuit',
      body: 'Vigiles bousculés, alarme hurlante et trois étoiles au compteur : le cambrioleur du Royal '
        + 'Flamingo a filé avec la recette de la semaine sous le nez des joueurs. Le Strip n\'en revient pas.',
    },
  },
  repeat: {
    discret: { title: 'LE FLAMINGO, ENCORE PLUMÉ', sub: 'Pour la {n}e fois, la salle de comptage se vide sans un bruit' },
    force: { title: 'LE STRIP EN ÉTAT DE SIÈGE', sub: '{n}e braquage du Royal Flamingo : les joueurs fuient les tables' },
  },
};
