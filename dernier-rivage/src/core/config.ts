/** Toutes les valeurs d'équilibrage. Rien de tout cela ne doit être écrit en dur ailleurs. */
export const CONFIG = {
  time: {
    dayLengthSeconds: 900, // journée complète = 15 minutes réelles
    startHour: 7,
    lunarCycleDays: 8,
    lunarOffsetDays: 2.6, // première nuit : lune gibbeuse, pas trop noire
    sleepSpeed: 40,
  },
  gauges: {
    // points perdus par seconde réelle (jauges de 0 à 100)
    thirstPerSec: 0.075,
    hungerPerSec: 0.042,
    fatiguePerSec: 0.062,
    heatThirstFactor: 1.9,
    sprintThirstFactor: 1.6,
    sprintFatigueFactor: 2.2,
    healthRegenPerSec: 0.06,
    healthLossThirst: 0.28,
    healthLossHunger: 0.12,
    healthLossExhaustion: 0.06,
    drowningPerSec: 9,
    breathSeconds: 26,
    staminaSprintPerSec: 11,
    staminaSwimSprintPerSec: 14,
    staminaRegenPerSec: 16,
    restFatiguePerSec: 0.9, // récupération en dormant, par seconde de jeu accélérée
    sleepNeedFactor: 0.45, // faim et soif baissent moins vite en dormant
  },
  player: {
    walkSpeed: 2.1,
    runSpeed: 5.2,
    crouchSpeed: 1.0,
    swimSpeed: 1.25,
    swimSprintSpeed: 2.0,
    wadeSlowdown: 0.6,
    jumpSpeed: 4.6,
    gravity: 15,
    eyeHeight: 1.68,
    crouchEyeHeight: 1.0,
    radius: 0.32,
    height: 1.8,
    reach: 2.7,
    mouseSensitivity: 0.0022,
    stickLookSpeed: 2.6,
  },
  fire: {
    woodToBuild: 3,
    secondsPerWood: 150,
    maxFuelSeconds: 600,
    rainExtinguishSeconds: 22,
    frictionStrokes: 26,
    flintStrokes: 8,
    strokeDecayPerSec: 1.6,
    warmRadius: 6,
  },
  /**
   * Objets. poids en kg ; duree = jours avant de pourrir ; cru = risque en le mangeant tel quel ;
   * cuit = ce qu'il devient sur le feu après « cuisson » secondes de jeu.
   */
  items: {
    coco: { nom: 'Noix de coco', poids: 1.4, soif: 24, faim: 8, verbe: 'Boire et manger', rend: 'coque' },
    banane: { nom: 'Banane', poids: 0.15, soif: 2, faim: 15, verbe: 'Manger', duree: 2.5 },
    mangue: { nom: 'Mangue', poids: 0.35, soif: 8, faim: 13, verbe: 'Manger', duree: 2.5 },
    baies: { nom: 'Baies', poids: 0.1, soif: 3, faim: 6, verbe: 'Manger', duree: 1.5 },
    taro: { nom: 'Racine de taro', poids: 0.5, soif: 0, faim: 5, verbe: 'Manger cru', duree: 6, cru: { risque: 1, degats: 9, texte: 'Ça brûle la bouche et la gorge… Le taro cru est toxique. Il faut le cuire.' }, cuit: 'taroCuit', cuisson: 70 },
    taroCuit: { nom: 'Taro cuit', poids: 0.45, soif: 0, faim: 32, verbe: 'Manger', duree: 2 },
    crabe: { nom: 'Crabe', poids: 0.3, soif: 0, faim: 7, verbe: 'Manger cru', duree: 0.6, cru: { risque: 0.6, degats: 10, texte: 'Mon ventre se tord… Le crabe cru, mauvaise idée.' }, cuit: 'crabeCuit', cuisson: 50 },
    crabeCuit: { nom: 'Crabe grillé', poids: 0.25, soif: 0, faim: 24, verbe: 'Manger', duree: 1.5 },
    eauDouce: { nom: 'Coque d\'eau de rivière', poids: 0.5, soif: 26, faim: 0, verbe: 'Boire', rend: 'coque', cru: { risque: 0.25, degats: 7, texte: 'Aïe, mon ventre… Cette eau n\'était pas propre. Il faut la faire bouillir.' }, cuit: 'eauBouillie', cuisson: 40 },
    eauBouillie: { nom: 'Coque d\'eau potable', poids: 0.5, soif: 26, faim: 0, verbe: 'Boire', rend: 'coque' },
    pourri: { nom: 'Nourriture avariée', poids: 0.3, soif: 0, faim: 0, verbe: 'Jeter' },
    coque: { nom: 'Coque de noix vide', poids: 0.15, soif: 0, faim: 0, verbe: '', aide: 'récipient : se remplit à la rivière' },
    bois: { nom: 'Bois sec', poids: 0.9, soif: 0, faim: 0, verbe: '', aide: '3 pour un feu' },
    silex: { nom: 'Silex', poids: 0.3, soif: 0, faim: 0, verbe: '', aide: 'allume un feu plus vite' },
    pierre: { nom: 'Pierre', poids: 1.2, soif: 0, faim: 0, verbe: '', aide: 'pour une hache' },
    liane: { nom: 'Liane', poids: 0.3, soif: 0, faim: 0, verbe: '', aide: 'pour lier' },
    palme: { nom: 'Palme', poids: 0.5, soif: 0, faim: 0, verbe: '', aide: 'pour couvrir un toit' },
    bambou: { nom: 'Bambou', poids: 0.8, soif: 0, faim: 0, verbe: '', aide: 'léger et solide' },
    // Pièces de Bolt, à remonter de l'épave
    boltChassis: { nom: 'Châssis du robot', poids: 6, soif: 0, faim: 0, verbe: '', aide: 'pièce de Bolt — à poser en premier' },
    boltRoues: { nom: 'Train de roues', poids: 3, soif: 0, faim: 0, verbe: '', aide: 'pièce de Bolt' },
    boltBatterie: { nom: 'Batterie', poids: 4, soif: 0, faim: 0, verbe: '', aide: 'pièce de Bolt' },
    boltTete: { nom: 'Tête à capteurs', poids: 2.5, soif: 0, faim: 0, verbe: '', aide: 'pièce de Bolt' },
    boltPanneau: { nom: 'Panneau solaire', poids: 2, soif: 0, faim: 0, verbe: '', aide: 'pièce de Bolt' },
  },
  /** Charge portée : au-delà du confort on ralentit, au-delà du maximum on ne ramasse plus rien. */
  carry: { comfortKg: 10, maxKg: 22, slowdown: 0.5, staminaFactor: 1.6 },
  tools: {
    couteau: { nom: 'Couteau en silex', poids: 0.4, usages: 60 },
    hache: { nom: 'Hache en pierre', poids: 1.5, usages: 80 },
  },
  /** Récolte par gestes : coups nécessaires, outil requis, quantité obtenue. */
  harvest: {
    bambou: { coups: 4, outil: 'lame', rend: 2, verbe: 'Couper le bambou' },
    liane: { coups: 2, outil: '', rend: 1, verbe: 'Arracher la liane' },
    taro: { coups: 3, outil: '', rend: 1, verbe: 'Déterrer le taro' },
    branches: { coups: 6, outil: 'hache', rend: 3, verbe: 'Couper des branches', repousseJours: 4 },
    palmes: { coups: 3, outil: 'lame', rend: 3, verbe: 'Couper des palmes', repousseJours: 2 },
  },
  recipes: {
    couteau: { nom: 'Couteau en silex', type: 'outil', besoin: { silex: 1, bois: 1, liane: 1 }, aide: 'coupe bambou et palmes' },
    hache: { nom: 'Hache en pierre', type: 'outil', besoin: { pierre: 1, bois: 1, liane: 2 }, aide: 'coupe des branches aux arbres' },
    abri: { nom: 'Abri de fortune', type: 'structure', besoin: { bois: 6, palme: 8, liane: 4 }, aide: 'dormir au sec, protéger le feu, réserve' },
    cabane: { nom: 'Cabane en bambou', type: 'structure', besoin: { bambou: 16, palme: 10, liane: 8 }, aide: 'remplace l\'abri : meilleur repos, grande réserve' },
    collecteur: { nom: 'Collecteur de pluie', type: 'structure', besoin: { bambou: 4, palme: 3, liane: 2, coque: 2 }, aide: 'eau potable à chaque averse' },
  },
  /** Recettes connues dès le départ ; les autres sont des plans que Bolt transmet à la montre. */
  plans: { base: ['couteau', 'hache', 'abri'] },
  bolt: {
    parts: ['boltChassis', 'boltRoues', 'boltBatterie', 'boltTete', 'boltPanneau'],
    assembleStrokes: 14,
    speed: 3.7, // m/s : plus lent qu'un homme qui court
    followDist: 3.2,
    reach: 2.4,
    // énergie de 0 à 100, en points par seconde de jeu
    solarPerSec: 0.3, movePerSec: 0.11, lampPerSec: 0.09, idlePerSec: 0.008,
    scanCost: 5, crankPerStroke: 3, lowEnergy: 15, startEnergy: 35,
    scanRadius: 32, scanSeconds: 2.2, pingSeconds: 14,
    harvestRadius: 40, holdKg: 8, pickSeconds: 1.6,
    harvestTypes: ['bois', 'pierre', 'coco', 'palme', 'silex'],
    mapCell: 16, mapRadius: 96, mapHalfExtent: 832,
    suggestEverySec: 25, repeatDays: 1,
  },
  camp: {
    radius: 70, // on ne construit que près de la plage du naufrage
    shelterRadius: 4.5,
    fireCover: 4,
    reserveKg: { abri: 15, cabane: 60 },
    restBonus: { abri: 1.25, cabane: 1.5 },
    collectorDoses: 6,
    collectorFillPerSec: 0.035, // doses par seconde de jeu sous une pluie battante
    collectorThirst: 30,
  },
  cooking: { slots: 3, burnFactor: 2.6 },
  river: { thirst: 38, sickChance: 0.25, sickDamage: 7 },
  respawnDays: { coco: 2, banane: 3, mangue: 3, baies: 2, bois: 1.5, silex: 6, pierre: 5, liane: 3, palme: 2, bambou: 3, taro: 3, crabe: 1 },
  save: { autosaveSeconds: 150, slots: 3, version: 3 },
} as const;

export type ItemId = keyof typeof CONFIG.items;
export type ToolId = keyof typeof CONFIG.tools;
export type RecipeId = keyof typeof CONFIG.recipes;
export type StructureType = 'abri' | 'cabane' | 'collecteur';
/** Objets qui existent posés dans le monde. */
export type WorldItemId = keyof typeof CONFIG.respawnDays;

export interface ItemDef {
  nom: string; poids: number; soif: number; faim: number; verbe: string;
  duree?: number; rend?: ItemId; cuit?: ItemId; cuisson?: number; aide?: string;
  cru?: { risque: number; degats: number; texte: string };
}
export const itemDef = (id: ItemId): ItemDef => CONFIG.items[id] as ItemDef;
