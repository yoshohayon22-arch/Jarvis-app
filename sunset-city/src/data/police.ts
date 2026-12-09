/**
 * Police de Sunset City (jalon 6) : réglages et répliques.
 *
 * Niveau de recherche en étoiles (1 à 5) : chaque délit ajoute de la « chaleur » ; le nombre
 * d'étoiles est la partie entière de cette chaleur. Plus il y a d'étoiles, plus il y a de
 * voitures de police à la poursuite de Johnny ; à partir de 3, l'inspecteur Harlow s'en mêle.
 *
 * Pour perdre la police : sortir de leur champ de vision, puis rester caché assez longtemps.
 * Hors de la zone de recherche (cercle rouge sur la mini-carte), ça va deux fois plus vite.
 */

export const POLICE = {
  /** Voitures en poursuite selon le nombre d'étoiles (Harlow compte pour une à partir de 3). */
  units: [0, 1, 2, 3, 4, 5],
  /** Voitures de patrouille qui roulent dans le trafic (témoins, premiers sur place). */
  patrols: 2,
  /** Délai avant l'arrivée des renforts (s) : on entend la sirène avant de les voir. */
  dispatchDelay: 3,
  /** Distance d'apparition des renforts autour de Johnny (hors de sa vue). */
  spawnMin: 70,
  spawnMax: 115,
  /** Au-delà, une voiture distancée et hors de vue revient plus près (rattrapage discret). */
  leashDistance: 150,

  /** Vue des policiers : portée en voiture / à pied, réduite la nuit. */
  sightCar: 55,
  sightFoot: 34,
  nightSight: 0.7,
  /** Un témoin (patrouille, agent) remarque un délit à cette distance. */
  witness: 40,

  /** Secondes cachées pour perdre la police : base + par étoile. Hors du cercle : deux fois plus vite. */
  loseBase: 8,
  losePerStar: 3,
  /** Rayon de la zone de recherche (m) selon le nombre d'étoiles. */
  searchRadius: [0, 45, 60, 75, 90, 110],

  /** Vitesse maximale des voitures de police (m/s) selon le nombre d'étoiles. */
  carSpeed: [0, 22, 24, 26, 28, 30],
  /** Course des agents à pied : un peu moins vite que Johnny qui sprinte (7,2 m/s). */
  officerRun: 6.3,
  officerWalk: 1.8,
  /** Les agents sortent de la voiture quand Johnny, à pied, est à moins de cette distance. */
  deployDistance: 16,

  /** Arrestation : temps de contact (agent qui tient Johnny / voiture coincée). */
  arrestFoot: 1.1,
  arrestCar: 2.6,
  /** Un agent tient Johnny à moins de cette distance. */
  grabDistance: 1.35,
  /** La voiture de Johnny est « coincée » : presque à l'arrêt, une voiture de police tout près. */
  boxedSpeed: 2.2,
  boxedDistance: 6.8,

  /** Chaleur ajoutée par délit (une étoile = 1). */
  heat: {
    ram: 0.4,
    knockOut: 0.6,
    stealCar: 1,
    stealPolice: 1,
    /** En poursuite et vu : la chaleur monte doucement (une étoile toutes les ~90 s). */
    chasePerSecond: 0.011,
  },
  /** Plafond de la montée « naturelle » d'une poursuite (seuls les délits vont au-delà). */
  chaseCap: 3.99,
  /** Harlow débarque à partir de ce niveau. */
  harlowStars: 3,
};

/** Le commissariat (1st Precinct) : Johnny est relâché sur le trottoir d'en face. */
export const PRECINCT = { x: -19, z: -37.6, facing: 0 };

/** Couleurs : voitures noir et blanc, voiture banalisée de Harlow (beige, comme son imper). */
export const POLICE_COLORS = {
  body: '#1d1f2b',
  roof: '#f4f1ea',
  door: '#f4f1ea',
  harlowBody: '#b89b6e',
  harlowRoof: '#6b5a44',
};

/** Répliques de la police et de l'équipe. */
export const POLICE_LINES = {
  /** Tony à la radio quand les étoiles apparaissent. */
  wanted: [
    'Les flics sont sur toi ! Sors de leur vue, puis file hors du cercle rouge.',
  ],
  wantedAgain: ['Encore les flics ! Tu connais la chanson : hors de vue, hors du cercle.'],
  harlowComing: ['Aïe… c\'est la voiture de Harlow. Il ne lâche jamais, celui-là.'],
  lost: ['Tu les as semés ! Respire, gamin.'],
  busted: ['Ils t\'ont coincé… J\'appelle l\'avocat. Tu seras dehors avant le dîner.'],
  /** Harlow au mégaphone pendant la poursuite. */
  harlow: [
    'Ici l\'inspecteur Harlow ! Arrête-toi, Ace !',
    'Tu ne m\'échapperas pas, le fantôme !',
    'Rangez-vous sur le côté !',
    'Je connais ta voiture, Johnny !',
    'Toutes les unités : on le serre !',
    'Un jour je t\'aurai, Ace. Pourquoi pas aujourd\'hui ?',
  ],
  /** Harlow quand Johnny est arrêté. */
  harlowBusted: ['Alors, Ace ? Toujours aussi fantôme ? On se reverra… et la prochaine fois, avec des preuves.'],
};
