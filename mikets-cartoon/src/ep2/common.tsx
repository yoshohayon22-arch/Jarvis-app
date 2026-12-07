import React from 'react';
import {C, STROKE} from '../theme';
import {blink, track} from '../lib/anim';
import {Ctx} from '../lib/scene';
import {Pharaoh, PHARAOH_STAND, PharaohPose, Throne, ThroneFront} from '../components/Pharaoh';
import {ThroneRoomBack, ThroneRoomFront} from '../components/ThroneRoom';
import {Yossef, YossefPose} from '../components/Yossef';
import {DivineLight} from '../components/DivineLight';
import {THRONE, voice} from '../scenes/common';

export {THRONE};

/** Pharaon debout : la taille est à 312 unités (× échelle) au-dessus des pieds. */
export const PH_LEG = 182 + PHARAOH_STAND;

/** Position de Pharaon hors du trône : x et hauteur des pieds ; `flip` = tourné vers la droite. */
export type PharaohPlace = {x: number; feet: number; flip?: boolean; scale?: number};

/** Chemin de Pharaon entre son trône et le sol, au fil d'un paramètre 0..1 (marches de l'estrade). */
export const pharaohPath = (t: number) => ({
  x: track(t, [[0, 1930], [0.25, 1720], [0.45, 1580], [0.65, 1480], [1, 1300]], (v) => v),
  feet: track(t, [[0, 1538], [0.25, 1560], [0.45, 1624], [0.65, 1688], [1, 1840]], (v) => v),
  scale: track(t, [[0, 0.98], [1, 0.86]], (v) => v),
});

/** Pose de Yossef vice-roi (lin blanc, anneau, collier), qui parle avec `ids`. */
export const viceroy = (c: Ctx, ids: string[] = [], over: Partial<YossefPose> = {}): YossefPose => {
  const v = voice(c, ids);
  return {
    head: -3 - v.m * 3,
    nearArm: v.on ? [-34 + v.g * 10, -70 + v.g * 22 - v.m * 8] : [4, 6],
    farArm: v.on ? [-14 + v.g * -6, -30 + v.g * -12] : [-6, -8],
    mouth: v.m,
    mood: 'smile',
    eyeOpen: blink(c.s, 1),
    lookX: 0.7,
    lookY: -0.3,
    royal: true,
    collar: 1,
    ring: true,
    ...over,
  };
};

/**
 * La salle du trône de l'épisode 2 : Pharaon peut quitter son trône (`place`) et marcher.
 * `mid` passe derrière Yossef, `children` devant lui.
 */
export const Palace: React.FC<{
  c: Ctx;
  pharaoh: PharaohPose;
  place?: PharaohPlace | null;
  yossef?: YossefPose | null;
  yx?: number;
  yy?: number;
  yscale?: number;
  light?: number;
  mid?: React.ReactNode;
  children?: React.ReactNode;
}> = ({c, pharaoh, place, yossef, yx = 900, yy = 1855, yscale = 1.05, light = 0, mid, children}) => {
  const standingPh = place ? (
    <g transform={place.flip ? `translate(${place.x},0) scale(-1,1) translate(${-place.x},0)` : undefined}>
      <Pharaoh x={place.x} y={place.feet - PH_LEG * (place.scale ?? 0.86)} scale={place.scale ?? 0.86} frame={c.s} pose={{standing: 1, ...pharaoh}} />
    </g>
  ) : null;
  const behind = place && place.feet < yy;
  return (
    <g>
      <ThroneRoomBack frame={c.s} />
      <Throne {...THRONE} />
      {place ? null : <Pharaoh {...THRONE} frame={c.s} pose={pharaoh} />}
      <ThroneFront {...THRONE} />
      {behind ? standingPh : null}
      {mid}
      {yossef ? (
        <>
          <DivineLight x={yx} floorY={yy} amount={light} frame={c.frame} layer="back" />
          <Yossef x={yx} y={yy} scale={yscale} frame={c.s} pose={yossef} />
          <DivineLight x={yx} floorY={yy} amount={light} frame={c.frame} layer="front" />
        </>
      ) : null}
      {behind ? null : standingPh}
      {children}
      <ThroneRoomFront frame={c.s} />
    </g>
  );
};

/** Petite icône de sac de provisions, pour les illustrations de Rachi. */
export const ProvisionSack: React.FC<{x: number; y: number; s?: number; color?: string}> = ({x, y, s = 1, color = '#D9B77A'}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -50,40 Q -70,-30 -26,-60 L 26,-60 Q 70,-30 50,40 Q 0,56 -50,40 Z" fill={color} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -26,-60 Q 0,-90 26,-60" fill="#C49A55" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -22,-50 L 22,-50" stroke="#8A552A" strokeWidth={8} strokeLinecap="round" />
    {[[-14, -66], [0, -74], [14, -66]].map(([gx, gy], i) => (
      <ellipse key={i} cx={gx} cy={gy} rx={7} ry={12} fill={C.goldLight} stroke={C.goldDark} strokeWidth={3} />
    ))}
  </g>
);

/** Pièce d'or ronde marquée de points (1, 2…) : sert de « numéro » sans écrire de texte. */
export const Dots: React.FC<{x: number; y: number; n: number; r?: number}> = ({x, y, n, r = 46}) => (
  <g transform={`translate(${x},${y})`}>
    <circle r={r} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
    {Array.from({length: n}).map((_, i) => (
      <circle key={i} cx={(i - (n - 1) / 2) * r * 0.62} cy={0} r={r * 0.2} fill={C.outline} />
    ))}
  </g>
);

/** Caméra qui suit une fonction du temps : clés toutes les `step` images, cadrages paysage et portrait. */
export const follow = (
  from: number,
  to: number,
  fn: (f: number) => {l: [number, number, number]; p: [number, number, number]},
  step = 12,
) => {
  const out: {landscape: Array<{f: number; cx: number; cy: number; vw: number}>; portrait: Array<{f: number; cx: number; cy: number; vw: number}>} = {landscape: [], portrait: []};
  for (let f = from; f <= to + step - 1; f += step) {
    const g = Math.min(f, to);
    const k = fn(g);
    out.landscape.push({f: g, cx: k.l[0], cy: k.l[1], vw: k.l[2]});
    out.portrait.push({f: g, cx: k.p[0], cy: k.p[1], vw: k.p[2]});
    if (g === to) break;
  }
  return out;
};

/** Concatène des listes de clés de caméra (les images doivent croître). */
export const joinCams = (...parts: Array<ReturnType<typeof follow>>) => {
  const res: ReturnType<typeof follow> = {landscape: [], portrait: []};
  for (const p of parts) {
    for (const k of ['landscape', 'portrait'] as const) {
      for (const key of p[k]) {
        const last = res[k][res[k].length - 1];
        res[k].push(last && key.f <= last.f ? {...key, f: last.f + 1} : key);
      }
    }
  }
  return res;
};
