/**
 * Icônes de commandes pour l'interface.
 *
 * Chaque indication contient les DEUX versions (touche clavier et bouton PlayStation) ;
 * une classe sur la racine de l'interface (`device-keyboard` ou `device-gamepad`) n'en
 * affiche qu'une. La bascule est donc instantanée quand le joueur change de périphérique.
 */

export type PadGlyph =
  | 'cross' | 'circle' | 'square' | 'triangle'
  | 'L1' | 'R1' | 'L2' | 'R2' | 'L3' | 'R3'
  | 'lstick' | 'rstick' | 'dpad' | 'dpadLR' | 'options' | 'create' | 'touchpad';

const FACE: Partial<Record<PadGlyph, string>> = {
  cross: '✕',
  circle: '○',
  square: '□',
  triangle: '△',
};

/** Bouton PlayStation en HTML. */
export function pad(g: PadGlyph): string {
  if (FACE[g]) return `<span class="g g-face g-${g}">${FACE[g]}</span>`;
  switch (g) {
    case 'lstick': return '<span class="g g-stick">L</span>';
    case 'rstick': return '<span class="g g-stick">R</span>';
    case 'dpad': return '<span class="g g-dpad">✚</span>';
    case 'dpadLR': return '<span class="g g-dpad">◀ ▶</span>';
    case 'options': return '<span class="g g-pill">OPTIONS</span>';
    case 'create': return '<span class="g g-pill">CREATE</span>';
    case 'touchpad': return '<span class="g g-pill g-touch">PAVÉ</span>';
    default: return `<span class="g g-pill g-shoulder">${g}</span>`;
  }
}

/** Touche(s) clavier en HTML. */
export function key(...labels: string[]): string {
  return labels.map((l) => `<span class="k">${l}</span>`).join('<span class="sep">/</span>');
}

/** Indication complète : la version clavier et la version manette. */
export function hint(keyboard: string, gamepad: string): string {
  return `<span class="kb">${keyboard}</span><span class="pad">${gamepad}</span>`;
}
