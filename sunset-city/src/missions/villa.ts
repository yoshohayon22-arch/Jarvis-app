import { MANSION as M } from '../data/heights';
import type { MissionDef } from './types';
import { buildVillaInterior } from './villa.decor';

/**
 * Mission 3 — La Villa Montclair (jalon 12), le casse n° 2 de l'ordre fixe : la villa d'un
 * millionnaire et sa collection d'art, à Palm Heights.
 *
 * Victor Montclair, collectionneur (inventé), garde dans sa galerie « La Dame au flamant »,
 * la toile la plus célèbre d'Aurelio Monti (peintre inventé, 1891). Une galerie de Miami la
 * réclame depuis des années ; Montclair refuse de la prêter. Tony a un acheteur.
 *
 * Le chemin : la grille des jardiniers dans le mur sud du domaine (un vieux cadenas), l'allée
 * de service le long de la cuisine, le boîtier d'alarme, la porte de service. Dedans, cinq
 * pièces en enfilade (plan dans `data/heights.ts`) : Bruno, le garde du corps, traverse toute la
 * maison ; Marcel, le veilleur, ne quitte pas la galerie et le hall ; deux caméras.
 *
 * Intérieur sur mesure (`villa.decor.ts`) : la villa n'est pas une boutique du centre-ville,
 * elle a une emprise libre (`footprint`).
 */

const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = 0;
/** Hauteur sous plafond (pour suspendre les lustres). */
const CEIL = M.ceiling - M.floor;
const X = M.enfilade;

export const VILLA: MissionDef = {
  id: 'villa',
  title: 'La Villa Montclair',
  district: 'Palm Heights',
  place: 'la villa Montclair',
  prize: '« La Dame au flamant » d\'Aurelio Monti',
  rep: 100,
  icon: '🖼️',
  approaches: ['discret', 'force'],

  // L'arrière (porte de service, alarme) est au sud : `facing` 'N'.
  footprint: { x0: M.x0, x1: M.x1, z0: -M.wingZ, z1: M.wingZ, facing: 'N' },
  shell: {
    wall: M.wall,
    floor: M.floor,
    ceiling: M.ceiling,
    serviceDoor: { at: M.kitchenDoor.x, width: M.kitchenDoor.width, height: M.kitchenDoor.height },
  },
  buildInterior: buildVillaInterior,

  // Sur le mur de la cuisine, côté allée de service, à gauche de la porte (vu de l'allée).
  alarm: { x: -169.85, y: 1.6, z: M.wingZ + 0.08 },

  loot: [
    {
      id: 'dame', kind: 'painting', label: 'la Dame au flamant', x: -173.66, z: -6.4, facing: EAST, size: [1.5, 1.9],
      value: 60000, target: true, item: 'portrait', reach: 1.7, mark: 'La Dame au flamant',
    },
    { id: 'oeuf', kind: 'pedestal', label: 'l\'œuf d\'or émaillé', x: -169.5, z: -6.4, value: 14000, item: 'egg', mark: 'Œuf d\'or' },
    { id: 'marine', kind: 'painting', label: 'la petite marine', x: -170.6, z: -9.68, facing: SOUTH, size: [1.0, 0.8], value: 6000, item: 'seascape' },
    { id: 'bijoux', kind: 'showcase', label: 'les bijoux de Madame', x: -169.6, z: 8.75, value: 8500, item: 'jewels' },
    { id: 'coffre', kind: 'safe', label: 'les obligations au porteur', x: -170.2, z: -14.55, value: 15000, facing: SOUTH, item: 'cash', mark: 'Coffre' },
  ],

  props: [
    // Galerie : lustre, toiles de décor, fenêtres, statue.
    { kind: 'chandelier', x: -168, z: -6.4, length: CEIL },
    { kind: 'frame', x: -163.9, z: -9.68, rot: SOUTH, length: 1.0, text: 'abstract' },
    { kind: 'frame', x: -170.2, z: -3.12, rot: NORTH, length: 1.1, text: 'landscape' },
    { kind: 'window', x: -162.32, z: -8.55, rot: WEST, color: '#c9a227' },
    { kind: 'window', x: -162.32, z: -6.1, rot: WEST, color: '#c9a227' },
    { kind: 'statue', x: -172.9, z: -9.05 },
    // Hall : grand escalier, lustre, consoles de part et d'autre de la porte d'entrée.
    { kind: 'stairs', x: -169.6, z: 0, rot: EAST, length: 2.2, color: '#7a2b44' },
    { kind: 'chandelier', x: X, z: 0, length: CEIL },
    { kind: 'console', x: -162.62, z: -2.0, rot: WEST },
    { kind: 'console', x: -162.62, z: 2.0, rot: WEST },
    { kind: 'statue', x: -168.7, z: 2.2 },
    { kind: 'plant', x: -173.2, z: -2.35 },
    { kind: 'plant', x: -173.2, z: 2.35 },
    // Salon : cheminée, canapé, fauteuils, piano, portrait de l'aïeul.
    { kind: 'fireplace', x: -173.45, z: 6.4, rot: EAST },
    { kind: 'rug', x: -171.4, z: 6.4, rot: EAST, length: 3.4, color: '#2d2366' },
    { kind: 'sofa', x: -170.4, z: 6.4, rot: WEST, color: '#7a2b44' },
    { kind: 'armchair', x: -172.2, z: 4.3, rot: SOUTH, color: '#c9a227' },
    { kind: 'armchair', x: -172.2, z: 8.5, rot: NORTH, color: '#c9a227' },
    { kind: 'lowTable', x: -171.7, z: 6.4, rot: EAST },
    { kind: 'piano', x: -164.3, z: 7.6, rot: NORTH },
    { kind: 'chandelier', x: -169, z: 6.4, length: CEIL },
    { kind: 'frame', x: -172.2, z: 9.68, rot: NORTH, length: 0.9, text: 'ancestor' },
    { kind: 'window', x: -162.32, z: 6.15, rot: WEST, color: '#ffe08a' },
    { kind: 'window', x: -162.32, z: 8.6, rot: WEST, color: '#ffe08a' },
    { kind: 'plant', x: -163.0, z: 3.75 },
    // Bureau de Victor : bibliothèque, bureau, portrait au-dessus du coffre.
    { kind: 'bookcase', x: -171.45, z: -12.6, rot: EAST, length: 4.2 },
    { kind: 'rug', x: -167.6, z: -12.7, length: 3.0, color: '#2d2366' },
    { kind: 'desk', x: -167.6, z: -12.9 },
    { kind: 'armchair', x: -167.6, z: -13.95, color: '#2b2440' },
    { kind: 'frame', x: -170.2, z: -15.18, rot: SOUTH, length: 0.9, text: 'ancestor' },
    { kind: 'window', x: -163.82, z: -12.75, rot: WEST, color: '#c9a227' },
    { kind: 'lamp', x: -164.4, z: -14.7 },
    { kind: 'plant', x: -164.4, z: -10.6 },
    // Cuisine : placards, fourneau, glacière, table de l'office.
    { kind: 'cabinet', x: -171.38, z: 11.9, rot: EAST, length: 2.6 },
    { kind: 'cabinet', x: -170.3, z: 14.88, rot: NORTH, length: 2.2 },
    { kind: 'stove', x: -165.4, z: 14.87, rot: NORTH },
    { kind: 'fridge', x: -164.25, z: 14.82, rot: NORTH },
    { kind: 'table', x: -168.8, z: 12.3, length: 1.6, color: '#f6f0e4' },
    { kind: 'window', x: -163.82, z: 12.75, rot: WEST, color: '#3e7f86' },
  ],

  zone: {
    id: 'villa',
    label: 'Villa Montclair',
    x0: M.x0 + M.wall,
    x1: M.x1 - M.wall,
    z0: -M.wingZ + M.wall,
    z1: M.wingZ - M.wall,
    floor: M.floor,
    signs: false,
    // Pris par un garde, Johnny est reconduit dans l'allée de service.
    entrances: [{ x: M.kitchenDoor.x, z: M.wingZ + 0.15, outX: 0, outZ: 1, width: M.kitchenDoor.width }],
    lamps: [],
    // Veilleuses : le tableau, l'œuf, le coffre, le hall, la porte de la cuisine.
    lights: [{ x: -172.6, z: -6.4 }, { x: -169.5, z: -6.4 }, { x: -170.2, z: -13.6 }, { x: X, z: 0 }, { x: -168, z: 14.3 }],
    // L'enfilade : toutes les portes intérieures en x = -166.
    portals: [{ x: X, z: M.z0 }, { x: X, z: M.partitions[0] }, { x: X, z: M.partitions[1] }, { x: X, z: M.z1 }],
    guards: [
      {
        // Le garde du corps fait le tour de toute la maison, de la cuisine au bureau.
        id: 'bruno',
        name: 'Bruno (garde du corps)',
        route: [
          { x: X, z: 13.2, wait: 3, look: SOUTH },
          { x: X, z: 6.4 },
          { x: X, z: 0, wait: 1.5, look: EAST },
          { x: X, z: -6.4 },
          { x: X, z: -12.4, wait: 3, look: NORTH },
          { x: X, z: -6.4 },
          { x: X, z: 0 },
          { x: X, z: 6.4 },
        ],
      },
      {
        // Le veilleur ne quitte pas la galerie et le hall.
        id: 'marcel',
        name: 'Marcel (veilleur)',
        mustache: true,
        route: [
          { x: -168.5, z: -8.8, wait: 2.5, look: WEST },
          { x: -163.4, z: -8.8 },
          { x: -163.4, z: -4.2, wait: 2, look: WEST },
          { x: X, z: -4.2 },
          { x: X, z: -1.6 },
          { x: -170.4, z: -1.6, wait: 2.5, look: EAST },
          { x: X, z: -1.6 },
          { x: X, z: -4.2 },
        ],
      },
    ],
    cameras: [
      // Coin nord-est de la galerie : elle garde le tableau.
      { id: 'cam-galerie', x: -162.6, y: 3.6, z: -9.4, facing: -1.31, sweep: 0.45, period: 9 },
      // Au-dessus de la porte d'entrée : elle balaie le hall.
      { id: 'cam-hall', x: -162.6, y: 3.6, z: 2.6, facing: -2.02, sweep: 0.6, period: 11 },
    ],
  },

  // La camionnette de Tony, dans la rue au sud du domaine, près de la grille des jardiniers.
  contact: { van: { x: -179.5, z: 23.35, rot: 0 }, tony: { x: -173.6, z: 20.3, facing: NORTH - 0.4 } },
  // Après le coup, Harlow fait les cent pas devant le portail.
  harlow: { x: -132.2, z: 2.6, facing: WEST },
  diversion: { night: [{ x: X, z: 12.6, facing: SOUTH }, { x: -167, z: -12.2, facing: NORTH }] },

  plan: {
    front: 'JARDIN',
    back: 'ALLÉE DE SERVICE',
    walls: [[M.x0, M.z0, M.x1, M.z0], [M.x0, M.partitions[0], M.x1, M.partitions[0]], [M.x0, M.partitions[1], M.x1, M.partitions[1]], [M.x0, M.z1, M.x1, M.z1]],
    rooms: [
      { label: 'bureau', x: -168, z: -12.8 },
      { label: 'galerie', x: -168, z: -6.5 },
      { label: 'hall', x: -168, z: 0 },
      { label: 'salon', x: -168, z: 6.5 },
      { label: 'cuisine', x: -168, z: 12.8 },
    ],
  },

  lines: {
    intro: [
      'Johnny, on monte en gamme : Palm Heights. La villa de Victor Montclair, le collectionneur.',
      'Dans sa galerie : « La Dame au flamant », d\'Aurelio Monti. Une galerie de Miami en rêve, et j\'ai un acheteur.',
      'Le portail est blindé. Mais côté sud, la grille des jardiniers n\'a qu\'un vieux cadenas. Ensuite, l\'allée jusqu\'à la cuisine.',
      'Boîtier d\'alarme près de la porte de service. Dedans : Bruno, le garde du corps, et Marcel, le veilleur. Deux caméras.',
      'Photographie tout ({L2|clic droit}) avant d\'entrer. Et la roue ({croix directionnelle|Tab}) si tu as besoin de moi.',
    ],
    replay: ['Montclair a racheté une « Dame au flamant ». Une copie, paraît-il… On va vérifier de près.'],
    nightClosed: ['Le portail, oublie. Fais le tour par le sud : la grille des jardiniers, puis l\'allée jusqu\'à la cuisine.'],
    nearShop: ['La villa dort. Regarde bien par où passent Bruno et Marcel avant de pousser une porte.'],
    alarmBox: ['Le boîtier de Montclair : du matériel de luxe, mais le même câblage. LIGNE DU COMMISSARIAT, puis SIRÈNE. Rien d\'autre !'],
    safe: ['Le coffre de Victor : des obligations au porteur. Tourne doucement la molette.'],
    safeOpen: [
      'La Dame au flamant… Roule-la bien, ne la plie surtout pas.',
      'Sors par où tu es venu et file au Moonlight. Mon acheteur arrive demain.',
    ],
    showcase: ['Joli bonus. Mais c\'est la toile, qu\'on est venus chercher.'],
    diversionNight: ['Je fais tinter la vaisselle de l\'autre côté. Ils vont aller voir.'],
    harlow: [
      'Inspecteur Harlow. Une toile de maître, cette fois. Votre fantôme a du goût.',
      'Monti peignait la nuit, vous saviez ? Comme certains travaillent la nuit… Bonne soirée.',
    ],
    harlowHint: ['Harlow fait les cent pas devant le portail de la villa Montclair… Va donc le saluer, l\'air de rien.'],
    objArmed: 'Entre dans le domaine par la <b>grille des jardiniers</b> (mur sud), puis coupe l\'<b>alarme</b> près de la porte de la cuisine.',
    objCut: 'Alarme coupée : entre par la <b>porte de la cuisine</b> (Tony peut l\'ouvrir).',
  },

  headlines: {
    discret: {
      title: 'LA DAME S\'EST ENVOLÉE',
      sub: 'Le chef-d\'œuvre de la villa Montclair disparaît sans un bruit',
      body: 'Au matin, le cadre de « La Dame au flamant » était vide, la toile découpée au cordeau. '
        + '« Ni alarme, ni effraction », s\'étrangle Victor Montclair. « Bruno n\'a rien vu, Marcel non plus. »',
    },
    force: {
      title: 'NUIT AGITÉE À PALM HEIGHTS',
      sub: 'Alarme, sirènes et poursuite pour un tableau de maître',
      body: 'Le voleur a forcé la cuisine de la villa Montclair et filé avec « La Dame au flamant », '
        + 'poursuivi par trois voitures de patrouille. Les voisins n\'en dorment plus.',
    },
  },
  repeat: {
    discret: { title: 'LA DAME S\'ENVOLE ENCORE', sub: 'Pour la {n}e fois, la toile quitte la villa Montclair sans un bruit' },
    force: { title: 'ENCORE LA VILLA MONTCLAIR', sub: '{n}e casse : Victor Montclair parle d\'engager une armée' },
  },
};
