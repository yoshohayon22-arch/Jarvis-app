// Palette et constantes de style partagées par tout le film.
export const C = {
  outline: '#3A2218',
  // Égypte
  sand: '#F2D9A0',
  sandLight: '#FBEBC4',
  sandDark: '#D2A45C',
  ochre: '#B9793A',
  umber: '#6E3F1E',
  gold: '#F7BE2D',
  goldLight: '#FFE27A',
  goldDark: '#C98A0B',
  lapis: '#2456B4',
  lapisDark: '#173A80',
  turquoise: '#2DBDAE',
  red: '#D2492E',
  cream: '#FBF3E0',
  // Peaux
  skinPharaoh: '#C98654',
  skinPharaohShade: '#AD6C3F',
  skinYossef: '#E6AE7C',
  skinYossefShade: '#CF9160',
  skinRachi: '#F2C6A2',
  skinRachiShade: '#E0A882',
  hair: '#2E1C14',
  white: '#FFFFFF',
  mouth: '#6B1E2A',
  tongue: '#EE7B86',
  // Lumière (présence de Hachem : jamais de figure, seulement cette lumière)
  light: '#FFE9A8',
  lightCore: '#FFF8DC',
} as const;

export const STROKE = 5;
export const FPS = 30;

export type Format = 'landscape' | 'portrait';
export const SIZES: Record<Format, {width: number; height: number}> = {
  landscape: {width: 1920, height: 1080},
  portrait: {width: 1080, height: 1920},
};
