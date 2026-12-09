import { Convoy, type ConvoyDef } from '../heists/Convoy';
import type { MissionDef } from './types';

/**
 * Mission 4 — Le fourgon blindé (jalon 13), le casse n° 3 de l'ordre fixe.
 *
 * Le fourgon de la Bank of Sunset City (banque inventée) fait sa tournée autour du pâté central,
 * de 8 h à 20 h : départ devant la banque, puis l'Hôtel Coral, où il livre la paie des dockers
 * (les armateurs du port logent leur caissier à l'hôtel). Là, les deux convoyeurs descendent
 * pendant 50 secondes : c'est le moment d'ouvrir l'arrière en douce.
 *
 * Ou bien la manière forte : on le percute en voiture jusqu'à ce qu'il cale (il appelle la
 * police au premier choc), puis on pose une charge sur les portes.
 *
 * Pas de bâtiment : pas de `shell` ni d'alarme. Tout le comportement est dans
 * `heists/Convoy.ts` (hook `buildInterior`), qui ne connaît que les données ci-dessous.
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

/** La tournée : dans le sens des aiguilles d'une montre autour du pâté central (axes des rues). */
const CONVOY: ConvoyDef = {
  route: [[41, 29], [-41, 29], [-41, -29], [41, -29]],
  stops: [
    // Devant la banque (vers l'ouest, voie nord de la rue au sud du pâté) : chargement, et garage la nuit.
    { x: 21, z: 26.6, wait: 15, label: 'la banque', garage: true },
    // Devant l'Hôtel Coral (vers l'est, voie sud de la rue au nord du pâté) : la livraison.
    { x: -21, z: -26.6, wait: 50, label: 'l\'Hôtel Coral', guards: true },
  ],
  hours: { from: 8, to: 20 },
  cruise: 9,
  flee: 13,
  armor: 100,
  color: '#2f5d50',
  trim: '#e8b931',
  text: ['BANK OF SUNSET CITY', 'TRANSPORT DE FONDS'],
};

export const FOURGON: MissionDef = {
  id: 'fourgon',
  title: 'Le Fourgon blindé',
  district: 'En ville',
  place: 'le fourgon de la Bank of Sunset City',
  prize: 'La paie des dockers',
  rep: 180,
  icon: '🚚',
  approaches: ['discret', 'force'],

  // Pas de bâtiment : l'emprise est le pâté central, autour duquel tourne le fourgon.
  footprint: { x0: -34, x1: 34, z0: -22, z1: 22, facing: 'N' },
  buildInterior: (ctx) => new Convoy(ctx, CONVOY),

  // Les positions sont celles du fourgon : c'est lui qui place son butin dans la soute.
  loot: [
    { id: 'paie', kind: 'grab', label: 'la mallette de la paie', x: 0, z: 0, value: 70000, target: true, hold: 1.4 },
    { id: 'sac1', kind: 'grab', label: 'un sac de billets', x: 0, z: 0, value: 6000 },
    { id: 'sac2', kind: 'grab', label: 'un sac de billets', x: 0, z: 0, value: 6000 },
    { id: 'sac3', kind: 'grab', label: 'un sac de billets', x: 0, z: 0, value: 6000 },
  ],

  // Le trottoir de l'Hôtel Coral pendant la livraison (privé seulement fourgon à l'arrêt).
  zone: {
    id: 'fourgon',
    label: 'Livraison du fourgon',
    x0: -32,
    x1: -10,
    z0: -27,
    z1: -18,
    floor: 0,
    signs: false,
    quiet: true,
    stars: 2,
    entrances: [
      { x: -32, z: -22.5, outX: -1, outZ: 0, width: 9 },
      { x: -10, z: -22.5, outX: 1, outZ: 0, width: 9 },
    ],
    lamps: [],
    guards: [
      {
        // Gus surveille l'arrière du fourgon et le trottoir à l'ouest.
        id: 'gus',
        name: 'Gus (convoyeur)',
        mustache: true,
        route: [
          { x: -27.4, z: -21.3, wait: 9, look: WEST },
          { x: -26.8, z: -20.6, wait: 4, look: NORTH + 0.5 },
        ],
      },
      {
        // Rico fait la navette entre le fourgon et la porte de l'hôtel.
        id: 'rico',
        name: 'Rico (convoyeur)',
        route: [
          { x: -19, z: -21.4, wait: 3, look: WEST },
          { x: -21, z: -18.8, wait: 5, look: NORTH },
        ],
      },
    ],
    cameras: [],
  },

  // La camionnette de Tony : dans la rue à l'ouest du pâté, au sud du club (hors de la tournée).
  contact: { van: { x: -46.3, z: 14, rot: Math.PI / 2 }, tony: { x: -49.6, z: 10.5, facing: EAST } },
  // Après le coup, Harlow fait les cent pas devant l'hôtel.
  harlow: { x: -24, z: -20.2, facing: NORTH },
  // Tony attire les convoyeurs du côté le plus loin de Johnny (l'est, en général).
  diversion: { night: [{ x: -7.5, z: -20.4, facing: EAST }, { x: -33.5, z: -20.4, facing: WEST }] },

  plan: {
    front: 'LA TOURNÉE',
    route: CONVOY.route,
    stops: [
      { label: 'BANQUE (8 h)', x: 21, z: 21 },
      { label: 'HÔTEL CORAL', x: -21, z: -21 },
    ],
    rooms: [{ label: 'pâté central', x: 0, z: 0 }],
    approaches: {
      discret: { name: 'À l\'arrêt, en douce', desc: 'Serrure crochetée pendant la livraison, personne ne te voit.' },
      force: { name: 'En force', desc: 'Tu le percutes jusqu\'à ce qu\'il cale, puis boum. Il appelle la police.' },
    },
  },

  lines: {
    intro: [
      'Johnny, on change de cible : le fourgon de la Bank of Sunset City. Il roule, celui-là.',
      'De 8 h à 20 h, il tourne autour du pâté central. Devant l\'Hôtel Coral, il livre la paie des dockers.',
      'Là, les deux convoyeurs descendent une cinquantaine de secondes. Crochète l\'arrière sans te faire voir : je peux les attirer ailleurs ({croix directionnelle|Tab}).',
      'Ou bien à l\'ancienne : une voiture, et tu lui rentres dedans jusqu\'à ce qu\'il cale. Mais il appellera les flics.',
    ],
    replay: ['La banque a remis un fourgon en service. Même tournée, même hôtel. Ils n\'apprennent jamais.'],
    nightClosed: ['Le fourgon dort au garage de la banque. Sa tournée commence à 8 h.'],
    nearShop: ['Le voilà ! Reste à distance et attends qu\'il s\'arrête devant l\'hôtel.'],
    doorRefused: ['Pas de porte à ouvrir ici, gamin : c\'est un fourgon !'],
    safeOpen: ['La mallette de la paie ! Prends les sacs si tu as le temps, puis file à la planque.'],
    diversionNight: ['Je fais un peu de bruit plus loin sur le trottoir. Les convoyeurs vont venir voir.'],
    home: ['La paie des dockers ! Les armateurs vont devoir payer leurs gars en promesses.'],
    harlow: ['Un fourgon blindé, en pleine ville… Je trouverai le chauffeur de la voiture qui l\'a percuté. Ou l\'homme qui l\'a ouvert.'],
    harlowHint: ['Harlow est devant l\'Hôtel Coral. Il interroge les convoyeurs, fais un détour.'],
  },

  headlines: {
    discret: {
      title: 'LA PAIE DES DOCKERS S\'ÉVAPORE',
      sub: 'Le fourgon de la Bank of Sunset City vidé pendant une livraison',
      body: 'Les convoyeurs jurent n\'avoir quitté le fourgon que quelques secondes, devant l\'Hôtel Coral. '
        + 'À leur retour, la mallette de la paie avait disparu. Serrure intacte, aucun témoin.',
    },
    force: {
      title: 'ATTAQUE DU FOURGON EN PLEINE VILLE',
      sub: 'Percuté, immobilisé puis dynamité : le fourgon blindé pillé',
      body: 'Un chauffard a percuté à plusieurs reprises le fourgon de la Bank of Sunset City avant de '
        + 'faire sauter ses portes arrière. La paie des dockers s\'est envolée avant l\'arrivée des patrouilles.',
    },
  },
  repeat: {
    discret: { title: 'LE FOURGON, ENCORE', sub: 'Pour la {n}e fois, la paie disparaît pendant la livraison' },
    force: { title: 'NOUVELLE ATTAQUE DU FOURGON', sub: '{n}e attaque : la banque parle de blinder les convoyeurs' },
  },
};
