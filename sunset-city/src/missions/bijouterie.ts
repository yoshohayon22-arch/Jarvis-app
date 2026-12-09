import type { StealthZoneDef } from '../data/stealth';
import type { LootDef, MissionDef } from './types';
import { JewelryInterior } from './bijouterie.decor';

/**
 * Mission 1 — Le Coup de la Bijouterie (jalon 5, mise au format des missions au jalon 8).
 * Plan de la boutique, gardes, caméras, butin, camionnette de Tony, répliques radio, unes.
 *
 * Le moteur (`src/heists/Heist.ts`) lit ces données ; changer une valeur ici (un prix, une
 * réplique, la place d'une vitrine) ne demande pas de toucher au code. Seul le décor est sur
 * mesure (`bijouterie.decor.ts`, branché par `buildInterior`) : miroir, logo, coffre Mosler…
 * Pour une nouvelle mission, l'intérieur standard suffit (voir `disquaire.ts`).
 *
 * Repère : X = est, Z = sud, Y = haut. Unité = mètre. Angles dans le repère des personnages :
 * 0 = regarde vers +Z (sud, la rue), π/2 = vers +X (est), π = nord (l'arrière), -π/2 = ouest.
 */

const NORTH = Math.PI;
const WEST = -Math.PI / 2;

/** Emprise du bâtiment Diamond Row (voir `downtown.ts`) et de son rez-de-chaussée. */
export const SHOP = {
  /** Murs extérieurs (emprise du bâtiment). */
  x0: -9,
  x1: 5,
  z0: 2.5,
  z1: 18,
  /** Épaisseur des murs extérieurs. */
  wall: 0.25,
  /** Sol (niveau du trottoir) et plafond du rez-de-chaussée. */
  floor: 0.15,
  ceiling: 4.6,
  /** Le volume plein du bâtiment commence au-dessus (voir `BuildingDef.interior`). */
  upper: 4.8,
  /** Cloison entre la boutique (au sud) et l'arrière-boutique (au nord). */
  partitionZ: 9,
  /** Passage « Réservé au personnel » dans la cloison. */
  staffDoor: { x: 2.7, width: 1.4 },
  /** Porte d'entrée (côté rue) et porte de service (côté ruelle). */
  frontDoor: { x: -2, width: 1.4, height: 2.7 },
  backDoor: { x: -6.2, width: 1.4, height: 2.5 },
  /** Vitrines de la façade (comme `Buildings.addStorefront`) : baies vitrées de 0,8 à 3,4 m. */
  windows: [[-8.5, -2.95], [-1.05, 4.5]] as [number, number][],
  windowY: [0.8, 3.4] as [number, number],
  /** Comptoir du vendeur (côté est) et son retour jusqu'au mur. */
  counter: { x: 1.55, z0: 10.4, z1: 16.2 },
  /** Heures d'ouverture (la boutique est fermée la nuit : vendeur parti, alarme branchée). */
  opens: 8,
  closes: 20,
};

/** Butin : trois petites vitrines, la vitrine principale et le coffre de l'arrière-boutique. */
export const SHOWCASES: LootDef[] = [
  { id: 'vitrine-bagues', kind: 'showcase', label: 'la vitrine des bagues', x: -7.85, z: 11.0, value: 3200 },
  { id: 'vitrine-montres', kind: 'showcase', label: 'la vitrine des montres', x: -7.85, z: 13.5, value: 2600 },
  { id: 'vitrine-colliers', kind: 'showcase', label: 'la vitrine des colliers', x: -7.85, z: 16.0, value: 4100 },
];

export const MAIN_SHOWCASE: LootDef = {
  id: 'vitrine-principale', kind: 'pedestal', label: 'la Rivière de Saphirs', x: -3.2, z: 12.6, value: 18000, hold: 2.2, reach: 1.35, mark: 'Vitrine principale',
};

export const SAFE: LootDef = { id: 'coffre', kind: 'safe', label: 'le Cœur de Sunset', x: 2.8, z: 3.3, value: 42000, target: true, facing: 0, mark: 'Coffre' };

/** Boîtier d'alarme, sur le mur de la ruelle, à gauche de la porte de service. */
export const ALARM_BOX = { x: -7.75, y: 1.55, z: 2.42 };

/**
 * Zone surveillée de l'intérieur. De jour, la boutique est un lieu public (sauf derrière le
 * comptoir et dans l'arrière-boutique) ; la nuit, tout est privé. Voir `privateAreas` plus bas.
 */
export const JEWELRY_ZONE: StealthZoneDef = {
  id: 'bijouterie',
  label: 'Bijouterie Diamond Row',
  // Une bijouterie qui sonne, c'est sérieux : deux étoiles d'un coup.
  stars: 2,
  x0: SHOP.x0 + SHOP.wall,
  x1: SHOP.x1 - SHOP.wall,
  z0: SHOP.z0 + SHOP.wall,
  z1: SHOP.z1 - SHOP.wall,
  floor: SHOP.floor,
  signs: false,
  // Pris par un garde, Johnny est raccompagné par la porte d'entrée.
  entrances: [{ x: SHOP.frontDoor.x, z: SHOP.z1 - 0.1, outX: 0, outZ: 1, width: SHOP.frontDoor.width }],
  lamps: [],
  // Veilleuses de la nuit : la vitrine principale, le coffre, l'entrée.
  lights: [{ x: -3.2, z: 12.6 }, { x: 2.8, z: 4.8 }, { x: -2, z: 16.6 }],
  portals: [{ x: SHOP.staffDoor.x, z: SHOP.partitionZ }],
  guards: [
    {
      id: 'bruno',
      name: 'Bruno',
      // De jour : planté près de l'entrée, il surveille la boutique.
      route: [{ x: -0.6, z: 16.3, wait: 99, look: NORTH + 0.3 }],
      // De nuit : il fait le tour de la boutique et de l'arrière-boutique.
      routeClosed: [
        { x: -5.3, z: 15.8, wait: 2.5, look: WEST },
        { x: -5.3, z: 10.4 },
        { x: 2.7, z: 10.1 },
        { x: 2.7, z: 7.7 },
        { x: -4.3, z: 6.0, wait: 3, look: -2.6 },
        { x: 1.6, z: 5.0, wait: 2, look: 2.7 },
        { x: 2.7, z: 7.7 },
        { x: 2.7, z: 10.1 },
        { x: 0.3, z: 14.6, wait: 2, look: 0 },
      ],
    },
    {
      id: 'mortimer',
      name: 'Mortimer (vendeur)',
      role: 'vendor',
      when: 'open',
      mustache: true,
      route: [{ x: 3.3, z: 13.0, wait: 99, look: WEST }],
    },
  ],
  cameras: [
    // Coin nord-ouest de la boutique : elle balaie les vitrines.
    { id: 'cam-boutique', x: -8.4, y: 4.0, z: 9.45, facing: 0.87, sweep: 0.55, period: 10 },
    // Arrière-boutique : elle surveille le coffre et la porte de service.
    { id: 'cam-reserve', x: 4.4, y: 4.0, z: 8.55, facing: -2.1, sweep: 0.45, period: 9 },
  ],
};

/**
 * Répliques radio de Tony (et de quelques autres). `{pad|clavier}` est remplacé par la touche
 * du périphérique utilisé. Les répliques absentes prennent la version générique (`heists/lines.ts`).
 */
const LINES = {
  intro: [
    'Johnny ! Te voilà enfin. Bienvenue dans mon bureau.',
    'La cible : Diamond Row, juste là. Dans l\'arrière-boutique, il y a un coffre avec le Cœur de Sunset.',
    'Fais comme tu le sens : de nuit par la ruelle, de jour l\'air de rien… ou en fonçant dans le tas.',
    'Repère d\'abord les lieux. Sors l\'appareil ({L2|clic droit}) et photographie gardes, caméras, coffre et sorties.',
    'Et si tu as besoin de moi, ouvre la roue ({croix directionnelle|Tab}) : caméras, diversion, porte, repérage.',
  ],
  disguise: [
    'Il fait jour : enfile ça. Lunettes et moustache, ta propre mère ne te reconnaîtrait pas.',
    'Déguisé, tu es un client comme un autre. Mais derrière le comptoir et dans l\'arrière-boutique, c\'est interdit.',
  ],
  disguiseNight: ['Le déguisement ? Gardé dans la camionnette. Reviens me voir de jour si tu en as besoin.'],
  recognized: ['Aïe, le garde t\'a reconnu ! Sans déguisement, de jour, ta tête est trop connue.'],
  nearShop: ['Tu y es. Regarde bien avant d\'agir : où regardent les caméras, où passe le garde.'],
  nightClosed: ['De nuit, c\'est fermé : passe par la ruelle. Le boîtier d\'alarme est à gauche de la porte de service.'],
  alarmBox: ['Le boîtier ! Je te guide : coupe d\'abord la LIGNE DU COMMISSARIAT, puis la SIRÈNE. Pas les autres !'],
  alarmCut: ['Alarme coupée. Les flics ne seront pas prévenus… tant qu\'on ne te voit pas.'],
  wrongWire: ['Pas celui-là !! Ça sonne au commissariat, file !'],
  doorOpen: ['Porte ouverte. À toi de jouer.'],
  doorRefused: ['Pas tant que l\'alarme est branchée, gamin. Coupe les fils du boîtier d\'abord.'],
  doorFar: ['Approche-toi de la porte de service, je ne vois rien d\'ici.'],
  safe: ['Le coffre ! Une vieille molette Mosler. Tourne doucement et écoute les déclics.'],
  safeOpen: ['Ça y est ! Prends le Cœur de Sunset et sors de là. Direction la planque, le Moonlight Jazz.'],
  showcase: ['Belle pièce. Les vitrines, c\'est du bonus : l\'essentiel est dans le coffre.'],
  camerasCut: ['Caméras coupées pour trente secondes. Après, elles se rallument.'],
  camerasBack: ['Attention, les caméras se rallument !'],
  diversionDay: ['Je fais un petit numéro devant la vitrine. Ils vont tous regarder dehors.'],
  diversionNight: ['Je fais du bruit de l\'autre côté. Ils vont aller voir.'],
  scan: ['Je capte leurs radios : je te montre les gardes sur la carte.'],
  busy: ['Doucement, je recharge !'],
  police: ['L\'alarme est partie au commissariat ! Deux étoiles : sème les flics avant de rentrer à la planque.'],
  hideoutHot: ['Pas ici, t\'es suivi ! Sème d\'abord les flics, je ne veux pas de bleus devant le club.'],
  busted: ['Les flics t\'ont coincé… On recommencera, et plus finement cette fois.'],
  caught: ['Le garde t\'a sorti avec le butin… c\'est fichu pour aujourd\'hui. On recommence quand tu veux.'],
  home: ['Bien joué, Johnny. Regarde-moi cette une !'],
  replay: ['Encore un tour ? Le patron a tout remis en vitrine. Les assurances, c\'est magique.'],
  harlowHint: ['L\'inspecteur Harlow traîne devant la bijouterie… Va donc lui dire bonjour, l\'air de rien.'],
  objDisguised: 'Entre en client par la porte d\'entrée. Le coffre est dans l\'arrière-boutique.',
  objUndisguised: 'Entre comme tu veux… mais sans déguisement, le garde te reconnaîtra.',
  objArmed: 'C\'est fermé : coupe l\'<b>alarme</b> (boîtier dans la ruelle), puis passe par la porte de service.',
  objCut: 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir).',
  harlow: [
    'Inspecteur Frank Harlow, 1er district. Vous n\'auriez pas vu un fantôme, par hasard ?',
    'Un jour, je l\'attraperai. Le fantôme du centre-ville.',
  ],
};

/* ------------------------------------------------------------------ */
/* La mission, au format du jalon 8                                    */
/* ------------------------------------------------------------------ */

export const BIJOUTERIE: MissionDef = {
  id: 'bijouterie',
  title: 'Le Coup de la Bijouterie',
  district: 'Centre-ville',
  place: 'Diamond Row',
  prize: 'Le Cœur de Sunset',
  rep: 0,
  icon: '💎',

  building: 'diamond-row',
  shell: {
    wall: SHOP.wall,
    floor: SHOP.floor,
    ceiling: SHOP.ceiling,
    serviceDoor: { at: SHOP.backDoor.x, width: SHOP.backDoor.width, height: SHOP.backDoor.height },
    partition: { at: SHOP.partitionZ, door: { at: SHOP.staffDoor.x, width: SHOP.staffDoor.width, height: 2.6 } },
  },
  hours: { opens: SHOP.opens, closes: SHOP.closes },
  // Boutique ouverte : derrière le comptoir, c'est interdit (l'arrière-boutique l'est toujours).
  privateAreas: [{ x0: SHOP.counter.x + 0.25, x1: SHOP.x1, z0: SHOP.partitionZ, z1: SHOP.z1 }],

  alarm: ALARM_BOX,
  loot: [SAFE, MAIN_SHOWCASE, ...SHOWCASES],
  zone: JEWELRY_ZONE,

  contact: { van: { x: 3.6, z: 23.35, rot: 0 }, tony: { x: 0.3, z: 20.9, facing: 0.55 } },
  harlow: { x: -5.2, z: 19.8, facing: Math.PI },
  diversion: {
    // De jour, Tony fait le clown devant la vitrine ; la nuit, un bruit au fond ou à l'entrée.
    day: { x: -5.6, z: SHOP.z1 - 1.45, facing: 0 },
    night: [{ x: -5.2, z: 15.2, facing: 0 }, { x: -3.2, z: 5.4, facing: Math.PI }],
  },

  lines: LINES,
  headlines: {
    discret: {
      title: 'LE FANTÔME DE DIAMOND ROW',
      sub: 'Le Cœur de Sunset s\'est volatilisé… sans une seule trace',
      body: 'Ni effraction visible, ni témoin, ni alarme : au petit matin, le coffre de la célèbre joaillerie '
        + 'était vide. « Les fils de l\'alarme ont été coupés comme par un chirurgien », confie un policier.',
    },
    deguise: {
      title: 'VOLÉ EN PLEIN JOUR !',
      sub: 'Un « client moustachu » repart avec le Cœur de Sunset',
      body: 'Le vendeur, M. Mortimer, se souvient d\'un homme très poli, à lunettes et moustache. '
        + '« Il a demandé le prix d\'une bague, puis il a disparu. Le coffre aussi, apparemment. »',
    },
    force: {
      title: 'COUP DE FORCE À DIAMOND ROW',
      sub: 'Alarmes hurlantes, police sur les dents : le voleur s\'est envolé',
      body: 'Sirènes, gardes en alerte et voitures de patrouille n\'y ont rien fait : le cambrioleur a filé '
        + 'avant le bouclage du quartier. Le Cœur de Sunset reste introuvable.',
    },
  },
  repeat: {
    discret: { title: 'LE FANTÔME A ENCORE FRAPPÉ', sub: 'Diamond Row dévalisée pour la {n}e fois… toujours sans une trace' },
    deguise: { title: 'LE MOUSTACHU EST REVENU !', sub: 'Pour la {n}e fois, un « client charmant » vide la joaillerie' },
    force: { title: 'DIAMOND ROW ENCORE PILLÉE', sub: '{n}e attaque : les assureurs ne répondent plus au téléphone' },
  },

  // Le seul morceau sur mesure : le décor de la boutique (miroir, logo, coffre Mosler…).
  buildInterior: ({ scene, physics }) => new JewelryInterior(scene, physics),
};
