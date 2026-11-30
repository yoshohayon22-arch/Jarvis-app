// Points de départ de l'acte 2, utilisables depuis l'écran titre (sans charger la vallée).
export const CURRENT = 'dernier-signal:vallee';
export const CIV = 'dernier-signal:civ';
export const STORY = 'dernier-signal:a2:histoire';

export function hasAct2() { try { return !!localStorage.getItem(STORY) || !!localStorage.getItem(CURRENT); } catch { return false; } }

/** Depuis l'arrivée : sortie de la capsule et encerclement. */
export function startAtArrival() {
  try { for (const k of [STORY, CURRENT, CIV]) localStorage.removeItem(k); } catch { /* */ }
}

/** Directement au gouvernement : premiers jours terminés, villages établis, R-12 au QG au matin du jour 9. */
export function startAtGovernment() {
  try {
    localStorage.setItem(STORY, JSON.stringify({
      step: 'libre', choice: 'parler',
      trust: { racines: 25, hauteurs: 20, eaux: 25, nomades: 15 },
      met: ['racines', 'hauteurs', 'eaux'], sub: { racines: 2, hauteurs: 1, eaux: 3, trees: 7 },
      travel: ['qg', 'balise', 'racines', 'hauteurs', 'eaux', 'nomades'], gifts: ['collier-racines'],
      villagesDay: 1, villagesSeen: true, govStart: true,
    }));
    localStorage.setItem(CURRENT, JSON.stringify({ hour: 8.2, day: 9 }));
    localStorage.removeItem(CIV);
  } catch { /* */ }
}
