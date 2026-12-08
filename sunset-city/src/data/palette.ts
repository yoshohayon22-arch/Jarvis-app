/**
 * Palette officielle de Sunset City (années 60, Las Vegas / Miami).
 * Toutes les couleurs du jeu doivent venir d'ici pour garder une direction artistique cohérente.
 */
export const PALETTE = {
  // Couleurs signature
  neonPink: '#ff4f9a',
  turquoise: '#2ec4b6',
  sunsetOrange: '#ff8c42',
  mustard: '#e8b931',
  cream: '#f6e7c8',

  // Déclinaisons pour les bâtiments
  coral: '#ff7b6b',
  flamingo: '#ff8fb8',
  mint: '#8ee0bd',
  lavender: '#9d86e0',
  peach: '#ffb88a',
  sky: '#6fc3e8',
  sand: '#e9cfa0',
  slate: '#5d7394',
  brick: '#c7604a',

  // Sol et rue
  asphalt: '#776a7c',
  asphaltDark: '#30324a',
  sidewalk: '#ecd9b6',
  sidewalkLine: '#d2b98f',
  laneYellow: '#ffd23f',
  laneWhite: '#f8f1e3',

  // Matériaux divers
  glass: '#2f3e63',
  glassLit: '#ffd889',
  glassSky: '#a48ad8',
  chrome: '#d9dde6',
  darkMetal: '#2c3a46',
  lampGreen: '#2f5d5a',
  wood: '#8a5a3c',
  palmTrunk: '#9b6b43',
  palmLeaf: '#3fae6a',
  palmLeafDark: '#2b8a55',

  // Ciel au coucher du soleil (du zénith vers l'horizon)
  skyTop: '#2d2366',
  skyMid: '#b2427f',
  skyLow: '#ff7a59',
  skyHorizon: '#ffc56e',
  fog: '#e9918a',
  outline: '#1c1630',
} as const;

/** Configuration globale (réglages faciles à ajuster). */
export const CONFIG = {
  /** Pas de temps fixe de la physique (secondes). */
  fixedStep: 1 / 60,
  /** Limite de résolution pour garder 60 i/s sur écran Retina. */
  maxPixelRatio: 1.5,
  /** Épaisseur des contours cartoon en pixels. */
  outlineThickness: 1.45,
  /** Sensibilité de la souris (radians par pixel). */
  mouseSensitivity: 0.0024,
} as const;
