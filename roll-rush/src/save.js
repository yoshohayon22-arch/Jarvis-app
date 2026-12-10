// Sauvegarde locale de la progression (localStorage).
const KEY = 'rollrush.save.v1';

function defaults() {
  return {
    v: 1,
    lang: (navigator.language || 'fr').startsWith('en') ? 'en' : 'fr',
    music: 0.55, sfx: 0.8, quality: 'high',
    coins: 0, best: 0, xp: 0, level: 1,
    chars: ['lou'], char: 'lou',
    skins: { lou: [0], sami: [0], jade: [0] },
    skin: { lou: 0, sami: 0, jade: 0 },
    worlds: ['geneve'], world: 'geneve',
    upgrades: { superjump: 0, fly: 0, x2: 0 },
    daily: { last: '', streak: 0 },
    trophies: {},
    stats: { runs: 0, coins: 0, dist: 0, tricks: 0 },
  };
}

function merge(base, extra) {
  for (const k in extra) {
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object') {
      merge(base[k], extra[k]);
    } else if (k in base) base[k] = extra[k];
  }
  return base;
}

export const save = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return merge(defaults(), JSON.parse(raw));
  } catch { /* sauvegarde illisible : on repart de zéro */ }
  return defaults();
})();

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* stockage plein ou privé */ }
}

export function resetSave() {
  const d = defaults();
  d.lang = save.lang;
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, d);
  persist();
}

export function xpForLevel(level) { return 400 + level * 250; }
