// Icônes PlayStation (glyphes blancs façon PS5) en SVG, utilisables partout dans l'UI.

const S = (body: string, vb = '0 0 24 24') =>
  `<svg class="ps-ico" viewBox="${vb}" aria-hidden="true">${body}</svg>`;

const ring = '<circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".55"/>';

export const PS = {
  cross: S(`${ring}<path d="M7.6 7.6l8.8 8.8M16.4 7.6l-8.8 8.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`),
  circle: S(`${ring}<circle cx="12" cy="12" r="5.2" fill="none" stroke="currentColor" stroke-width="1.9"/>`),
  square: S(`${ring}<rect x="7.3" y="7.3" width="9.4" height="9.4" fill="none" stroke="currentColor" stroke-width="1.9"/>`),
  triangle: S(`${ring}<path d="M12 6.6l5.6 9.6H6.4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>`),
  pill: (label: string) =>
    `<span class="ps-pill">${label}</span>`,
  dpad: (dir: 'up' | 'down' | 'left' | 'right') => {
    const rot = { up: 0, right: 90, down: 180, left: 270 }[dir];
    return S(
      `<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".6"/>` +
        `<path d="M9.6 2.6h4.8v6.2H9.6z" fill="currentColor" transform="rotate(${rot} 12 12)"/>`,
    );
  },
  options: S('<rect x="3" y="8" width="18" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 12h8M8 10.2h8M8 13.8h8" stroke="currentColor" stroke-width="1"/>'),
  touchpad: S('<rect x="2.5" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/>'),
  stick: (label: string) => `<span class="ps-pill ps-stick">${label}</span>`,
};

/** Indication de bouton : icône + libellé. */
export function hint(icon: string, label: string): string {
  return `<span class="hint">${icon}<span>${label}</span></span>`;
}
