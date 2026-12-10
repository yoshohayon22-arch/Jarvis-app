import { CARGO, FOREDECK, GANGWAY, HOUSE, ROOMS, SAILING } from '../data/bateau';
import type { MissionDef } from './types';
import { buildCargoInterior } from './bateau.decor';

/**
 * Mission 7 — Le Bateau de l'or (jalon 19), le casse n° 6 de l'ordre fixe : le cargo
 * « SILVER GULL » (inventé) charge chaque soir l'or de la réserve au quai est du port, et
 * appareille à 5 h du matin. Nouveauté : une course contre la montre (`window`). Si Johnny n'a
 * pas l'or quand le cargo largue les amarres, la mission est ratée.
 *
 * Le chemin : la passerelle (un matelot fait le tour du rouf), le boîtier d'alarme et la porte
 * de service du rouf, côté quai. Dedans : la coursive (le second y fait les cent pas), la
 * cabine du capitaine (il dort : sa table de nuit cache la clé de la soute), et la soute.
 * Plan dans `data/bateau.ts`, intérieur et cargo dans `bateau.decor.ts`.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;

/** Milieu de la coursive (z), où passe le second. */
const LANE = 156.45;
const D = HOUSE.doors;
const mid = (d: { x0: number; x1: number }) => (d.x0 + d.x1) / 2;

export const BATEAU: MissionDef = {
  id: 'bateau',
  title: 'Le Bateau de l\'or',
  district: 'Le port',
  place: 'le cargo du quai est',
  prize: 'L\'or de la réserve',
  rep: 450,
  icon: '⛴️',
  approaches: ['discret', 'force'],

  // Le cargo n'est à quai que de 19 h à 5 h.
  window: { from: SAILING.arrives, to: SAILING.departs },

  // Le rouf : l'arrière (porte de service, alarme) donne au nord, sur la coursive côté quai.
  footprint: { x0: HOUSE.x0, x1: HOUSE.x1, z0: HOUSE.z0, z1: HOUSE.z1, facing: 'S' },
  shell: {
    wall: HOUSE.wall,
    floor: CARGO.deck,
    ceiling: CARGO.deck + HOUSE.height,
    serviceDoor: { at: HOUSE.serviceDoor.x, width: HOUSE.serviceDoor.width, height: HOUSE.serviceDoor.height },
  },
  buildInterior: buildCargoInterior,

  // Sur la tôle du rouf, à gauche de la porte de service (vu du quai).
  alarm: { x: 91.4, y: CARGO.deck + 1.6, z: HOUSE.z0 - 0.08 },

  loot: [
    {
      id: 'or', kind: 'grab', label: 'les caisses d\'or de la réserve', x: mid(D.soute), z: 160.9,
      value: 200000, target: true, hold: 3, reach: 1.5, mark: 'Caisses d\'or',
    },
    { id: 'pieces', kind: 'grab', label: 'le sac de pièces d\'or', x: 94.4, z: 158.6, value: 12000, hold: 1.2, reach: 1.1 },
    // Le coffre de la paie de l'équipage, contre la cloison est de la cabine.
    { id: 'paie', kind: 'safe', label: 'la paie de l\'équipage', x: ROOMS.cabine.x1 - 0.42, z: 158.3, facing: WEST, value: 14000, item: 'cash', mark: 'Coffre du capitaine' },
    // (Au bord du bureau, côté cabine : on ne l'attrape pas à travers la cloison du carré.)
    { id: 'chrono', kind: 'grab', label: 'le chronomètre de marine', x: 90.2, z: 158.75, value: 6000, hold: 1.0, reach: 0.9 },
  ],

  zone: {
    id: 'bateau',
    label: 'Cargo Silver Gull',
    x0: CARGO.rail.stern,
    x1: CARGO.x1 - 0.5,
    z0: CARGO.rail.north,
    z1: CARGO.rail.south,
    floor: CARGO.deck,
    signs: false,
    stars: 3,
    // Pris par un garde, Johnny est raccompagné en bas de la passerelle, sur le quai.
    entrances: [{ x: GANGWAY.x, z: CARGO.rail.north, outX: 0, outZ: -1, width: GANGWAY.width }],
    lamps: [],
    // Les feux du pont : en haut de la passerelle, devant la porte du rouf, sur le panneau de cale,
    // et les veilleuses de la coursive.
    lights: [
      { x: GANGWAY.x, z: 154.2 }, { x: HOUSE.serviceDoor.x, z: 154.2 }, { x: 101, z: 157 },
      { x: 86, z: LANE }, { x: 95.7, z: LANE },
    ],
    // Les trois portes de la cloison de la coursive : chacune ne sert que sa pièce.
    portals: [
      { x: mid(D.carre), z: HOUSE.corridor.z + 0.07, x0: ROOMS.carre.x0, x1: ROOMS.carre.x1 },
      { x: mid(D.cabine), z: HOUSE.corridor.z + 0.07, x0: ROOMS.cabine.x0, x1: ROOMS.cabine.x1 },
      { x: mid(D.soute), z: HOUSE.corridor.z + 0.07, x0: ROOMS.soute.x0, x1: ROOMS.soute.x1 },
    ],
    guards: [
      {
        // Rocco, le matelot de quart, fait le tour du rouf (il s'arrête en haut de la passerelle).
        id: 'rocco',
        name: 'Rocco (matelot)',
        when: 'closed',
        route: [
          { x: GANGWAY.x + 1.4, z: 154.1, wait: 3, look: NORTH },
          { x: 98.8, z: 154.1 },
          { x: 98.8, z: 163.0, wait: 2, look: EAST },
          { x: 81.2, z: 163.0 },
          { x: 81.2, z: 158.5, wait: 3, look: WEST },
        ],
      },
      {
        // Le second, Gus, fait les cent pas dans la coursive et passe au carré.
        id: 'gus',
        name: 'Gus (le second)',
        mustache: true,
        when: 'closed',
        route: [
          { x: 85.0, z: LANE, wait: 3, look: EAST },
          { x: 96.9, z: LANE, wait: 3, look: WEST },
          { x: mid(D.carre), z: LANE },
          { x: mid(D.carre), z: 158.3 },
          { x: 88.5, z: 160.6, wait: 4, look: WEST },
          { x: mid(D.carre), z: 158.3 },
          { x: mid(D.carre), z: LANE },
        ],
      },
      {
        // Nelson garde le pont avant, entre le panneau de cale et la proue.
        id: 'nelson',
        name: 'Nelson (matelot)',
        when: 'closed',
        route: [
          { x: 104, z: 154.5, wait: 3, look: NORTH },
          { x: 107.4, z: 156.2 },
          { x: FOREDECK.windlass.x - 1.1, z: 158.5, wait: 3, look: EAST },
          { x: 107.4, z: 160.8 },
          { x: 104, z: 162.5, wait: 3, look: SOUTH },
          { x: 103.4, z: 158.5 },
        ],
      },
    ],
    cameras: [],
  },

  // La camionnette de Tony, sur le quai est, face au cargo.
  contact: { van: { x: 95, z: 144.6, rot: 0 }, tony: { x: 99.4, z: 144.2, facing: SOUTH } },
  // Après le coup, Harlow fait les cent pas au bord du quai, là où était le cargo.
  harlow: { x: 88, z: 147.6, facing: SOUTH },
  // La nuit, Tony fait du bruit à l'arrière du pont (le plus loin de Johnny).
  diversion: { night: [{ x: 81, z: 161, facing: WEST }, { x: 105, z: 155, facing: EAST }] },

  plan: {
    front: 'LE LARGE',
    back: 'QUAI',
    walls: [
      [HOUSE.x0, HOUSE.corridor.z, HOUSE.x1, HOUSE.corridor.z],
      [HOUSE.walls[0], HOUSE.corridor.z, HOUSE.walls[0], HOUSE.z1],
      [HOUSE.walls[1], HOUSE.corridor.z, HOUSE.walls[1], HOUSE.z1],
    ],
    rooms: [
      { label: 'coursive', x: 87.5, z: 156 },
      { label: 'carré', x: 86.8, z: 160 },
      { label: 'capitaine', x: 91.4, z: 159.5 },
      { label: 'soute', x: 95.7, z: 159.5 },
    ],
  },

  lines: {
    intro: [
      'Johnny, le gros coup : le « Silver Gull », au quai est. Ce soir, il charge l\'or de la réserve.',
      'Et à 5 h du matin, il largue les amarres. Pas une minute de plus : si l\'or est encore dans la soute, il part avec.',
      'Trois hommes à bord : Rocco fait le tour du pont, Nelson garde la proue, Gus le second tourne dans la coursive.',
      'La soute est fermée à clé. La clé, c\'est le capitaine qui l\'a : il dort dans sa cabine. Pas un bruit.',
      'Monte par la passerelle, coupe l\'alarme du rouf, entre par la porte de service. Photographie tout ({L2|clic droit}).',
    ],
    replay: ['Le « Silver Gull » est revenu, avec une nouvelle cargaison. Les assureurs pleurent.'],
    nightClosed: ['La passerelle est en face de nous. Attends que Rocco tourne le dos.'],
    nearShop: ['Les panneaux de cale, à l\'avant : derrière, on ne te voit pas. Et ne traîne pas, l\'heure tourne.'],
    alarmBox: ['Un boîtier marin, tout rouillé. LIGNE DU COMMISSARIAT, puis SIRÈNE. Le sel a mangé le reste.'],
    safe: ['Le coffre du capitaine : la paie de l\'équipage. Molette, tout doux : il dort à deux mètres.'],
    safeOpen: [
      'De l\'or, Johnny ! Des caisses entières ! Descends la passerelle, et vite.',
      'Ne te fais pas voir sur le quai : file au Moonlight. Le cargo peut bien partir à vide.',
    ],
    showcase: ['Bonus. Mais regarde l\'heure : c\'est l\'or, qu\'on est venus chercher.'],
    diversionNight: ['Je fais tinter une chaîne contre la coque, à l\'arrière. Ils vont tous regarder par là.'],
    gone: [
      'Le cargo ? Il est à quai de 19 h à 5 h du matin, Johnny. Et il me faut au moins une heure.',
      'Va faire un tour, et reviens me voir ce soir.',
    ],
    missed: [
      'Cinq heures. Le « Silver Gull » largue les amarres… avec l\'or.',
      'Trop tard, Johnny. Il revient demain soir : on retentera le coup.',
    ],
    harlow: [
      'Inspecteur Harlow. Un cargo qui part avec sa soute vide… ça fait désordre, au port.',
      'Vous aimez la mer, vous ? Moi, j\'ai le mal de mer. Mais je nage très bien. Bonne soirée.',
    ],
    harlowHint: ['Harlow arpente le quai est, là où était le cargo… Va lui dire bonsoir, l\'air de rien.'],
    objArmed: 'Monte par la <b>passerelle</b> et coupe l\'<b>alarme</b> du rouf, à côté de la porte de service.',
    objCut: 'Alarme coupée : entre dans le rouf par la <b>porte de service</b> (Tony peut l\'ouvrir).',
    objClock: '⛴️ Le cargo appareille dans {t}',
  },

  headlines: {
    discret: {
      title: 'LE CARGO EST PARTI LÉGER',
      sub: 'Le « Silver Gull » arrive à bon port… sans l\'or de la réserve',
      body: 'À l\'ouverture des cales, stupeur : les caisses d\'or chargées la veille au quai est étaient '
        + 'vides. L\'équipage n\'a rien vu, rien entendu. Le capitaine, lui, dormait « comme un bébé ».',
    },
    force: {
      title: 'ABORDAGE AU QUAI EST',
      sub: 'Sirène, matelots et voitures de patrouille sur le port avant l\'aube',
      body: 'Un audacieux a pris d\'assaut le « Silver Gull » quelques heures avant son départ et filé '
        + 'avec l\'or de la réserve. Le port est bouclé ; les mouettes, elles, n\'ont rien dit.',
    },
  },
  repeat: {
    discret: { title: 'ENCORE LE SILVER GULL', sub: 'Pour la {n}e fois, la soute du cargo part à vide' },
    force: { title: 'LE QUAI EST SOUS HAUTE GARDE', sub: '{n}e abordage : l\'armateur engage des vigiles' },
  },
};
