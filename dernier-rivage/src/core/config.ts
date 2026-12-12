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
  items: {
    coco: { nom: 'Noix de coco', soif: 24, faim: 8, verbe: 'Boire et manger' },
    banane: { nom: 'Banane', soif: 2, faim: 15, verbe: 'Manger' },
    mangue: { nom: 'Mangue', soif: 8, faim: 13, verbe: 'Manger' },
    baies: { nom: 'Baies', soif: 3, faim: 6, verbe: 'Manger' },
    bois: { nom: 'Bois sec', soif: 0, faim: 0, verbe: '' },
    silex: { nom: 'Silex', soif: 0, faim: 0, verbe: '' },
  },
  pockets: 12,
  river: { thirst: 38, sickChance: 0.25, sickDamage: 7 },
  respawnDays: { coco: 2, banane: 3, mangue: 3, baies: 2, bois: 1.5, silex: 6 },
  save: { autosaveSeconds: 150, slots: 3, version: 1 },
} as const;

export type ItemId = keyof typeof CONFIG.items;
