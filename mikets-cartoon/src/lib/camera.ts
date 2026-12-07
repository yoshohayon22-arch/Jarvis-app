import {Easing, interpolate} from 'remotion';

/** Cadre : centre (cx, cy) et largeur visible (vw), en unités du décor. */
export type Shot = {cx: number; cy: number; vw: number};
export type CamKey = Shot & {f: number};

const opts = {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
  easing: Easing.inOut(Easing.cubic),
} as const;

/**
 * Renvoie le viewBox SVG pour l'image f. Le même décor sert au 16:9 et au 9:16 :
 * seules les clés de caméra changent selon le format.
 */
export const cameraAt = (
  f: number,
  keys: CamKey[],
  aspect: number,
  world: {w: number; h: number},
) => {
  const fs = keys.map((k) => k.f);
  let vw = interpolate(f, fs, keys.map((k) => k.vw), opts);
  const cx = interpolate(f, fs, keys.map((k) => k.cx), opts);
  const cy = interpolate(f, fs, keys.map((k) => k.cy), opts);
  vw = Math.min(vw, world.w, world.h * aspect);
  const vh = vw / aspect;
  const x = Math.min(world.w - vw, Math.max(0, cx - vw / 2));
  const y = Math.min(world.h - vh, Math.max(0, cy - vh / 2));
  return {x, y, w: vw, h: vh};
};
