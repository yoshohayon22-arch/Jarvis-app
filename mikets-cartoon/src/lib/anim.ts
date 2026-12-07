import {Easing, interpolate} from 'remotion';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const CLAMP = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Interpolation bornée avec accélération/décélération douce. */
export const ease = (
  f: number,
  from: number,
  to: number,
  a: number,
  b: number,
  easing: (t: number) => number = Easing.inOut(Easing.cubic),
) => interpolate(f, [from, to], [a, b], {...CLAMP, easing});

/** Piste de clés : [[image, valeur], ...] (images strictement croissantes). */
export const track = (
  f: number,
  keys: ReadonlyArray<readonly [number, number]>,
  easing: (t: number) => number = Easing.inOut(Easing.cubic),
) =>
  interpolate(
    f,
    keys.map((k) => k[0]),
    keys.map((k) => k[1]),
    {...CLAMP, easing},
  );

/** Pseudo-aléatoire déterministe 0..1. */
export const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Oscillation organique -1..1 (somme de sinus, déterministe). */
export const wiggle = (f: number, speed = 1, seed = 0) =>
  Math.sin(f * speed * 0.1 + seed * 12.9898) * 0.6 +
  Math.sin(f * speed * 0.233 + seed * 78.233) * 0.4;

/** Ouverture de l'œil 0..1 avec clignements réguliers. */
export const blink = (f: number, seed = 0, every = 105) => {
  const period = every + Math.floor(rand(seed + 3) * 45);
  const p = (((Math.floor(f) + Math.floor(rand(seed) * period)) % period) + period) % period;
  if (p < 3) return 1 - p / 3;
  if (p < 6) return (p - 3) / 3;
  return 1;
};
